// backend/src/controllers/partner-payout-profile.controller.ts
import { Response } from "express";
import { PartnerAuthenticatedRequest } from "../types";
import { PartnerPayoutProfileService, PartnerPayoutProfileDeps } from "../services/partner-payout-profile.service";
import { getTrustedClientIp } from "../middleware/rate-limit.middleware";
import { sendError, sendSuccess } from "../utils/response";
import { logger } from "../utils/logger";
import {
  CreatePartnerPayoutProfileSchema,
  PAYOUT_ERROR_CODES,
  PartnerPayoutDomainError,
  UpdatePartnerPayoutProfileSchema,
  createSafeZodValidationError,
  sendPayoutErrorResponse,
} from "../validators/partner-payout.schema";

export class PartnerPayoutProfileController {
  /**
   * POST /api/partner/payout-profile
   * Creates encrypted KYC & payout destination profile for the authenticated active Partner.
   */
  static async createProfile(
    req: PartnerAuthenticatedRequest,
    res: Response,
    deps?: PartnerPayoutProfileDeps
  ): Promise<void> {
    try {
      const partnerId = req.partner?.id;
      const actorUserId = req.user?.id;
      if (!partnerId || !actorUserId) {
        sendError(res, "Partner authorization context missing", 403, PAYOUT_ERROR_CODES.PARTNER_INACTIVE);
        return;
      }

      const parsed = CreatePartnerPayoutProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        sendPayoutErrorResponse(res, createSafeZodValidationError(parsed.error));
        return;
      }

      const ua = req.headers?.["user-agent"];
      const reqIdHeader = req.headers?.["x-request-id"] ?? req.headers?.["x-correlation-id"];
      const created = await PartnerPayoutProfileService.createProfile(
        {
          partnerId,
          actorUserId,
          ipAddress: getTrustedClientIp(req),
          userAgent: typeof ua === "string" ? ua : null,
          requestId: typeof reqIdHeader === "string" ? reqIdHeader : null,
        },
        parsed.data,
        deps
      );

      sendSuccess(res, created, "Partner payout profile created successfully", 201);
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error("[PartnerPayoutProfileController.createProfile] Unexpected error:", err?.message || err);
      sendError(res, "Failed to create partner payout profile", 500);
    }
  }

  /**
   * GET /api/partner/payout-profile
   * Retrieves masked payout profile for the authenticated active Partner.
   */
  static async getProfile(
    req: PartnerAuthenticatedRequest,
    res: Response,
    deps?: PartnerPayoutProfileDeps
  ): Promise<void> {
    try {
      const partnerId = req.partner?.id;
      if (!partnerId) {
        sendError(res, "Partner authorization context missing", 403, PAYOUT_ERROR_CODES.PARTNER_INACTIVE);
        return;
      }

      const profile = await PartnerPayoutProfileService.getProfile(partnerId, deps);
      sendSuccess(res, profile, "Partner payout profile retrieved successfully");
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error("[PartnerPayoutProfileController.getProfile] Unexpected error:", err?.message || err);
      sendError(res, "Failed to retrieve partner payout profile", 500);
    }
  }

  /**
   * PUT /api/partner/payout-profile
   * Updates destination/KYC profile atomically under L1 + profile lock (rejects during active payout).
   */
  static async updateProfile(
    req: PartnerAuthenticatedRequest,
    res: Response,
    deps?: PartnerPayoutProfileDeps
  ): Promise<void> {
    try {
      const partnerId = req.partner?.id;
      const actorUserId = req.user?.id;
      if (!partnerId || !actorUserId) {
        sendError(res, "Partner authorization context missing", 403, PAYOUT_ERROR_CODES.PARTNER_INACTIVE);
        return;
      }

      const parsed = UpdatePartnerPayoutProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        sendPayoutErrorResponse(res, createSafeZodValidationError(parsed.error));
        return;
      }

      const ua = req.headers?.["user-agent"];
      const reqIdHeader = req.headers?.["x-request-id"] ?? req.headers?.["x-correlation-id"];
      const updated = await PartnerPayoutProfileService.updateProfile(
        {
          partnerId,
          actorUserId,
          ipAddress: getTrustedClientIp(req),
          userAgent: typeof ua === "string" ? ua : null,
          requestId: typeof reqIdHeader === "string" ? reqIdHeader : null,
        },
        parsed.data,
        deps
      );

      sendSuccess(res, updated, "Partner payout profile updated successfully");
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error("[PartnerPayoutProfileController.updateProfile] Unexpected error:", err?.message || err);
      sendError(res, "Failed to update partner payout profile", 500);
    }
  }

  /**
   * GET /api/partner/payout-profile/verification-status
   * Retrieves safe KYC and bank verification statuses without encrypted or hash columns.
   */
  static async getVerificationStatus(
    req: PartnerAuthenticatedRequest,
    res: Response,
    deps?: PartnerPayoutProfileDeps
  ): Promise<void> {
    try {
      const partnerId = req.partner?.id;
      if (!partnerId) {
        sendError(res, "Partner authorization context missing", 403, PAYOUT_ERROR_CODES.PARTNER_INACTIVE);
        return;
      }

      const status = await PartnerPayoutProfileService.getVerificationStatus(partnerId, deps);
      sendSuccess(res, status, "Partner verification status retrieved successfully");
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error("[PartnerPayoutProfileController.getVerificationStatus] Unexpected error:", err?.message || err);
      sendError(res, "Failed to retrieve partner verification status", 500);
    }
  }
}
