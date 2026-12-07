// backend/src/middleware/rate-limit.middleware.ts
import crypto from "crypto";
import { Request, Response, NextFunction } from "express";
import { AuthenticatedRequest } from "../types";
import { config } from "../config/env";
import { getPrismaClient } from "../config/prisma";
import { logger } from "../utils/logger";
import {
  PAYOUT_ERROR_CODES,
  PartnerPayoutDomainError,
  sendPayoutErrorResponse,
} from "../validators/partner-payout.schema";

export type RateLimitKeyStrategy = "user" | "ip" | "user_and_ip";

export interface RateLimitConsumeResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  storeKind: "postgres" | "memory" | "custom";
}

export interface RateLimitStore {
  readonly kind: "postgres" | "memory" | "custom";
  consume(params: {
    endpointKey: string;
    ipAddress: string;
    limit: number;
    windowMs: number;
    nowMs?: number;
  }): Promise<RateLimitConsumeResult>;
}

export interface CreateRateLimiterOptions {
  /** Independent namespace for the protected endpoint/policy (e.g. 'payout_kyc_reveal') */
  namespace: string;
  /** Maximum requests allowed within the sliding window */
  maxRequests: number;
  /** Sliding window size in milliseconds */
  windowMs: number;
  /** Identifier dimensions included in the rate-limit bucket key */
  keyStrategy?: RateLimitKeyStrategy;
  /** Custom store override; defaults to PostgreSQL store in production or configured store */
  store?: RateLimitStore;
  /** Allow explicit in-memory fallback in non-production development/test mode only */
  allowInMemoryFallbackInDev?: boolean;
  /** Override NODE_ENV strictly for deterministic tests */
  nodeEnv?: string;
}

/**
 * Bounded single-process sliding-window store strictly for local development and isolated tests.
 * NOT safe for multi-instance production rate limiting; rejected when NODE_ENV === "production".
 */
export class InMemoryRateLimitStore implements RateLimitStore {
  public readonly kind = "memory" as const;
  private readonly buckets = new Map<string, number[]>();
  private readonly maxBuckets: number;
  private opsSinceSweep = 0;

  constructor(maxBuckets = 10000) {
    if (!Number.isInteger(maxBuckets) || maxBuckets < 1) {
      throw new Error("InMemoryRateLimitStore maxBuckets must be a positive integer.");
    }
    this.maxBuckets = maxBuckets;
  }

  public getBucketCount(): number {
    return this.buckets.size;
  }

  public clear(): void {
    this.buckets.clear();
  }

  private evictExpiredOrOldest(cutoffMs: number): void {
    for (const [key, timestamps] of this.buckets.entries()) {
      const active = timestamps.filter((ts) => ts > cutoffMs);
      if (active.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, active);
      }
    }
    while (this.buckets.size >= this.maxBuckets) {
      const oldestKey = this.buckets.keys().next().value;
      if (!oldestKey) break;
      this.buckets.delete(oldestKey);
    }
  }

  public async consume(params: {
    endpointKey: string;
    limit: number;
    windowMs: number;
    nowMs?: number;
  }): Promise<RateLimitConsumeResult> {
    const now = params.nowMs ?? Date.now();
    const cutoff = now - params.windowMs;

    this.opsSinceSweep++;
    if (this.opsSinceSweep >= 250 || this.buckets.size >= this.maxBuckets) {
      this.opsSinceSweep = 0;
      this.evictExpiredOrOldest(cutoff);
    }

    const existing = this.buckets.get(params.endpointKey) ?? [];
    const active = existing.filter((ts) => ts > cutoff);

    // Refresh insertion order for bounded LRU eviction if retained
    if (existing.length > 0) {
      this.buckets.delete(params.endpointKey);
    }

    if (active.length >= params.limit) {
      if (active.length > 0) {
        this.buckets.set(params.endpointKey, active);
      }
      const oldestTs = active[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestTs + params.windowMs - now) / 1000));
      return {
        allowed: false,
        limit: params.limit,
        remaining: 0,
        retryAfterSeconds,
        storeKind: this.kind,
      };
    }

    active.push(now);
    this.buckets.set(params.endpointKey, active);

    return {
      allowed: true,
      limit: params.limit,
      remaining: Math.max(0, params.limit - active.length),
      retryAfterSeconds: 0,
      storeKind: this.kind,
    };
  }
}

