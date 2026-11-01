// app/api/webhooks/razorpay/route.ts
import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { SubscriptionService } from '@/lib/services/subscription.service';

/**
 * Razorpay Webhook endpoint.
 *
 * Security flow:
 *  1. Read raw request body via req.text() (never req.json() — preserves bytes for HMAC)
 *  2. Read x-razorpay-signature header
 *  3. Verify HMAC-SHA256 signature server-side using RAZORPAY_WEBHOOK_SECRET env var
 *  4. Persist event with idempotency check (UNIQUE event_id constraint)
 *  5. Return 200 IMMEDIATELY after persistence to avoid Razorpay retry storms
 *  6. Continue reconciliation asynchronously using setImmediate (non-blocking)
 *
 * Limitation: setImmediate in Vercel Serverless extends execution but is not a
 * true background worker. For long-running reconciliation, a Supabase Edge Function
 * polling webhook_processing_jobs is recommended.
 */
export async function POST(req: Request) {
  let rawBody = '';
  let signature = '';
  let eventId = '';

  try {
    rawBody = await req.text();
    const headersList = await headers();
    signature = headersList.get('x-razorpay-signature') || '';
    eventId = headersList.get('x-razorpay-event-id') || '';

    if (!signature) {
      return NextResponse.json({ error: 'Missing x-razorpay-signature header.' }, { status: 400 });
    }

    if (!eventId) {
      return NextResponse.json({ error: 'Missing x-razorpay-event-id header.' }, { status: 400 });
    }

    if (!rawBody) {
      return NextResponse.json({ error: 'Empty request body.' }, { status: 400 });
    }
  } catch (readErr: unknown) {
    const message = readErr instanceof Error ? readErr.message : 'Failed to read request';
    console.error('[WEBHOOK] Failed to read request body:', message);
    return NextResponse.json({ error: 'Failed to read request body.' }, { status: 400 });
  }

  try {
    // Step 1-4: Verify signature, check idempotency, persist event
    const persistResult = await SubscriptionService.persistWebhookEvent(rawBody, signature, eventId);

    if (persistResult.duplicated) {
      // Already processed — return 200 immediately (Razorpay will not retry)
      return NextResponse.json({ received: true, duplicated: true });
    }

    // Step 5: Return 200 BEFORE reconciliation to prevent Razorpay timeout retries
    // Step 6: Queue reconciliation worker loop as a non-blocking continuation
    setImmediate(() => {
      SubscriptionService.processWebhookQueue().catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[WEBHOOK] Background queue worker failed:`, message);
      });
    });

    return NextResponse.json({ received: true, eventId: persistResult.eventId });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Webhook processing error';
    console.error('[WEBHOOK] Processing failure:', message);

    // Return 400 on signature failure so Razorpay does NOT retry (it's a bad request)
    // Return 500 on internal errors so Razorpay DOES retry
    const statusCode = message.toLowerCase().includes('signature') ? 400 : 500;
    return NextResponse.json({ error: message }, { status: statusCode });
  }
}
