// app/api/subscription/calculate-proration/route.ts
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { SubscriptionService } from '@/lib/services/subscription.service';

export async function GET(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const newPlanId = searchParams.get('newPlanId');

    if (!newPlanId) {
      return NextResponse.json({ error: 'Missing newPlanId parameter' }, { status: 400 });
    }

    const proration = await SubscriptionService.calculateProration(user.id, newPlanId);
    return NextResponse.json(proration);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
