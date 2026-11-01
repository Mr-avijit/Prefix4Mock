// app/api/subscription/auto-renew/route.ts
// Toggle auto-renew flag on user_subscriptions.
// For non-Razorpay subscriptions: updates the DB flag directly.
// For Razorpay subscriptions: only cancellation is allowed via this endpoint
//   (re-enabling requires creating a new Razorpay subscription).
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';

export async function PUT(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = createAdminClient();
  try {
    const body = await req.json();
    const { subscriptionId, autoRenew } = body;

    if (!subscriptionId || typeof autoRenew !== 'boolean') {
      return NextResponse.json({
        error: 'subscriptionId and autoRenew (boolean) are required.',
      }, { status: 400 });
    }

    // Fetch subscription — ownership and status verification
    const { data: sub, error: fetchErr } = await db
      .from('user_subscriptions')
      .select('id, user_id, status, auto_renew')
      .eq('id', subscriptionId)
      .single();

    if (fetchErr || !sub) {
      return NextResponse.json({ error: 'Subscription not found.' }, { status: 404 });
    }

    // IDOR: ownership check — user can only modify their own subscription
    if (sub.user_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    // Only active subscriptions can have auto-renew toggled
    if (sub.status !== 'active') {
      return NextResponse.json({
        error: `Cannot toggle auto-renew on a '${sub.status}' subscription.`,
      }, { status: 400 });
    }

    // Check for associated Razorpay subscription
    const { data: rzpSub } = await db
      .from('razorpay_subscriptions')
      .select('id, auto_renew_enabled, auto_renew_status')
      .eq('subscription_id', subscriptionId)
      .maybeSingle();

    // For Razorpay subscriptions: cannot re-enable auto-renew via this endpoint
    // (would require creating a new Razorpay subscription)
    if (rzpSub && autoRenew === true) {
      return NextResponse.json({
        error: 'Re-enabling auto-renew for a Razorpay subscription requires a new payment setup. Please contact support or create a new subscription.',
        code: 'RAZORPAY_REACTIVATION_REQUIRED',
      }, { status: 400 });
    }

    // Update auto_renew flag on user_subscriptions
    const now = new Date().toISOString();
    const { error: updateErr } = await db
      .from('user_subscriptions')
      .update({ auto_renew: autoRenew, updated_at: now })
      .eq('id', subscriptionId)
      .eq('user_id', user.id); // IDOR double-check

    if (updateErr) throw updateErr;

    // If disabling auto-renew on a Razorpay subscription, update tracking table too
    if (rzpSub && !autoRenew) {
      await db
        .from('razorpay_subscriptions')
        .update({ auto_renew_enabled: false, updated_at: now })
        .eq('id', rzpSub.id);
    }

    return NextResponse.json({
      success: true,
      autoRenew,
      message: autoRenew
        ? 'Auto-renewal enabled.'
        : 'Auto-renewal disabled. You retain access until your current term expires.',
    });
  } catch (err: any) {
    console.error('[auto-renew] Error:', err.message);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
