import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "../types";
import { query } from "../config/db";
import { sendError } from "../utils/response";
import { logger } from "../utils/logger";

/**
 * Mandatory Onboarding Access Gate Middleware.
 * Enforces that non-admin users (Student, Aspirant, Expert) MUST have completed onboarding
 * before accessing any protected role dashboard APIs.
 *
 * Checks authoritative database state from public.user_profiles.
 * Admin role is explicitly exempt as admin has no onboarding wizard.
 */
export async function requireOnboardingComplete(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user) {
    sendError(res, "Authorization required. Please log in.", 401);
    return;
  }

  // Admins bypass onboarding gate
  if (req.user.role === "admin") {
    return next();
  }

  try {
    const result = await query<{ onboarding_completed: boolean }>(
      `SELECT onboarding_completed FROM public.user_profiles WHERE user_id = $1`,
      [req.user.id]
    );

    const isCompleted = result.rows.length > 0 && Boolean(result.rows[0].onboarding_completed);

    if (!isCompleted) {
      sendError(
        res,
        "Onboarding incomplete. Please complete your profile setup before accessing dashboard resources.",
        403
      );
      return;
    }

    // Synchronize req.user claim for downstream handlers
    req.user.onboardingCompleted = true;
    next();
  } catch (err: any) {
    logger.error("[requireOnboardingComplete] Error verifying onboarding state:", err.message || err);
    sendError(res, "Failed to verify onboarding authorization status.", 500);
  }
}
