import { Request, Response } from "express";
import { getAdminClient } from "../config/supabase";
import { EmailService } from "../services/email.service";
import { GoogleAuthService } from "../services/google-auth.service";
import { SessionService } from "../services/session.service";
import { OtpService } from "../services/otp.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";
import { AuthenticatedRequest, AuthenticatedUser, UserRole } from "../types";
import { config } from "../config/env";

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

      const adminClient = getAdminClient();

      // Check user existence (Enumeration-safe: we don't disclose whether account exists)
      let userExists = true;
      let existingUser: any = null;
      const { data: dbUser } = await adminClient
        .from("users")
        .select("id, account_status, email_verified_at")
        .eq("email", normalizedEmail)
        .maybeSingle();

      if (dbUser) {
        existingUser = dbUser;
      } else {
        userExists = false;
      }

      // If user attempts sign-in for a non-existent email, prevent enumeration by returning a generic success,
      // but do not dispatch an OTP email to the non-existent user.
      if (!userExists && purpose === "signin") {
        logger.info(`[sendEmailOtp] Simulated OTP send to unregistered email (enumeration safety): ${normalizedEmail}`);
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

      const adminClient = getAdminClient();

      // 2. Provision or link user in database via atomic RPC
      const { data: rpcRows, error: rpcError } = await adminClient.rpc("link_or_create_email_user", {
        p_email: normalizedEmail,
        p_purpose: purpose,
      });

      if (rpcError || !rpcRows || rpcRows.length === 0) {
        logger.error("[verifyEmailOtp] link_or_create_email_user failed:", rpcError?.message);
        sendError(res, "Failed to finalize user account. Please try again.", 500);
        return;
      }

      const userRow = rpcRows[0];

      // 3. Issue application session
      const sessionUser: AuthenticatedUser = {
        id: userRow.out_user_id,
        email: userRow.out_email,
        role: userRow.out_role as UserRole,
        accountStatus: userRow.out_account_status,
        onboardingCompleted: userRow.out_onboarding_completed,
      };

      const sessionResult = await SessionService.createSession(sessionUser, req);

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

      const adminClient = getAdminClient();

      // Atomic RPC call in PostgreSQL
      const { data: rpcRows, error: rpcError } = await adminClient.rpc(
        "link_or_create_google_user",
        {
          p_google_sub: googleProfile.sub,
          p_email: googleProfile.email,
          p_email_verified: googleProfile.emailVerified,
          p_name: googleProfile.name,
          p_given_name: googleProfile.givenName,
          p_family_name: googleProfile.familyName,
          p_picture: googleProfile.picture,
        }
      );

      if (rpcError || !rpcRows || rpcRows.length === 0) {
        logger.error("[handleGoogleCallback] link_or_create_google_user failed:", rpcError?.message);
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

      const adminClient = getAdminClient();
      const [profileRes, rolesRes] = await Promise.all([
        adminClient
          .from("user_profiles")
          .select("user_id, first_name, last_name, display_name, gender, avatar_url, bio, onboarding_completed, onboarding_step")
          .eq("user_id", req.user.id)
          .maybeSingle(),
        adminClient
          .from("user_roles")
          .select("roles(code, name)")
          .eq("user_id", req.user.id),
      ]);

      const parsedRoles = (rolesRes.data || [])
        .map((r: any) => {
          const joined = r.roles;
          if (!joined) return null;
          const role = Array.isArray(joined) ? joined[0] : joined;
          return role ? { role_code: role.code, role_name: role.name } : null;
        })
        .filter(Boolean);

      sendSuccess(
        res,
        {
          user: req.user,
          profile: profileRes.data || null,
          roles: parsedRoles,
          authType: req.authType,
          sessionId: req.sessionId,
          token: req.token,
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
        result.refreshToken!,
        result.expiresAt,
        result.refreshExpiresAt
      );

      sendSuccess(
        res,
        {
          accessToken: result.accessToken,
          token: result.accessToken,
          expiresAt: result.expiresAt,
          user: result.user,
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
   * GET /api/auth/sessions
   * Lists all active login sessions for the authenticated user.
   */
  static async listSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const sessions = await SessionService.getUserSessions(req.user.id, req.sessionId);
      sendSuccess(res, { sessions }, "Active sessions retrieved.");
    } catch (err: any) {
      logger.error("[listSessions] Error:", err.message || err);
      sendError(res, "Failed to list sessions.", 500);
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

      const adminClient = getAdminClient();
      // Ensure the session belongs to the current user
      const { data: sessionRow } = await adminClient
        .from("user_sessions")
        .select("id, user_id")
        .eq("id", targetSessionId)
        .eq("user_id", req.user.id)
        .maybeSingle();

      if (!sessionRow) {
        sendError(res, "Session not found or access denied.", 404);
        return;
      }

      await SessionService.revokeSession(targetSessionId);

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
   * Invalidates current session in database and clears session cookies.
   */
  static async logout(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (req.sessionId) {
        await SessionService.revokeSession(req.sessionId);
      } else if (req.user?.id) {
        await SessionService.revokeAllUserSessions(req.user.id);
      }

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

      await SessionService.revokeAllUserSessions(req.user.id);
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

      const adminClient = getAdminClient();
      const nameParts = (fullName || "User").trim().split(/\s+/);
      const firstName = nameParts[0] || "User";
      const lastName = nameParts.slice(1).join(" ") || "";
      const displayName = fullName || "User";

      const addressData = address || {
        addressLine: "",
        locality: "",
        state: "Delhi NCR",
        district: "",
        pincode: "",
      };

      const roleCode = role === "expert" ? "expert" : role === "aspirant" ? "aspirant" : "student";

      const { error: rpcError } = await adminClient.rpc("create_platform_account", {
        p_user_id: req.user.id,
        p_email: req.user.email,
        p_phone: req.user.phone || null,
        p_role: roleCode,
        p_first_name: firstName,
        p_last_name: lastName,
        p_display_name: displayName,
        p_gender: gender || null,
        p_dob: dob || null,
        p_address: {
          address_line: addressData.addressLine || "",
          locality: addressData.locality || "",
          state: addressData.state || "",
          district: addressData.district || "",
          pincode: addressData.pincode || "",
        },
        p_city: addressData.district || null,
        p_state: addressData.state || null,
        p_postal_code: addressData.pincode || null,
      });

      if (rpcError) {
        logger.error("[completeRegistration] create_platform_account error:", rpcError.message);
        sendError(res, rpcError.message, 400);
        return;
      }

      // Send signup success email asynchronously
      EmailService.sendSignupSuccessEmail(req.user.id, req.user.email, displayName).catch((err) => {
        logger.error("[completeRegistration] Signup success email error:", err);
      });

      sendSuccess(res, null, "Registration submitted successfully. Pending administrative review.");
    } catch (err: any) {
      logger.error("[completeRegistration] Error:", err.message || err);
      sendError(res, "Registration processing failed.", 500);
    }
  }

  /**
   * GET /api/auth/onboarding/state
   */
  static async getOnboardingState(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const adminClient = getAdminClient();

      const [userRes, profileRes, roleRes] = await Promise.all([
        adminClient.from("users").select("account_status").eq("id", req.user.id).maybeSingle(),
        adminClient.from("user_profiles").select("*").eq("user_id", req.user.id).maybeSingle(),
        adminClient.from("user_roles").select("roles(code, name)").eq("user_id", req.user.id).maybeSingle(),
      ]);

      const accountStatus = userRes.data?.account_status || req.user.accountStatus;
      const profile = profileRes.data;
      const joinedRole = Array.isArray(roleRes.data?.roles) ? roleRes.data.roles[0] : roleRes.data?.roles;
      const roleCode = joinedRole && typeof joinedRole === "object" && "code" in joinedRole
        ? (joinedRole as { code: string }).code
        : req.user.role;

      let roleProfile: any = null;
      if (roleCode === "student") {
        const { data } = await adminClient.from("student_profiles").select("*").eq("user_id", req.user.id).maybeSingle();
        roleProfile = data;
      } else if (roleCode === "aspirant") {
        const { data } = await adminClient.from("aspirant_profiles").select("*").eq("user_id", req.user.id).maybeSingle();
        roleProfile = data;
      } else if (roleCode === "expert") {
        const { data } = await adminClient.from("expert_profiles").select("*").eq("user_id", req.user.id).maybeSingle();
        roleProfile = data;
      }

      sendSuccess(res, {
        userId: req.user.id,
        email: req.user.email,
        role: roleCode,
        accountStatus,
        displayName: profile?.display_name || "User",
        avatarUrl: profile?.avatar_url || null,
        gender: profile?.gender || null,
        onboardingCompleted: profile?.onboarding_completed || req.user.onboardingCompleted,
        onboardingStep: profile?.onboarding_step || "academic_info",
        profile,
        roleProfile,
      });
    } catch (err: any) {
      logger.error("[getOnboardingState] Error:", err.message || err);
      sendError(res, "Failed to load onboarding state.", 500);
    }
  }

  /**
   * POST /api/auth/onboarding/complete
   */
  static async completeOnboarding(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized.", 401);
        return;
      }

      const adminClient = getAdminClient();

      await adminClient.from("user_profiles").update({
        onboarding_completed: true,
        onboarding_step: "completed",
        updated_at: new Date().toISOString(),
      }).eq("user_id", req.user.id);

      // Trigger completion email asynchronously
      if (req.user.role === "student") {
        const { data: studentProfile } = await adminClient
          .from("student_profiles")
          .select("school_name")
          .eq("user_id", req.user.id)
          .maybeSingle();

        EmailService.sendOnboardingCompleteEmail(
          req.user.id,
          req.user.email,
          "student",
          studentProfile?.school_name || "your school"
        ).catch(() => {});
      } else {
        EmailService.sendOnboardingCompleteEmail(req.user.id, req.user.email, req.user.role, null).catch(() => {});
      }

      sendSuccess(res, null, "Onboarding completed successfully.");
    } catch (err: any) {
      logger.error("[completeOnboarding] Error:", err.message || err);
      sendError(res, "Failed to complete onboarding.", 500);
    }
  }
}
