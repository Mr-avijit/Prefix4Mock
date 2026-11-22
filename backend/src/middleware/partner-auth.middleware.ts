// backend/src/middleware/partner-auth.middleware.ts
import { Response, NextFunction } from "express";
import { PartnerAuthenticatedRequest } from "../types";
import { requireAuth } from "./auth.middleware";
import { PartnerService } from "../services/partner.service";
import { getDbPool } from "../config/db";
import { sendError } from "../utils/response";
import { logger } from "../utils/logger";

/**
 * Hardened Partner Authorization Guard Middleware.
 * Strictly verifies authenticated user identity and resolves presence in public.partners.
 * Enforces Fail-Closed security:
 *   - Unauthenticated -> 401
 *   - Non-partner -> 403 Forbidden
 *   - Paused partner -> 403 Forbidden (access restricted per fail-closed policy)
 *   - Suspended partner -> 403 Forbidden
 *   - Terminated partner -> 403 Forbidden (permanently denied)
 *   - Active partner -> 200, attaches verified req.partner context
 *   - Unmigrated schema -> 503 SCHEMA_MIGRATION_REQUIRED
 */
export async function verifyPartnerAuthorization(
  req: PartnerAuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user || !req.user.id) {
    sendError(res, "Authorization required. Please log in.", 401);
    return;
  }

  // 1. Schema compatibility check (Migration 0063 readiness)
  try {
    const readiness = await PartnerService.checkSchemaCompatibility();
    if (!readiness.compatible) {
      if (readiness.status === "incompatible") {
        res.status(503).json({
          success: false,
          error: "Partner workspace is currently unavailable: database schema migration 0063 is required.",
          code: "SCHEMA_MIGRATION_REQUIRED",
          missingElements: readiness.missingElements,
        });
        return;
      }
      if (readiness.status === "operational_error") {
        res.status(503).json({
          success: false,
          error: "Partner authorization check temporarily unavailable due to operational database error.",
          code: "DATABASE_UNAVAILABLE",
        });
        return;
      }
    }
  } catch (schemaErr: any) {
    logger.error("[partnerAuth] Error checking schema compatibility:", schemaErr.message || schemaErr);
    sendError(res, "Partner authorization check temporarily unavailable", 503);
    return;
  }

  // 2. Resolve Partner record for authenticated user ID
  try {
    // Check mock store for testing environments
    const mockStore = (PartnerService as any).mockStoreOverride;
    let partner: any = null;

    if (mockStore) {
      for (const p of mockStore.partners.values()) {
        if (p.user_id === req.user.id) {
          partner = p;
          break;
        }
      }
    } else {
      const pool = getDbPool();
      const dbRes = await pool.query(
        `SELECT id, user_id, partner_code, display_name, contact_email, contact_phone,
                share_percentage, status, created_at
         FROM public.partners
         WHERE user_id = $1
         LIMIT 1`,
        [req.user.id]
      );
      if (dbRes.rowCount && dbRes.rowCount > 0) {
        partner = dbRes.rows[0];
      }
    }

    // 3. User is not a registered partner
    if (!partner) {
      logger.warn(`[partnerAuth] Access denied: User ${req.user.id} has no partner designation.`);
      sendError(res, "Forbidden: Verified Partner profile required.", 403);
      return;
    }

    // 4. Status-based access evaluation (Fail-closed)
    if (partner.status === "terminated") {
      logger.warn(`[partnerAuth] Access denied: Partner ${partner.id} contract is permanently terminated.`);
      sendError(res, "Forbidden: Partner contract is permanently terminated.", 403);
      return;
    }

    if (partner.status === "suspended") {
      logger.warn(`[partnerAuth] Access denied: Partner ${partner.id} is suspended.`);
      sendError(res, "Forbidden: Partner account is currently suspended.", 403);
      return;
    }

    if (partner.status === "paused") {
      logger.warn(`[partnerAuth] Access denied: Partner ${partner.id} is temporarily paused.`);
      sendError(res, "Forbidden: Partner account is temporarily paused.", 403);
      return;
    }

    if (partner.status !== "active") {
      logger.warn(`[partnerAuth] Access denied: Partner ${partner.id} has invalid status '${partner.status}'.`);
      sendError(res, "Forbidden: Partner account is not active.", 403);
      return;
    }

    // 5. Attach strictly verified Partner context to request
    req.partner = {
      id: partner.id,
      userId: partner.user_id,
      partnerCode: partner.partner_code,
      displayName: partner.display_name,
      contactEmail: partner.contact_email,
      contactPhone: partner.contact_phone || null,
      sharePercentage: Number(partner.share_percentage),
      status: partner.status,
      createdAt: partner.created_at,
    };

    return next();
  } catch (err: any) {
    logger.error("[partnerAuth] Error verifying partner authorization:", err.message || err);
    sendError(res, "Partner authorization check failed", 500);
  }
}

export const requirePartner = [requireAuth, verifyPartnerAuthorization];
