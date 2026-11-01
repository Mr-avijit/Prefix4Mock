// app/api/admin/content/schools/blocks/route.ts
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
    const district = searchParams.get('district');
    
    if (!district) {
      return NextResponse.json({ status: 'error', message: 'District parameter is required.' }, { status: 400 });
    }

    const blocks = await SchoolService.getDistinctBlocks(district);
    return NextResponse.json({ status: 'success', data: { blocks } });
  } catch (error: any) {
    console.error('[API /api/admin/content/schools/blocks GET] Error:', error);
    return NextResponse.json({ status: 'error', message: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
