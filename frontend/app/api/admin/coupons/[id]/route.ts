// app/api/admin/coupons/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { CouponService } from '@/lib/services/coupon.service';

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const isAdmin = await CouponService.isAdmin(user.id);
    if (!isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json();
    await CouponService.updateCoupon(user.id, id, body);

    return NextResponse.json({ status: 'success', message: 'Coupon updated successfully!' });
  } catch (error: any) {
    console.error('[API /admin/coupons/[id] PUT] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const isAdmin = await CouponService.isAdmin(user.id);
    if (!isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    await CouponService.deleteCoupon(user.id, id);

    return NextResponse.json({ status: 'success', message: 'Coupon soft-deleted successfully!' });
  } catch (error: any) {
    console.error('[API /admin/coupons/[id] DELETE] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const isAdmin = await CouponService.isAdmin(user.id);
    if (!isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json();
    const { action, currentStatus } = body;

    if (action === 'toggle') {
      await CouponService.toggleCouponStatus(user.id, id, currentStatus);
      return NextResponse.json({ status: 'success', message: 'Coupon status toggled successfully!' });
    }

    return NextResponse.json({ status: 'error', message: 'Invalid action parameter' }, { status: 400 });
  } catch (error: any) {
    console.error('[API /admin/coupons/[id] POST] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
