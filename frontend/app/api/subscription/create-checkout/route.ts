// app/api/subscription/create-checkout/route.ts
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { SubscriptionService } from '@/lib/services/subscription.service';

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized. Please log in first.' }, { status: 401 });
  }

  try {
    // Check if the user is suspended
    const entitlement = await SubscriptionService.getSubscriptionEntitlement(user.id);
    if (entitlement.state === 'SUSPENDED') {
      return NextResponse.json(
        { error: 'Cannot purchase a subscription while your current subscription is suspended.', code: 'SUBSCRIPTION_SUSPENDED' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { planId, durationType, couponCode, autoRenew } = body;

    if (!planId || !durationType) {
      return NextResponse.json({ error: 'Plan ID and duration type are required checkout fields.' }, { status: 400 });
    }

    const ipAddress = req.headers.get('x-forwarded-for') || '127.0.0.1';

    const result = await SubscriptionService.createCheckoutOrder({
      userId: user.id,
      planId,
      durationType,
      couponCode,
      autoRenew: !!autoRenew,
      ipAddress
    });

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
