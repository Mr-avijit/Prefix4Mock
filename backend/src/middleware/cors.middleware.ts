import cors from "cors";
import { config, parseAllowedOrigins } from "../config/env";

export interface CorsMiddlewareOptions {
  allowedOrigins?: string[];
  rawAllowedOrigins?: string;
}

/**
 * Validates an incoming HTTP `Origin` header strictly against an allowlist.
 * - Requests with no `Origin` (`origin === undefined`) are allowed for non-browser / webhook / CLI callers.
 * - String `"null"`, malformed URLs, wildcards, embedded paths/credentials, and unknown origins are strictly rejected.
 * - Never falls back to accepting arbitrary origins in development or staging.
 * - Never trusts `X-Forwarded-Origin` / `X-Forwarded-Host` without an explicit verified proxy boundary.
 */
export function evaluateCorsOrigin(
  origin: string | undefined,
  allowedOrigins: readonly string[]
): { allowed: boolean; normalizedOrigin: string | null; reason?: string } {
  if (origin === undefined) {
    return { allowed: true, normalizedOrigin: null };
  }

  const parsedCandidate = parseAllowedOrigins(undefined, [origin]);
  if (parsedCandidate.valid.length !== 1 || parsedCandidate.rejected.length > 0) {
    return { allowed: false, normalizedOrigin: null, reason: "MALFORMED_OR_UNSAFE_ORIGIN" };
  }

  const normalized = parsedCandidate.valid[0];
  const allowedSet = new Set(parseAllowedOrigins(undefined, allowedOrigins).valid);
  if (allowedSet.has(normalized)) {
    return { allowed: true, normalizedOrigin: normalized };
  }

  return { allowed: false, normalizedOrigin: normalized, reason: "ORIGIN_NOT_ALLOWLISTED" };
}

export function createCorsMiddleware(options?: CorsMiddlewareOptions) {
  const resolved = options?.allowedOrigins
    ? parseAllowedOrigins(options.rawAllowedOrigins, options.allowedOrigins).valid
    : options?.rawAllowedOrigins !== undefined
      ? parseAllowedOrigins(options.rawAllowedOrigins, [config.FRONTEND_URL]).valid
      : config.ALLOWED_ORIGINS;

  return cors({
    origin: (origin, callback) => {
      const verdict = evaluateCorsOrigin(origin, resolved);
      if (verdict.allowed) {
        callback(null, true);
      } else {
        callback(new Error("CORS policy violation: origin not allowed"));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "x-razorpay-signature", "x-razorpay-event-id"],
  });
}

export const corsMiddleware = createCorsMiddleware();
