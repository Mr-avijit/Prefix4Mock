import { Request, Response } from "express";
import { SubscriptionService } from "../services/subscription.service";
import { ReservationService } from "../services/reservation.service";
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

  /**
   * POST /api/cron/reservations/cleanup
   */
  static async cleanupReservations(req: Request, res: Response): Promise<void> {
    try {
      const authHeader = (req.headers["authorization"] as string) || "";
      const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

      const cronSecret = process.env.CRON_SECRET;
      if (!cronSecret || bearerToken !== cronSecret) {
        sendError(res, "Unauthorized cron trigger", 401);
        return;
      }

      const result = await ReservationService.cleanupExpiredSoftReservations();
      if (result.pausedReason === "schema_incompatible") {
        res.status(503).json({
          success: false,
          error: "Reservation cleanup is paused: required database schema is missing. Migration 0062 must be executed.",
          code: "SCHEMA_MIGRATION_REQUIRED",
        });
        return;
      }
      if (result.pausedReason === "pool_timeout") {
        res.status(503).json({
          success: false,
          error: "Reservation cleanup skipped cycle: connection pool is temporarily saturated.",
          code: "CONNECTION_POOL_TIMEOUT",
        });
        return;
      }
      if (result.pausedReason === "connection_failure") {
        res.status(503).json({
          success: false,
          error: "Reservation cleanup skipped cycle: database service is temporarily unavailable.",
          code: "DATABASE_UNAVAILABLE",
        });
        return;
      }
      if (result.pausedReason === "operational_error") {
        res.status(500).json({
          success: false,
          error: "Reservation cleanup skipped cycle: operational database error occurred.",
          code: "OPERATIONAL_ERROR",
        });
        return;
      }
      sendSuccess(res, {
        timestamp: new Date().toISOString(),
        ...result,
      }, "Expired reservation cleanup executed successfully");
    } catch (err: any) {
      logger.error("[CronController.cleanupReservations] Error:", err.message || err);
      sendError(res, err.message || "Reservation cleanup cron failed", 500);
    }
  }
}
