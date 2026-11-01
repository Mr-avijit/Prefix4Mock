// app/api/admin/subscription/subscribers/suspend/route.ts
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
    const { subscriptionId, reason = 'Admin suspension' } = body;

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

    // Only active or grace_period subscriptions can be suspended
    const suspendableStatuses = ['active', 'grace_period', 'renewal_pending'];
    if (sub.status === 'suspended') {
      return NextResponse.json({
        success: false,
        code: 'ALREADY_SUSPENDED',
        error: 'Subscription is already suspended.',
      }, { status: 400 });
    }
    if (!suspendableStatuses.includes(sub.status)) {
      return NextResponse.json({
        success: false,
        code: 'INVALID_STATUS_TRANSITION',
        error: `Cannot suspend subscription with status '${sub.status}'. Only active subscriptions can be suspended.`,
      }, { status: 400 });
    }

    const now = new Date().toISOString();
    const previousState = { status: sub.status, ends_at: sub.ends_at };

    // Optimistic lock
    const { error: updateErr } = await db
      .from('user_subscriptions')
      .update({
        status: 'suspended',
        suspended_at: now,
        updated_at: now,
      })
      .eq('id', subscriptionId)
      .eq('status', sub.status);

    if (updateErr) {
      throw new Error('SUBSCRIPTION_SUSPEND_FAILED: ' + updateErr.message);
    }

    await db.from('subscription_audit_logs').insert({
      user_id: sub.user_id,
      admin_user_id: user.id,
      subscription_id: subscriptionId,
      action: 'admin_suspend',
      previous_state: previousState,
      new_state: { status: 'suspended', suspended_at: now },
      details: `Subscription suspended by Admin (${user.id}). Reason: ${reason}`,
    });

    return NextResponse.json({
      success: true,
      newStatus: 'suspended',
      message: 'Subscription suspended. User access is revoked immediately.',
    });
  } catch (err: any) {
    console.error('[admin/suspend] Error:', err.message);
    return NextResponse.json({
      success: false,
      code: 'SUBSCRIPTION_SUSPEND_FAILED',
      error: err.message,
    }, { status: 500 });
  }
}
