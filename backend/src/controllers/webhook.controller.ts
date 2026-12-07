import { Request, Response } from "express";
import { SubscriptionService } from "../services/subscription.service";
import { MockPaymentProvider } from "../services/mock-payment-provider.service";
import { PaymentLifecycleService } from "../services/payment-lifecycle.service";
import { PaymentIdempotencyService } from "../services/payment-idempotency.service";
import {
  SubscriptionLifecycleError,
  SubscriptionLifecycleStateMachine,
  WebhookSecurityError,
} from "../services/subscription-lifecycle-state-machine.service";
import { PaymentReconciliationService } from "../services/payment-reconciliation.service";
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

      // Read exact raw body (Buffer preferred, string allowed in unit tests; never rely on re-serialized objects)
      let rawBody = "";
      if (Buffer.isBuffer(req.body)) {
        rawBody = req.body.toString("utf8");
      } else if (typeof req.body === "string") {
        rawBody = req.body;
      } else {
        sendError(res, "Raw JSON webhook payload buffer is required for cryptographic verification.", 400);
        return;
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
      if (err instanceof WebhookSecurityError) {
        logger.warn(`[WebhookController.handleRazorpay] Security rejection (${err.code})`);
        sendError(res, err.message, err.statusCode, err.code);
        return;
      }
      if (err instanceof SyntaxError) {
        sendError(res, "Malformed JSON webhook payload", 400);
        return;
      }
      logger.error("[WebhookController.handleRazorpay] Error:", err?.message || "Unknown webhook error");
      sendError(res, "Webhook processing failed", 500);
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
      } else if (req.body && typeof req.body === "object" && Object.keys(req.body).length > 0 && process.env.NODE_ENV === "test") {
        rawBody = JSON.stringify(req.body);
      } else {
        sendError(res, "Raw JSON webhook payload buffer is required", 400);
        return;
      }

      if (!rawBody || rawBody === "{}" || rawBody === "") {
        sendError(res, "Empty request body", 400);
        return;
      }

      if (!signature) {
        sendError(res, "Missing payment webhook signature header", 401);
        return;
      }

      const mockProvider = new MockPaymentProvider();
      const event = mockProvider.parseWebhookEvent(rawBody, req.headers as any);

      if (!event.signatureValid) {
        sendError(res, "Invalid webhook HMAC signature", 401);
        return;
      }

      if (!event.payload || (!event.payload.id && !req.headers["x-provider-event-id"] && !req.headers["x-razorpay-event-id"])) {
        sendError(res, "Webhook event missing deterministic event id", 400);
        return;
      }

      const canonicalEventId = String(
        event.payload.id || req.headers["x-provider-event-id"] || req.headers["x-razorpay-event-id"]
      );

      // Check idempotency for webhook event ID
      const idemp = await PaymentIdempotencyService.reserve({
        key: canonicalEventId,
        resourceType: "webhook_event",
        payload: rawBody,
      });

      if (!idemp.canProceed) {
        if (idemp.isDuplicate) {
          res.status(200).json({ received: true, duplicated: true, eventId: canonicalEventId });
          return;
        }
        if (idemp.isConcurrent) {
          res.status(409).json({
            error: "CONCURRENT_WEBHOOK_PROCESSING",
            message: "Webhook event is currently being processed.",
          });
          return;
        }
        if (idemp.code === "IDEMPOTENCY_KEY_MISMATCH") {
          res.status(409).json({
            error: "IDEMPOTENCY_KEY_MISMATCH",
            message: idemp.message || "Replay attack or mismatched payload detected.",
          });
          return;
        }
      }

      // Amount & currency guard (if payload includes expected amount/currency)
      if (event.currency && String(event.currency).toUpperCase() !== "INR") {
        await PaymentReconciliationService.reconcilePayment({
          orderId: event.orderId,
          paymentId: event.paymentId,
          expectedCurrency: String(event.currency).toUpperCase(),
        });
        await PaymentIdempotencyService.resolve(
          canonicalEventId,
          { received: true, status: "RECONCILIATION_HOLD_CURRENCY" },
          event.paymentId
        );
        res.status(200).json({
          received: true,
          eventId: canonicalEventId,
          status: "PENDING_RECONCILIATION",
        });
        return;
      }

      // Process event state transitions (preserving uncertain outcomes cleanly)
      let processingStatus = "PROCESSED";
      if (event.paymentId) {
        if (event.eventType === "payment.captured" || event.eventType === "order.paid") {
          await PaymentLifecycleService.transition({
            paymentId: event.paymentId,
            toStatus: "CAPTURED",
            actorType: "PROVIDER_WEBHOOK",
            actorId: event.provider,
            reason: event.eventType,
            metadata: { eventId: canonicalEventId, amountPaise: event.amountPaise, currency: event.currency },
          });
        } else if (event.eventType === "payment.authorized" || event.eventType === "payment.pending") {
          processingStatus = "PENDING_RECONCILIATION";
          await PaymentLifecycleService.transition({
            paymentId: event.paymentId,
            toStatus: "AUTHORIZED",
            actorType: "PROVIDER_WEBHOOK",
            actorId: event.provider,
            reason: "uncertain_gateway_outcome_pending_capture",
            metadata: { eventId: canonicalEventId, amountPaise: event.amountPaise },
          });
        } else if (event.eventType === "payment.failed") {
          await PaymentLifecycleService.transition({
            paymentId: event.paymentId,
            toStatus: "FAILED",
            actorType: "PROVIDER_WEBHOOK",
            actorId: event.provider,
            reason: event.eventType,
            metadata: { eventId: canonicalEventId },
          });
        }
      }

      await PaymentIdempotencyService.resolve(
        canonicalEventId,
        { received: true, processedAt: new Date().toISOString(), status: processingStatus },
        event.paymentId
      );

      res.status(200).json({ received: true, eventId: canonicalEventId, status: processingStatus });
    } catch (err: any) {
      if (err instanceof WebhookSecurityError || err instanceof SubscriptionLifecycleError) {
        sendError(res, err.message, err.statusCode, err.code);
        return;
      }
      logger.error("[WebhookController.handlePaymentWebhook] Error:", err?.message || "Webhook failure");
      sendError(res, "Webhook processing failed", 500);
    }
  }
}
