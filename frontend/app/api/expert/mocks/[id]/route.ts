// app/api/expert/mocks/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { MockService } from '@/lib/services/mock.service';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const mock = await MockService.getMockById(id);
    if (!mock) return NextResponse.json({ error: 'Mock test not found' }, { status: 404 });

    // Verify ownership: Expert can ONLY access their own created mocks
    if (mock.created_by !== user.id) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to view this mock submission.' },
        { status: 403 }
      );
    }

    return NextResponse.json({ mock });
  } catch (error: any) {
    console.error('[API /expert/mocks/[id] GET] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const mock = await MockService.getMockById(id);
    if (!mock) return NextResponse.json({ error: 'Mock test not found' }, { status: 404 });

    // Verify ownership
    if (mock.created_by !== user.id) {
      return NextResponse.json(
        { error: 'Forbidden: You can only edit your own mock submissions.' },
        { status: 403 }
      );
    }

    // Verify status: Experts can only edit drafts or rejected mocks
    if (!['draft', 'rejected'].includes(mock.status)) {
      return NextResponse.json(
        { error: `Cannot edit mock in '${mock.status}' status. Only draft or rejected mocks can be edited.` },
        { status: 400 }
      );
    }

    const body = await req.json();
    const updatedMock = await MockService.updateMock(id, {
      ...body,
      updated_by: user.id,
      user_role: 'expert',
    });

    return NextResponse.json({ success: true, mock: updatedMock });
  } catch (error: any) {
    console.error('[API /expert/mocks/[id] PUT] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
