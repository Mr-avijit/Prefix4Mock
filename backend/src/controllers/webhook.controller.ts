import { Request, Response } from "express";
import { SubscriptionService } from "../services/subscription.service";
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
}
