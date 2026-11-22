// backend/src/controllers/partner.controller.ts
import { Response } from "express";
import { PartnerAuthenticatedRequest } from "../types";
import {
  PartnerService,
  PartnerNotFoundError,
  PartnerSchemaNotReadyError,
} from "../services/partner.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class PartnerController {
  /**
   * GET /api/partner/profile
   * Retrieve the authenticated Partner's own verified profile.
   * Strict Tenant Isolation: Uses req.partner.id strictly.
   */
  static async getProfile(req: PartnerAuthenticatedRequest, res: Response): Promise<void> {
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
   * Retrieve performance summary safely.
   */
  static async getPerformanceSummary(
    req: PartnerAuthenticatedRequest,
    res: Response
  ): Promise<void> {
    try {
      const partnerId = req.partner?.id;
      if (!partnerId) {
        sendError(res, "Partner authorization context missing", 403);
        return;
      }

      const summary = await PartnerService.getSelfPerformanceSummary(partnerId);
      sendSuccess(res, summary, "Partner performance summary retrieved successfully");
    } catch (err: any) {
      logger.error("[PartnerController.getPerformanceSummary] Error:", err.message || err);
      sendError(res, "Failed to retrieve performance summary", 500);
    }
  }
}
