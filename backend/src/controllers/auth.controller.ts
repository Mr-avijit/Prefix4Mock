import { Request, Response } from "express";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { query, getDbPool } from "../config/db";
import { prisma } from "../config/prisma";
import { EmailService } from "../services/email.service";
import { GoogleAuthService } from "../services/google-auth.service";
import { SessionService } from "../services/session.service";
import { OtpService } from "../services/otp.service";
import { PartnerService } from "../services/partner.service";
import { ReferralService } from "../services/referral.service";
import { AgeClassificationService } from "../services/age-classification.service";
import { PayoutRbacService } from "../services/payout-rbac.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";
import { AuthenticatedRequest, AuthenticatedUser, UserRole } from "../types";
import { config } from "../config/env";

function maskEmail(email: string): string {
  if (!email || !email.includes("@")) return "***";
  const [local, domain] = email.split("@");
  const visible = local.length <= 2 ? local[0] || "*" : `${local.slice(0, 2)}***`;
  return `${visible}@${domain}`;
}

const pgUuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pgUuid = (msg: string) => z.string().regex(pgUuidRegex, msg);

export function resolveAuthDashboardContext(params: {
  sessionRole?: string | null;
  isPartnerOnly?: boolean;
  roleCodes: string[];
  isPartner: boolean;
  partnerStatus: string | null;
}): {
  activeRole: string | null;
  defaultDashboard: string;
  availableDashboards: string[];
} {
  const { sessionRole, isPartnerOnly, roleCodes, isPartner, partnerStatus } = params;
  const partnerOnlyAccount = Boolean(isPartnerOnly || (roleCodes.length === 0 && isPartner));
  const isAdmin = !partnerOnlyAccount && (sessionRole === "admin" || roleCodes.includes("admin"));
  const isExpert = !partnerOnlyAccount && (sessionRole === "expert" || roleCodes.includes("expert"));
  const isStudent = !partnerOnlyAccount && (sessionRole === "student" || roleCodes.includes("student"));
  const isAspirant = !partnerOnlyAccount && (sessionRole === "aspirant" || roleCodes.includes("aspirant"));
  const isPartnerActive = isPartner && partnerStatus === "active";

  let defaultDashboard: string;
  const availableDashboards: string[] = [];

  if (isAdmin) {
    // Rule A: Admin Dashboard is always default for Admin
    defaultDashboard = "admin";
    availableDashboards.push("admin");
    if (isPartnerActive) availableDashboards.push("partner");
  } else if (isExpert) {
    // Rule D: Expert + Partner -> Expert Dashboard MUST remain default login destination
    // Rule B: Expert only -> Expert Dashboard
    defaultDashboard = "expert";
    availableDashboards.push("expert");
    if (isPartnerActive) availableDashboards.push("partner");
  } else if (partnerOnlyAccount && isPartner) {
    // Rule C: Mode A Partner-Only user -> Dedicated Partner Dashboard without Student/Expert leakage
    defaultDashboard = "partner";
    if (isPartnerActive) {
      availableDashboards.push("partner");
    }
  } else if (isPartnerActive) {
    // Rule C: Active Partner without Expert role -> Dedicated Partner Dashboard
    defaultDashboard = "partner";
    availableDashboards.push("partner");
    if (isStudent) availableDashboards.push("student");
    if (isAspirant) availableDashboards.push("aspirant");
  } else if (isStudent) {
    defaultDashboard = "student";
    availableDashboards.push("student");
  } else if (isAspirant) {
    defaultDashboard = "aspirant";
    availableDashboards.push("aspirant");
  } else {
    defaultDashboard = sessionRole || "student";
    availableDashboards.push(defaultDashboard);
  }

  return {
    activeRole: partnerOnlyAccount && isPartner ? "partner" : sessionRole || defaultDashboard,
    defaultDashboard,
    availableDashboards,
  };
}

export class AuthController {
  /**
   * POST /api/auth/email/send-otp (and alias /api/auth/otp/send)
   * Native Backend Email OTP Generation and SMTP Delivery.
   * Completely decoupled from Supabase Auth / GoTrue.
   */
  static async sendEmailOtp(req: Request, res: Response): Promise<void> {
    try {
      const { email, isSignUp, purpose: rawPurpose } = req.body;
      if (!email || typeof email !== "string") {
        sendError(res, "A valid email address is required.", 400);
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(normalizedEmail)) {
        sendError(res, "Please enter a valid email address.", 400);
        return;
      }

      const purpose: "signin" | "signup" = rawPurpose === "signup" || isSignUp ? "signup" : "signin";
      const ip = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
      const userAgent = (req.headers["user-agent"] as string) || "";

      // Check user existence directly via pg.Pool (Enumeration-safe)
      const { rows: userRows } = await query(
        `SELECT id, account_status, email_verified_at FROM public.users WHERE LOWER(email) = $1 LIMIT 1`,
        [normalizedEmail]
      );
      const existingUser = userRows[0] || null;
      const userExists = !!existingUser;

      // If user attempts sign-in for a non-existent email, prevent enumeration by returning a generic success,
      // but do not dispatch an OTP email to the non-existent user.
      if (!userExists && purpose === "signin") {
        logger.info(`[sendEmailOtp] Simulated OTP send to unregistered email (enumeration safety): ${maskEmail(normalizedEmail)}`);
        // Return standard success structure
        sendSuccess(
          res,
          {
            requiresOtp: true,
            otpLength: 6,
            resendCooldown: 60,
            expiresInSeconds: 300,
          },
          "If an account exists with this email, a verification code has been sent."
        );
        return;
      }

      // Issue cryptographic OTP challenge in backend database
      const challenge = await OtpService.issueOtpChallenge({
        email: normalizedEmail,
        purpose,
        ip,
        userAgent,
      });

      if (!challenge.success) {
        if (challenge.error === "cooldown") {
          sendError(res, challenge.message || "Please wait before requesting another verification code.", 429);
          return;
        }
        if (challenge.error === "email_rate_limit" || challenge.error === "ip_rate_limit") {
          sendError(res, challenge.message || "Too many verification requests. Please try again later.", 429);
          return;
        }
        sendError(res, "Unable to issue verification code. Please try again.", 500);
        return;
      }

      const otp = challenge.otp!;

      // Send branded transactional email via Nodemailer & SMTP
      if (purpose === "signup") {
        await EmailService.sendSignupOtpEmail({
          email: normalizedEmail,
          otp,
          expiresIn: "5 minutes",
          userId: existingUser?.id || null,
        });
      } else {
        await EmailService.sendLoginOtpEmail({
          email: normalizedEmail,
          otp,
          expiresIn: "5 minutes",
          userId: existingUser?.id || null,
        });
      }

      // Log security event
      await OtpService.logSecurityEvent({
        userId: existingUser?.id,
        email: normalizedEmail,
        eventType: "otp_sent",
        ip,
        userAgent,
        details: { purpose },
      });

      sendSuccess(
        res,
        {
          requiresOtp: true,
          otpLength: 6,
          resendCooldown: 60,
          expiresInSeconds: 300,
          resendAvailableAt: challenge.resendAvailableAt,
        },
        "Verification code sent successfully."
      );
    } catch (err: any) {
      logger.error("[sendEmailOtp] Error:", err.message || err);
      sendError(res, "Failed to send verification code. Please try again.", 500);
    }
  }

