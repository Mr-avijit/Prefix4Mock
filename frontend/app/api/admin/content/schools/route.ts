// app/api/admin/content/schools/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { SchoolService } from '@/lib/services/school.service';

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const isAdmin = await SchoolService.isAdmin(user.id);
    if (!isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { searchParams } = req.nextUrl;
    const search = searchParams.get('search') || '';
    const district = searchParams.get('district') || 'all';
    const block = searchParams.get('block') || 'all';
    const management = searchParams.get('management') || 'all';
    const category = searchParams.get('category') || 'all';
    const status = searchParams.get('status') || 'all';
    const pin_code = searchParams.get('pin_code') || '';
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '25', 10);
    const sortBy = searchParams.get('sortBy') || 'name';
    const sortOrder = (searchParams.get('sortOrder') || 'ASC').toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

    const result = await SchoolService.getSchoolsList({
      search,
      district,
      block,
      management,
      category,
      status,
      pin_code,
      page,
      limit,
      sortBy,
      sortOrder
    });

    return NextResponse.json({ status: 'success', data: result });
  } catch (error: any) {
    console.error('[API /api/admin/content/schools GET] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const isAdmin = await SchoolService.isAdmin(user.id);
    if (!isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json();
    
    // Server-side validation
    if (!body.name || !body.name.trim()) {
      return NextResponse.json({ status: 'error', message: 'School name is required.' }, { status: 400 });
    }

    if (body.udise_code && body.udise_code.trim() !== '') {
      const udiseClean = body.udise_code.trim();
      if (!/^\d{11}$/.test(udiseClean)) {
        return NextResponse.json({ status: 'error', message: 'UDISE code must be a valid 11-digit number.' }, { status: 400 });
      }
    }

    if (body.pin_code && body.pin_code.trim() !== '') {
      const pinClean = body.pin_code.trim();
      if (!/^\d{6}$/.test(pinClean)) {
        return NextResponse.json({ status: 'error', message: 'PIN code must be a valid 6-digit number.' }, { status: 400 });
      }
    }

    const schoolId = await SchoolService.createSchool(user.id, body);
    return NextResponse.json({ status: 'success', message: 'School created successfully!', id: schoolId });
  } catch (error: any) {
    console.error('[API /api/admin/content/schools POST] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
