// app/api/subscription/create-order/route.ts
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { SubscriptionService } from '@/lib/services/subscription.service';
import crypto from 'crypto';

// ── Stale lock timeout: if a 'processing' idempotency row is older than
//    this many milliseconds, it is considered abandoned and recoverable.
const STALE_LOCK_MS = 60_000; // 60 seconds

export async function POST(req: Request) {
  const requestId = crypto.randomUUID();
  const requestStart = Date.now();
  const timings: Record<string, number> = {};

  const authStart = Date.now();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  timings.auth = Date.now() - authStart;

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized. Please log in first.' }, { status: 401 });
  }

  const rateLimitStart = Date.now();
  // Use the admin client to bypass RLS for idempotency and rate limit tables
  const adminSupabase = createAdminClient();

  const endpoint = '/api/subscription/create-order';

  // ── Step 0: Rate Limiting Check ──
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || req.headers.get('x-real-ip') || '127.0.0.1';
  const { data: limitCheck, error: limitErr } = await adminSupabase.rpc('check_api_rate_limit', {
    p_user_id: user.id,
    p_ip_address: ip,
    p_endpoint: endpoint,
    p_limit: 5,
    p_window_seconds: 60
  });
  timings.rateLimit = Date.now() - rateLimitStart;

  if (limitErr) {
    console.error('[create-order] Rate limit check error:', limitErr.message);
  } else if (limitCheck && !limitCheck.allowed) {
    const retryAfter = limitCheck.retry_after || 60;
    return NextResponse.json(
      { error: `Too many requests. Please try again after ${retryAfter} seconds.`, code: 'RATE_LIMIT_EXCEEDED' },
      { 
        status: 429, 
        headers: {
          'Retry-After': String(retryAfter)
        }
      }
    );
  }

  // ── Step 0b: Check if the user is suspended ──
  const suspensionStart = Date.now();
  const entitlement = await SubscriptionService.getSubscriptionEntitlement(user.id);
  timings.suspension = Date.now() - suspensionStart;
  if (entitlement.state === 'SUSPENDED') {
    return NextResponse.json(
      { error: 'Cannot purchase a subscription while your current subscription is suspended.', code: 'SUBSCRIPTION_SUSPENDED' },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const { planId, durationType, couponCode, autoRenew, billingAddress } = body;

  if (!planId || !durationType) {
    return NextResponse.json(
      { error: 'Plan ID and duration type are required checkout fields.' },
      { status: 400 }
    );
  }

  const idempotencyKey = req.headers.get('idempotency-key') || body.idempotencyKey || body.idempotency_key;

  const diagnostics: Record<string, any> = {
    requestId,
    userId: user.id,
    planId,
    durationType,
    idempotencyKey: idempotencyKey || 'none',
    couponCode: couponCode || null,
    autoRenew: !!autoRenew,
  };

  try {
    let storedId: string | null = null;
    let hasIdempotency = false;

    if (idempotencyKey) {
      hasIdempotency = true;

      const requestHash = crypto
        .createHash('sha256')
        .update(JSON.stringify({ planId, durationType, couponCode: couponCode || null, autoRenew: !!autoRenew }))
        .digest('hex');

      // ── Step 1: Look up existing idempotency record (using adminSupabase) ──
      const { data: existingKey } = await adminSupabase
        .from('subscription_idempotency_keys')
        .select('*')
        .eq('idempotency_key', idempotencyKey)
        .eq('user_id', user.id)
        .eq('endpoint', endpoint)
        .maybeSingle();

      diagnostics.existingKeyStatus = existingKey?.status || null;

      if (existingKey) {
        // ── Completed: return cached successful response ──
        if (existingKey.status === 'completed') {
          console.info('[create-order] Returning cached completed response', diagnostics);
          return NextResponse.json(existingKey.response_body, { status: existingKey.response_status || 200 });
        }

        // ── Processing: check for stale lock ──
        if (existingKey.status === 'processing') {
          const lockAge = Date.now() - new Date(existingKey.created_at).getTime();
          diagnostics.lockAgeMs = lockAge;

          if (lockAge < STALE_LOCK_MS) {
            // Lock is fresh — genuinely processing, block concurrent request
            console.warn('[create-order] Blocking concurrent duplicate request', diagnostics);
            return NextResponse.json(
              {
                error: 'Another checkout request is currently being processed for your account. Please wait a moment before trying again.',
                code: 'CHECKOUT_ALREADY_PROCESSING',
              },
              { status: 409 }
            );
          }

          // ── Stale lock recovery ──
          // Lock is older than STALE_LOCK_MS — the original request was abandoned.
          // Before allowing retry, inspect whether a payment/order was already created.
          console.warn('[create-order] Detected stale processing lock. Inspecting financial state.', diagnostics);

          // Check if a payment was created and captured for this subscription (using user supabase client)
          const { data: staleSub } = await supabase
            .from('user_subscriptions')
            .select('id, status')
            .eq('user_id', user.id)
            .eq('status', 'active')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          if (staleSub) {
            // Active subscription exists — the original request may have completed.
            // Mark idempotency as completed with existing state and return success.
            console.info('[create-order] Found active sub during stale lock recovery. Treating as completed.', diagnostics);
            await adminSupabase
              .from('subscription_idempotency_keys')
              .update({
                status: 'completed',
                response_body: { success: true, message: 'Subscription already activated.' },
                response_status: 200,
                completed_at: new Date().toISOString(),
              })
              .eq('id', existingKey.id);

            return NextResponse.json({ success: true, message: 'Your subscription is already active.' });
          }

          // No active subscription found — safely mark stale lock as failed and allow retry
          await adminSupabase
            .from('subscription_idempotency_keys')
            .update({
              status: 'failed',
              response_body: { error: 'Request abandoned (stale lock recovered)' },
              response_status: 500,
              completed_at: new Date().toISOString(),
            })
            .eq('id', existingKey.id);

          // Fall through to create a new record below
          console.info('[create-order] Stale lock cleared. Proceeding with new checkout.', diagnostics);
          storedId = null; // Reset so we INSERT a new record below
        }

        // ── Failed: allow retry — storedId set to reuse the row ──
        if (existingKey.status === 'failed') {
          storedId = existingKey.id;
          diagnostics.retryingFailedKey = true;
        }
      }

      // ── Step 2: Create or re-lock idempotency record ──
      const requestHash2 = crypto
        .createHash('sha256')
        .update(JSON.stringify({ planId, durationType, couponCode: couponCode || null, autoRenew: !!autoRenew }))
        .digest('hex');

      if (storedId) {
        // Re-lock existing failed record as processing
        const { error: lockErr } = await adminSupabase
          .from('subscription_idempotency_keys')
          .update({
            status: 'processing',
            request_hash: requestHash2,
            request_body: { planId, durationType, couponCode: couponCode || null, autoRenew: !!autoRenew },
            created_at: new Date().toISOString(),
          })
          .eq('id', storedId)
          .neq('status', 'processing'); // Prevent race condition

        if (lockErr) {
          console.error('[create-order] Re-lock failed', { ...diagnostics, lockErr });
          return NextResponse.json(
            { error: 'Concurrent lock conflict. Please wait a moment and try again.', code: 'CHECKOUT_ALREADY_PROCESSING' },
            { status: 409 }
          );
        }
      } else {
        // INSERT fresh idempotency record (using adminSupabase to bypass RLS)
        const { data: insertedKey, error: insErr } = await adminSupabase
          .from('subscription_idempotency_keys')
          .insert({
            idempotency_key: idempotencyKey,
            user_id: user.id,
            endpoint,
            method: 'POST',
            request_hash: requestHash2,
            request_body: { planId, durationType, couponCode: couponCode || null, autoRenew: !!autoRenew },
            status: 'processing',
            expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          })
          .select()
          .maybeSingle();

        if (insErr) {
          const isUniqueViolation = insErr.code === '23505' || insErr.message?.includes('unique') || insErr.message?.includes('duplicate');
          if (isUniqueViolation) {
            console.warn('[create-order] INSERT race on idempotency key (double-click)', { ...diagnostics, insErr: insErr.message });
            return NextResponse.json(
              {
                error: 'Your checkout request is already being processed. Please wait a moment.',
                code: 'CHECKOUT_ALREADY_PROCESSING',
              },
              { status: 409 }
            );
          } else {
            console.error('[create-order] Database error inserting idempotency key (RLS or Constraint)', { ...diagnostics, insErr });
            return NextResponse.json(
              {
                error: 'Server database configuration failure. Please contact support.',
                code: 'DATABASE_ERROR',
                details: insErr.message
              },
              { status: 500 }
            );
          }
        }
        storedId = insertedKey?.id || null;
      }
    }

    const eligibilityStart = Date.now();
    // ── Step 3: Pre-flight — Eligibility Check (server-authoritative) ────────
    // Validate that the user is actually eligible to purchase this plan/duration.
    // This catches downgrade attempts and lifetime locks that client might bypass.
    try {
      const eligibilityModule = await import('@/app/api/subscription/eligibility/route');
      const eligibilityUrl = new URL(req.url);
      eligibilityUrl.pathname = '/api/subscription/eligibility';
      eligibilityUrl.searchParams.set('planId', planId);
      eligibilityUrl.searchParams.set('durationType', durationType);
      const eligRes = await eligibilityModule.GET(new Request(eligibilityUrl.toString(), {
        headers: req.headers
      }));
      const eligData = await eligRes.json();
      timings.eligibility = Date.now() - eligibilityStart;
      if (eligData.eligible === false) {
        const errorMsg = eligData.reason || 'You are not eligible to purchase this plan.';
        const errorCode = eligData.action || 'ELIGIBILITY_CHECK_FAILED';
        if (hasIdempotency && storedId) {
          await adminSupabase.from('subscription_idempotency_keys').update({
            status: 'failed',
            response_body: { success: false, error: errorMsg, code: errorCode },
            response_status: 400,
            completed_at: new Date().toISOString(),
          }).eq('id', storedId);
        }
        return NextResponse.json({ success: false, error: errorMsg, code: errorCode }, { status: 400 });
      }
    } catch (eligErr: any) {
      // Eligibility check is a guard — if it errors, we block checkout for safety
      console.error('[create-order] Eligibility pre-flight failed:', eligErr.message);
      return NextResponse.json({
        success: false,
        error: 'Could not verify plan eligibility. Please try again.',
        code: 'ELIGIBILITY_PREFLIGHT_FAILED',
      }, { status: 500 });
    }

    const billingAddressStart = Date.now();
    // ── Step 3b: Pre-flight — Billing Address ────────────────────────────────
    // If billing address was submitted, persist it before creating the order.
    if (billingAddress && billingAddress.state && billingAddress.pincode) {
      const { state, pincode, street, locality, district_city } = billingAddress;
      if (!/^\d{6}$/.test(pincode)) {
        return NextResponse.json({
          success: false,
          error: 'Invalid pincode in billing address. Must be 6 digits.',
          code: 'INVALID_BILLING_ADDRESS',
        }, { status: 400 });
      }
      // Upsert billing address
      const { data: existingAddr } = await adminSupabase
        .from('billing_addresses')
        .select('id')
        .eq('user_id', user.id)
        .eq('is_default', true)
        .maybeSingle();

      const addrPayload = {
        user_id: user.id,
        street: street?.trim() || null,
        locality: locality?.trim() || null,
        district_city: district_city?.trim() || null,
        state: state.trim(),
        pincode: pincode.trim(),
        is_default: true,
        updated_at: new Date().toISOString(),
      };

      if (existingAddr?.id) {
        await adminSupabase.from('billing_addresses').update(addrPayload).eq('id', existingAddr.id);
      } else {
        await adminSupabase.from('billing_addresses').insert({ ...addrPayload, created_at: new Date().toISOString() });
      }
      timings.billingAddress = Date.now() - billingAddressStart;
    } else {
      timings.billingAddress = 0;
    }

    // ── Step 4: Execute checkout ──
    const ipAddress = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || '127.0.0.1';

    // Safe environment variable diagnostic logging
    const configKeyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '';
    const configKeySecret = process.env.RAZORPAY_KEY_SECRET || '';
    console.info('[create-order] Razorpay environment configuration check:', {
      razorpayKeyConfigured: !!configKeyId,
      razorpayKeyPrefix: configKeyId ? configKeyId.slice(0, 8) + '...' : 'none',
      razorpaySecretConfigured: !!configKeySecret,
      environment: process.env.NODE_ENV || 'development'
    });

    if (!configKeyId || !configKeySecret) {
      const errorMsg = 'Razorpay payment gateway credentials are not configured on the server.';
      const errorCode = 'RAZORPAY_CONFIGURATION_MISSING';
      console.error('[create-order] Razorpay environment validation failed:', errorMsg);
      
      if (hasIdempotency && storedId) {
        await adminSupabase
          .from('subscription_idempotency_keys')
          .update({
            status: 'failed',
            response_body: { success: false, error: errorMsg, code: errorCode },
            response_status: 500,
            completed_at: new Date().toISOString(),
          })
          .eq('id', storedId);
      }

      return NextResponse.json({ success: false, error: errorMsg, code: errorCode }, { status: 500 });
    }

    const checkoutStart = Date.now();
    try {
      const result = await SubscriptionService.createCheckoutOrder({
        userId: user.id,
        planId,
        durationType,
        couponCode,
        autoRenew: !!autoRenew,
        ipAddress,
      });

      diagnostics.executionMs = Date.now() - requestStart;
      diagnostics.success = result.success;

      // Handle Zero-Amount Checkout success path
      if (result.success && result.zeroAmount) {
        const responseBody = {
          success: true,
          zeroAmount: true,
          message: result.message || 'Promo subscription bypass active.',
        };

        if (hasIdempotency && storedId) {
          await adminSupabase
            .from('subscription_idempotency_keys')
            .update({
              status: 'completed',
              response_body: responseBody,
              response_status: 200,
              completed_at: new Date().toISOString(),
            })
            .eq('id', storedId);
        }

        timings.checkout = Date.now() - checkoutStart;
        console.info('[create-order] timing:', timings);
        console.info('[create-order] Zero-amount checkout created successfully', diagnostics);
        return NextResponse.json(responseBody);
      }

      const payload = result.checkoutPayload;
      const orderId = payload?.order_id || payload?.subscription_id; // Standard or recurring
      const keyId = payload?.key_id || configKeyId;
      const amount = payload?.amount;

      // Validate all required checkout properties for paid flows
      if (!result.success || !payload || !orderId || !keyId || amount === undefined) {
        const errorMsg = result.message || 'Required Razorpay checkout parameters are missing from order initialization.';
        const errorCode = result.code || 'RAZORPAY_ORDER_CREATE_FAILED';
        
        let statusCode = 500;
        if (
          errorCode === 'AUTO_RENEWAL_UNAVAILABLE' ||
          errorCode === 'SAME_PLAN_DURATION_ACTIVE' ||
          errorCode === 'PLAN_DOWNGRADE_NOT_ALLOWED'
        ) {
          statusCode = 400;
        }

        diagnostics.success = false;
        diagnostics.error = errorMsg;
        diagnostics.code = errorCode;

        if (hasIdempotency && storedId) {
          await adminSupabase
            .from('subscription_idempotency_keys')
            .update({
              status: 'failed',
              response_body: { success: false, error: errorMsg, code: errorCode },
              response_status: statusCode,
              completed_at: new Date().toISOString(),
            })
            .eq('id', storedId);
        }

        console.error('[create-order] Checkout creation failed', diagnostics);
        return NextResponse.json(
          { success: false, error: errorMsg, code: errorCode },
          { status: statusCode }
        );
      }

      // Successful paid checkout
      const responseBody = {
        success: true,
        zeroAmount: false,
        autoRenew: result.autoRenew || false,
        message: result.message || 'Checkout order created successfully.',
        order_id: payload.order_id || null,
        subscription_id: payload.subscription_id || null,
        key_id: keyId,
        amount: payload.amount,
        currency: 'INR',
        plan_name: payload.plan_name,
        purchase_type: payload.purchase_type,
        payment_record_id: payload.payment_record_id,
      };

      if (hasIdempotency && storedId) {
        await adminSupabase
          .from('subscription_idempotency_keys')
          .update({
            status: 'completed',
            response_body: responseBody,
            response_status: 200,
            completed_at: new Date().toISOString(),
          })
          .eq('id', storedId);
      }

      timings.checkout = Date.now() - checkoutStart;
      console.info('[create-order] timing:', timings);
      console.info('[create-order] Checkout created successfully', diagnostics);
      return NextResponse.json(responseBody);

    } catch (checkoutErr: any) {
      diagnostics.executionMs = Date.now() - requestStart;
      diagnostics.error = checkoutErr.message;
      console.error('[create-order] Checkout failed with exception', diagnostics);

      const statusCode = 500;
      if (hasIdempotency && storedId) {
        await adminSupabase
          .from('subscription_idempotency_keys')
          .update({
            status: 'failed',
            response_body: { error: checkoutErr.message },
            response_status: statusCode,
            completed_at: new Date().toISOString(),
          })
          .eq('id', storedId);
      }

      return NextResponse.json({ error: checkoutErr.message }, { status: statusCode });
    }

  } catch (err: any) {
    console.error('[create-order] Unexpected error in outer handler', { requestId, error: err.message });
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
