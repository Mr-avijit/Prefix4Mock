// app/api/admin/subscription/subscribers/reactivate/route.ts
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
    const { subscriptionId, reason = 'Admin reactivation' } = body;

    if (!subscriptionId) {
      return NextResponse.json({
        success: false,
        code: 'MISSING_SUBSCRIPTION_ID',
        error: 'subscriptionId is required.',
      }, { status: 400 });
    }

    const { data: sub, error: fetchErr } = await db
      .from('user_subscriptions')
      .select('id, status, user_id, ends_at, plan_id')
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
    const { data: targetUser } = await db
      .from('users')
      .select('id')
      .eq('id', sub.user_id)
      .single();

    if (!targetUser) {
      return NextResponse.json({
        success: false,
        code: 'TARGET_USER_NOT_FOUND',
        error: 'Target user not found.',
      }, { status: 404 });
    }

    // Only suspended or cancel_at_period_end can be reactivated
    const reactivatableStatuses = ['suspended', 'cancel_at_period_end'];
    if (sub.status === 'active') {
      return NextResponse.json({
        success: false,
        code: 'ALREADY_ACTIVE',
        error: 'Subscription is already active.',
      }, { status: 400 });
    }
    if (!reactivatableStatuses.includes(sub.status)) {
      return NextResponse.json({
        success: false,
        code: 'INVALID_STATUS_TRANSITION',
        error: `Cannot reactivate subscription with status '${sub.status}'. Only suspended or cancel_at_period_end subscriptions can be reactivated.`,
      }, { status: 400 });
    }

    // Check subscription has not expired
    if (sub.ends_at && new Date(sub.ends_at) < new Date()) {
      if (sub.status !== 'expired') {
        const nowStr = new Date().toISOString();
        await db
          .from('user_subscriptions')
          .update({
            status: 'expired',
            updated_at: nowStr,
          })
          .eq('id', subscriptionId);

        await db.from('subscription_audit_logs').insert({
          user_id: sub.user_id,
          admin_user_id: user.id,
          subscription_id: subscriptionId,
          action: 'admin_expire',
          previous_state: { status: sub.status, ends_at: sub.ends_at },
          new_state: { status: 'expired' },
          details: `Subscription moved to EXPIRED by system during admin reactivation attempt since original validity period has elapsed.`,
        });
      }

      return NextResponse.json({
        success: false,
        code: 'SUBSCRIPTION_EXPIRED',
        error: 'Cannot reactivate an expired subscription. Validity has ended. Moved subscription to EXPIRED status.',
      }, { status: 400 });
    }

    const now = new Date().toISOString();
    const previousState = { status: sub.status, ends_at: sub.ends_at };

    const { error: updateErr } = await db
      .from('user_subscriptions')
      .update({
        status: 'active',
        cancel_at_period_end: false,
        suspended_at: null,
        updated_at: now,
      })
      .eq('id', subscriptionId)
      .eq('status', sub.status);

    if (updateErr) {
      throw new Error('SUBSCRIPTION_REACTIVATE_FAILED: ' + updateErr.message);
    }

    await db.from('subscription_audit_logs').insert({
      user_id: sub.user_id,
      admin_user_id: user.id,
      subscription_id: subscriptionId,
      action: 'admin_reactivate',
      previous_state: previousState,
      new_state: { status: 'active', reactivated_at: now },
      details: `Subscription reactivated by Admin (${user.id}). Reason: ${reason}`,
    });

    return NextResponse.json({
      success: true,
      newStatus: 'active',
      message: 'Subscription reactivated. User access is restored.',
    });
  } catch (err: any) {
    console.error('[admin/reactivate] Error:', err.message);
    return NextResponse.json({
      success: false,
      code: 'SUBSCRIPTION_REACTIVATE_FAILED',
      error: err.message,
    }, { status: 500 });
  }
}
