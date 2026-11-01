// app/api/admin/mocks/approval/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { MockService } from '@/lib/services/mock.service';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { id, action, feedback } = body;

    if (!id || !action) {
      return NextResponse.json({ error: 'Mock ID and action (approve/reject) are required' }, { status: 400 });
    }

    if (action === 'approve') {
      const result = await MockService.approveMock(id, user.id);
      return NextResponse.json({ success: true, message: 'Mock test approved successfully.', ...result });
    } else if (action === 'reject') {
      if (!feedback?.reason) {
        return NextResponse.json({ error: 'Rejection reason is required' }, { status: 400 });
      }
      const result = await MockService.rejectMock(id, user.id, feedback);
      return NextResponse.json({ success: true, message: 'Mock test rejected successfully.', ...result });
    } else {
      return NextResponse.json({ error: 'Invalid action. Use approve or reject.' }, { status: 400 });
    }
  } catch (error: any) {
    console.error('[API /admin/mocks/approval POST] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const count = await MockService.getPendingApprovalsCount();
    return NextResponse.json({ pendingCount: count });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
