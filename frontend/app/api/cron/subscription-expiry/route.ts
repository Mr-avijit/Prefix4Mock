// app/api/cron/subscription-expiry/route.ts
//
// PURPOSE: Manual / admin trigger for subscription expiry processing.
// PRODUCTION CRON: Handled by Supabase pg_cron (see migration 0021).
//                  This endpoint is NOT the primary scheduler.
//
// USE CASES:
//   1. Local development: call manually to test expiry logic
//   2. Admin override: force an immediate expiry run
//   3. Backup trigger: in case pg_cron misses a run
//
// SECURITY: Authorization: Bearer <CRON_SECRET>
// FAIL-CLOSED: Returns 503 if CRON_SECRET env var is not set.

import { NextResponse } from 'next/server';
import { SubscriptionService } from '@/lib/services/subscription.service';
import { createAdminClient } from '@/lib/supabase/server';

export async function GET(req: Request) {
  // ── Fail-Closed Secret Validation ──
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    // CRON_SECRET not configured — refuse to run.
    // For local development, add CRON_SECRET=any_local_value to .env.local
    console.error('[CRON] CRON_SECRET environment variable is not set. Add it to .env.local for local use.');
    return NextResponse.json(
      {
        error: 'Cron service is not configured. Add CRON_SECRET to your .env.local file.',
        hint: 'For local development, add: CRON_SECRET=local_dev_token to .env.local'
      },
      { status: 503 }
    );
  }

  // ── Authorization Header Validation ──
  const authHeader = req.headers.get('authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

  if (bearerToken !== cronSecret) {
    console.error('[CRON] Unauthorized trigger. Use: Authorization: Bearer <CRON_SECRET>');
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const startedAt = new Date().toISOString();
  console.log(`[CRON] Manual subscription expiry trigger at ${startedAt}`);

  try {
    const result = await runIdempotentCron();
    console.log(`[CRON] Done. expired=${result.expiredCount} reminders=${result.reminderCount} cancelledPeriodEnd=${result.cancelledPeriodEndCount}`);
    return NextResponse.json({
      success: true,
      startedAt,
      note: 'Production cron is handled by Supabase pg_cron (migration 0021). This endpoint is for manual/admin use.',
      ...result
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[CRON] Failed:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Idempotent cron execution.
 * Mirrors the logic in process_subscription_expiry() SQL function (migration 0021).
 * Running twice is safe — optimistic lock prevents duplicate transitions.
 */
async function runIdempotentCron(): Promise<{
  expiredCount: number;
  reminderCount: number;
  cancelledPeriodEndCount: number;
}> {
  const supabase = createAdminClient();
  const now = new Date();
  const isoNow = now.toISOString();

  // 1. Expire: active / grace_period / renewal_pending past ends_at
  const { data: expiredSubs, error: expErr } = await supabase
    .from('user_subscriptions')
    .select('id, user_id, auto_renew, status')
    .in('status', ['active', 'grace_period', 'renewal_pending'])
    .lt('ends_at', isoNow)
    .not('ends_at', 'is', null); // Never expire lifetime subscriptions

  if (expErr) throw expErr;

  let expiredCount = 0;
  for (const sub of expiredSubs || []) {
    const { data: current } = await supabase
      .from('user_subscriptions')
      .select('status')
      .eq('id', sub.id)
      .single();

    if (!current || current.status === 'expired') continue;

    const { error: updErr } = await supabase
      .from('user_subscriptions')
      .update({ status: 'expired', updated_at: isoNow })
      .eq('id', sub.id)
      .eq('status', current.status); // Optimistic lock

    if (!updErr) {
      expiredCount++;
      await supabase.from('subscription_audit_logs').insert({
        user_id: sub.user_id,
        subscription_id: sub.id,
        action: 'cron_expire',
        details: `Subscription expired by manual cron trigger at ${isoNow}. Previous status: ${sub.status}. Auto-renew was: ${sub.auto_renew}.`
      });
    }
  }

  // 2. Cancel: cancel_at_period_end past ends_at
  const { data: cancelAtEndSubs, error: cancelErr } = await supabase
    .from('user_subscriptions')
    .select('id, user_id, status')
    .eq('status', 'cancel_at_period_end')
    .lt('ends_at', isoNow)
    .not('ends_at', 'is', null);

  if (cancelErr) throw cancelErr;

  let cancelledPeriodEndCount = 0;
  for (const sub of cancelAtEndSubs || []) {
    const { data: current } = await supabase
      .from('user_subscriptions')
      .select('status')
      .eq('id', sub.id)
      .single();

    if (!current || current.status === 'cancelled' || current.status === 'expired') continue;

    const { error: updErr } = await supabase
      .from('user_subscriptions')
      .update({ status: 'cancelled', cancelled_at: isoNow, updated_at: isoNow })
      .eq('id', sub.id)
      .eq('status', 'cancel_at_period_end');

    if (!updErr) {
      cancelledPeriodEndCount++;
      await supabase.from('subscription_audit_logs').insert({
        user_id: sub.user_id,
        subscription_id: sub.id,
        action: 'cron_cancel_at_period_end',
        details: `Subscription cancelled by manual cron trigger at ${isoNow} (cancel_at_period_end period concluded).`
      });
    }
  }

  // 3. Expiry Reminders & Upcoming Bills (0-7 days window)
  const eightDaysLater = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
  const { data: activeSubs, error: activeErr } = await supabase
    .from('user_subscriptions')
    .select('*, subscription_plans(name), razorpay_subscriptions(*)')
    .in('status', ['active', 'grace_period', 'renewal_pending', 'cancel_at_period_end'])
    .gte('ends_at', isoNow)
    .lte('ends_at', eightDaysLater.toISOString());

  if (activeErr) throw activeErr;

  let reminderCount = 0;
  for (const sub of activeSubs || []) {
    const endsAt = new Date(sub.ends_at);
    const remainingMs = endsAt.getTime() - now.getTime();
    const daysRemaining = Math.max(0, Math.ceil(remainingMs / (1000 * 60 * 60 * 24)));
    const expiryDateStr = endsAt.toISOString().split('T')[0];

    // Expiry Reminders (0-7 days remaining)
    if (daysRemaining <= 7) {
      const eventType = `expiry-reminder:${sub.id}:${expiryDateStr}:${daysRemaining}`;
      
      // Enforce database-level uniqueness check by looking at notifications table
      const { data: existingNotification } = await supabase
        .from('notifications')
        .select('id')
        .eq('type', eventType)
        .maybeSingle();

      if (!existingNotification) {
        // Fetch user profile and details for professional email
        const { data: userData } = await supabase
          .from('users')
          .select('email')
          .eq('id', sub.user_id)
          .maybeSingle();

        const { data: profileData } = await supabase
          .from('user_profiles')
          .select('first_name, last_name')
          .eq('user_id', sub.user_id)
          .maybeSingle();

        const userEmail = userData?.email || '';
        const userName = profileData ? `${profileData.first_name || ''} ${profileData.last_name || ''}`.trim() : 'Valued Student';
        
        // Fetch system settings for support details
        const { data: settingsRows } = await supabase
          .from('system_settings')
          .select('key, value');
        const settings: Record<string, any> = { support_email: 'support@prefix4mock.com' };
        if (settingsRows) {
          settingsRows.forEach(item => { settings[item.key] = item.value; });
        }

        const { EmailService } = require('@/lib/services/email.service');
        const sent = await EmailService.sendSubscriptionExpiryReminderEmail(sub.user_id, userEmail, userName, sub.id, {
          planName: sub.subscription_plans?.name || 'Subscription Plan',
          remainingDays: daysRemaining,
          expiryDate: expiryDateStr,
          status: sub.status,
          supportEmail: settings.support_email || 'support@prefix4mock.com'
        });

        if (sent) {
          reminderCount++;
          await supabase.from('subscription_audit_logs').insert({
            user_id: sub.user_id,
            subscription_id: sub.id,
            action: 'reminder_dispatched',
            details: `Renewal reminder dispatched for plan "${sub.subscription_plans?.name || 'Subscription Package'}" via SMTP. Expiry in ${daysRemaining} days.`
          });
        }
      }
    }

    // Upcoming Bill (exactly 4 days remaining and auto_renew enabled)
    if (daysRemaining === 4 && sub.auto_renew) {
      const idempotencyKey = `upcoming-bill:${sub.id}:${expiryDateStr}`;
      
      // Fetch plan duration to calculate pricing details
      const { data: duration } = await supabase
        .from('subscription_plan_durations')
        .select('*')
        .eq('plan_id', sub.plan_id)
        .eq('duration_type', sub.duration_type)
        .maybeSingle();

      const price = duration ? Number(duration.discount_price || duration.original_price || 0) : 0;
      const gstPercent = 18;
      const baseAmount = price / (1 + (gstPercent / 100));
      const gstAmount = price - baseAmount;

      const rzpMapping = sub.razorpay_subscriptions?.[0];
      const expectedPaymentMethod = rzpMapping?.last_renewal_payment_id ? 'Card (On File)' : 'UPI/Auto Mandate';

      // Insert/upsert into upcoming_bills (idempotent, conflict handled)
      await supabase
        .from('upcoming_bills')
        .upsert({
          user_id: sub.user_id,
          subscription_id: sub.id,
          plan_id: sub.plan_id,
          duration_type: sub.duration_type,
          expected_amount: price,
          gst: Number(gstAmount.toFixed(2)),
          discount: 0.00,
          expected_payment_method: expectedPaymentMethod,
          auto_renew: true,
          expected_billing_date: sub.ends_at,
          status: 'upcoming',
          idempotency_key: idempotencyKey,
          updated_at: new Date().toISOString()
        }, { onConflict: 'idempotency_key' });

      // Create a notification for the upcoming bill
      const billNotifType = `upcoming-bill:${sub.id}:${expiryDateStr}`;
      const { data: existingBillNotif } = await supabase
        .from('notifications')
        .select('id')
        .eq('type', billNotifType)
        .maybeSingle();

      if (!existingBillNotif) {
        const title = `Upcoming Renewal Bill Scheduled`;
        const message = `Your subscription renewal for plan "${sub.subscription_plans?.name || 'Subscription Package'}" of INR ${price} is scheduled on ${expiryDateStr}.`;
        
        await supabase.from('notifications').insert({
          user_id: sub.user_id,
          type: billNotifType,
          title,
          message,
          priority: 'normal',
          data: { expected_amount: price, expected_billing_date: sub.ends_at }
        });
      }
    }
  }

  return { expiredCount, reminderCount, cancelledPeriodEndCount };
}