export interface PostgresRateLimitTransactionClient {
  $queryRawUnsafe<T = any>(query: string, ...values: any[]): Promise<T>;
  $executeRawUnsafe(query: string, ...values: any[]): Promise<number>;
}

/**
 * Shared PostgreSQL-backed sliding-window rate limiter reusing existing `public.api_rate_limits`
 * (Migration 0031) with transaction-scoped advisory locks and endpoint-scoped pruning to avoid
 * concurrent overshoot and cross-endpoint window interference.
 */
export class PostgresApiRateLimitStore implements RateLimitStore {
  public readonly kind = "postgres" as const;
  private readonly transactionRunner: <T>(fn: (tx: PostgresRateLimitTransactionClient) => Promise<T>) => Promise<T>;

  constructor(
    transactionRunner?: <T>(fn: (tx: PostgresRateLimitTransactionClient) => Promise<T>) => Promise<T>
  ) {
    this.transactionRunner =
      transactionRunner ??
      (async <T>(fn: (tx: PostgresRateLimitTransactionClient) => Promise<T>): Promise<T> => {
        const prisma = getPrismaClient();
        return prisma.$transaction(async (tx: any) => fn(tx), { maxWait: 5000, timeout: 10000 });
      });
  }

  public async consume(params: {
    endpointKey: string;
    ipAddress: string;
    limit: number;
    windowMs: number;
    nowMs?: number;
  }): Promise<RateLimitConsumeResult> {
    const nowMs = params.nowMs ?? Date.now();
    const nowDate = new Date(nowMs);
    const cutoffDate = new Date(nowMs - params.windowMs);
    const safeIp = (params.ipAddress || "unknown").slice(0, 45);
    const safeEndpoint = params.endpointKey.slice(0, 255);

    return this.transactionRunner(async (tx) => {
      // Serialize concurrent bursts on the exact bucket key across instances.
      // MUST use $executeRawUnsafe because pg_advisory_xact_lock returns PostgreSQL `void`,
      // which Prisma $queryRawUnsafe cannot deserialize against live PostgreSQL.
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, safeEndpoint);

      // Endpoint-scoped cleanup prevents shorter windows from clearing longer-window buckets
      await tx.$executeRawUnsafe(
        `DELETE FROM public.api_rate_limits WHERE endpoint = $1 AND created_at < $2`,
        safeEndpoint,
        cutoffDate
      );

      const rows = await tx.$queryRawUnsafe<Array<{ cnt: number; oldest_at: Date | null }>>(
        `SELECT COUNT(*)::int AS cnt, MIN(created_at) AS oldest_at
         FROM public.api_rate_limits
         WHERE endpoint = $1 AND created_at >= $2`,
        safeEndpoint,
        cutoffDate
      );

      const currentCount = Number(rows[0]?.cnt ?? 0);
      if (currentCount >= params.limit) {
        const oldestMs = rows[0]?.oldest_at ? new Date(rows[0].oldest_at).getTime() : nowMs;
        const retryAfterSeconds = Math.max(1, Math.ceil((oldestMs + params.windowMs - nowMs) / 1000));
        return {
          allowed: false,
          limit: params.limit,
          remaining: 0,
          retryAfterSeconds,
          storeKind: this.kind,
        };
      }

      await tx.$executeRawUnsafe(
        `INSERT INTO public.api_rate_limits (user_id, ip_address, endpoint, created_at)
         VALUES (NULL, $1, $2, $3)`,
        safeIp,
        safeEndpoint,
        nowDate
      );

      return {
        allowed: true,
        limit: params.limit,
        remaining: Math.max(0, params.limit - (currentCount + 1)),
        retryAfterSeconds: 0,
        storeKind: this.kind,
      };
    });
  }
}

/**
 * Extracts client IP safely respecting ONLY Express `trust proxy` configuration.
 * Arbitrary X-Forwarded-For / X-Real-IP headers are ignored unless Express trust proxy is enabled.
 */
export function getTrustedClientIp(req: Request): string {
  const trustProxyEnabled = Boolean(req.app && typeof req.app.get === "function" && req.app.get("trust proxy"));
  if (trustProxyEnabled) {
    const trustedIp = req.ip || req.socket?.remoteAddress || "unknown";
    return String(trustedIp).slice(0, 45);
  }
  const socketIp = req.socket?.remoteAddress || req.ip || "unknown";
  return String(socketIp).slice(0, 45);
}

