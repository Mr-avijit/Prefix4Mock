// backend/src/middleware/entitlement.middleware.ts
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "../types";
import { EntitlementService } from "../services/entitlement.service";
import { sendError } from "../utils/response";
import { logger } from "../utils/logger";

/**
 * Hardened Assessment Entitlement Middleware Guard.
 * Evaluates authoritative entitlement via EntitlementService before allowing
 * a user to register for, start, or create a mock/quiz assessment attempt.
 *
 * Enforces:
 * - Admin exemption (administrators bypass entitlement gating).
 * - Verified active paid subscription OR active non-expired, non-locked trial.
 * - Rejection of expired trials (TRIAL_TIME_EXPIRED) with 402 Payment Required.
 * - Rejection of exhausted trial quotas (TRIAL_QUOTA_LOCKED) with 402 Payment Required.
 * - Student & Aspirant program boundary isolation.
 */
export function requireAssessmentAccess(sessionType?: "mock" | "quiz") {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user || !req.user.id) {
      sendError(res, "Authorization required. Please log in.", 401);
      return;
    }

    // Administrators bypass entitlement gating
    if (req.user.role === "admin") {
      return next();
    }

    try {
      const mockId = req.params.mockId || req.body?.mockId || (req.query?.mockId as string) || undefined;
      const targetSessionType = sessionType || req.body?.sessionType || "mock";

      const entitlement = await EntitlementService.resolveEntitlement(
        req.user.id,
        req.user.role,
        mockId,
        targetSessionType
      );

      if (!entitlement.isAuthorized) {
        logger.warn(
          `[requireAssessmentAccess] User ${req.user.id} (${req.user.role}) denied assessment access: ${entitlement.rejectionReasonCode} - ${entitlement.rejectionMessage}`
        );

        const isPaymentRequired =
          entitlement.rejectionReasonCode === "TRIAL_TIME_EXPIRED" ||
          entitlement.rejectionReasonCode === "TRIAL_QUOTA_LOCKED" ||
          entitlement.rejectionReasonCode === "NO_ACTIVE_ENTITLEMENT" ||
          entitlement.rejectionReasonCode === "EXPERT_SUBSCRIPTION_REQUIRED" ||
          entitlement.rejectionReasonCode === "TRIAL_DISABLED";

        const statusCode = isPaymentRequired ? 402 : 403;

        res.status(statusCode).json({
          success: false,
          error: entitlement.rejectionMessage || "Subscription or active trial required.",
          code: entitlement.rejectionReasonCode,
          isLocked: true,
          lockReason: entitlement.lockedReason || entitlement.rejectionReasonCode,
          trialExpired: entitlement.rejectionReasonCode === "TRIAL_TIME_EXPIRED",
          quotaExhausted: entitlement.rejectionReasonCode === "TRIAL_QUOTA_LOCKED",
          ageClassification: (entitlement as any).minorEligibility?.ageClassification,
          guardianWorkflowStatus: (entitlement as any).minorEligibility?.guardianWorkflowStatus,
        });
        return;
      }

      // Attach authoritative entitlement for downstream controller handlers
      (req as any).entitlement = entitlement;
      next();
    } catch (err: any) {
      logger.error("[requireAssessmentAccess] Unexpected entitlement resolution error:", err.message || err);
      sendError(res, "Failed to verify assessment access eligibility.", 500);
    }
  };
}

