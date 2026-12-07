// backend/src/controllers/referral.controller.ts
import { Response } from "express";
import crypto from "crypto";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";
import { config } from "../config/env";
import {
  ReferralService,
  ReferralValidationError,
  ReferralNotFoundError,
  SelfReferralError,
  ReferralConflictError,
  ReferralInactiveError,
  ReferralSchemaNotReadyError,
} from "../services/referral.service";

export class ReferralController {
  /**
   * GET /api/referrals/me
   * Retrieve referral identity for the authenticated user or partner.
   */
  static async getMyReferralIdentity(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const identity = await ReferralService.getReferralIdentityForUser(req.user.id);
      const baseUrl = config.FRONTEND_URL || "https://prefix4mock.com";

      let referralLink: string | null = null;
      if (identity.referralCode?.code) {
        referralLink = `${baseUrl}/join?ref=${identity.referralCode.code}`;
      }

      sendSuccess(res, {
        ...identity,
        referralLink,
      }, "Referral identity retrieved successfully.");
    } catch (err: any) {
      logger.error("[ReferralController.getMyReferralIdentity] Error:", err.message || err);
      sendError(res, err.message || "Failed to retrieve referral identity.", err.statusCode || 500);
    }
  }

  /**
   * POST /api/referrals/capture
   * Public endpoint to capture a referral landing visit and set attribution cookie.
   */
  static async captureReferral(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { referralCode, landingPath } = req.body;
      if (!referralCode || typeof referralCode !== "string") {
        sendError(res, "Referral code is required.", 400);
        return;
      }

      // Extract or generate visitor session token
      let visitorSessionId = req.cookies?.prefix4mock_referral_session;
      if (!visitorSessionId) {
        visitorSessionId = crypto.randomUUID();
        res.cookie("prefix4mock_referral_session", visitorSessionId, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
        });
      }

      const ipAddress = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip;
      const userAgent = req.headers["user-agent"] || "";

      const result = await ReferralService.recordReferralVisit({
        referralCode,
        visitorSessionId,
        landingPath: typeof landingPath === "string" ? landingPath : "/",
        ipAddress,
        userAgent,
      });

      // Set referral cookie (30-day attribution window)
      res.cookie("prefix4mock_referral", result.referralCode, {
        httpOnly: false, // Accessible to client-side checkout / signup logic
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      });

      sendSuccess(res, {
        referralCode: result.referralCode,
        recorded: result.recorded,
        visitId: result.visitId,
      }, "Referral captured successfully.");
    } catch (err: any) {
      if (err instanceof ReferralNotFoundError || err instanceof ReferralInactiveError || err instanceof ReferralValidationError) {
        sendError(res, err.message, err.statusCode);
        return;
      }
      logger.error("[ReferralController.captureReferral] Error:", err.message || err);
      sendError(res, "Failed to capture referral.", 500);
    }
  }

  /**
   * GET /api/referrals/validate/:code
   * Public validation of a referral code.
   */
  static async validateReferralCode(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { code } = req.params;
      if (!code) {
        sendError(res, "Referral code parameter is required.", 400);
        return;
      }

      const result = await ReferralService.validateReferralCode(code);
      sendSuccess(res, result, "Referral code validated.");
    } catch (err: any) {
      if (err instanceof ReferralValidationError) {
        sendError(res, err.message, 400);
        return;
      }
      logger.error("[ReferralController.validateReferralCode] Error:", err.message || err);
      sendError(res, "Failed to validate referral code.", 500);
    }
  }

  /**
   * GET /api/referrals/attribution/status
   * Authenticated check if current user is attributed to a referrer.
   */
  static async getUserAttributionStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const status = await ReferralService.getUserAttributionStatus(req.user.id);
      sendSuccess(res, status, "Attribution status retrieved.");
    } catch (err: any) {
      logger.error("[ReferralController.getUserAttributionStatus] Error:", err.message || err);
      sendError(res, "Failed to retrieve attribution status.", 500);
    }
  }

  /**
   * GET /api/referrals/partner
   * Authenticated partner endpoint for referral metrics and attribution listing.
   */
  static async getPartnerReferrals(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (typeof res.setHeader === "function") {
      res.setHeader("Cache-Control", "no-store, private");
      res.setHeader("Pragma", "no-cache");
    }
    try {
      const partner = (req as any).partner;
      if (!partner) {
        sendError(res, "Partner authorization context required.", 403);
        return;
      }

      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 20;

      const [summary, attributionsList] = await Promise.all([
        ReferralService.getPartnerReferralSummary(partner.id),
        ReferralService.listAttributionsForPartner(partner.id, { page, limit }),
      ]);

      sendSuccess(res, {
        summary,
        ...attributionsList,
      }, "Partner referrals retrieved successfully.");
    } catch (err: any) {
      logger.error("[ReferralController.getPartnerReferrals] Error:", err.message || err);
      sendError(res, "Failed to retrieve partner referrals.", 500);
    }
  }
}
