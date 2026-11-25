// backend/src/middleware/expert-approval.middleware.ts
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "../types";
import { query } from "../config/db";
import { sendError } from "../utils/response";
import { logger } from "../utils/logger";

/**
 * Checks authoritative dual-table approval status for an expert user:
 * 1. public.users.account_status must be 'active' or 'approved'
 * 2. public.expert_profiles.verification_status must be 'approved' or 'verified'
 * Administrators are strictly exempt from expert credential requirements.
 */
export async function checkExpertApprovalStatus(
  userId: string,
  role: string
): Promise<{ approved: boolean; reason?: string }> {
  if (role === "admin") {
    return { approved: true };
  }

  if (role !== "expert") {
    return {
      approved: false,
      reason: "Expert or administrator credentials required.",
    };
  }

  try {
    // 1. Verify user account_status in public.users
    const userRes = await query<{ account_status: string }>(
      `SELECT account_status FROM public.users WHERE id = $1`,
      [userId]
    );

    if (userRes.rows.length === 0) {
      return { approved: false, reason: "User account not found." };
    }

    const userStatus = userRes.rows[0]?.account_status?.toLowerCase();
    if (userStatus === "pending") {
      return {
        approved: false,
        reason: "Your expert account is pending administrator review and approval.",
      };
    }

    if (userStatus === "suspended" || userStatus === "blocked" || userStatus === "rejected" || userStatus === "deleted") {
      return {
        approved: false,
        reason: "Your expert account has been suspended or rejected.",
      };
    }

    if (userStatus !== "active" && userStatus !== "approved") {
      return {
        approved: false,
        reason: "Your expert account is not active.",
      };
    }

    // 2. Verify expert_profiles verification_status
    const expertRes = await query<{ verification_status: string }>(
      `SELECT verification_status FROM public.expert_profiles WHERE user_id = $1`,
      [userId]
    );

    if (expertRes.rows.length === 0) {
      return {
        approved: false,
        reason: "Expert profile not found. Please complete your expert onboarding.",
      };
    }

    const verifStatus = expertRes.rows[0]?.verification_status?.toLowerCase();
    if (verifStatus === "pending") {
      return {
        approved: false,
        reason: "Your expert credentials are pending verification. Authoring features remain locked until an administrator approves your profile.",
      };
    }

    if (verifStatus === "rejected") {
      return {
        approved: false,
        reason: "Your expert credentials verification has been rejected by an administrator.",
      };
    }

    if (verifStatus !== "approved" && verifStatus !== "verified") {
      return {
        approved: false,
        reason: "Expert profile verification is required before authoring or modifying educational content.",
      };
    }

    return { approved: true };
  } catch (err: any) {
    logger.error("[checkExpertApprovalStatus] Error verifying expert approval:", err.message || err);
    return {
      approved: false,
      reason: "Failed to verify expert credential status.",
    };
  }
}

/**
 * Hardened Expert Approval Middleware Guard.
 * Blocks unapproved, pending, or rejected experts from authoring or mutating
 * questions, mock sessions, media assets, and library resources.
 */
export async function requireExpertApproved(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user || !req.user.id) {
    sendError(res, "Authorization required. Please log in.", 401);
    return;
  }

  const { approved, reason } = await checkExpertApprovalStatus(req.user.id, req.user.role);

  if (!approved) {
    sendError(res, reason || "Expert approval required.", 403);
    return;
  }

  next();
}

