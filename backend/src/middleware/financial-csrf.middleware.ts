// backend/src/middleware/financial-csrf.middleware.ts
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "../types";
import { config } from "../config/env";
import { SessionService } from "../services/session.service";
import { sendError } from "../utils/response";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const STRICT_JWT_BEARER_REGEX = /^Bearer\s+[A-Za-z0-9\-_=]+\.[A-Za-z0-9\-_=]+\.[A-Za-z0-9\-_=]+$/i;

export interface FinancialCsrfGuardOptions {
  allowedOrigins?: string[];
  nodeEnv?: string;
}

function buildAllowedOrigins(options?: FinancialCsrfGuardOptions): Set<string> {
  const env = options?.nodeEnv ?? config.NODE_ENV;
  const rawList = options?.allowedOrigins ?? [
    ...config.ALLOWED_ORIGINS,
    config.FRONTEND_URL,
    ...(env === "development" || env === "test" ? ["http://localhost:3000", "http://127.0.0.1:3000"] : []),
  ];

  const allowed = new Set<string>();
  for (const item of rawList) {
    if (!item || typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed === "*") continue; // Never allow wildcard origins
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        allowed.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin config entries safely
    }
  }
  return allowed;
}

function requestHasSessionCookies(req: AuthenticatedRequest): boolean {
  const cookies = req.cookies;
  if (!cookies || typeof cookies !== "object") return false;
  return Boolean(
    cookies[SessionService.ACCESS_COOKIE_NAME] ||
      cookies[SessionService.COOKIE_NAME] ||
      cookies[SessionService.REFRESH_COOKIE_NAME]
  );
}

function parseExactOrigin(rawHeader: unknown): string | null {
  if (typeof rawHeader !== "string") return null;
  const trimmed = rawHeader.trim();
  if (!trimmed || trimmed.toLowerCase() === "null") return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Factory creating fail-closed CSRF protection middleware for financial & KYC mutations.
 *
 * Rules:
 * - Safe HTTP methods (GET/HEAD/OPTIONS) pass through.
 * - Genuinely verified Bearer token requests (`req.authTransport === "bearer"` or strict JWT without cookies)
 *   are preserved without Origin coupling.
 * - Cookie-authenticated requests (or requests carrying session cookies alongside empty/malformed/unverified
 *   Authorization headers) MUST supply either a trusted `Origin` or valid `Referer` matching allowedOrigins.
 * - Missing both Origin and Referer, `Origin: null`, arbitrary forwarded headers, or untrusted origins FAIL CLOSED (403).
 */
export function createFinancialCsrfGuard(options?: FinancialCsrfGuardOptions) {
  const allowedOrigins = buildAllowedOrigins(options);

  return function requireFinancialCsrfProtection(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): void {
    const method = (req.method || "GET").toUpperCase();
    if (!MUTATING_METHODS.has(method)) {
      next();
      return;
    }

    const rawAuthHeader = typeof req.headers?.authorization === "string" ? req.headers.authorization.trim() : "";
    const hasStrictBearerToken = STRICT_JWT_BEARER_REGEX.test(rawAuthHeader);
    const hasCookies = requestHasSessionCookies(req);

    // Preserve verified Bearer authentication ONLY when authentication succeeded via Bearer token
    // (or standalone strict JWT without session cookies when req.authTransport isn't cookie-bound).
    if (req.authTransport === "bearer" && hasStrictBearerToken) {
      next();
      return;
    }
    if (!req.authTransport && !hasCookies && hasStrictBearerToken) {
      next();
      return;
    }

    // Notice: Never inspect X-Forwarded-Host, X-Forwarded-Origin, or Forwarded headers for CSRF trust.
    const originHeader = req.headers?.origin;
    const refererHeader = req.headers?.referer;

    if (originHeader !== undefined) {
      const parsedOrigin = parseExactOrigin(originHeader);
      if (!parsedOrigin || !allowedOrigins.has(parsedOrigin)) {
        sendError(res, "Cross-site request forgery protection: untrusted or null origin.", 403);
        return;
      }
      next();
      return;
    }

    if (refererHeader !== undefined) {
      const parsedRefererOrigin = parseExactOrigin(refererHeader);
      if (!parsedRefererOrigin || !allowedOrigins.has(parsedRefererOrigin)) {
        sendError(res, "Cross-site request forgery protection: untrusted or invalid referer.", 403);
        return;
      }
      next();
      return;
    }

    // Fail closed when both Origin and Referer are missing on cookie-authenticated or non-Bearer mutations
    sendError(
      res,
      "Cross-site request forgery protection: missing origin metadata for cookie-authenticated mutation.",
      403
    );
  };
}

export const requireFinancialCsrf = createFinancialCsrfGuard();
