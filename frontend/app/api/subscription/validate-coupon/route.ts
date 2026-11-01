// app/api/subscription/validate-coupon/route.ts
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { CouponService } from '@/lib/services/coupon.service';

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized. Please log in first.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { planId, couponCode } = body;

    if (!planId || !couponCode) {
      return NextResponse.json({ error: 'Plan ID and coupon code are required fields.' }, { status: 400 });
    }

    const result = await CouponService.validateCoupon(couponCode, planId, user.id);
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
