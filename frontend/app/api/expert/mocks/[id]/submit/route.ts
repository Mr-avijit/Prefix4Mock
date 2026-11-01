// app/api/expert/mocks/[id]/submit/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { MockService } from '@/lib/services/mock.service';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const result = await MockService.submitMockForReview(id, user.id);
    return NextResponse.json({ success: true, message: 'Mock test submitted for Admin review successfully.', ...result });
  } catch (error: any) {
    console.error('[API /expert/mocks/submit POST] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
