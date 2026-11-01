// app/api/admin/coupons/route.ts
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

    const { searchParams } = req.nextUrl;
    const search = searchParams.get('search') || '';
    const status = searchParams.get('status') || 'all';
    const discount_type = searchParams.get('discount_type') || 'all';
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '10', 10);

    const result = await CouponService.getCouponsList({
      search,
      status,
      discount_type,
      page,
      limit
    });

    return NextResponse.json({ status: 'success', data: result });
  } catch (error: any) {
    console.error('[API /admin/coupons GET] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const isAdmin = await CouponService.isAdmin(user.id);
    if (!isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json();
    const { action, ids, status } = body;

    if (action === 'bulk_status') {
      if (!ids || !Array.isArray(ids) || !status) {
        return NextResponse.json({ status: 'error', message: 'Missing bulk status parameters' }, { status: 400 });
      }
      await CouponService.bulkToggleStatus(user.id, ids, status);
      return NextResponse.json({ status: 'success', message: 'Coupons bulk status updated successfully!' });
    }

    const couponId = await CouponService.createCoupon(user.id, body);
    return NextResponse.json({ status: 'success', message: 'Coupon created successfully!', id: couponId });
  } catch (error: any) {
    console.error('[API /admin/coupons POST] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const isAdmin = await CouponService.isAdmin(user.id);
    if (!isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json();
    const { ids } = body;
    if (!ids || !Array.isArray(ids)) {
      return NextResponse.json({ status: 'error', message: 'IDs must be an array' }, { status: 400 });
    }

    await CouponService.bulkDelete(user.id, ids);
    return NextResponse.json({ status: 'success', message: 'Coupons bulk deleted successfully!' });
  } catch (error: any) {
    console.error('[API /admin/coupons bulk DELETE] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

