// app/api/admin/subscription/subscribers/extend/route.ts
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { CouponService } from '@/lib/services/coupon.service';

const EXTENSION_DAYS_MAP: Record<string, number> = {
  '1m': 30,
  '3m': 90,
  '6m': 183,
  '12m': 365,
};

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !(await CouponService.isAdmin(user.id))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const db = createAdminClient();
  try {
    const body = await req.json();
    // Support: extensionType ('1m','3m','6m','12m') OR legacy days (number)
    const { subscriptionId, extensionType, days: legacyDays, reason = 'Admin extension' } = body;

    if (!subscriptionId) {
      return NextResponse.json({
        success: false,
        code: 'MISSING_SUBSCRIPTION_ID',
        error: 'subscriptionId is required.',
      }, { status: 400 });
    }

    // Resolve days to add
    let daysToAdd: number;
    if (extensionType && EXTENSION_DAYS_MAP[extensionType]) {
      daysToAdd = EXTENSION_DAYS_MAP[extensionType];
    } else if (typeof legacyDays === 'number' && legacyDays > 0) {
      daysToAdd = legacyDays;
    } else {
      return NextResponse.json({
        success: false,
        code: 'INVALID_EXTENSION',
        error: 'Provide extensionType (1m/3m/6m/12m) or a positive days value.',
      }, { status: 400 });
    }

    const { data: sub, error: fetchErr } = await db
      .from('user_subscriptions')
      .select('id, status, ends_at, user_id, plan_id')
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

    // Lifetime subscriptions cannot be extended
    if (!sub.ends_at) {
      return NextResponse.json({
        success: true,
        message: 'Lifetime subscription — no extension needed.',
      });
    }

    const now = new Date();
    const currentExpiry = new Date(sub.ends_at);
    const previousState = { status: sub.status, ends_at: sub.ends_at };

    // Extension base: max(current ends_at, now)
    // If subscription is still active: extend from current expiry
    // If subscription is already expired: extend from now
    const extensionBase = currentExpiry > now ? currentExpiry : now;
    extensionBase.setDate(extensionBase.getDate() + daysToAdd);
    const newEndsAt = extensionBase.toISOString();

    const { error: updateErr } = await db
      .from('user_subscriptions')
      .update({
        ends_at: newEndsAt,
        status: 'active', // reactivate if expired
        updated_at: now.toISOString(),
      })
      .eq('id', subscriptionId);

    if (updateErr) throw updateErr;

    await db.from('subscription_audit_logs').insert({
      user_id: sub.user_id,
      admin_user_id: user.id,
      subscription_id: subscriptionId,
      action: 'admin_extend',
      previous_state: previousState,
      new_state: { status: 'active', ends_at: newEndsAt },
      details: `Validity extended by ${daysToAdd} days (${extensionType || 'custom'}) by Admin (${user.id}). Base: ${currentExpiry > now ? 'from current expiry' : 'from now (was expired)'}. New expiry: ${newEndsAt}. Reason: ${reason}`,
    });

    return NextResponse.json({
      success: true,
      daysAdded: daysToAdd,
      previousExpiry: sub.ends_at,
      newEndsAt,
    });
  } catch (err: any) {
    console.error('[admin/extend] Error:', err.message);
    return NextResponse.json({
      success: false,
      code: 'SUBSCRIPTION_EXTEND_FAILED',
      error: err.message,
    }, { status: 500 });
  }
}