/**
 * Builds a collision-resistant, PII-free rate-limit bucket key scoped cleanly by namespace.
 */
export function buildSafeRateLimitKey(
  namespace: string,
  strategy: RateLimitKeyStrategy,
  identity: { userId?: string | null; ipAddress: string }
): string {
  const cleanNs = namespace.replace(/[^A-Za-z0-9_:-]/g, "_").slice(0, 64);
  const rawMaterial =
    strategy === "user"
      ? `u:${identity.userId || "anon"}`
      : strategy === "ip"
        ? `ip:${identity.ipAddress}`
        : `u:${identity.userId || "anon"}|ip:${identity.ipAddress}`;

  const digest = crypto.createHash("sha256").update(rawMaterial, "utf8").digest("hex").slice(0, 32);
  return `rl:${cleanNs}:${digest}`;
}

/**
 * Verifies whether rate limiter store satisfies multi-instance production requirements.
 * In-memory stores strictly return false.
 */
export function isProductionSharedRateLimitReady(store?: RateLimitStore): boolean {
  if (!store) return false;
  return store.kind === "postgres" || store.kind === "custom";
}

export type RateLimitStoreErrorClassification =
  | "RATE_LIMIT_TABLE_MISSING"
  | "RATE_LIMIT_PERMISSION_DENIED"
  | "RATE_LIMIT_TIMEOUT"
  | "DATABASE_POOL_EXHAUSTED"
  | "DATABASE_UNAVAILABLE"
  | "RATE_LIMIT_QUERY_FAILED";

/**
 * Classifies PostgreSQL / Prisma rate-limiter store failures deterministically
 * without ever exposing SQL statements, DSNs, credentials, or PII.
 */
export function classifyRateLimitStoreError(err: unknown): {
  classification: RateLimitStoreErrorClassification;
  clientMessage: string;
} {
  const msg = String((err as any)?.message || err || "").toLowerCase();
  const code = String((err as any)?.code || (err as any)?.meta?.code || "").toUpperCase();

  if (
    code === "42P01" ||
    (msg.includes("api_rate_limits") && msg.includes("does not exist")) ||
    /relation .*api_rate_limits.* does not exist/i.test(msg)
  ) {
    return {
      classification: "RATE_LIMIT_TABLE_MISSING",
      clientMessage: "Rate limiter backing table is unavailable.",
    };
  }

  if (
    code === "42501" ||
    msg.includes("permission denied") ||
    msg.includes("row-level security")
  ) {
    return {
      classification: "RATE_LIMIT_PERMISSION_DENIED",
      clientMessage: "Rate limiter storage permission check failed.",
    };
  }

  if (
    code === "53300" ||
    msg.includes("too many clients") ||
    msg.includes("pool exhausted") ||
    msg.includes("unable to start a transaction in the given time") ||
    msg.includes("connection pool timed out")
  ) {
    return {
      classification: "DATABASE_POOL_EXHAUSTED",
      clientMessage: "Database connection pool temporarily saturated for rate limiting.",
    };
  }

  if (
    code === "57014" ||
    code === "P1008" ||
    code === "ETIMEDOUT" ||
    msg.includes("statement timeout") ||
    msg.includes("advisory lock timeout") ||
    msg.includes("timed out")
  ) {
    return {
      classification: "RATE_LIMIT_TIMEOUT",
      clientMessage: "Rate limiter database operation timed out.",
    };
  }

  if (
    code === "P1001" ||
    code === "P1002" ||
    code === "ENOTFOUND" ||
    code === "ECONNREFUSED" ||
    code === "ECONNRESET" ||
    msg.includes("can't reach database") ||
    msg.includes("enotfound") ||
    msg.includes("econnrefused")
  ) {
    return {
      classification: "DATABASE_UNAVAILABLE",
      clientMessage: "Rate limiter database connection unavailable.",
    };
  }

  return {
    classification: "RATE_LIMIT_QUERY_FAILED",
    clientMessage: "Rate limiter service temporarily unavailable.",
  };
}

function resolveSafeRequestId(req: Request): string {
  const raw = req.headers?.["x-request-id"] || req.headers?.["x-correlation-id"];
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  if (typeof candidate === "string" && /^[A-Za-z0-9._:-]{6,128}$/.test(candidate.trim())) {
    return candidate.trim();
  }
  return crypto.randomUUID();
}

