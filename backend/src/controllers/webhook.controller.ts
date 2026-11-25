import { Request, Response } from "express";
import { SubscriptionService } from "../services/subscription.service";
import { MockPaymentProvider } from "../services/mock-payment-provider.service";
import { PaymentLifecycleService } from "../services/payment-lifecycle.service";
import { PaymentIdempotencyService } from "../services/payment-idempotency.service";
import { logger } from "../utils/logger";
import { sendError } from "../utils/response";

export class WebhookController {
  /**
   * POST /api/webhooks/razorpay
   * Handles raw webhook payloads from Razorpay with HMAC signature verification and idempotency.
   */
  static async handleRazorpay(req: Request, res: Response): Promise<void> {
    try {
      const signature = (req.headers["x-razorpay-signature"] as string) || "";
      const eventId = (req.headers["x-razorpay-event-id"] as string) || "";

      if (!signature) {
        sendError(res, "Missing x-razorpay-signature header", 400);
        return;
      }

      if (!eventId) {
        sendError(res, "Missing x-razorpay-event-id header", 400);
        return;
      }

      // Read raw body (Buffer or string)
      let rawBody = "";
      if (Buffer.isBuffer(req.body)) {
        rawBody = req.body.toString("utf8");
      } else if (typeof req.body === "string") {
        rawBody = req.body;
      } else {
        rawBody = JSON.stringify(req.body);
      }

      if (!rawBody) {
        sendError(res, "Empty request body", 400);
        return;
      }

      const persistResult = await SubscriptionService.persistWebhookEvent(rawBody, signature, eventId);

      if (persistResult.duplicated) {
        res.status(200).json({ received: true, duplicated: true });
        return;
      }

      // Acknowledge receipt immediately to avoid Razorpay timeouts
      res.status(200).json({ received: true });

      // Run reconciliation asynchronously in background
      setImmediate(async () => {
        try {
          await SubscriptionService.reconcileWebhookEventById(eventId);
        } catch (err: any) {
          logger.error(`[WebhookController] Background reconciliation failed for ${eventId}:`, err.message || err);
        }
      });
    } catch (err: any) {
      logger.error("[WebhookController.handleRazorpay] Error:", err.message || err);
      sendError(res, err.message || "Webhook processing failed", 500);
    }
  }

  /**
   * POST /api/webhooks/payment
   * Provider-agnostic payment webhook endpoint supporting simulated and gateway events.
   */
  static async handlePaymentWebhook(req: Request, res: Response): Promise<void> {
    try {
      const signature =
        (req.headers["x-provider-signature"] as string) ||
        (req.headers["x-mock-signature"] as string) ||
        (req.headers["x-razorpay-signature"] as string) ||
        "";

      let rawBody = "";
      if (Buffer.isBuffer(req.body)) {
        rawBody = req.body.toString("utf8");
      } else if (typeof req.body === "string") {
        rawBody = req.body;
      } else {
        rawBody = JSON.stringify(req.body);
      }

      if (!rawBody || rawBody === "{}" || rawBody === "") {
        sendError(res, "Empty request body", 400);
        return;
      }

      if (!signature) {
        sendError(res, "Missing payment webhook signature header", 400);
        return;
      }

      const mockProvider = new MockPaymentProvider();
      const event = mockProvider.parseWebhookEvent(rawBody, req.headers as any);

      if (!event.signatureValid) {
        sendError(res, "Invalid webhook HMAC signature", 401);
        return;
      }

      // Check idempotency for webhook event ID
      const idemp = await PaymentIdempotencyService.reserve({
        key: event.eventId,
        resourceType: 'webhook_event',
        payload: event.payload
      });

      if (!idemp.canProceed) {
        if (idemp.isDuplicate) {
          res.status(200).json({ received: true, duplicated: true, eventId: event.eventId });
          return;
        }
        if (idemp.isConcurrent) {
          res.status(409).json({ error: 'CONCURRENT_WEBHOOK_PROCESSING', message: 'Webhook event is currently being processed.' });
          return;
        }
      }

      // Process event state transitions
      if (event.paymentId) {
        if (event.eventType === 'payment.captured' || event.eventType === 'order.paid') {
          await PaymentLifecycleService.transition({
            paymentId: event.paymentId,
            toStatus: 'CAPTURED',
            actorType: 'PROVIDER_WEBHOOK',
            actorId: event.provider,
            reason: event.eventType,
            metadata: { eventId: event.eventId, amountPaise: event.amountPaise }
          });
        } else if (event.eventType === 'payment.failed') {
          await PaymentLifecycleService.transition({
            paymentId: event.paymentId,
            toStatus: 'FAILED',
            actorType: 'PROVIDER_WEBHOOK',
            actorId: event.provider,
            reason: event.eventType,
            metadata: { eventId: event.eventId }
          });
        }
      }

      // Mark idempotency key as resolved
      await PaymentIdempotencyService.resolve(event.eventId, { received: true, processedAt: new Date().toISOString() }, event.paymentId);

      res.status(200).json({ received: true, eventId: event.eventId, status: 'PROCESSED' });
    } catch (err: any) {
      logger.error("[WebhookController.handlePaymentWebhook] Error:", err.message || err);
      sendError(res, err.message || "Webhook processing failed", 500);
    }
  }
}
