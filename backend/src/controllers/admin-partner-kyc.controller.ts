// backend/src/controllers/admin-partner-kyc.controller.ts
import { Response } from "express";
import { PayoutAuthorizedRequest } from "../middleware/payout-auth.middleware";
import { AdminPartnerKycDeps, AdminPartnerKycService } from "../services/admin-partner-kyc.service";
import { PAYOUT_CAPABILITIES } from "../services/payout-rbac.service";
import { sendError, sendSuccess } from "../utils/response";
import { logger } from "../utils/logger";
import {
  AdminPartnerKycProfileParamsSchema,
  AdminPartnerKycQueueQuerySchema,
  PAYOUT_ERROR_CODES,
  PartnerPayoutDomainError,
  PayoutUuidSchema,
  createSafeZodValidationError,
  sendPayoutErrorResponse,
} from "../validators/partner-payout.schema";

function applySensitiveNoStoreHeaders(res: Response): void {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
}

function assertTrustedKycViewerContext(req: PayoutAuthorizedRequest): boolean {
  if (!req.user?.id || !req.payoutAuth?.userId) {
    return false;
  }
  const userUuid = PayoutUuidSchema.safeParse(req.user.id);
  const authUuid = PayoutUuidSchema.safeParse(req.payoutAuth.userId);
  if (!userUuid.success || !authUuid.success) {
    return false;
  }
  if (userUuid.data.toLowerCase() !== authUuid.data.toLowerCase()) {
    return false;
  }
  return Array.isArray(req.payoutAuth.capabilities) &&
    req.payoutAuth.capabilities.includes(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW);
}

/**
 * Policy-neutral, strictly read-only Controller for Admin Partner KYC Queue & Detail views (P2C.4B.2C).
 * Derives authorization exclusively from server-verified `req.user` / `req.payoutAuth`.
 */
export class AdminPartnerKycController {
  /**
   * GET /api/admin/partners/kyc
   */
  static async listKycQueue(
    req: PayoutAuthorizedRequest,
    res: Response,
    deps?: AdminPartnerKycDeps
  ): Promise<void> {
    applySensitiveNoStoreHeaders(res);

    try {
      if (!assertTrustedKycViewerContext(req)) {
        sendError(
          res,
          "Forbidden: Insufficient payout permissions (missing: PAYOUT_KYC_VIEW).",
          403,
          PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );
        return;
      }

      const parsedQuery = AdminPartnerKycQueueQuerySchema.safeParse(req.query ?? {});
      if (!parsedQuery.success) {
        sendPayoutErrorResponse(res, createSafeZodValidationError(parsedQuery.error));
        return;
      }

      const result = await AdminPartnerKycService.listKycQueue(parsedQuery.data, deps);
      sendSuccess(res, result, "Admin partner KYC queue retrieved successfully");
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error("[AdminPartnerKycController.listKycQueue] Unexpected error:", err?.message || err);
      sendError(res, "Failed to retrieve partner KYC queue", 500);
    }
  }

  /**
   * GET /api/admin/partners/kyc/:profileId
   */
  static async getKycDetail(
    req: PayoutAuthorizedRequest,
    res: Response,
    deps?: AdminPartnerKycDeps
  ): Promise<void> {
    applySensitiveNoStoreHeaders(res);

    try {
      if (!assertTrustedKycViewerContext(req)) {
        sendError(
          res,
          "Forbidden: Insufficient payout permissions (missing: PAYOUT_KYC_VIEW).",
          403,
          PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
        );
        return;
      }

      const parsedParams = AdminPartnerKycProfileParamsSchema.safeParse(req.params ?? {});
      if (!parsedParams.success) {
        sendPayoutErrorResponse(res, createSafeZodValidationError(parsedParams.error));
        return;
      }

      const detail = await AdminPartnerKycService.getKycDetail(parsedParams.data.profileId, deps);
      sendSuccess(res, detail, "Admin partner KYC profile retrieved successfully");
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      logger.error("[AdminPartnerKycController.getKycDetail] Unexpected error:", err?.message || err);
      sendError(res, "Failed to retrieve partner KYC profile", 500);
    }
  }
}
