// backend/src/middleware/admin-auth.middleware.ts
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "../types";
import { requireAuth } from "./auth.middleware";
import { getPrismaClient } from "../config/prisma";
import { config } from "../config/env";
import { sendError } from "../utils/response";
import { logger } from "../utils/logger";

/**
 * Hardened Admin Authorization Guard Middleware.
 * Strictly verifies authenticated user identity AND verifies presence in public.admin_profiles or public.user_roles.
 * Enforces Fail-Closed security: in production, verified database authorization is strictly mandatory.
 */
export async function verifyAdminAuthorization(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user || !req.user.id) {
    sendError(res, "Authorization required. Please log in.", 401);
    return;
  }

  // 1. Role check on verified session token identity
  if (req.user.role !== "admin") {
    logger.warn(`[adminAuth] Access denied for user ${req.user.id} with role '${req.user.role}'. Admin role required.`);
    sendError(res, "Forbidden: Administrative access required.", 403);
    return;
  }

  // Fast-Path: Request-level deduplication
  // If database admin authorization was already freshly verified in session verification during this request
  if (req.user.isAdminVerified) {
    return next();
  }

  // 2. Strict Database Verification against public.admin_profiles and user_roles
  try {
    const prisma = getPrismaClient();
    const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.user.id);

    if (isValidUuid) {
      // Check admin_profiles table first
      const adminProfile = await prisma.admin_profiles.findFirst({
        where: { user_id: req.user.id },
        select: { id: true, admin_level: true },
      }).catch((dbErr: any) => {
        logger.warn(`[adminAuth] Notice checking admin_profiles: ${dbErr?.message || dbErr}`);
        return null;
      });

      if (adminProfile) {
        req.user.adminProfile = adminProfile;
        return next();
      }

      // Check user_roles table joined with roles
      const userRole = await prisma.user_roles.findFirst({
        where: {
          user_id: req.user.id,
          roles: { code: "admin" },
        },
        select: { id: true },
      }).catch((dbErr: any) => {
        logger.warn(`[adminAuth] Notice checking user_roles: ${dbErr?.message || dbErr}`);
        return null;
      });

      if (userRole) {
        return next();
      }
    }

    // Fail-Closed Policy: In production, database verification is strictly mandatory.
    // Stale JWT claims without current database record are rejected.
    const isProduction = config.NODE_ENV === "production" || process.env.NODE_ENV === "production";
    if (isProduction) {
      logger.warn(`[adminAuth] Production access denied: User ${req.user.id} lacks verified database admin role.`);
      sendError(res, "Forbidden: Verified admin privileges required.", 403);
      return;
    }

    // In local development or isolated testing environments with mock IDs:
    if (req.user.role === "admin") {
      logger.info(`[adminAuth] Dev/Test environment: Admin role accepted from authenticated session for ${req.user.id}`);
      return next();
    }

    logger.warn(`[adminAuth] User ${req.user.id} has admin role claim but lacks an active admin profile.`);
    sendError(res, "Forbidden: Verified admin profile not found.", 403);
    return;
  } catch (err: any) {
    logger.error("[adminAuth] Error verifying admin profile:", err.message || err);
    const isProduction = config.NODE_ENV === "production" || process.env.NODE_ENV === "production";
    if (!isProduction && req.user.role === "admin") {
      return next();
    }
    sendError(res, "Forbidden: Administrative authorization check failed.", 403);
  }
}

export const requireAdmin = [requireAuth, verifyAdminAuthorization];



