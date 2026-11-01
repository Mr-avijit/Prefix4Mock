// app/api/admin/coupons/metadata/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { CouponService } from '@/lib/services/coupon.service';

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const isAdmin = await CouponService.isAdmin(user.id);
    if (!isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    // Fetch active subscription plans
    const { data: plans, error: pErr } = await supabase
      .from('subscription_plans')
      .select('id, name, code, price, duration_days')
      .eq('status', 'active')
      .order('price', { ascending: true });

    if (pErr) throw pErr;

    // Fetch active coupons for anti-stacking select list
    const { data: coupons, error: cErr } = await supabase
      .from('coupons')
      .select('id, code, starts_at, ends_at')
      .eq('is_deleted', false)
      .eq('status', 'active')
      .order('code', { ascending: true });

    if (cErr) throw cErr;

    return NextResponse.json({
      status: 'success',
      data: {
        plans: plans || [],
        coupons: coupons || []
      }
    });
  } catch (error: any) {
    console.error('[API /admin/coupons/metadata GET] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
