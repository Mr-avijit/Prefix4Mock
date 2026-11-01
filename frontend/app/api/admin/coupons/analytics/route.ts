// app/api/admin/coupons/analytics/route.ts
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

    const analytics = await CouponService.getCouponAnalytics();
    return NextResponse.json({ status: 'success', data: analytics });
  } catch (error: any) {
    console.error('[API /admin/coupons/analytics GET] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