  /**
   * POST /api/auth/email/verify-otp (and alias /api/auth/otp/verify)
   * Verifies OTP challenge, provisions/links user account, issues backend session.
   * Completely decoupled from Supabase Auth / GoTrue.
   */
  static async verifyEmailOtp(req: Request, res: Response): Promise<void> {
    try {
      const { email, token, purpose: rawPurpose } = req.body;
      if (!email || !token) {
        sendError(res, "Email and verification code are required.", 400);
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const cleanToken = String(token).trim();
      const purpose: "signin" | "signup" = rawPurpose === "signup" ? "signup" : "signin";

      const ip = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
      const userAgent = (req.headers["user-agent"] as string) || "";

      // 1. Verify OTP challenge in database
      const verifyResult = await OtpService.verifyOtpChallenge({
        email: normalizedEmail,
        purpose,
        token: cleanToken,
      });

      if (!verifyResult.success) {
        await OtpService.logSecurityEvent({
          email: normalizedEmail,
          eventType: "otp_failed",
          ip,
          userAgent,
          details: { error: verifyResult.error, attemptsRemaining: verifyResult.attemptsRemaining },
        });

        const status = verifyResult.error === "max_attempts_exceeded" ? 429 : 400;
        sendError(res, verifyResult.message || "Invalid or expired verification code.", status);
        return;
      }

      // 1.1 Handle Idempotent Session Recovery for unacknowledged retries
      if (verifyResult.isRecovery && verifyResult.userId && verifyResult.sessionId) {
        const { rows: userRows } = await query(
          `SELECT u.id, u.email, u.account_status, u.onboarding_completed,
                  COALESCE(r.code, 'student') as role
           FROM public.users u
           LEFT JOIN public.user_roles ur ON u.id = ur.user_id AND ur.is_primary = true
           LEFT JOIN public.roles r ON ur.role_id = r.id
           WHERE u.id = $1`,
          [verifyResult.userId]
        );

        if (userRows.length > 0) {
          const u = userRows[0];
          const blockedStatuses = ["suspended", "blocked", "rejected", "deleted"];
          if (u.account_status && blockedStatuses.includes(u.account_status.toLowerCase())) {
            sendError(res, "Account is suspended or blocked. Please contact support.", 403);
            return;
          }

          const sessionUser: AuthenticatedUser = {
            id: u.id,
            email: u.email,
            role: u.role as UserRole,
            accountStatus: u.account_status,
            onboardingCompleted: u.onboarding_completed,
          };

          if (verifyResult.sessionToken) {
            const cookieOptions = {
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax" as const,
              path: "/",
              maxAge: 7 * 24 * 60 * 60 * 1000,
            };
            res.cookie("app_session", verifyResult.sessionToken, cookieOptions);
            res.cookie("app_access_token", verifyResult.sessionToken, cookieOptions);
          }

          await OtpService.logSecurityEvent({
            userId: sessionUser.id,
            email: normalizedEmail,
            eventType: "login_success",
            ip,
            userAgent,
            details: { method: "email_otp", sessionId: verifyResult.sessionId, isRecovery: true },
          });

          sendSuccess(
            res,
            {
              user: sessionUser,
              session: {
                token: verifyResult.sessionToken,
                accessToken: verifyResult.sessionToken,
                sessionId: verifyResult.sessionId,
                expiresAt: verifyResult.expiresAt,
              },
              isNewUser: false,
              isRecovery: true,
            },
            "Verification successful."
          );
          return;
        }
      }

      // 2. Provision or link user in database via atomic RPC directly via pg.Pool
      const { rows: rpcRows } = await query(
        `SELECT * FROM public.link_or_create_email_user($1, $2)`,
        [normalizedEmail, purpose]
      );

      if (!rpcRows || rpcRows.length === 0) {
        logger.error("[verifyEmailOtp] link_or_create_email_user failed: no rows returned");
        sendError(res, "Failed to finalize user account. Please try again.", 500);
        return;
      }

      const userRow = rpcRows[0];

      const blockedStatuses = ["suspended", "blocked", "rejected", "deleted"];
      if (userRow.out_account_status && blockedStatuses.includes(userRow.out_account_status.toLowerCase())) {
        sendError(res, "Account is suspended or blocked. Please contact support.", 403);
        return;
      }

      // 3. Issue application session
      const sessionUser: AuthenticatedUser = {
        id: userRow.out_user_id,
        email: userRow.out_email,
        role: userRow.out_role as UserRole,
        accountStatus: userRow.out_account_status,
        onboardingCompleted: userRow.out_onboarding_completed,
      };

      const sessionResult = await SessionService.createSession(sessionUser, req);

      // Save recovery session metadata in auth_otps
      if (verifyResult.challengeId) {
        await query(
          `UPDATE public.auth_otps
           SET metadata = metadata || $1::jsonb
           WHERE id = $2`,
          [
            JSON.stringify({
              session_id: sessionResult.sessionId,
              user_id: sessionUser.id,
              session_token: sessionResult.accessToken,
              expires_at: sessionResult.expiresAt,
            }),
            verifyResult.challengeId,
          ]
        );
      }

      // 4. Set HttpOnly, Secure, SameSite Access & Refresh cookies
      SessionService.setAuthCookies(
        res,
        sessionResult.accessToken,
        sessionResult.refreshToken,
        sessionResult.expiresAt,
        sessionResult.refreshExpiresAt
      );

      // 5. Log successful login security event
      await OtpService.logSecurityEvent({
        userId: sessionUser.id,
        email: normalizedEmail,
        eventType: "login_success",
        ip,
        userAgent,
        details: { method: "email_otp", sessionId: sessionResult.sessionId },
      });

      sendSuccess(
        res,
        {
          user: sessionUser,
          session: {
            token: sessionResult.accessToken,
            accessToken: sessionResult.accessToken,
            sessionId: sessionResult.sessionId,
            expiresAt: sessionResult.expiresAt,
          },
          isNewUser: userRow.out_is_new_user,
        },
        "Verification successful."
      );
    } catch (err: any) {
      logger.error("[verifyEmailOtp] Error:", err.message || err);
      sendError(res, "Failed to verify code. Please try again.", 500);
    }
  }

  /**
   * GET /api/auth/google
   * Initiates direct Google OAuth 2.0 flow with PKCE and signed HMAC state.
   */
  static async initiateGoogleAuth(req: Request, res: Response): Promise<void> {
    try {
      const nextParam = (req.query.next as string) || (req.query.redirectTo as string) || "/";
      const safeNext = GoogleAuthService.isSafeRedirect(nextParam) ? nextParam : "/";

      // Generate cryptographically signed state and PKCE verifier/challenge
      const state = GoogleAuthService.generateState(safeNext);
      const { codeVerifier, codeChallenge } = GoogleAuthService.generatePKCE();

      // Store PKCE verifier and state in HttpOnly short-lived cookie (10m)
      const cookieDomain = process.env.COOKIE_DOMAIN || undefined;
      res.cookie("oauth_state", JSON.stringify({ state, codeVerifier }), {
        httpOnly: true,
        secure: config.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 10 * 60 * 1000,
        path: "/",
        ...(cookieDomain ? { domain: cookieDomain } : {}),
      });

      const authUrl = GoogleAuthService.getAuthorizationUrl(state, codeChallenge);

      // Support JSON response if requested by client
      if (req.query.format === "json" || req.method === "POST") {
        sendSuccess(res, { url: authUrl });
        return;
      }

      res.redirect(authUrl);
    } catch (err: any) {
      logger.error("[initiateGoogleAuth] Error:", err.message || err);
      sendError(res, "Failed to initiate Google authentication.", 500);
    }
  }

  /**
   * GET /api/auth/google/callback
   * Processes the OAuth callback directly from Google without Supabase Auth.
   */
  static async handleGoogleCallback(req: Request, res: Response): Promise<void> {
    const errorParam = req.query.error as string;
    if (errorParam) {
      logger.warn("[handleGoogleCallback] OAuth error from Google:", errorParam);
      res.redirect(`${config.FRONTEND_URL}/?auth=error&message=${encodeURIComponent(errorParam)}`);
      return;
    }

    const code = req.query.code as string;
    const state = req.query.state as string;

    if (!code || !state) {
      res.redirect(`${config.FRONTEND_URL}/?auth=error&message=Missing+OAuth+code+or+state`);
      return;
    }

    // Retrieve and validate oauth_state cookie
    const oauthCookie = req.cookies?.oauth_state;
    if (!oauthCookie) {
      logger.warn("[handleGoogleCallback] Missing oauth_state cookie (login CSRF or expired).");
      res.redirect(`${config.FRONTEND_URL}/?auth=error&message=OAuth+session+expired+or+invalid`);
      return;
    }

    let cookieData: { state: string; codeVerifier: string };
    try {
      cookieData = typeof oauthCookie === "string" ? JSON.parse(oauthCookie) : oauthCookie;
    } catch {
      res.redirect(`${config.FRONTEND_URL}/?auth=error&message=Invalid+OAuth+session`);
      return;
    }

    // Verify state match against cookie (CSRF prevention)
    if (cookieData.state !== state) {
      logger.warn("[handleGoogleCallback] State parameter mismatch.");
      res.redirect(`${config.FRONTEND_URL}/?auth=error&message=State+validation+failed`);
      return;
    }

    // Verify cryptographic HMAC and expiration
    const statePayload = GoogleAuthService.verifyState(state);
    if (!statePayload) {
      logger.warn("[handleGoogleCallback] Invalid or expired state signature.");
      res.redirect(`${config.FRONTEND_URL}/?auth=error&message=OAuth+state+expired`);
      return;
    }

    // Immediately clear state cookie to prevent code replay attacks
    const cookieDomain = process.env.COOKIE_DOMAIN || undefined;
    res.clearCookie("oauth_state", {
      path: "/",
      ...(cookieDomain ? { domain: cookieDomain } : {}),
    });

    try {
      // Exchange code for tokens and cryptographically verify Google identity
      const googleProfile = await GoogleAuthService.verifyCodeAndGetProfile(
        code,
        cookieData.codeVerifier
      );

      // Atomic RPC call in PostgreSQL directly via pg.Pool
      const { rows: rpcRows } = await query(
        `SELECT * FROM public.link_or_create_google_user($1, $2, $3, $4, $5, $6, $7)`,
        [
          googleProfile.sub,
          googleProfile.email,
          googleProfile.emailVerified,
          googleProfile.name,
          googleProfile.givenName,
          googleProfile.familyName,
          googleProfile.picture,
        ]
      );

      if (!rpcRows || rpcRows.length === 0) {
        logger.error("[handleGoogleCallback] link_or_create_google_user failed: no rows returned");
        res.redirect(`${config.FRONTEND_URL}/?auth=error&message=Account+processing+failed`);
        return;
      }

      const userRow = rpcRows[0];

      // Issue application session
      const sessionUser: AuthenticatedUser = {
        id: userRow.out_user_id,
        email: userRow.out_email,
        role: userRow.out_role as UserRole,
        accountStatus: userRow.out_account_status,
        onboardingCompleted: userRow.out_onboarding_completed,
      };

      const sessionResult = await SessionService.createSession(sessionUser, req);

      // Set HttpOnly, Secure Access and Refresh cookies
      SessionService.setAuthCookies(
        res,
        sessionResult.accessToken,
        sessionResult.refreshToken,
        sessionResult.expiresAt,
        sessionResult.refreshExpiresAt
      );

      // Log security event
      const ip = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
      const userAgent = (req.headers["user-agent"] as string) || "";
      await OtpService.logSecurityEvent({
        userId: sessionUser.id,
        email: sessionUser.email,
        eventType: "login_success",
        ip,
        userAgent,
        details: { method: "google_oauth", sessionId: sessionResult.sessionId },
      });

      // Send suspicious/new login notification alert asynchronously
      EmailService.sendSuspiciousLoginAlert({
        email: sessionUser.email,
        ipAddress: ip,
        userAgent,
        userId: sessionUser.id,
      }).catch(() => {});

      // Determine redirect path on frontend
      let nextUrl = statePayload.next || "/";

      if (userRow.out_is_new_user) {
        nextUrl = "/?auth=signup";
      } else if (userRow.out_account_status === "pending") {
        nextUrl = "/?auth=pending";
      } else if (userRow.out_account_status === "rejected") {
        nextUrl = "/?auth=rejected";
      } else if (userRow.out_account_status === "suspended" || userRow.out_account_status === "blocked") {
        nextUrl = "/?auth=suspended";
      } else if (!userRow.out_onboarding_completed) {
        nextUrl = "/onboarding";
      } else if (nextUrl.includes("auth=signin") || nextUrl.includes("auth=login")) {
        // User is already registered and approved: prevent landing page from reopening modal
        nextUrl = "/";
      }

      res.redirect(`${config.FRONTEND_URL}${nextUrl}`);
    } catch (err: any) {
      logger.error("[handleGoogleCallback] Error processing callback:", err.message || err);
      res.redirect(
        `${config.FRONTEND_URL}/?auth=error&message=${encodeURIComponent(
          err.message || "Authentication failed"
        )}`
      );
    }
  }

  /**
   * GET /api/auth/me (or /api/auth/session)
   * Returns authenticated user profile, roles, and status for active session.
   */
  static async getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "No active session found.", 401);
        return;
      }

      const [profileRes, rolesRes, partnerContext] = await Promise.all([
        query(
          `SELECT user_id, first_name, last_name, display_name, gender, avatar_url, bio, onboarding_completed, onboarding_step
           FROM public.user_profiles
           WHERE user_id = $1
           LIMIT 1`,
          [req.user.id]
        ),
        query(
          `SELECT r.code AS role_code, r.name AS role_name, ur.is_primary
           FROM public.user_roles ur
           JOIN public.roles r ON ur.role_id = r.id
           WHERE ur.user_id = $1
           ORDER BY ur.is_primary DESC, ur.created_at ASC`,
          [req.user.id]
        ),
        PartnerService.getPartnerContextForUser(req.user.id),
      ]);

      const parsedRoles = (rolesRes.rows || []).map((r: any) => ({
        role_code: r.role_code,
        role_name: r.role_name,
        is_primary: Boolean(r.is_primary),
      }));

      // Resolve dashboard routing precedence (Rules A, B, C, D, E)
      const roleCodes = parsedRoles.map((r: any) => r.role_code);
      const { activeRole, defaultDashboard, availableDashboards } = resolveAuthDashboardContext({
        sessionRole: req.user.role,
        isPartnerOnly: req.user.isPartnerOnly,
        roleCodes,
        isPartner: partnerContext.isPartner,
        partnerStatus: partnerContext.partnerStatus,
      });

      // Resolve authentic identity provider for Last Used auth method
      let authMethod: "google" | "email_otp" | "phone_otp" = "email_otp";
      try {
        const identity = await prisma.user_identities.findFirst({
          where: { user_id: req.user.id },
          orderBy: { updated_at: "desc" },
          select: { provider: true },
        });
        if (identity?.provider === "google") {
          authMethod = "google";
        } else if (identity?.provider === "phone") {
          authMethod = "phone_otp";
        } else {
          authMethod = "email_otp";
        }
      } catch (_) {}

      // Resolve fine-grained financial RBAC capabilities strictly for Admin sessions (fail-closed)
      let payoutCapabilities: string[] = [];
      let payoutRoles: string[] = [];
      if (activeRole === "admin") {
        try {
          const payoutAuth = await PayoutRbacService.getUserAuthorizationContext(req.user.id);
          payoutCapabilities = payoutAuth.capabilities;
          payoutRoles = payoutAuth.roles;
        } catch (rbacErr: any) {
          logger.warn("[getMe] Failed resolving admin payout capabilities (failing closed):", rbacErr?.message || rbacErr);
          payoutCapabilities = [];
          payoutRoles = [];
        }
      }

      sendSuccess(
        res,
        {
          user: req.user,
          profile: profileRes.rows[0] || null,
          roles: parsedRoles,
          activeRole,
          authType: req.authType,
          authMethod,
          sessionId: req.sessionId,
          token: req.token,
          // Partner & Dashboard context
          isPartner: partnerContext.isPartner,
          partnerId: partnerContext.partnerProfile?.id || null,
          partnerCode: partnerContext.partnerProfile?.partnerCode || null,
          partnerStatus: partnerContext.partnerStatus,
          partnerProfile: partnerContext.partnerProfile,
          partnerDashboardEligible: partnerContext.partnerDashboardEligible,
          defaultDashboard,
          availableDashboards,
          ...(activeRole === "admin" ? { payoutCapabilities, payoutRoles } : {}),
        },
        "Active session retrieved."
      );
    } catch (err: any) {
      logger.error("[getMe] Error:", err.message || err);
      sendError(res, "Failed to load session profile.", 500);
    }
  }

  /**
   * Alias for getMe to ensure backward compatibility with /api/auth/session
   */
  static async getSession(req: AuthenticatedRequest, res: Response): Promise<void> {
    return AuthController.getMe(req, res);
  }

  /**
   * POST /api/auth/refresh
   * Rotates refresh token atomically with token family reuse detection,
   * and issues a fresh 15-minute Access Token.
   */
  static async handleTokenRefresh(req: Request, res: Response): Promise<void> {
    try {
      const refreshToken =
        (req.cookies && req.cookies[SessionService.REFRESH_COOKIE_NAME]) ||
        req.body?.refreshToken;

      if (!refreshToken || typeof refreshToken !== "string") {
        sendError(res, "Refresh token required.", 401);
        return;
      }

      const result = await SessionService.rotateRefreshToken(refreshToken, req);
      if (!result.success) {
        SessionService.clearAuthCookies(res);
        if (result.error === "token_reuse_detected") {
          logger.warn("[handleTokenRefresh] Security violation: Refresh token reuse detected. All family sessions revoked.");
          sendError(res, "Security alert: token reuse detected. All sessions revoked for safety.", 401);
          return;
        }
        if (result.error === "user_blocked") {
          sendError(res, "Account is suspended or blocked. Please contact support.", 403);
          return;
        }
        sendError(res, "Invalid or expired refresh token. Please sign in again.", 401);
        return;
      }

      SessionService.setAuthCookies(
        res,
        result.accessToken!,
        result.refreshToken,
        result.expiresAt,
        result.refreshExpiresAt,
        result.user?.role
      );

      sendSuccess(
        res,
        {
          accessToken: result.accessToken,
          token: result.accessToken,
          ...(result.refreshToken ? { refreshToken: result.refreshToken } : {}),
          expiresAt: result.expiresAt,
          user: result.user,
          activeRole: result.user?.role,
        },
        "Token rotated and refreshed successfully."
      );
    } catch (err: any) {
      logger.error("[handleTokenRefresh] Error:", err.message || err);
      sendError(res, "Failed to refresh token.", 500);
    }
  }

  /**
   * POST /api/auth/session/refresh
   * Rotates session token and cookie to prevent session fixation.
   */
  static async refreshSession(req: AuthenticatedRequest, res: Response): Promise<void> {
    // If a refresh token is present in cookie or body, use standard refresh rotation
    const refreshToken = (req.cookies && req.cookies[SessionService.REFRESH_COOKIE_NAME]) || req.body?.refreshToken;
    if (refreshToken) {
      return AuthController.handleTokenRefresh(req, res);
    }

    try {
      if (!req.token) {
        sendError(res, "No authorization token to refresh.", 401);
        return;
      }

      const result = await SessionService.rotateSession(req.token, req);
      if (!result) {
        SessionService.clearAuthCookies(res);
        sendError(res, "Session has expired or is invalid.", 401);
        return;
      }

      SessionService.setSessionCookie(res, result.token, result.expiresAt);

      sendSuccess(
        res,
        {
          token: result.token,
          accessToken: result.token,
          sessionId: result.sessionId,
          expiresAt: result.expiresAt,
          user: result.user,
        },
        "Session refreshed and rotated successfully."
      );
    } catch (err: any) {
      logger.error("[refreshSession] Error:", err.message || err);
      sendError(res, "Failed to refresh session.", 500);
    }
  }

  /**
   * POST /api/auth/switch-role
   * Explicit user action to switch active role among their authorized roles.
   */
  static async switchRole(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { targetRole } = req.body;
      const validRoles: UserRole[] = ["admin", "expert", "student", "aspirant"];
      if (!targetRole || !validRoles.includes(targetRole)) {
        sendError(res, "Invalid target role.", 400);
        return;
      }

      const userId = req.user?.id;
      if (!userId) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      // Check if user is authorized for targetRole
      const { rows: roleRows } = await query(
        `SELECT ur.id, r.id as role_id, r.code
         FROM public.user_roles ur
         JOIN public.roles r ON ur.role_id = r.id
         WHERE ur.user_id = $1 AND r.code = $2
         LIMIT 1`,
        [userId, targetRole]
      );

      if (roleRows.length === 0) {
        sendError(res, `User is not authorized for role '${targetRole}'.`, 403);
        return;
      }

      const targetRoleId = roleRows[0].role_id;

      // Update public.user_roles to set targetRole as primary
      await query(
        `UPDATE public.user_roles
         SET is_primary = (role_id = $1)
         WHERE user_id = $2`,
        [targetRoleId, userId]
      );

      // Re-issue fresh access token with targetRole
      const updatedUser: AuthenticatedUser = {
        ...req.user,
        role: targetRole,
      };

      const sessionId = req.sessionId || crypto.randomUUID();
      const freshToken = SessionService.createAccessToken(updatedUser, sessionId);

      // Update cookies
      SessionService.setSessionCookie(res, freshToken.token, freshToken.expiresAt);
      res.cookie("app_user_role", targetRole, {
        httpOnly: false,
        secure: config.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      });

      logger.info(`[switchRole] User ${userId} explicitly switched active role to ${targetRole}`);

      sendSuccess(
        res,
        {
          activeRole: targetRole,
          user: updatedUser,
          accessToken: freshToken.token,
          token: freshToken.token,
          expiresAt: freshToken.expiresAt,
        },
        `Role successfully switched to ${targetRole}.`
      );
    } catch (err: any) {
      logger.error("[switchRole] Error switching role:", err.message || err);
      sendError(res, "Failed to switch role.", 500);
    }
  }

  /**
   * GET /api/auth/sessions
   * Lists all active login sessions for the authenticated user.
   */
  static async listSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const includeHistorical = req.query.include_historical !== "false";
      const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

      const sessions = await SessionService.getUserSessions(req.user.id, req.sessionId, {
        includeHistorical,
        limit,
      });

      const devices = sessions.filter((s) => s.status === "ACTIVE" && !s.isRevoked);

      sendSuccess(
        res,
        {
          sessions,
          devices,
          loginHistory: sessions,
        },
        "Sessions retrieved successfully."
      );
    } catch (err: any) {
      logger.error("[listSessions] Error:", err.message || err);
      sendError(res, "Failed to list sessions.", 500);
    }
  }

  /**
   * DELETE /api/auth/sessions/other
   * Atomically revokes all active sessions for the authenticated user EXCEPT the current session.
   * Safe against cross-user IDOR because it filters strictly by req.user.id.
   */
  static async revokeOtherSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      await SessionService.revokeAllUserSessions(
        req.user.id,
        req.sessionId,
        "user_revoked_other_sessions"
      );

      sendSuccess(res, null, "All other sessions revoked successfully.");
    } catch (err: any) {
      logger.error("[revokeOtherSessions] Error:", err.message || err);
      sendError(res, "Failed to revoke other sessions.", 500);
    }
  }

  /**
   * DELETE /api/auth/sessions/:id
   * Revokes a specific session (IDOR-safe: user can only revoke their own session).
   */
  static async revokeSpecificSession(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const targetSessionId = req.params.id;
      if (!targetSessionId) {
        sendError(res, "Session ID parameter required.", 400);
        return;
      }

      // Ensure the session belongs to the current user directly via pg.Pool
      const { rows: sessionRows } = await query(
        `SELECT id, user_id FROM public.user_sessions WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [targetSessionId, req.user.id]
      );

      if (!sessionRows || sessionRows.length === 0) {
        sendError(res, "Session not found or access denied.", 404);
        return;
      }

      await SessionService.revokeSession(targetSessionId, "user_revoked_session");

      // If user revoked their own current session, clear auth cookies
      if (req.sessionId === targetSessionId) {
        SessionService.clearAuthCookies(res);
      }

      sendSuccess(res, null, "Session revoked successfully.");
    } catch (err: any) {
      logger.error("[revokeSpecificSession] Error:", err.message || err);
      sendError(res, "Failed to revoke session.", 500);
    }
  }

  /**
   * POST /api/auth/logout
   * Invalidates ONLY the current device's session in database and clears session cookies.
   * Other active sessions (MacBook, Android, iPad, etc.) remain intact.
   */
  static async logout(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      let targetSessionId = req.sessionId;

      // If req.sessionId was not set (e.g. access token was expired), resolve from refresh cookie or decoded token
      if (!targetSessionId) {
        const rawRefreshToken =
          (req.cookies && req.cookies[SessionService.REFRESH_COOKIE_NAME]) ||
          req.body?.refreshToken;
        if (rawRefreshToken && typeof rawRefreshToken === "string") {
          const hash = SessionService.hashRefreshToken(rawRefreshToken.trim());
          const { rows } = await query<{ id: string }>(
            `SELECT id FROM public.user_sessions WHERE refresh_token_hash = $1 OR rotated_from_hash = $1 LIMIT 1`,
            [hash]
          );
          if (rows.length > 0) {
            targetSessionId = rows[0].id;
          }
        }
      }

      if (!targetSessionId) {
        const token = req.token || (req.cookies && (req.cookies[SessionService.ACCESS_COOKIE_NAME] || req.cookies[SessionService.COOKIE_NAME]));
        if (token && typeof token === "string") {
          try {
            const decoded = jwt.decode(token) as any;
            if (decoded && decoded.sid) {
              targetSessionId = decoded.sid;
            }
          } catch (_) {}
        }
      }

      if (targetSessionId) {
        await SessionService.revokeSession(targetSessionId, "user_logout");
      }

      // CRITICAL: Normal logout must NEVER call revokeAllUserSessions.
      // Other device sessions remain active.
      SessionService.clearAuthCookies(res);
      sendSuccess(res, null, "Logged out successfully.");
    } catch (err: any) {
      logger.error("[logout] Error:", err.message || err);
      SessionService.clearAuthCookies(res);
      sendSuccess(res, null, "Logged out successfully.");
    }
  }

  /**
   * POST /api/auth/logout-all
   * Revokes all active sessions across all devices for the authenticated user.
   */
  static async logoutAll(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      await SessionService.revokeAllUserSessions(req.user.id, undefined, "user_logout_all");
      SessionService.clearAuthCookies(res);

      sendSuccess(res, null, "Logged out from all devices successfully.");
    } catch (err: any) {
      logger.error("[logoutAll] Error:", err.message || err);
      SessionService.clearAuthCookies(res);
      sendSuccess(res, null, "Logged out from all devices successfully.");
    }
  }

  /**
   * POST /api/auth/register/complete
   * Idempotent multi-step platform registration completion.
   */
  static async completeRegistration(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { role, fullName, gender, dob, address, agreedToTerms, agreedToPrivacy, agreedToRefund } = req.body;

      if (!agreedToTerms || !agreedToPrivacy || !agreedToRefund) {
        sendError(res, "Please review and accept all required legal policies.", 400);
        return;
      }

      const nameParts = (fullName || "User").trim().split(/\s+/);
      const firstName = nameParts[0] || "User";
      const lastName = nameParts.slice(1).join(" ") || "";
      const displayName = (fullName || "User").trim();

      const addressData = address || {
        addressLine: "",
        locality: "",
        state: "Delhi NCR",
        district: "",
        pincode: "",
      };

      // Verify user incomplete status: prevent overwriting active or approved accounts
      const existingUserCheck = await query(
        `SELECT account_status, onboarding_completed FROM public.users WHERE id = $1`,
        [req.user.id]
      );
      if (existingUserCheck.rows.length > 0) {
        const currentStatus = existingUserCheck.rows[0].account_status;
        if (currentStatus === "approved" || currentStatus === "active") {
          sendError(res, "Account is already approved and registered.", 400);
          return;
        }
      }

      const roleCode = role === "expert" ? "expert" : role === "aspirant" ? "aspirant" : "student";

      // Validate Date of Birth if provided (Phase 5)
      let formattedDob: string | null = null;
      if (dob !== undefined && dob !== null && dob !== "") {
        const dobValidation = AgeClassificationService.validateDateOfBirth(dob);
        if (!dobValidation.isValid) {
          sendError(res, dobValidation.error || "Invalid date of birth provided.", 400);
          return;
        }
        formattedDob = dobValidation.formattedDate;
      }

      // Execute hardened public.create_platform_account atomically via pg.Pool
      const { rows } = await query<{ result: any }>(
        `SELECT public.create_platform_account($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) AS result`,
        [
          req.user.id,
          req.user.email,
          req.user.phone || null,
          roleCode,
          firstName,
          lastName,
          displayName,
          gender || null,
          formattedDob || null,
          JSON.stringify(addressData),
          addressData.district || null,
          addressData.state || null,
          addressData.pincode || null,
        ]
      );

      const rpcResult = rows[0]?.result;
      const accountStatus = rpcResult?.account_status || "pending";

      // Re-issue updated session and fresh JWT token with updated role and account status
      const updatedUser: AuthenticatedUser = {
        id: req.user.id,
        email: req.user.email,
        role: roleCode as UserRole,
        accountStatus: accountStatus,
        onboardingCompleted: false,
      };

      const sessionResult = await SessionService.createSession(updatedUser, req);
      SessionService.setAuthCookies(
        res,
        sessionResult.accessToken,
        sessionResult.refreshToken,
        sessionResult.expiresAt,
        sessionResult.refreshExpiresAt
      );

      // Send signup success email asynchronously (non-blocking)
      EmailService.sendSignupSuccessEmail(req.user.id, req.user.email, displayName).catch((err) => {
        logger.error("[completeRegistration] Signup success email error:", err.message || err);
      });

      // Record referral attribution if referral code is present (non-blocking)
      const referralCode = (req.body.referralCode || req.body.referral_code || req.cookies?.prefix4mock_referral || "").trim();
      if (referralCode) {
        try {
          await ReferralService.recordSignupAttribution({
            referredUserId: req.user.id,
            referralCode,
            visitorSessionId: req.cookies?.prefix4mock_referral_session,
            captureChannel: req.body.referralCode ? "registration_param" : "landing_cookie",
            metadata: {
              role: roleCode,
              registrationPath: "/api/auth/register/complete",
            },
          });
        } catch (refErr: any) {
          logger.warn("[completeRegistration] Referral attribution skipped:", refErr.message || refErr);
        }
      }

      const ageMetadata = AgeClassificationService.calculateAge(formattedDob);

      sendSuccess(
        res,
        {
          user: updatedUser,
          token: sessionResult.accessToken,
          session: {
            token: sessionResult.accessToken,
            expiresAt: sessionResult.expiresAt,
          },
          ageMetadata,
          age_metadata: ageMetadata,
        },
        "Registration submitted successfully. Pending administrative review."
      );
    } catch (err: any) {
      logger.error("[completeRegistration] Error:", err.message || err);
      sendError(res, "Registration processing failed. Please try again.", 500);
    }
  }

  /**
   * GET /api/auth/registration-draft
   * Retrieves the current user's registration draft from public.registration_drafts.
   */
  static async getRegistrationDraft(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { rows } = await query(
        `SELECT current_step, draft_data, updated_at
         FROM public.registration_drafts
         WHERE auth_user_id = $1
         LIMIT 1`,
        [req.user.id]
      );

      if (rows.length === 0) {
        sendSuccess(res, { hasDraft: false, draft: null });
        return;
      }

      sendSuccess(res, {
        hasDraft: true,
        draft: {
          current_step: rows[0].current_step,
          draft_data: rows[0].draft_data,
          updated_at: rows[0].updated_at,
        },
      });
    } catch (err: any) {
      logger.error("[getRegistrationDraft] Error:", err.message || err);
      sendError(res, "Failed to retrieve registration draft.", 500);
    }
  }

  /**
   * PUT /api/auth/registration-draft (and alias POST)
   * Idempotently saves or updates the user's registration draft.
   */
  static async saveRegistrationDraft(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const step = Number(req.body.step || req.body.currentStep || req.body.current_step || 1);
      const rawDraftData = req.body.draftData !== undefined ? req.body.draftData : (req.body.draft_data !== undefined ? req.body.draft_data : req.body);
      const clientTimestamp = Number(req.body.clientTimestamp || rawDraftData?.clientTimestamp || Date.now());
      const draftData = { ...(rawDraftData || {}), clientTimestamp };

      // Atomic draft upsert with optimistic concurrency: rejects out-of-order stale overwrites
      const { rows } = await query(
        `INSERT INTO public.registration_drafts (id, auth_user_id, current_step, draft_data, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3::JSONB, NOW(), NOW())
         ON CONFLICT (auth_user_id) DO UPDATE SET
           current_step = CASE 
             WHEN COALESCE(NULLIF(EXCLUDED.draft_data->>'clientTimestamp', '')::BIGINT, 0) >= COALESCE(NULLIF(public.registration_drafts.draft_data->>'clientTimestamp', '')::BIGINT, 0)
             THEN EXCLUDED.current_step
             ELSE public.registration_drafts.current_step
           END,
           draft_data = CASE 
             WHEN COALESCE(NULLIF(EXCLUDED.draft_data->>'clientTimestamp', '')::BIGINT, 0) >= COALESCE(NULLIF(public.registration_drafts.draft_data->>'clientTimestamp', '')::BIGINT, 0)
             THEN EXCLUDED.draft_data
             ELSE public.registration_drafts.draft_data
           END,
           updated_at = CASE 
             WHEN COALESCE(NULLIF(EXCLUDED.draft_data->>'clientTimestamp', '')::BIGINT, 0) >= COALESCE(NULLIF(public.registration_drafts.draft_data->>'clientTimestamp', '')::BIGINT, 0)
             THEN NOW()
             ELSE public.registration_drafts.updated_at
           END
         RETURNING current_step, draft_data, updated_at`,
        [req.user.id, step, JSON.stringify(draftData)]
      );

      sendSuccess(
        res,
        {
          draft: {
            current_step: rows[0].current_step,
            draft_data: rows[0].draft_data,
            updated_at: rows[0].updated_at,
          },
        },
        "Draft saved successfully."
      );
    } catch (err: any) {
      logger.error("[saveRegistrationDraft] Error:", err.message || err);
      sendError(res, "Failed to save registration draft.", 500);
    }
  }

  /**
   * DELETE /api/auth/registration-draft
   * Clears the current user's registration draft.
   */
  static async deleteRegistrationDraft(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      await query(
        `DELETE FROM public.registration_drafts WHERE auth_user_id = $1`,
        [req.user.id]
      );

      sendSuccess(res, null, "Registration draft deleted successfully.");
    } catch (err: any) {
      logger.error("[deleteRegistrationDraft] Error:", err.message || err);
      sendError(res, "Failed to delete registration draft.", 500);
    }
  }

  /**
   * GET /api/auth/registration-status
   * Authoritative registration state directly resolved from PostgreSQL.
   */
  static async getRegistrationStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const { rows } = await query(
        `SELECT 
           u.id, 
           u.email, 
           u.account_status, 
           u.onboarding_completed,
           p.first_name, 
           p.last_name, 
           p.display_name,
           d.current_step AS draft_step,
           d.draft_data
         FROM public.users u
         LEFT JOIN public.user_profiles p ON p.user_id = u.id
         LEFT JOIN public.registration_drafts d ON d.auth_user_id = u.id
         WHERE u.id = $1
         LIMIT 1`,
        [req.user.id]
      );

      if (rows.length === 0) {
        sendError(res, "User not found.", 404);
        return;
      }

      const row = rows[0];
      const hasDraft = Boolean(row.draft_step);
      const isRegistered = Boolean(row.first_name && row.first_name.trim().length > 0 && !row.draft_step);

      sendSuccess(res, {
        userId: row.id,
        email: row.email,
        accountStatus: row.account_status,
        onboardingCompleted: Boolean(row.onboarding_completed),
        isRegistered,
        hasDraft,
        draft: hasDraft
          ? {
              current_step: row.draft_step,
              draft_data: row.draft_data,
            }
          : null,
      });
    } catch (err: any) {
      logger.error("[getRegistrationStatus] Error:", err.message || err);
      sendError(res, "Failed to retrieve registration status.", 500);
    }
  }

  /**
   * GET /api/auth/onboarding/state
   * Authoritative onboarding state resolved directly from PostgreSQL via pg.Pool.
   */
  static async getOnboardingState(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const userId = req.user.id;

      // 1. Resolve user, profile, and role from PostgreSQL
      const [userRes, profileRes, roleRes] = await Promise.all([
        query<{ account_status: string; onboarding_completed: boolean; onboarding_step: string }>(
          `SELECT account_status, onboarding_completed, onboarding_step FROM public.users WHERE id = $1`,
          [userId]
        ),
        query(
          `SELECT * FROM public.user_profiles WHERE user_id = $1`,
          [userId]
        ),
        query<{ role_code: string; role_name: string }>(
          `SELECT r.code AS role_code, r.name AS role_name 
           FROM public.user_roles ur 
           JOIN public.roles r ON r.id = ur.role_id 
           WHERE ur.user_id = $1 
           LIMIT 1`,
          [userId]
        ),
      ]);

      const userRow = userRes.rows[0];
      const profile = profileRes.rows[0] || null;
      const roleCode = roleRes.rows[0]?.role_code || req.user.role;
      const accountStatus = userRow?.account_status || req.user.accountStatus;
      const onboardingCompleted = profile?.onboarding_completed ?? userRow?.onboarding_completed ?? req.user.onboardingCompleted ?? false;
      const onboardingStep = profile?.onboarding_step || userRow?.onboarding_step || "academic_info";

      // 2. Resolve role-specific profile data with relational joins
      let roleProfile: any = null;

      if (roleCode === "student") {
        const studentRes = await query(
          `SELECT 
             sp.*,
             b.name AS board_name,
             b.code AS board_code,
             c.name AS class_name,
             c.code AS class_code,
             s.name AS school_db_name,
             s.district AS school_district,
             s.state AS school_state
           FROM public.student_profiles sp
           LEFT JOIN public.boards b ON b.id = sp.board_id
           LEFT JOIN public.classes c ON c.id = sp.class_id
           LEFT JOIN public.schools s ON s.id = sp.school_id
           WHERE sp.user_id = $1`,
          [userId]
        );
        roleProfile = studentRes.rows[0] || null;
      } else if (roleCode === "aspirant") {
        const aspirantRes = await query(
          `SELECT 
             ap.*,
             e.name AS primary_exam_name,
             e.code AS primary_exam_code
           FROM public.aspirant_profiles ap
           LEFT JOIN public.exams e ON e.id = ap.target_exam_id
           WHERE ap.user_id = $1`,
          [userId]
        );
        roleProfile = aspirantRes.rows[0] || null;

        if (roleProfile) {
          const targetExamsRes = await query(
            `SELECT 
               ate.exam_id,
               e.name AS exam_name,
               e.code AS exam_code,
               e.exam_type
             FROM public.aspirant_target_exams ate
             JOIN public.exams e ON e.id = ate.exam_id
             WHERE ate.aspirant_profile_id = $1
             ORDER BY e.name ASC`,
            [roleProfile.id]
          );
          roleProfile.target_exams = targetExamsRes.rows;
          roleProfile.target_exam_ids = targetExamsRes.rows.map((r: any) => r.exam_id);
        }
      } else if (roleCode === "expert") {
        const expertRes = await query(
          `SELECT 
             ep.*,
             s.name AS specialization_subject_name,
             s.code AS specialization_subject_code
           FROM public.expert_profiles ep
           LEFT JOIN public.subjects s ON s.id = ep.specialization_subject_id
           WHERE ep.user_id = $1`,
          [userId]
        );
        roleProfile = expertRes.rows[0] || null;
      }

      sendSuccess(res, {
        userId,
        email: req.user.email,
        role: roleCode,
        accountStatus,
        displayName: profile?.display_name || "User",
        avatarUrl: profile?.avatar_url || null,
        gender: profile?.gender || null,
        onboardingCompleted,
        onboardingStep,
        profile,
        roleProfile,
      });
    } catch (err: any) {
      logger.error("[getOnboardingState] Error:", err.message || err);
      sendError(res, "Failed to load onboarding state.", 500);
    }
  }

  /**
   * PUT /api/auth/onboarding/student
   * Persists student academic profile directly via PostgreSQL transaction.
   * Eliminates data loss for class, stream, board, and school.
   */
  static async saveStudentOnboarding(req: AuthenticatedRequest, res: Response): Promise<void> {
    const studentSchema = z.object({
      schoolName: z.string().min(1, "School name is required").max(255),
      schoolId: pgUuid("Invalid school ID").nullable().optional(),
      boardId: pgUuid("Valid examination board selection is required"),
      classId: pgUuid("Valid grade class selection is required"),
      stream: z.string().max(100).nullable().optional(),
      state: z.string().max(100).nullable().optional(),
      district: z.string().max(100).nullable().optional(),
      rollNumber: z.string().max(50).nullable().optional(),
      targetAcademicYear: z.string().max(50).nullable().optional(),
    });

    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      if (req.user.role !== "student" && req.user.role !== "admin") {
        sendError(res, "Only students can submit student academic onboarding.", 403);
        return;
      }

      const parseResult = studentSchema.safeParse(req.body);
      if (!parseResult.success) {
        const errorMsg = parseResult.error.issues.map((i) => i.message).join(", ");
        sendError(res, errorMsg, 400);
        return;
      }

      const data = parseResult.data;
      const pool = getDbPool();
      const client = await pool.connect();

      try {
        await client.query("BEGIN;");

        // 1. Verify board exists in public.boards
        const boardCheck = await client.query(
          `SELECT id, name FROM public.boards WHERE id = $1 AND status = 'active'`,
          [data.boardId]
        );
        if (boardCheck.rows.length === 0) {
          await client.query("ROLLBACK;");
          sendError(res, "Selected examination board is invalid or inactive.", 400);
          return;
        }

        // 2. Verify class exists in public.classes
        const classCheck = await client.query(
          `SELECT id, name FROM public.classes WHERE id = $1 AND status = 'active'`,
          [data.classId]
        );
        if (classCheck.rows.length === 0) {
          await client.query("ROLLBACK;");
          sendError(res, "Selected class grade is invalid or inactive.", 400);
          return;
        }

        // 3. Verify school if schoolId provided
        let resolvedSchoolName = data.schoolName.trim();
        let validSchoolId: string | null = null;
        if (data.schoolId) {
          const schoolCheck = await client.query(
            `SELECT id, name FROM public.schools WHERE id = $1 AND status = 'active'`,
            [data.schoolId]
          );
          if (schoolCheck.rows.length > 0) {
            validSchoolId = schoolCheck.rows[0].id;
            resolvedSchoolName = schoolCheck.rows[0].name;
          }
        }

        // 4. Upsert user_profiles location fields
        await client.query(
          `INSERT INTO public.user_profiles (user_id, first_name, last_name, display_name, city, state, updated_at)
           VALUES ($1, 'User', '', 'User', $2, $3, NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             city = COALESCE($2, public.user_profiles.city),
             state = COALESCE($3, public.user_profiles.state),
             updated_at = NOW();`,
          [req.user.id, data.district || null, data.state || null]
        );

        // 5. Upsert student_profiles
        await client.query(
          `INSERT INTO public.student_profiles (
             user_id, school_name, school_id, board_id, class_id, stream, roll_number, target_academic_year, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             school_name = EXCLUDED.school_name,
             school_id = EXCLUDED.school_id,
             board_id = EXCLUDED.board_id,
             class_id = EXCLUDED.class_id,
             stream = EXCLUDED.stream,
             roll_number = EXCLUDED.roll_number,
             target_academic_year = EXCLUDED.target_academic_year,
             updated_at = NOW();`,
          [
            req.user.id,
            resolvedSchoolName,
            validSchoolId,
            data.boardId,
            data.classId,
            data.stream || null,
            data.rollNumber || null,
            data.targetAcademicYear || "2026-2027",
          ]
        );

        await client.query("COMMIT;");
        sendSuccess(res, null, "Student academic profile saved successfully.");
      } catch (txErr: any) {
        await client.query("ROLLBACK;");
        throw txErr;
      } finally {
        client.release();
      }
    } catch (err: any) {
      logger.error("[saveStudentOnboarding] Error:", err.message || err);
      sendError(res, "Failed to save student profile.", 500);
    }
  }

  /**
   * PUT /api/auth/onboarding/aspirant
   * Persists aspirant competitive examination profile directly via PostgreSQL transaction.
   * Saves target exams into aspirant_target_exams and preparation mode.
   */
  static async saveAspirantOnboarding(req: AuthenticatedRequest, res: Response): Promise<void> {
    const aspirantSchema = z.object({
      targetExamIds: z.array(pgUuid("Invalid exam UUID")).min(1, "Select at least 1 competitive exam").max(4, "Maximum 4 target exams allowed"),
      targetYear: z.number().int().min(2024).max(2035),
      preparationLevel: z.string().max(50).nullable().optional(),
      preparationMode: z.string().max(50).nullable().optional(),
      state: z.string().max(100).nullable().optional(),
      city: z.string().max(100).nullable().optional(),
    });

    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      if (req.user.role !== "aspirant" && req.user.role !== "admin") {
        sendError(res, "Only aspirants can submit aspirant onboarding.", 403);
        return;
      }

      const parseResult = aspirantSchema.safeParse(req.body);
      if (!parseResult.success) {
        const errorMsg = parseResult.error.issues.map((i) => i.message).join(", ");
        sendError(res, errorMsg, 400);
        return;
      }

      const data = parseResult.data;
      const pool = getDbPool();
      const client = await pool.connect();

      try {
        await client.query("BEGIN;");

        // 1. Verify all exam IDs exist in public.exams
        const examCheck = await client.query(
          `SELECT id, name FROM public.exams WHERE id = ANY($1) AND status = 'active'`,
          [data.targetExamIds]
        );
        if (examCheck.rows.length !== data.targetExamIds.length) {
          await client.query("ROLLBACK;");
          sendError(res, "One or more selected competitive examinations are invalid or inactive.", 400);
          return;
        }

        // 2. Upsert user_profiles location fields
        await client.query(
          `INSERT INTO public.user_profiles (user_id, first_name, last_name, display_name, city, state, updated_at)
           VALUES ($1, 'User', '', 'User', $2, $3, NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             city = COALESCE($2, public.user_profiles.city),
             state = COALESCE($3, public.user_profiles.state),
             updated_at = NOW();`,
          [req.user.id, data.city || null, data.state || null]
        );

        // 3. Upsert aspirant_profiles
        const primaryExamId = data.targetExamIds[0];
        const profileInsert = await client.query<{ id: string }>(
          `INSERT INTO public.aspirant_profiles (
             user_id, target_exam_id, target_year, preparation_level, preparation_mode, updated_at
           ) VALUES ($1, $2, $3, $4, $5, NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             target_exam_id = EXCLUDED.target_exam_id,
             target_year = EXCLUDED.target_year,
             preparation_level = EXCLUDED.preparation_level,
             preparation_mode = EXCLUDED.preparation_mode,
             updated_at = NOW()
           RETURNING id;`,
          [
            req.user.id,
            primaryExamId,
            data.targetYear,
            data.preparationLevel || "intermediate",
            data.preparationMode || "self_study",
          ]
        );

        const aspirantProfileId = profileInsert.rows[0].id;

        // 4. Synchronize aspirant_target_exams join table
        await client.query(
          `DELETE FROM public.aspirant_target_exams WHERE aspirant_profile_id = $1`,
          [aspirantProfileId]
        );

        for (const examId of data.targetExamIds) {
          await client.query(
            `INSERT INTO public.aspirant_target_exams (aspirant_profile_id, exam_id, created_at)
             VALUES ($1, $2, NOW())
             ON CONFLICT (aspirant_profile_id, exam_id) DO NOTHING;`,
            [aspirantProfileId, examId]
          );
        }

        await client.query("COMMIT;");
        sendSuccess(res, null, "Aspirant competitive profile saved successfully.");
      } catch (txErr: any) {
        await client.query("ROLLBACK;");
        throw txErr;
      } finally {
        client.release();
      }
    } catch (err: any) {
      logger.error("[saveAspirantOnboarding] Error:", err.message || err);
      sendError(res, "Failed to save aspirant profile.", 500);
    }
  }

  /**
   * PUT /api/auth/onboarding/expert
   * Persists expert qualifications and subject domain directly via PostgreSQL transaction.
   * Keeps verification_status as 'pending' for administrative review.
   */
  static async saveExpertOnboarding(req: AuthenticatedRequest, res: Response): Promise<void> {
    const expertSchema = z.object({
      designation: z.string().min(2, "Designation is required").max(100),
      qualification: z.string().min(2, "Qualification is required").max(500),
      specialization: z.string().min(2, "Specialization domain is required").max(500),
      specializationSubjectId: pgUuid("Invalid subject ID").nullable().optional(),
      teachingLanguages: z.array(z.string()).min(1, "Select at least 1 authoring language"),
      experienceYears: z.number().min(0, "Experience cannot be negative").max(60, "Invalid experience years"),
      bio: z.string().max(2000).nullable().optional(),
      verificationDocumentUrl: z.string().max(1000).nullable().optional(),
    });

    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      if (req.user.role !== "expert" && req.user.role !== "admin") {
        sendError(res, "Only subject experts can submit expert onboarding.", 403);
        return;
      }

      const parseResult = expertSchema.safeParse(req.body);
      if (!parseResult.success) {
        const errorMsg = parseResult.error.issues.map((i) => i.message).join(", ");
        sendError(res, errorMsg, 400);
        return;
      }

      const data = parseResult.data;
      const pool = getDbPool();
      const client = await pool.connect();

      try {
        await client.query("BEGIN;");

        // 1. Verify subject if specializationSubjectId provided
        let validSubjectId: string | null = null;
        if (data.specializationSubjectId) {
          const subjectCheck = await client.query(
            `SELECT id FROM public.subjects WHERE id = $1 AND status = 'active'`,
            [data.specializationSubjectId]
          );
          if (subjectCheck.rows.length > 0) {
            validSubjectId = subjectCheck.rows[0].id;
          }
        }

        // 2. Upsert user_profiles bio
        await client.query(
          `INSERT INTO public.user_profiles (user_id, first_name, last_name, display_name, bio, updated_at)
           VALUES ($1, 'User', '', 'User', $2, NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             bio = COALESCE($2, public.user_profiles.bio),
             updated_at = NOW();`,
          [req.user.id, data.bio || null]
        );

        // 3. Upsert expert_profiles (verification_status is forced to 'pending')
        await client.query(
          `INSERT INTO public.expert_profiles (
             user_id, designation, qualification, specialization, specialization_subject_id, teaching_languages, experience_years, bio, verification_status, verification_document_url, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9, NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             designation = EXCLUDED.designation,
             qualification = EXCLUDED.qualification,
             specialization = EXCLUDED.specialization,
             specialization_subject_id = EXCLUDED.specialization_subject_id,
             teaching_languages = EXCLUDED.teaching_languages,
             experience_years = EXCLUDED.experience_years,
             bio = EXCLUDED.bio,
             verification_document_url = EXCLUDED.verification_document_url,
             updated_at = NOW();`,
          [
            req.user.id,
            data.designation.trim(),
            data.qualification.trim(),
            data.specialization.trim(),
            validSubjectId,
            JSON.stringify(data.teachingLanguages),
            data.experienceYears,
            data.bio || null,
            data.verificationDocumentUrl?.trim() || null,
          ]
        );

        await client.query("COMMIT;");
        sendSuccess(res, null, "Expert credentials submitted for review successfully.");
      } catch (txErr: any) {
        await client.query("ROLLBACK;");
        throw txErr;
      } finally {
        client.release();
      }
    } catch (err: any) {
      logger.error("[saveExpertOnboarding] Error:", err.message || err);
      sendError(res, "Failed to save expert credentials.", 500);
    }
  }

  /**
   * POST /api/auth/onboarding/complete
   * Authoritative onboarding completion.
   * Validates profile completeness, commits to PostgreSQL, triggers email via Nodemailer,
   * and issues a fresh 15-minute JWT access token with onboardingCompleted: true to eliminate stale token loops.
   */
  static async completeOnboarding(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const userId = req.user.id;
      const pool = getDbPool();
      const client = await pool.connect();

      try {
        await client.query("BEGIN;");

        // 1. Verify user account status
        const userCheck = await client.query<{ account_status: string }>(
          `SELECT account_status FROM public.users WHERE id = $1`,
          [userId]
        );
        const accountStatus = userCheck.rows[0]?.account_status;
        if (accountStatus !== "approved" && accountStatus !== "active") {
          await client.query("ROLLBACK;");
          sendError(res, "Account is pending administrative approval.", 403);
          return;
        }

        // 2. Validate role profile completeness
        const roleRes = await client.query<{ role_code: string }>(
          `SELECT r.code AS role_code 
           FROM public.user_roles ur 
           JOIN public.roles r ON r.id = ur.role_id 
           WHERE ur.user_id = $1 
           LIMIT 1`,
          [userId]
        );
        const role = roleRes.rows[0]?.role_code || req.user.role;

        let schoolName: string | null = null;

        if (role === "student") {
          const studentCheck = await client.query<{ school_name: string; board_id: string; class_id: string }>(
            `SELECT school_name, board_id, class_id FROM public.student_profiles WHERE user_id = $1`,
            [userId]
          );
          if (studentCheck.rows.length === 0 || !studentCheck.rows[0].board_id || !studentCheck.rows[0].class_id) {
            await client.query("ROLLBACK;");
            sendError(res, "Please complete your board and class details before finalizing onboarding.", 400);
            return;
          }
          schoolName = studentCheck.rows[0].school_name;
        } else if (role === "aspirant") {
          const aspirantCheck = await client.query<{ target_year: number }>(
            `SELECT target_year FROM public.aspirant_profiles WHERE user_id = $1`,
            [userId]
          );
          if (aspirantCheck.rows.length === 0 || !aspirantCheck.rows[0].target_year) {
            await client.query("ROLLBACK;");
            sendError(res, "Please complete your target examination preferences before finalizing onboarding.", 400);
            return;
          }
        } else if (role === "expert") {
          const expertCheck = await client.query<{ designation: string; qualification: string; specialization: string }>(
            `SELECT designation, qualification, specialization FROM public.expert_profiles WHERE user_id = $1`,
            [userId]
          );
          if (expertCheck.rows.length === 0 || !expertCheck.rows[0].designation || !expertCheck.rows[0].specialization) {
            await client.query("ROLLBACK;");
            sendError(res, "Please complete your expert qualifications before finalizing onboarding.", 400);
            return;
          }
        }

        // 3. Authoritatively update completion status in both user_profiles and users
        await client.query(
          `UPDATE public.user_profiles 
           SET onboarding_completed = true, onboarding_step = 'completed', updated_at = NOW() 
           WHERE user_id = $1;`,
          [userId]
        );

        await client.query(
          `UPDATE public.users 
           SET onboarding_completed = true, onboarding_step = 'completed', updated_at = NOW() 
           WHERE id = $1;`,
          [userId]
        );

        await client.query("COMMIT;");

        // 4. Trigger transactional completion email via Gmail SMTP Nodemailer
        EmailService.sendOnboardingCompleteEmail(userId, req.user.email, role, schoolName).catch((emailErr) => {
          logger.error("[completeOnboarding] Email notification error:", emailErr.message || emailErr);
        });

        // 5. Issue fresh JWT Access Token with onboardingCompleted: true (Eliminates Stale Token Trap)
        const updatedUser: AuthenticatedUser = {
          id: userId,
          email: req.user.email,
          role: role as UserRole,
          accountStatus,
          onboardingCompleted: true,
        };

        const sessionId = req.sessionId || crypto.randomUUID();
        const freshToken = SessionService.createAccessToken(updatedUser, sessionId);

        // Update HttpOnly session cookie
        SessionService.setSessionCookie(res, freshToken.token, freshToken.expiresAt);

        sendSuccess(
          res,
          {
            token: freshToken.token,
            accessToken: freshToken.token,
            user: updatedUser,
            dashboardUrl: `/${role}/dashboard`,
          },
          "Onboarding completed successfully. Welcome to Prefix 4 Mock!"
        );
      } catch (txErr: any) {
        await client.query("ROLLBACK;");
        throw txErr;
      } finally {
        client.release();
      }
    } catch (err: any) {
      logger.error("[completeOnboarding] Error:", err.message || err);
      sendError(res, "Failed to complete onboarding.", 500);
    }
  }
}
