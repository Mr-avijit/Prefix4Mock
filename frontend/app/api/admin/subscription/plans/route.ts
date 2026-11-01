// app/api/admin/subscription/plans/route.ts
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { CouponService } from '@/lib/services/coupon.service';
import { SubscriptionService } from '@/lib/services/subscription.service';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !(await CouponService.isAdmin(user.id))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const db = createAdminClient();
  try {
    // Fetch system settings for GST
    const settings = await SubscriptionService.getSettings();
    const systemGst = Number(settings.gst || 18);

    const { data: plans, error: plansErr } = await db
      .from('subscription_plans')
      .select('*')
      .order('display_order', { ascending: true });

    if (plansErr) throw plansErr;

    const { data: durations, error: durErr } = await db
      .from('subscription_plan_durations')
      .select('*');

    if (durErr) throw durErr;

    const enrichedDurations = (durations || []).map(d => {
      let razorpay_plan_status: 'configured' | 'missing' | 'invalid_format' = 'missing';
      if (d.razorpay_plan_id && d.razorpay_plan_id.trim() !== '') {
        razorpay_plan_status = d.razorpay_plan_id.startsWith('plan_') ? 'configured' : 'invalid_format';
      }
      // Compute GST breakdown for UI display
      const discPrice = Number(d.discount_price || 0);
      const baseAmount = discPrice / (1 + systemGst / 100);
      const gstAmount = discPrice - baseAmount;

      return {
        ...d,
        razorpay_plan_status,
        // Computed display fields
        gst_percentage: systemGst,
        gst_amount: Number(gstAmount.toFixed(2)),
        base_amount: Number(baseAmount.toFixed(2)),
      };
    });

    const plansWithDurations = (plans || []).map(p => ({
      ...p,
      status: p.status === 'active' ? 'active' : 'draft',
      durations: enrichedDurations.filter(d => d.plan_id === p.id),
      // Expose system GST so admin UI does not hardcode it
      system_gst: systemGst,
    }));

    return NextResponse.json(plansWithDurations);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !(await CouponService.isAdmin(user.id))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const db = createAdminClient();
  try {
    const body = await req.json();
    const {
      id,
      name,
      code,
      description,
      badge,
      price,
      currency,
      duration_days,
      status,
      visibility,
      accent_color,
      is_popular,
      is_recommended,
      visibility_type,
      permissions,
      allowed_coupons,
      is_archived,
      display_order,
      tier_rank,
      durations,
    } = body;

    if (!code) {
      return NextResponse.json({ error: 'Plan code is required.' }, { status: 400 });
    }

    // ── Validate Duration Razorpay Configuration ──────────────────────────
    // ROOT FIX FOR 422: Only validate Razorpay plan ID if auto_renew_supported
    // is EXPLICITLY set to true by the admin AND the plan ID is provided.
    // Do NOT default auto_renew_supported to true — it causes 422 on every save
    // without a Razorpay plan ID.
    if (Array.isArray(durations)) {
      for (const d of durations) {
        if (d.auto_renew_supported === true) {
          if (!d.razorpay_plan_id || d.razorpay_plan_id.trim() === '') {
            return NextResponse.json({
              error: `Duration '${d.duration_type}' has auto-renewal enabled but is missing a Razorpay Plan ID. Create a plan in the Razorpay Dashboard and enter the plan_XXXX ID before saving.`,
              code: 'RAZORPAY_PLAN_ID_REQUIRED',
              duration_type: d.duration_type,
            }, { status: 422 });
          }
          if (!d.razorpay_plan_id.startsWith('plan_')) {
            return NextResponse.json({
              error: `Duration '${d.duration_type}' has an invalid Razorpay Plan ID format. Plan IDs must start with 'plan_' (e.g., plan_XXXXX).`,
              code: 'RAZORPAY_PLAN_ID_INVALID_FORMAT',
              duration_type: d.duration_type,
            }, { status: 422 });
          }
        }
      }
    }

    const planPayload = {
      name,
      code,
      description: description || null,
      badge: badge || null,
      price: Number(price),
      currency: currency || 'INR',
      duration_days: Number(duration_days) || 30,
      status: (status === 'active') ? 'active' : 'inactive',
      visibility: visibility || 'both',
      accent_color: accent_color || '#8b5cf6',
      is_popular: !!is_popular,
      is_recommended: !!is_recommended,
      visibility_type: visibility_type || 'both',
      permissions: permissions || [],
      allowed_coupons: allowed_coupons || [],
      is_archived: !!is_archived,
      display_order: Number(display_order) || 0,
      tier_rank: Number(tier_rank) || 0,
      updated_at: new Date().toISOString(),
    };

    let planId = id;
    if (planId) {
      const { error: updErr } = await db
        .from('subscription_plans')
        .update(planPayload)
        .eq('id', planId);
      if (updErr) throw updErr;
    } else {
      const { data: insPlan, error: insErr } = await db
        .from('subscription_plans')
        .insert({ ...planPayload, created_at: new Date().toISOString() })
        .select('id')
        .single();
      if (insErr) throw insErr;
      planId = insPlan.id;
    }

    if (Array.isArray(durations)) {
      // Delete existing durations for this plan
      await db
        .from('subscription_plan_durations')
        .delete()
        .eq('plan_id', planId);

      for (const d of durations) {
        // auto_renew_supported is ONLY true if explicitly set by admin
        const autoRenewSupported = d.auto_renew_supported === true;
        const autoRenewDefault = autoRenewSupported && d.auto_renew_default === true;

        const { error: durInsErr } = await db
          .from('subscription_plan_durations')
          .insert({
            plan_id: planId,
            duration_type: d.duration_type,
            original_price: Number(d.original_price),
            discount_price: Number(d.discount_price),
            discount_percent: Number(d.discount_percent) || 0,
            offer_label: d.offer_label || null,
            is_best_value: !!d.is_best_value,
            is_popular: !!d.is_popular,
            auto_renew_supported: autoRenewSupported,  // NOT hardcoded true
            auto_renew_default: autoRenewDefault,
            razorpay_plan_id: autoRenewSupported && d.razorpay_plan_id ? d.razorpay_plan_id : null,
            recurring_period: Number(d.recurring_period) || 1,
            recurring_interval: d.recurring_interval || 'month',
          });

        if (durInsErr) throw durInsErr;
      }
    }

    return NextResponse.json({ success: true, planId });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
