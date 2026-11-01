import { Response, NextFunction } from "express";
import { getAdminClient } from "../config/supabase";
import { AuthenticatedRequest, UserRole } from "../types";
import { SessionService } from "../services/session.service";
import { sendError } from "../utils/response";
import { logger } from "../utils/logger";

import { config } from "../config/env";

/**
 * Hybrid Authentication Middleware.
 *
 * Evaluation Strategy:
 * 1. Checks Authorization Header ("Bearer <token>") OR HttpOnly Cookie ("app_session").
 * 2. PRIMARY: Validates application-issued session JWT and database active session status (Direct Google OAuth).
 * 3. FALLBACK: Validates legacy Supabase Auth token (for email/OTP and backward compatibility).
 * 4. Strictly protects all endpoints: unauthorized or invalid tokens are rejected with 401.
 * 5. CSRF defense: Validates request origin on state-changing requests authenticated via cookie.
 */
export async function authenticateToken(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  let token: string | null = null;
  let tokenFromCookie = false;

  // 1. Extract Bearer token from Authorization header if present
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7).trim();
  }

  // 2. Fallback to HttpOnly cookie (e.g. browser navigation / cross-site requests)
  if (!token && req.cookies && req.cookies[SessionService.COOKIE_NAME]) {
    token = req.cookies[SessionService.COOKIE_NAME];
    tokenFromCookie = true;
  }

  if (!token) {
    sendError(res, "Authorization required. Please log in.", 401);
    return;
  }

  // CSRF Defense: Validate origin for cookie-authenticated mutating requests
  if (tokenFromCookie && ["POST", "PUT", "DELETE", "PATCH"].includes(req.method)) {
    const origin = req.headers.origin || req.headers.referer;
    if (origin) {
      try {
        const originUrl = new URL(origin).origin;
        const allowedOrigins = [
          config.FRONTEND_URL,
          "http://localhost:3000",
          "http://127.0.0.1:3000",
        ].filter(Boolean).map((o) => new URL(o).origin);

        if (!allowedOrigins.includes(originUrl)) {
          sendError(res, "Cross-site request forgery protection: untrusted origin", 403);
          return;
        }
      } catch {
        sendError(res, "Invalid request origin", 403);
        return;
      }
    }
  }

  try {
    // 3. STEP A (Primary): Verify Application Session Token
    const appUser = await SessionService.verifySessionToken(token);
    if (appUser) {
      req.user = appUser;
      req.token = token;
      req.authType = "app_session";
      return next();
    }

    // 4. STEP B (Legacy Compatibility): Verify Supabase GoTrue Bearer token
    const adminClient = getAdminClient();
    const { data: { user }, error } = await adminClient.auth.getUser(token);

    if (!error && user) {
      // Resolve user's database role and profile status
      let role: UserRole = "student";
      let accountStatus = "active";
      let onboardingCompleted = false;

      const [userRow, roleRow, profileRow] = await Promise.all([
        adminClient.from("users").select("account_status").eq("id", user.id).maybeSingle(),
        adminClient.from("user_roles").select("roles(code)").eq("user_id", user.id).maybeSingle(),
        adminClient.from("user_profiles").select("onboarding_completed").eq("user_id", user.id).maybeSingle(),
      ]);

      if (userRow.data?.account_status) {
        accountStatus = userRow.data.account_status;
      }

      const joinedRole = Array.isArray(roleRow.data?.roles) ? roleRow.data.roles[0] : roleRow.data?.roles;
      if (joinedRole && typeof joinedRole === "object" && "code" in joinedRole) {
        role = (joinedRole as { code: UserRole }).code;
      } else if (user.user_metadata?.role) {
        role = user.user_metadata.role;
      }

      if (profileRow.data?.onboarding_completed !== undefined) {
        onboardingCompleted = profileRow.data.onboarding_completed;
      } else if (user.user_metadata?.onboarding_completed) {
        onboardingCompleted = true;
      }

      req.user = {
        id: user.id,
        email: user.email || "",
        phone: user.phone || null,
        role,
        accountStatus,
        onboardingCompleted,
      };
      req.token = token;
      req.authType = "supabase";

      return next();
    }

    // 5. If neither credential matches, reject with 401
    sendError(res, "Invalid or expired authorization token", 401);
  } catch (err: any) {
    logger.error("[authenticateToken] Error:", err.message || err);
    sendError(res, "Authentication service error", 500);
  }
}

export const requireAuth = authenticateToken;
