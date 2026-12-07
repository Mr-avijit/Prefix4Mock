// backend/src/middleware/payout-auth.middleware.ts
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "../types";
import { requireAdmin } from "./admin-auth.middleware";
import { PayoutCapability, PayoutRbacService } from "../services/payout-rbac.service";
import { PAYOUT_ERROR_CODES, PartnerPayoutDomainError, sendPayoutErrorResponse } from "../validators/partner-payout.schema";
import { sendError } from "../utils/response";

export interface PayoutAuthorizedRequest extends AuthenticatedRequest {
  payoutAuth?: {
    userId: string;
    roles: string[];
    capabilities: PayoutCapability[];
  };
}

/**
 * Reusable fail-closed Express middleware requiring verified Admin authentication
 * plus one or more fine-grained financial payout capabilities resolved server-side
 * (never trusted from client headers/body).
 */
export function requirePayoutCapability(...required: PayoutCapability[]) {
  const guard = async (
    req: PayoutAuthorizedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        sendError(res, "Authorization required. Please log in.", 401);
        return;
      }

      const authCtx = await PayoutRbacService.assertHasCapabilities(userId, required);
      req.payoutAuth = {
        userId: authCtx.userId,
        roles: authCtx.roles,
        capabilities: authCtx.capabilities,
      };
      next();
    } catch (err: any) {
      if (err && typeof err === "object" && typeof err.diagnosticCode === "string") {
        res.setHeader("X-Rbac-Diagnostic-Code", err.diagnosticCode);
      }
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      sendError(res, "Forbidden: Payout authorization check failed.", 403, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);
    }
  };

  return [...requireAdmin, guard];
}
