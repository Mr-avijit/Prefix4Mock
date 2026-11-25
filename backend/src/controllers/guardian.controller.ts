import { Request, Response } from "express";
import { AuthenticatedRequest } from "../types";
import { GuardianVerificationService } from "../services/guardian-verification.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class GuardianController {
  private static getClientIp(req: Request): string {
    const forwarded = req.headers["x-forwarded-for"];
    if (typeof forwarded === "string") {
      return forwarded.split(",")[0].trim();
    }
    return req.socket?.remoteAddress || "127.0.0.1";
  }

  /**
   * POST /api/guardian/initiate
   * Register or update guardian contact and dispatch OTP challenge.
   */
  static async initiateVerification(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      // IDOR Protection: Caller can only initiate for their own account
      const requestedMinorId = req.body.minorUserId || req.body.minor_user_id;
      if (requestedMinorId && requestedMinorId !== req.user.id) {
        sendError(res, "Forbidden: You may only initiate guardian verification for your own account.", 403);
        return;
      }

      const minorUserId = req.user.id;
      const guardianName = req.body.guardianName || req.body.guardian_name;
      const relationship = req.body.relationship;
      const contactEmail = req.body.contactEmail || req.body.contact_email;
      const contactPhone = req.body.contactPhone || req.body.contact_phone;

      const clientIp = GuardianController.getClientIp(req);
      const userAgent = req.headers["user-agent"] || "";

      const result = await GuardianVerificationService.initiateVerification({
        minorUserId,
        guardianName,
        relationship,
        contactEmail,
        contactPhone,
        clientIp,
        userAgent,
        actorUserId: req.user.id,
        actorRole: req.user.role,
      });

      if (!result.success) {
        const statusCode =
          result.error === "FORBIDDEN_ADULT"
            ? 403
            : result.error === "AGE_UNKNOWN_DOB_REQUIRED" ||
              result.error === "INVALID_NAME" ||
              result.error === "INVALID_RELATIONSHIP" ||
              result.error === "CONTACT_REQUIRED" ||
              result.error === "INVALID_EMAIL" ||
              result.error === "INVALID_PHONE"
            ? 400
            : result.error === "COOLDOWN_ACTIVE"
            ? 429
            : 500;

        sendError(res, result.message || "Failed to initiate guardian verification.", statusCode);
        return;
      }

      sendSuccess(res, result, "Guardian verification challenge issued successfully.", 200);
    } catch (err: any) {
      logger.error("[GuardianController.initiateVerification] Error:", err.message || err);
      sendError(res, "An unexpected error occurred while initiating guardian verification.", 500);
    }
  }

  /**
   * POST /api/guardian/resend
   * Resend verification OTP challenge to guardian contact.
   */
  static async resendVerification(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const requestedMinorId = req.body.minorUserId || req.body.minor_user_id;
      if (requestedMinorId && requestedMinorId !== req.user.id) {
        sendError(res, "Forbidden: You may only request resends for your own account.", 403);
        return;
      }

      const minorUserId = req.user.id;
      const status = await GuardianVerificationService.getWorkflowStatus(minorUserId);

      if (!status.relationship) {
        sendError(res, "No guardian contact information on file. Please initiate verification first.", 400);
        return;
      }

      const clientIp = GuardianController.getClientIp(req);
      const userAgent = req.headers["user-agent"] || "";

      const result = await GuardianVerificationService.initiateVerification({
        minorUserId,
        guardianName: status.relationship.guardianName,
        relationship: status.relationship.relationshipType,
        contactEmail: status.relationship.contactType === "email" ? (req.body.contactEmail || undefined) : undefined,
        contactPhone: status.relationship.contactType === "phone" ? (req.body.contactPhone || undefined) : undefined,
        clientIp,
        userAgent,
        actorUserId: req.user.id,
        actorRole: req.user.role,
      });

      if (!result.success) {
        const statusCode = result.error === "COOLDOWN_ACTIVE" ? 429 : 400;
        sendError(res, result.message || "Unable to resend verification code.", statusCode);
        return;
      }

      sendSuccess(res, result, "Verification code resent successfully.", 200);
    } catch (err: any) {
      logger.error("[GuardianController.resendVerification] Error:", err.message || err);
      sendError(res, "An unexpected error occurred while resending verification code.", 500);
    }
  }

  /**
   * POST /api/guardian/verify
   * Verifies the 6-digit OTP code against the active challenge and dispatches guardian consent link.
   */
  static async verifyContact(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const requestedMinorId = req.body.minorUserId || req.body.minor_user_id;
      if (requestedMinorId && requestedMinorId !== req.user.id) {
        sendError(res, "Forbidden: You may only verify guardian contact for your own account.", 403);
        return;
      }

      const minorUserId = req.user.id;
      const otpToken = req.body.otpToken || req.body.otp || req.body.token || req.body.code;

      if (!otpToken) {
        sendError(res, "Verification code is required.", 400);
        return;
      }

      const clientIp = GuardianController.getClientIp(req);
      const userAgent = req.headers["user-agent"] || "";

      const result = await GuardianVerificationService.verifyGuardianContact({
        minorUserId,
        otpToken,
        clientIp,
        userAgent,
        actorUserId: req.user.id,
        actorRole: req.user.role,
      });

      if (!result.success) {
        const statusCode =
          result.error === "NOT_FOUND" || result.error === "NO_ACTIVE_CHALLENGE"
            ? 404
            : result.error === "EXPIRED"
            ? 410
            : result.error === "MAX_ATTEMPTS_EXCEEDED"
            ? 429
            : 400;

        sendError(res, result.message || "Verification failed.", statusCode);
        return;
      }

      sendSuccess(res, result, result.message || "Guardian contact channel successfully verified.", 200);
    } catch (err: any) {
      logger.error("[GuardianController.verifyContact] Error:", err.message || err);
      sendError(res, "An unexpected error occurred during contact verification.", 500);
    }
  }

  /**
   * GET /api/guardian/status
   * Retrieves the current guardian verification and consent workflow status.
   * Safe for minor account: never returns consent authorization tokens or secret hashes.
   */
  static async getWorkflowStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const minorUserId = req.user.id;
      const status = await GuardianVerificationService.getWorkflowStatus(minorUserId);

      sendSuccess(res, status, "Guardian workflow status retrieved successfully.", 200);
    } catch (err: any) {
      logger.error("[GuardianController.getWorkflowStatus] Error:", err.message || err);
      sendError(res, "Failed to retrieve guardian workflow status.", 500);
    }
  }

  /**
   * POST /api/guardian/consent
   * REJECTED DIRECT ACTION: Minor accounts are strictly prevented from self-consenting.
   */
  static async submitConsent(req: AuthenticatedRequest, res: Response): Promise<void> {
    sendError(
      res,
      "Guardian consent cannot be granted directly from the minor account session. It requires the guardian's verified authorization link.",
      403
    );
  }

  /**
   * GET/POST /api/guardian/consent-session
   * Public endpoint accessed by the guardian using their secure consent link token.
   * Supports both GET (query param) and POST (JSON body) to prevent token leakage in HTTP access logs.
   */
  static async getConsentSession(req: Request, res: Response): Promise<void> {
    try {
      const token = (req.body?.token || req.query?.token) as string;
      if (!token || typeof token !== "string" || !token.trim()) {
        sendError(res, "Consent authorization token is required.", 400);
        return;
      }

      const session = await GuardianVerificationService.getConsentSessionByToken(token);
      if (!session.valid) {
        const statusCode =
          session.error === "TOKEN_EXPIRED"
            ? 410
            : session.error === "TOKEN_ALREADY_USED"
            ? 409
            : session.error === "TOKEN_NOT_FOUND" || session.error === "TOKEN_INVALIDATED"
            ? 404
            : 400;

        sendError(res, session.message || "Invalid consent link.", statusCode);
        return;
      }

      sendSuccess(res, session.sessionData, "Guardian consent session retrieved successfully.", 200);
    } catch (err: any) {
      logger.error("[GuardianController.getConsentSession] Error:", err.message || err);
      sendError(res, "Failed to retrieve guardian consent session.", 500);
    }
  }

  /**
   * POST /api/guardian/consent-action
   * Public endpoint for the guardian to explicitly GRANT or DECLINE consent.
   * Authorized strictly by single-use guardian token.
   */
  static async processConsentAction(req: Request, res: Response): Promise<void> {
    try {
      const { token, action, affirmativeAgreement, reason } = req.body;

      if (!token) {
        sendError(res, "Guardian authorization token is required.", 400);
        return;
      }

      if (action !== "GRANT" && action !== "DECLINE") {
        sendError(res, "Valid action is required: GRANT or DECLINE.", 400);
        return;
      }

      const clientIp = GuardianController.getClientIp(req);
      const userAgent = req.headers["user-agent"] || "";

      const result = await GuardianVerificationService.processGuardianConsentAction({
        rawToken: token,
        action,
        affirmativeAgreement: Boolean(affirmativeAgreement),
        reason,
        clientIp,
        userAgent,
      });

      if (!result.success) {
        const statusCode =
          result.error === "AFFIRMATIVE_ACTION_REQUIRED"
            ? 400
            : result.error === "TOKEN_EXPIRED"
            ? 410
            : result.error === "TOKEN_ALREADY_CONSUMED"
            ? 409
            : result.error === "INVALID_TOKEN" || result.error === "TOKEN_INVALIDATED"
            ? 403
            : 500;

        sendError(res, result.message || "Failed to process guardian consent action.", statusCode);
        return;
      }

      sendSuccess(res, result, result.message || "Guardian action processed successfully.", 200);
    } catch (err: any) {
      logger.error("[GuardianController.processConsentAction] Error:", err.message || err);
      sendError(res, "An unexpected error occurred while processing guardian consent action.", 500);
    }
  }

  /**
   * POST /api/guardian/revoke
   * Revoke existing guardian consent.
   */
  static async revokeConsent(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const requestedMinorId = req.body.minorUserId || req.body.minor_user_id;
      if (requestedMinorId && requestedMinorId !== req.user.id) {
        sendError(res, "Forbidden: You may only revoke consent for your own account.", 403);
        return;
      }

      const minorUserId = req.user.id;
      const reason = req.body.reason || "Revoked by user or guardian request";

      const clientIp = GuardianController.getClientIp(req);
      const userAgent = req.headers["user-agent"] || "";

      const result = await GuardianVerificationService.revokeConsent({
        minorUserId,
        rawGuardianToken: req.body.token,
        reason,
        clientIp,
        userAgent,
        actorUserId: req.user.id,
        actorRole: req.user.role,
      });

      if (!result.success) {
        const statusCode = result.error === "NO_CONSENT_FOUND" ? 404 : 400;
        sendError(res, result.message || "Failed to revoke guardian consent.", statusCode);
        return;
      }

      sendSuccess(res, result, result.message || "Guardian consent revoked successfully.", 200);
    } catch (err: any) {
      logger.error("[GuardianController.revokeConsent] Error:", err.message || err);
      sendError(res, "An unexpected error occurred while revoking guardian consent.", 500);
    }
  }
}
