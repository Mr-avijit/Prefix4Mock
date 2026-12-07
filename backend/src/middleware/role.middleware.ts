import { Response, NextFunction } from "express";
import { AuthenticatedRequest, UserRole } from "../types";
import { sendError } from "../utils/response";

/**
 * Role authorization guard middleware.
 */
export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, "Unauthorized", 401);
      return;
    }

    if (req.user.isPartnerOnly || !allowedRoles.includes(req.user.role)) {
      sendError(res, `Forbidden: Requires one of [${allowedRoles.join(", ")}] permissions`, 403);
      return;
    }

    next();
  };
}
