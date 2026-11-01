import { Request, Response } from "express";
import { SubscriptionService } from "../services/subscription.service";
import { config } from "../config/env";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class CronController {
  /**
   * POST /api/cron/subscription-expiry
   */
  static async runSubscriptionExpiry(req: Request, res: Response): Promise<void> {
    try {
      const authHeader = (req.headers["authorization"] as string) || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

      const cronSecret = process.env.CRON_SECRET;
      if (!cronSecret || bearerToken !== cronSecret) {
        sendError(res, "Unauthorized cron trigger", 401);
        return;
      }

      const result = await SubscriptionService.runDailySubscriptionCron();
      sendSuccess(res, {
        timestamp: new Date().toISOString(),
        ...result,
      }, "Subscription expiry cron executed successfully");
    } catch (err: any) {
      logger.error("[CronController.runSubscriptionExpiry] Error:", err.message || err);
      sendError(res, err.message || "Cron execution failed", 500);
    }
  }
}
