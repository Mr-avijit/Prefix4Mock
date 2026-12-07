// backend/src/controllers/partner.controller.ts
import { Response } from "express";
import { PartnerAuthenticatedRequest } from "../types";
import {
  PartnerService,
  PartnerNotFoundError,
  PartnerSchemaNotReadyError,
  PartnerValidationError,
} from "../services/partner.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

function setNoStoreHeaders(res: Response): void {
  if (typeof res.setHeader === "function") {
    res.setHeader("Cache-Control", "no-store, private");
    res.setHeader("Pragma", "no-cache");
  }
}

export class PartnerController {
  /**
   * GET /api/partner/profile
   * Retrieve the authenticated Partner's own verified profile.
   * Strict Tenant Isolation: Uses req.partner.id strictly.
   */
  static async getProfile(req: PartnerAuthenticatedRequest, res: Response): Promise<void> {
    setNoStoreHeaders(res);
    try {
      const partnerId = req.partner?.id;
      if (!partnerId) {
        sendError(res, "Partner authorization context missing", 403);
        return;
      }

      const profile = await PartnerService.getSelfProfile(partnerId);
      sendSuccess(res, profile, "Partner profile retrieved successfully");
    } catch (err: any) {
      if (err instanceof PartnerNotFoundError) {
        sendError(res, "Partner profile not found", 404);
        return;
      }
      if (err instanceof PartnerSchemaNotReadyError) {
        res.status(503).json({
          success: false,
          error: err.message,
          code: err.code,
        });
        return;
      }
      logger.error("[PartnerController.getProfile] Error:", err.message || err);
      sendError(res, "Failed to retrieve partner profile", 500);
    }
  }

  /**
   * GET /api/partner/coupons
   * Retrieve coupons assigned exclusively to the authenticated Partner.
   * Strict Tenant Isolation: Ignores any client-supplied partnerId.
   */
  static async getCoupons(req: PartnerAuthenticatedRequest, res: Response): Promise<void> {
    setNoStoreHeaders(res);
    try {
      const partnerId = req.partner?.id;
      if (!partnerId) {
        sendError(res, "Partner authorization context missing", 403);
        return;
      }

      const coupons = await PartnerService.getSelfCoupons(partnerId);
      sendSuccess(res, coupons, "Assigned coupons retrieved successfully");
    } catch (err: any) {
      if (err instanceof PartnerSchemaNotReadyError) {
        res.status(503).json({
          success: false,
          error: err.message,
          code: err.code,
        });
        return;
      }
      logger.error("[PartnerController.getCoupons] Error:", err.message || err);
      sendError(res, "Failed to retrieve assigned coupons", 500);
    }
  }

  /**
   * GET /api/partner/dashboard-context
   * Retrieve lightweight bootstrap context for Partner Dashboard.
   */
  static async getDashboardContext(
    req: PartnerAuthenticatedRequest,
    res: Response
  ): Promise<void> {
    setNoStoreHeaders(res);
    try {
      const partnerId = req.partner?.id;
      if (!partnerId) {
        sendError(res, "Partner authorization context missing", 403);
        return;
      }

      const context = await PartnerService.getSelfDashboardContext(partnerId);
      sendSuccess(res, context, "Partner dashboard context retrieved successfully");
    } catch (err: any) {
      if (err instanceof PartnerNotFoundError) {
        sendError(res, "Partner profile not found", 404);
        return;
      }
      if (err instanceof PartnerSchemaNotReadyError) {
        res.status(503).json({
          success: false,
          error: err.message,
          code: err.code,
        });
        return;
      }
      logger.error("[PartnerController.getDashboardContext] Error:", err.message || err);
      sendError(res, "Failed to retrieve dashboard context", 500);
    }
  }

  /**
   * GET /api/partner/performance-summary
   * Retrieve authoritative partner referral, coupon & attribution analytics.
   * Strict Tenant Isolation: Uses req.partner.id strictly; ignores any client-supplied partnerId.
   */
  static async getPerformanceSummary(
    req: PartnerAuthenticatedRequest,
    res: Response
  ): Promise<void> {
    setNoStoreHeaders(res);
    try {
      const partnerId = req.partner?.id;
      if (!partnerId) {
        sendError(res, "Partner authorization context missing", 403);
        return;
      }

      const query = (req.query || {}) as Record<string, unknown>;
      const summary = await PartnerService.getSelfPerformanceSummary(partnerId, {
        range: typeof query.range === "string" ? query.range : undefined,
        from: typeof query.from === "string" ? query.from : undefined,
        to: typeof query.to === "string" ? query.to : undefined,
        groupBy: typeof query.groupBy === "string" ? query.groupBy : undefined,
        timezone: typeof query.timezone === "string" ? query.timezone : undefined,
      });
      sendSuccess(res, summary, "Partner performance summary retrieved successfully");
    } catch (err: any) {
      if (err instanceof PartnerValidationError) {
        sendError(res, err.message, 400);
        return;
      }
      if (err instanceof PartnerSchemaNotReadyError) {
        res.status(503).json({
          success: false,
          error: err.message,
          code: err.code,
        });
        return;
      }
      logger.error("[PartnerController.getPerformanceSummary] Error:", err.message || err);
      sendError(res, "Failed to retrieve performance summary", 500);
    }
  }

