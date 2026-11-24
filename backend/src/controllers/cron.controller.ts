import crypto from "crypto";
import { Request, Response } from "express";
import { SubscriptionService } from "../services/subscription.service";
import { ReservationService } from "../services/reservation.service";
import { config } from "../config/env";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

/**
 * Constant-time secure verification of incoming cron bearer token against CRON_SECRET.
 * Protects against timing attacks and ensures fail-closed behavior when secret is unset.
 */
function validateCronSecret(authHeader?: string): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || !authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }
  const bearerToken = authHeader.slice(7);
  if (!bearerToken) return false;

  const secretBuf = Buffer.from(cronSecret, "utf-8");
  const tokenBuf = Buffer.from(bearerToken, "utf-8");
  if (secretBuf.length !== tokenBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(secretBuf, tokenBuf);
}

export class CronController {
  /**
   * POST /api/cron/subscription-expiry
   */
  static async runSubscriptionExpiry(req: Request, res: Response): Promise<void> {
    try {
      if (!validateCronSecret(req.headers["authorization"])) {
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
      if (!validateCronSecret(req.headers["authorization"])) {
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

  /**
   * POST /api/cron/partner/maturation
   */
  static async runPartnerMaturation(req: Request, res: Response): Promise<void> {
    try {
      if (!validateCronSecret(req.headers["authorization"])) {
        sendError(res, "Unauthorized cron trigger", 401);
        return;
      }

      const rawBatchSize = Number(req.body?.batchSize || req.query?.batchSize || 50);
      const batchSize = Math.min(Math.max(1, isNaN(rawBatchSize) ? 50 : rawBatchSize), 100);

      const { LedgerMaturationService } = await import("../services/ledger-maturation.service");
      const result = await LedgerMaturationService.processMaturationBatch(batchSize);
      sendSuccess(res, {
        timestamp: new Date().toISOString(),
        ...result,
      }, "Partner ledger maturation batch executed successfully");
    } catch (err: any) {
      logger.error("[CronController.runPartnerMaturation] Error:", err.message || err);
      sendError(res, err.message || "Partner maturation cron failed", 500);
    }
  }

  /**
   * POST /api/cron/referral-outbox
   */
  static async runReferralOutbox(req: Request, res: Response): Promise<void> {
    try {
      if (!validateCronSecret(req.headers["authorization"])) {
        sendError(res, "Unauthorized cron trigger", 401);
        return;
      }

      const rawBatchSize = Number(req.body?.batchSize || req.query?.batchSize || 50);
      const batchSize = Math.min(Math.max(1, isNaN(rawBatchSize) ? 50 : rawBatchSize), 100);

      const { ReferralOutboxService } = await import("../services/referral-outbox.service");
      const result = await ReferralOutboxService.processOutboxQueue(batchSize);
      sendSuccess(res, {
        timestamp: new Date().toISOString(),
        ...result,
      }, "Referral attribution outbox batch executed successfully");
    } catch (err: any) {
      logger.error("[CronController.runReferralOutbox] Error:", err.message || err);
      sendError(res, err.message || "Referral outbox cron failed", 500);
    }
  }

  /**
   * POST /api/cron/financial-reconciliation
   */
  static async runFinancialReconciliation(req: Request, res: Response): Promise<void> {
    try {
      if (!validateCronSecret(req.headers["authorization"])) {
        sendError(res, "Unauthorized cron trigger", 401);
        return;
      }

      const rawBatchSize = Number(req.body?.batchSize || req.query?.batchSize || 100);
      const batchSize = Math.min(Math.max(1, isNaN(rawBatchSize) ? 100 : rawBatchSize), 200);
      const runType = (req.body?.runType || req.query?.runType || "full") as any;

      const { FinancialReconciliationService } = await import("../services/financial-reconciliation.service");
      const result = await FinancialReconciliationService.runReconciliation({
        runType,
        batchSize,
        triggeredBy: "cron-scheduler",
      });

      sendSuccess(res, {
        timestamp: new Date().toISOString(),
        runId: result.id,
        status: result.status,
        discrepanciesCount: result.discrepancies_count,
        criticalCount: result.critical_count,
        warningCount: result.warning_count,
        durationMs: result.duration_ms,
      }, "Financial reconciliation cron executed successfully");
    } catch (err: any) {
      logger.error("[CronController.runFinancialReconciliation] Error:", err.message || err);
      sendError(res, err.message || "Financial reconciliation cron failed", 500);
    }
  }
}
