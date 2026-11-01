// app/api/admin/mocks/[id]/analytics/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { MockAnalyticsService } from '@/lib/services/mock-analytics.service';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const data = await MockAnalyticsService.getMockAnalytics(id);
    return NextResponse.json(data);
  } catch (error: any) {
    console.error('[API /analytics GET] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
