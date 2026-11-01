// app/api/admin/subscription/settings/route.ts
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { CouponService } from '@/lib/services/coupon.service';
import { SubscriptionService } from '@/lib/services/subscription.service';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !(await CouponService.isAdmin(user.id))) {
    return NextResponse.json({ error: 'Unauthorized. Admin only.' }, { status: 403 });
  }

  try {
    const settings = await SubscriptionService.getSettings();
    return NextResponse.json(settings);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !(await CouponService.isAdmin(user.id))) {
    return NextResponse.json({ error: 'Unauthorized. Admin only.' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const result = await SubscriptionService.updateSettings(body);
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
