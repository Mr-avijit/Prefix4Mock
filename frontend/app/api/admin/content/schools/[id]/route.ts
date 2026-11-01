// app/api/admin/content/schools/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { SchoolService } from '@/lib/services/school.service';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const isAdmin = await SchoolService.isAdmin(user.id);
    if (!isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { id } = await params;
    const school = await SchoolService.getSchoolDetails(id);
    
    return NextResponse.json({ status: 'success', data: school });
  } catch (error: any) {
    console.error('[API /api/admin/content/schools/[id] GET] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const isAdmin = await SchoolService.isAdmin(user.id);
    if (!isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { id } = await params;
    const body = await req.json();

    // Server-side validation
    if (body.name !== undefined && (!body.name || !body.name.trim())) {
      return NextResponse.json({ status: 'error', message: 'School name is required.' }, { status: 400 });
    }

    if (body.udise_code !== undefined && body.udise_code !== null && body.udise_code.trim() !== '') {
      const udiseClean = body.udise_code.trim();
      if (!/^\d{11}$/.test(udiseClean)) {
        return NextResponse.json({ status: 'error', message: 'UDISE code must be a valid 11-digit number.' }, { status: 400 });
      }
    }

    if (body.pin_code !== undefined && body.pin_code !== null && body.pin_code.trim() !== '') {
      const pinClean = body.pin_code.trim();
      if (!/^\d{6}$/.test(pinClean)) {
        return NextResponse.json({ status: 'error', message: 'PIN code must be a valid 6-digit number.' }, { status: 400 });
      }
    }

    await SchoolService.updateSchool(user.id, id, body);
    return NextResponse.json({ status: 'success', message: 'School updated successfully!' });
  } catch (error: any) {
    console.error('[API /api/admin/content/schools/[id] PATCH] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