const defaultDevFallbackStore = new InMemoryRateLimitStore(10000);
const defaultPostgresStore = new PostgresApiRateLimitStore();

/**
 * Creates a reusable rate-limiting middleware and programmatic consume helper.
 * Fails closed (`503`) if configured for in-memory fallback in production or if the store fails.
 */
export function createRateLimiter(options: CreateRateLimiterOptions) {
  if (!options.namespace || !options.namespace.trim()) {
    throw new Error("Rate limiter namespace is required.");
  }
  if (!Number.isInteger(options.maxRequests) || options.maxRequests < 1) {
    throw new Error("Rate limiter maxRequests must be a positive integer.");
  }
  if (!Number.isInteger(options.windowMs) || options.windowMs < 100) {
    throw new Error("Rate limiter windowMs must be a positive integer >= 100ms.");
  }

  const strategy: RateLimitKeyStrategy = options.keyStrategy ?? "user_and_ip";
  const nodeEnv = options.nodeEnv ?? config.NODE_ENV;
  const isProd = nodeEnv === "production";

  const resolvedStore: RateLimitStore =
    options.store ?? (options.allowInMemoryFallbackInDev ? defaultDevFallbackStore : defaultPostgresStore);

  if (isProd && !isProductionSharedRateLimitReady(resolvedStore)) {
    throw new PartnerPayoutDomainError(
      "Distributed rate limiter store is required in production (in-memory fallback prohibited).",
      503,
      PAYOUT_ERROR_CODES.RATE_LIMIT_EXCEEDED
    );
  }

  async function evaluateRequest(
    req: AuthenticatedRequest,
    nowMs?: number
  ): Promise<RateLimitConsumeResult> {
    if ((options.nodeEnv ?? config.NODE_ENV) === "production" && resolvedStore.kind === "memory") {
      throw new PartnerPayoutDomainError(
        "Rate limiter unavailable: single-instance in-memory store cannot enforce production limits.",
        503,
        PAYOUT_ERROR_CODES.RATE_LIMIT_EXCEEDED
      );
    }

    const ipAddress = getTrustedClientIp(req);
    const userId = req.user?.id || null;

    if (strategy === "user" && !userId) {
      throw new PartnerPayoutDomainError(
        "Authorization required for user-scoped rate-limited action.",
        401,
        PAYOUT_ERROR_CODES.RATE_LIMIT_EXCEEDED
      );
    }

    const endpointKey = buildSafeRateLimitKey(options.namespace, strategy, { userId, ipAddress });
    return resolvedStore.consume({
      endpointKey,
      ipAddress,
      limit: options.maxRequests,
      windowMs: options.windowMs,
      nowMs,
    });
  }

  const middleware = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await evaluateRequest(req);
      res.setHeader("X-RateLimit-Limit", String(result.limit));
      res.setHeader("X-RateLimit-Remaining", String(result.remaining));

      if (!result.allowed) {
        res.setHeader("Retry-After", String(result.retryAfterSeconds));
        sendPayoutErrorResponse(
          res,
          new PartnerPayoutDomainError(
            "Too many requests. Please wait before trying again.",
            429,
            PAYOUT_ERROR_CODES.RATE_LIMIT_EXCEEDED
          )
        );
        return;
      }

      next();
    } catch (err: any) {
      if (err instanceof PartnerPayoutDomainError) {
        sendPayoutErrorResponse(res, err);
        return;
      }
      const requestId = resolveSafeRequestId(req);
      const { classification, clientMessage } = classifyRateLimitStoreError(err);
      res.setHeader("X-Request-Id", requestId);
      res.setHeader("X-RateLimit-Diagnostic-Code", classification);
      logger.error(
        `[RateLimiter:${options.namespace}] Store failure [requestId=${requestId}] [classification=${classification}] (failing closed)`
      );
      sendPayoutErrorResponse(
        res,
        new PartnerPayoutDomainError(
          clientMessage,
          503,
          PAYOUT_ERROR_CODES.RATE_LIMIT_EXCEEDED
        )
      );
    }
  };

  return {
    namespace: options.namespace,
    storeKind: resolvedStore.kind,
    evaluateRequest,
    middleware,
  };
}
