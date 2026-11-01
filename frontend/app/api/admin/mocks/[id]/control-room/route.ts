// app/api/admin/mocks/[id]/control-room/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { ControlRoomService } from '@/lib/services/control-room.service';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const data = await ControlRoomService.getControlRoomOverview(id);
    return NextResponse.json(data);
  } catch (error: any) {
    console.error('[API /control-room GET] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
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

    // Enforce ADMIN role authorization check (Control Room is Admin Only)
    const { data: userRoleData } = await supabase
      .from('user_roles')
      .select('role:roles(code)')
      .eq('user_id', user.id)
      .single();

    const roleCode = (userRoleData as any)?.role?.code || 'expert';
    if (roleCode === 'expert') {
      return NextResponse.json(
        { error: 'Forbidden: Control Room is restricted to System Administrators only.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { isBroadcast, action, payload, broadcast } = body;

    if (isBroadcast) {
      if (!broadcast?.message) return NextResponse.json({ error: 'Broadcast message is required' }, { status: 400 });
      const res = await ControlRoomService.sendBroadcast(id, user.id, broadcast);
      return NextResponse.json({ success: true, broadcast: res });
    }

    if (!action) return NextResponse.json({ error: 'Action is required' }, { status: 400 });

    const res = await ControlRoomService.executeAction(id, user.id, action, payload || {});
    return NextResponse.json({ success: true, ...res });
  } catch (error: any) {
    console.error('[API /control-room POST] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
