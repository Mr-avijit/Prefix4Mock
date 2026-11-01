// app/api/admin/subscription/subscribers/cancel/route.ts
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { CouponService } from '@/lib/services/coupon.service';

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
      subscriptionId,
      reason = 'Admin action',
      cancelType = 'immediate', // 'immediate' | 'period_end'
    } = body;

    if (!subscriptionId) {
      return NextResponse.json({
        success: false,
        code: 'MISSING_SUBSCRIPTION_ID',
        error: 'subscriptionId is required.',
      }, { status: 400 });
    }

    // Fetch and verify subscription exists
    const { data: sub, error: fetchErr } = await db
      .from('user_subscriptions')
      .select('id, status, user_id, ends_at, plan_id, duration_type, price')
      .eq('id', subscriptionId)
      .single();

    if (fetchErr || !sub) {
      return NextResponse.json({
        success: false,
        code: 'SUBSCRIPTION_NOT_FOUND',
        error: 'Subscription not found.',
      }, { status: 404 });
    }

    // Verify target user exists
    const { data: targetUser, error: userErr } = await db
      .from('users')
      .select('id')
      .eq('id', sub.user_id)
      .single();

    if (userErr || !targetUser) {
      return NextResponse.json({
        success: false,
        code: 'TARGET_USER_NOT_FOUND',
        error: 'Target user not found.',
      }, { status: 404 });
    }

    // Valid status transitions
    const cancellableStatuses = ['active', 'grace_period', 'renewal_pending', 'suspended'];
    if (sub.status === 'cancelled') {
      return NextResponse.json({
        success: false,
        code: 'ALREADY_CANCELLED',
        error: 'Subscription is already cancelled.',
      }, { status: 400 });
    }
    if (!cancellableStatuses.includes(sub.status)) {
      return NextResponse.json({
        success: false,
        code: 'INVALID_STATUS_TRANSITION',
        error: `Cannot cancel subscription with status '${sub.status}'.`,
      }, { status: 400 });
    }

    const now = new Date().toISOString();
    const previousState = {
      status: sub.status,
      ends_at: sub.ends_at,
      cancelled_at: null,
    };

    let updatePayload: Record<string, any>;
    let newStatus: string;

    if (cancelType === 'period_end') {
      // Cancel at period end — user retains access until ends_at
      newStatus = 'cancel_at_period_end';
      updatePayload = {
        status: 'cancel_at_period_end',
        auto_renew: false,
        cancelled_reason: reason,
        updated_at: now,
      };
      
      // Update linked razorpay_subscriptions if it exists
      await db
        .from('razorpay_subscriptions')
        .update({
          cancel_at_period_end: true,
          auto_renew_enabled: false,
          auto_renew_status: 'cancelled',
          updated_at: now,
        })
        .eq('subscription_id', subscriptionId);
    } else {
      // Immediate cancellation
      newStatus = 'cancelled';
      updatePayload = {
        status: 'cancelled',
        cancelled_at: now,
        auto_renew: false,
        cancelled_reason: reason,
        updated_at: now,
      };

      // Update linked razorpay_subscriptions if it exists
      await db
        .from('razorpay_subscriptions')
        .update({
          auto_renew_enabled: false,
          auto_renew_status: 'cancelled',
          updated_at: now,
        })
        .eq('subscription_id', subscriptionId);
    }

    // Optimistic lock — only update if status hasn't already changed
    const { error: updateErr } = await db
      .from('user_subscriptions')
      .update(updatePayload)
      .eq('id', subscriptionId)
      .eq('status', sub.status); // ensures we only update the exact state we read

    if (updateErr) {
      throw new Error('SUBSCRIPTION_CANCEL_FAILED: ' + updateErr.message);
    }

    // Audit log
    await db.from('subscription_audit_logs').insert({
      user_id: sub.user_id,
      admin_user_id: user.id,
      subscription_id: subscriptionId,
      action: 'admin_cancel',
      previous_state: previousState,
      new_state: { status: newStatus, cancelled_at: now, reason },
      details: `Subscription ${cancelType === 'period_end' ? 'scheduled for cancellation at period end' : 'immediately cancelled'} by Admin (${user.id}). Reason: ${reason}`,
    });

    return NextResponse.json({
      success: true,
      cancelType,
      newStatus,
      message: cancelType === 'period_end'
        ? 'Subscription will be cancelled at the end of the billing period.'
        : 'Subscription cancelled immediately.',
    });
  } catch (err: any) {
    console.error('[admin/cancel] Error:', err.message);
    return NextResponse.json({
      success: false,
      code: 'SUBSCRIPTION_CANCEL_FAILED',
      error: err.message,
    }, { status: 500 });
  }
}
