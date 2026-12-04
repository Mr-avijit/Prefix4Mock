import { Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { AuthenticatedRequest, AuthenticatedUser, UserRole } from "../types";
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
  let tokenFromBearer = false;

  // 1. Extract non-empty Bearer token from Authorization header if present
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && /^Bearer\s+/i.test(authHeader)) {
    const candidate = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (candidate.length > 0) {
      token = candidate;
      tokenFromBearer = true;
    }
  }

  // 2. Fallback to HttpOnly cookie (e.g. browser navigation / cross-site requests)
  if (!token && req.cookies) {
    token = req.cookies[SessionService.ACCESS_COOKIE_NAME] || req.cookies[SessionService.COOKIE_NAME] || null;
    if (token) {
      tokenFromCookie = true;
    }
  }

  const rawRefreshToken = req.cookies ? req.cookies[SessionService.REFRESH_COOKIE_NAME] : null;

  if (!token && !rawRefreshToken) {
    sendError(res, "Authorization required. Please log in.", 401);
    return;
  }

  // CSRF Defense: Validate origin for cookie-authenticated mutating requests
  if ((tokenFromCookie || Boolean(rawRefreshToken)) && ["POST", "PUT", "DELETE", "PATCH"].includes(req.method)) {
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
    // 3. Verify Native Application Session Token
    let appUser: AuthenticatedUser | null = null;
    if (token) {
      appUser = await SessionService.verifySessionToken(token);
      if (appUser) {
        req.user = appUser;
        req.token = token;
        req.authType = "app_session";
        req.authTransport = tokenFromBearer && !tokenFromCookie ? "bearer" : "cookie";
        const decoded = jwt.decode(token) as any;
        if (decoded && typeof decoded === "object" && decoded.sid) {
          req.sessionId = decoded.sid;
        }
        return next();
      }
    }

    // 4. Transparent Session Renewal:
    // If access token is expired/invalid (or was missing) but valid HttpOnly refresh cookie is present,
    // rotate and refresh session transparently without disrupting in-flight API calls or browser sessions.
    if (!appUser && rawRefreshToken && typeof rawRefreshToken === "string") {
      try {
        const refreshResult = await SessionService.rotateRefreshToken(rawRefreshToken.trim(), req);
        if (refreshResult.success && refreshResult.user && refreshResult.accessToken) {
          req.user = refreshResult.user;
          req.token = refreshResult.accessToken;
          req.sessionId = refreshResult.sessionId;
          req.authType = "app_session";
          req.authTransport = "cookie";

          SessionService.setAuthCookies(
            res,
            refreshResult.accessToken,
            refreshResult.refreshToken!,
            refreshResult.expiresAt,
            refreshResult.refreshExpiresAt,
            refreshResult.user.role
          );
          return next();
        } else {
          if (refreshResult.error === "token_reuse_detected") {
            logger.warn("[authenticateToken] Token reuse detected during transparent renewal. Revoking session family.");
            SessionService.clearAuthCookies(res);
            sendError(res, "Security alert: token reuse detected. All sessions revoked for safety.", 401);
            return;
          }
          if (refreshResult.error === "user_blocked") {
            SessionService.clearAuthCookies(res);
            sendError(res, "Account is suspended or blocked. Please contact support.", 403);
            return;
          }
        }
      } catch (refreshErr: any) {
        logger.warn("[authenticateToken] Transparent refresh failed:", refreshErr.message || refreshErr);
      }
    }

    // 5. Reject with 401 if invalid or expired
    sendError(res, "Invalid or expired authorization token. Please sign in again.", 401);
  } catch (err: any) {
    logger.error("[authenticateToken] Error:", err.message || err);
    sendError(res, "Authentication service error", 500);
  }
}

export const requireAuth = authenticateToken;

/**
 * Optional Authentication Middleware.
 * Populates req.user and req.sessionId if a valid session exists,
 * but allows unauthenticated / expired requests to proceed (e.g. for idempotent logout).
 */
export async function optionalAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  let token: string | null = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7).trim();
  }
  if (!token && req.cookies) {
    token = req.cookies[SessionService.ACCESS_COOKIE_NAME] || req.cookies[SessionService.COOKIE_NAME] || null;
  }

  if (token) {
    try {
      const appUser = await SessionService.verifySessionToken(token);
      if (appUser) {
        req.user = appUser;
        req.token = token;
        req.authType = "app_session";
        const decoded = jwt.decode(token) as any;
        if (decoded && typeof decoded === "object" && decoded.sid) {
          req.sessionId = decoded.sid;
        }
        return next();
      }
    } catch (_) {}
  }

  // Attempt transparent renewal from refresh token cookie if present
  if (!req.user && req.cookies && req.cookies[SessionService.REFRESH_COOKIE_NAME]) {
    try {
      const rawRefreshToken = req.cookies[SessionService.REFRESH_COOKIE_NAME];
      if (typeof rawRefreshToken === "string") {
        const refreshResult = await SessionService.rotateRefreshToken(rawRefreshToken.trim(), req);
        if (refreshResult.success && refreshResult.user && refreshResult.accessToken) {
          req.user = refreshResult.user;
          req.token = refreshResult.accessToken;
          req.sessionId = refreshResult.sessionId;
          req.authType = "app_session";
          SessionService.setAuthCookies(
            res,
            refreshResult.accessToken,
            refreshResult.refreshToken!,
            refreshResult.expiresAt,
            refreshResult.refreshExpiresAt,
            refreshResult.user.role
          );
        }
      }
    } catch (_) {}
  }

  return next();
}
