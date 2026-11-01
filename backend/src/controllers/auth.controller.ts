import { Request, Response } from "express";
import crypto from "crypto";
import { getAdminClient } from "../config/supabase";
import { EmailService } from "../services/email.service";
import { GoogleAuthService } from "../services/google-auth.service";
import { SessionService } from "../services/session.service";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";
import { AuthenticatedRequest, AuthenticatedUser, UserRole } from "../types";
import { config } from "../config/env";

export class AuthController {
  /**
   * POST /api/auth/otp/send
   * Generates email OTP via Supabase GoTrue Admin and sends via Gmail SMTP.
   */
  static async sendEmailOtp(req: Request, res: Response): Promise<void> {
    try {
      const { email, isSignUp } = req.body;
      if (!email || typeof email !== "string") {
        sendError(res, "Valid email address required", 400);
        return;
      }

      const adminClient = getAdminClient();

      // Check user existence if not signup (enumeration safety)
      let userExists = true;
      if (!isSignUp) {
        const { data: existingUser } = await adminClient
          .from("users")
          .select("id")
          .eq("email", email)
          .maybeSingle();

        if (!existingUser) {
          userExists = false;
        }
      }

      // Compute client IP and UA hashes
      const ip = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
      const userAgent = (req.headers["user-agent"] as string) || "";
      const ipHash = crypto.createHash("sha256").update(ip).digest("hex");
      const uaHash = crypto.createHash("sha256").update(userAgent).digest("hex");

      const requestId = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + 3 * 60 * 1000).toISOString();

      // Atomic rate limiter using database advisory lock
      const { data: checkData, error: checkError } = await adminClient.rpc(
        "check_and_log_otp_send",
        {
          p_email: email,
          p_request_id: requestId,
          p_ip_hash: ipHash || null,
          p_user_agent_hash: uaHash || null,
          p_expires_at: expiresAt,
          p_cooldown_seconds: 30,
          p_max_sends_15m: 3,
        }
      );

      if (checkError) {
        logger.error("[sendEmailOtp] Rate limit RPC error:", checkError.message);
        sendError(res, "Verification failed due to a server error", 500);
        return;
      }

      const checkResult = checkData as { success: boolean; error?: string };
      if (!checkResult.success) {
        if (checkResult.error === "cooldown") {
          sendError(res, "Please wait 30 seconds before requesting another code", 429);
          return;
        }
        if (checkResult.error === "frequency") {
          sendError(res, "Too many verification codes requested. Please try again in 15 minutes", 429);
          return;
        }
        sendError(res, "Too many requests. Please try again later", 429);
        return;
      }

      let otpLength = 6;
      if (userExists) {
        const linkRes = await adminClient.auth.admin.generateLink({
          type: "magiclink",
          email,
          options: {
            redirectTo: `${config.FRONTEND_URL}/auth/callback`,
          },
        });

        if (linkRes.error) {
          logger.error("[sendEmailOtp] generateLink error:", linkRes.error.message);
          sendError(res, linkRes.error.message, 400);
          return;
        }

        const user = linkRes.data.user;
        const otpCode = linkRes.data?.properties?.email_otp;
        if (otpCode) {
          otpLength = otpCode.length;
        }

        if (user && otpCode) {
          await EmailService.sendEmailVerificationOtpEmail(user.id, email, otpCode, "3 minutes");
        }
      }

      sendSuccess(res, { requiresOtp: true, otpLength }, "Verification code sent successfully");
    } catch (err: any) {
      logger.error("[sendEmailOtp] Error:", err.message || err);
      sendError(res, "Failed to send verification code", 500);
    }
  }

  /**
   * POST /api/auth/otp/verify
   * Verifies OTP code using GoTrue verifyOtp and marks consumed in DB.
   */
  static async verifyEmailOtp(req: Request, res: Response): Promise<void> {
    try {
      const { email, token } = req.body;
      if (!email || !token || !/^\d{6,8}$/.test(token)) {
        sendError(res, "Invalid verification code format", 400);
        return;
      }

      const adminClient = getAdminClient();

      const ip = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
      const userAgent = (req.headers["user-agent"] as string) || "";
      const ipHash = crypto.createHash("sha256").update(ip).digest("hex");
      const uaHash = crypto.createHash("sha256").update(userAgent).digest("hex");
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

      const { data: checkData, error: checkError } = await adminClient.rpc(
        "check_and_log_otp_verify",
        {
          p_email: email,
          p_otp_hash: tokenHash,
          p_ip_hash: ipHash || null,
          p_user_agent_hash: uaHash || null,
          p_max_attempts_15m: 10,
          p_max_failed_per_otp: 5,
        }
      );

      if (checkError) {
        logger.error("[verifyEmailOtp] Verify rate limit RPC error:", checkError.message);
        sendError(res, "Verification failed due to a server error", 500);
        return;
      }

      const checkResult = checkData as any;
      if (!checkResult.success) {
        if (checkResult.error === "global_limit") {
          sendError(res, "Too many verification attempts. Please try again later", 429);
          return;
        }
        if (checkResult.error === "brute_force") {
          sendError(res, "Too many incorrect attempts. Please request a new verification code", 429);
          return;
        }
        sendError(res, "Verification request rejected", 400);
        return;
      }

      // Verify OTP through Supabase GoTrue
      const { data: sessionData, error: verifyError } = await adminClient.auth.verifyOtp({
        email,
        token,
        type: "email",
      });

      if (verifyError) {
        logger.error("[verifyEmailOtp] verifyOtp failed:", verifyError.message);
        sendError(res, verifyError.message, 400);
        return;
      }

      // Consume OTP in audit table
      await adminClient.rpc("consume_otp_request", {
        p_email: email,
        p_request_id: checkResult.active_request_id,
        p_attempt_count: checkResult.new_attempt_count,
      });

      sendSuccess(res, { session: sessionData.session, user: sessionData.user }, "Verification successful");
    } catch (err: any) {
      logger.error("[verifyEmailOtp] Error:", err.message || err);
      sendError(res, "Failed to verify code", 500);
    }
  }

  /**
   * POST /api/auth/register/complete
   * Creates platform account in single atomic transaction using create_platform_account RPC.
   */
  static async completeRegistration(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const { role, fullName, gender, dob, address, agreedToTerms, agreedToPrivacy, agreedToRefund } = req.body;

      if (!agreedToTerms || !agreedToPrivacy || !agreedToRefund) {
        sendError(res, "Please review and accept all required legal policies", 400);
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

      // Update Supabase Auth user metadata
      await adminClient.auth.admin.updateUserById(req.user.id, {
        user_metadata: {
          account_status: "pending",
          registration_submitted: true,
          role: roleCode,
          onboarding_completed: false,
          onboarding_step: "not_started",
          full_name: displayName,
        },
      });

      // Send signup success email asynchronously
      EmailService.sendSignupSuccessEmail(req.user.id, req.user.email, displayName).catch((err) => {
        logger.error("[completeRegistration] Signup success email error:", err);
      });

      sendSuccess(res, null, "Registration submitted successfully. Pending administrative review.");
    } catch (err: any) {
      logger.error("[completeRegistration] Error:", err.message || err);
      sendError(res, "Registration processing failed", 500);
    }
  }

  /**
   * GET /api/auth/onboarding/state
   * Retrieves complete onboarding state for current authenticated user.
   */
  static async getOnboardingState(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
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
      sendError(res, "Failed to load onboarding state", 500);
    }
  }

  /**
   * POST /api/auth/onboarding/complete
   * Finalizes onboarding and triggers welcome email.
   */
  static async completeOnboarding(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const adminClient = getAdminClient();

      await Promise.all([
        adminClient.from("user_profiles").update({
          onboarding_completed: true,
          onboarding_step: "completed",
          updated_at: new Date().toISOString(),
        }).eq("user_id", req.user.id),
        adminClient.auth.admin.updateUserById(req.user.id, {
          user_metadata: {
            onboarding_completed: true,
            onboarding_step: "completed",
          },
        }),
      ]);

      // Trigger completion email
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

      sendSuccess(res, null, "Onboarding completed successfully");
    } catch (err: any) {
      logger.error("[completeOnboarding] Error:", err.message || err);
      sendError(res, "Failed to complete onboarding", 500);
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
      res.cookie("oauth_state", JSON.stringify({ state, codeVerifier }), {
        httpOnly: true,
        secure: config.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 10 * 60 * 1000,
        path: "/",
      });

      const authUrl = GoogleAuthService.getAuthorizationUrl(state, codeChallenge);

      // Support JSON response if requested by client
      if (req.query.format === "json") {
        sendSuccess(res, { url: authUrl });
        return;
      }

      res.redirect(authUrl);
    } catch (err: any) {
      logger.error("[initiateGoogleAuth] Error:", err.message || err);
      sendError(res, "Failed to initiate Google authentication", 500);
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
    res.clearCookie("oauth_state", { path: "/" });

    try {
      // Exchange code for tokens and cryptographically verify Google identity
      const googleProfile = await GoogleAuthService.verifyCodeAndGetProfile(
        code,
        cookieData.codeVerifier
      );

      const adminClient = getAdminClient();

      // Atomic RPC call in Supabase PostgreSQL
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

      const { token, expiresAt } = await SessionService.createSession(sessionUser, req);

      // Set HttpOnly, Secure application session cookie
      SessionService.setSessionCookie(res, token, expiresAt);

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
   * GET /api/auth/session
   * Returns authenticated user info and profile for active application or Supabase session.
   */
  static async getSession(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "No active session", 401);
        return;
      }

      const adminClient = getAdminClient();
      const [profileRes, rolesRes] = await Promise.all([
        adminClient
          .from("user_profiles")
          .select("user_id, display_name, gender, avatar_url, bio, onboarding_completed")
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
          token: req.token,
        },
        "Active session retrieved"
      );
    } catch (err: any) {
      logger.error("[getSession] Error:", err.message || err);
      sendError(res, "Failed to load session", 500);
    }
  }

  /**
   * POST /api/auth/logout
   * Invalidates application session in database and clears cookies.
   */
  static async logout(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (req.sessionId) {
        await SessionService.revokeSession(req.sessionId);
      } else if (req.user?.id) {
        await SessionService.revokeAllUserSessions(req.user.id);
      }

      SessionService.clearSessionCookie(res);
      sendSuccess(res, null, "Logged out successfully");
    } catch (err: any) {
      logger.error("[logout] Error:", err.message || err);
      SessionService.clearSessionCookie(res);
      sendSuccess(res, null, "Logged out successfully");
    }
  }
}