  /**
   * GET /api/partner/earnings
   * Retrieve read-only Partner Earnings Ledger & Reconciliation summary.
   * Strict Tenant Isolation: Uses req.partner.id strictly; ignores any client-supplied partnerId.
   */
  static async getEarnings(
    req: PartnerAuthenticatedRequest,
    res: Response
  ): Promise<void> {
    setNoStoreHeaders(res);
    try {
      const partnerId = req.partner?.id;
      if (!partnerId) {
        sendError(res, "Partner authorization context missing", 403);
        return;
      }

      const query = (req.query || {}) as Record<string, unknown>;
      const ledger = await PartnerService.getSelfEarningsLedger(partnerId, {
        range: typeof query.range === "string" ? query.range : undefined,
        from: typeof query.from === "string" ? query.from : undefined,
        to: typeof query.to === "string" ? query.to : undefined,
        timezone: typeof query.timezone === "string" ? query.timezone : undefined,
        status: typeof query.status === "string" ? query.status : undefined,
        page: typeof query.page === "string" ? query.page : undefined,
        limit: typeof query.limit === "string" ? query.limit : undefined,
      });
      sendSuccess(res, ledger, "Partner earnings ledger retrieved successfully");
    } catch (err: any) {
      if (err instanceof PartnerValidationError) {
        sendError(res, err.message, 400);
        return;
      }
      if (err instanceof PartnerSchemaNotReadyError) {
        res.status(503).json({
          success: false,
          error: err.message,
          code: err.code,
        });
        return;
      }
      logger.error("[PartnerController.getEarnings] Error:", err.message || err);
      sendError(res, "Failed to retrieve partner earnings ledger", 500);
    }
  }

  /**
   * GET /api/partner/payouts/eligibility
   * Strictly read-only eligibility evaluation derived from req.partner.id.
   */
  static async getPayoutEligibility(
    req: PartnerAuthenticatedRequest,
    res: Response
  ): Promise<void> {
    setNoStoreHeaders(res);
    try {
      const partnerId = req.partner?.id;
      if (!partnerId) {
        sendError(res, "Partner authorization context missing", 403);
        return;
      }
      const eligibility = await PartnerService.getSelfPayoutEligibility(partnerId);
      sendSuccess(res, eligibility, "Partner payout eligibility evaluated");
    } catch (err: any) {
      if (err instanceof PartnerValidationError) {
        sendError(res, err.message, 400);
        return;
      }
      logger.error("[PartnerController.getPayoutEligibility] Error:", err?.message || err);
      sendError(res, "Failed to evaluate payout eligibility", 500);
    }
  }

  /**
   * GET /api/partner/payouts
   * Strictly read-only paginated Partner payout history & timeline derived from req.partner.id.
   */
  static async getPayoutHistory(
    req: PartnerAuthenticatedRequest,
    res: Response
  ): Promise<void> {
    setNoStoreHeaders(res);
    try {
      const partnerId = req.partner?.id;
      if (!partnerId) {
        sendError(res, "Partner authorization context missing", 403);
        return;
      }
      const query = (req.query || {}) as Record<string, unknown>;
      const history = await PartnerService.getSelfPayoutHistory(partnerId, {
        page: typeof query.page === "string" ? query.page : undefined,
        limit: typeof query.limit === "string" ? query.limit : undefined,
      });
      sendSuccess(res, history, "Partner payout history retrieved");
    } catch (err: any) {
      if (err instanceof PartnerValidationError) {
        sendError(res, err.message, 400);
        return;
      }
      logger.error("[PartnerController.getPayoutHistory] Error:", err?.message || err);
      sendError(res, "Failed to retrieve partner payout history", 500);
    }
  }

  /**
   * POST /api/partner/payouts
   * Gate-protected payout initiation handler. Fails closed with 403 FINANCIAL_POLICY_UNAPPROVED
   * whenever any business policy, BDR, KYC, migration 0079, RBAC, or settlement gate is unapproved.
   */
  static async requestPayout(
    req: PartnerAuthenticatedRequest,
    res: Response
  ): Promise<void> {
    setNoStoreHeaders(res);
    try {
      const partnerId = req.partner?.id;
      const actorUserId = req.user?.id;
      if (!partnerId || !actorUserId) {
        sendError(res, "Partner authorization context missing", 403);
        return;
      }
      const { PartnerPayoutWorkflowService } = await import("../services/partner-payout-workflow.service");
      const rawKey = req.headers["idempotency-key"] || req.headers["x-idempotency-key"];
      const idempotencyKey = typeof rawKey === "string" ? rawKey.trim() : "";

      const result = await PartnerPayoutWorkflowService.requestPartnerPayoutFromHttp({
        partnerId,
        actorUserId,
        idempotencyKey,
      });
      sendSuccess(res, result, "Partner payout requested", 201);
    } catch (err: any) {
      const { sendPayoutErrorResponse, PartnerPayoutDomainError } = await import(
        "../validators/partner-payout.schema"
      );
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error("[PartnerController.requestPayout] Error:", err?.message || err);
      sendError(res, "Partner payout request rejected", 403);
    }
  }
}
