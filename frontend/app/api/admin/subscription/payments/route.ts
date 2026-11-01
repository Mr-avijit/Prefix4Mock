// app/api/admin/subscription/payments/route.ts
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { CouponService } from '@/lib/services/coupon.service';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !(await CouponService.isAdmin(user.id))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const db = createAdminClient();
  try {
    const { data: payments, error: payErr } = await db
      .from('payments')
      .select('*, user_subscriptions(plan_id, duration_type, subscription_plans(name))')
      .order('created_at', { ascending: false });

    if (payErr) throw payErr;

    const userIds = Array.from(new Set((payments || []).map(p => p.user_id)));
    let userProfiles: Record<string, any> = {};

    if (userIds.length > 0) {
      const { data: profiles } = await db
        .from('users')
        .select('id, full_name, email')
        .in('id', userIds);

      (profiles || []).forEach(p => {
        userProfiles[p.id] = {
          full_name: p.full_name,
          email: p.email
        };
      });
    }

    const formattedPayments = (payments || []).map(p => {
      const u = userProfiles[p.user_id] || { full_name: 'Unknown User', email: 'unknown@user.com' };
      const sub = p.user_subscriptions || {};
      const planName = (sub as any)?.subscription_plans?.name || 'Manual Adjustment';
      const durationType = (sub as any)?.duration_type || 'N/A';

      return {
        id: p.id,
        transaction_id: p.gateway_payment_id || `trx_${p.id.slice(0, 8).toUpperCase()}`,
        invoice_id: p.gateway_payment_id ? `PRFX-PAY-${p.id.slice(0, 4).toUpperCase()}` : 'None',
        full_name: u.full_name,
        email: u.email,
        plan_name: planName,
        duration_type: durationType,
        coupon_used: (p.metadata as any)?.coupon_code || 'None',
        discount_amount: Number((p.metadata as any)?.discount || 0.00),
        gst: Number((p.metadata as any)?.gst_amount || 0.00),
        amount: Number(p.amount),
        payment_method: p.gateway_payment_id ? 'Razorpay' : 'Bypass',
        gateway: p.gateway || 'manual',
        status: p.status === 'success' || p.status === 'paid' ? 'success' : (p.status === 'failed' ? 'failed' : 'pending'),
        created_date: p.created_at
      };
    });

    return NextResponse.json(formattedPayments);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
