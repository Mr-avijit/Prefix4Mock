// app/api/subscription/verify-payment/route.ts
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { SubscriptionService } from '@/lib/services/subscription.service';

export async function POST(req: Request) {
  const requestId = crypto.randomUUID ? crypto.randomUUID() : 'verify_req_' + Date.now();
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
  // Use the admin client to bypass RLS for rate limit logging
  const adminSupabase = createAdminClient();
  const endpoint = '/api/subscription/verify-payment';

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
    console.error('[verify-payment] Rate limit check error:', limitErr.message);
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

  let reqBody: any = null;
  try {
    reqBody = await req.json().catch(() => null);
    if (!reqBody) {
      return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 });
    }
    const { orderId, paymentId, signature, razorpaySubscriptionId } = reqBody;

    if (!paymentId || !signature) {
      return NextResponse.json({ error: 'Missing payment ID or checkout signature verification fields.' }, { status: 400 });
    }

    const ipAddress = req.headers.get('x-forwarded-for') || '127.0.0.1';

    const verificationStart = Date.now();
    await SubscriptionService.verifyPayment({
      userId: user.id,
      orderId,
      paymentId,
      signature,
      razorpaySubscriptionId,
      ipAddress
    });
    timings.verification = Date.now() - verificationStart;

    timings.total = Date.now() - requestStart;
    console.info('[verify-payment] timing:', timings);

    return NextResponse.json({ success: true, message: 'Subscription payment verified successfully.' });
  } catch (err: any) {
    const durationMs = Date.now() - requestStart;
    // Log safe structured error on the server side
    console.error('[verify-payment] Failed', {
      requestId,
      userId: user.id,
      orderId: reqBody?.orderId || null,
      paymentId: reqBody?.paymentId || null,
      subscriptionId: reqBody?.razorpaySubscriptionId || null,
      operation: 'verify_payment',
      errorCode: err.code || 'VERIFICATION_FAILED',
      message: err.message,
      durationMs
    });

    // Client-safe user-friendly error response (No raw DB/code traces)
    return NextResponse.json(
      { 
        error: "We couldn't confirm your payment yet. Your payment status is being checked. Please do not make another payment immediately.", 
        code: 'VERIFICATION_FAILED_SAFE' 
      }, 
      { status: 500 }
    );
  }
}
