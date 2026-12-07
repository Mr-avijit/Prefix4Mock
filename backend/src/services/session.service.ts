import jwt from "jsonwebtoken";
import crypto from "crypto";
import { Response, Request } from "express";
import { query } from "../config/db";
import { prisma } from "../config/prisma";
import { config } from "../config/env";
import { AuthenticatedUser, UserRole } from "../types";
import { logger } from "../utils/logger";

export interface AppJwtPayload {
  sub: string;
  sid: string;
  jti: string;
  email: string;
  role: UserRole;
  accountStatus: string;
  onboardingCompleted: boolean;
  iss: string;
  aud: string;
  iat?: number;
  exp?: number;
}

export interface SessionCreationResult {
  accessToken: string;
  refreshToken: string;
  token: string; // Backward compatibility alias for accessToken
  sessionId: string;
  familyId: string;
  expiresAt: Date; // Access token expiry (15m)
  refreshExpiresAt: Date; // Refresh token expiry (7d)
}

export interface RefreshResult {
  success: boolean;
  error?: "token_reuse_detected" | "expired" | "invalid_token" | "user_blocked" | "revoked_or_invalid";
  accessToken?: string;
  refreshToken?: string;
  sessionId?: string;
  user?: AuthenticatedUser;
  expiresAt?: Date;
  refreshExpiresAt?: Date;
}

export interface DeviceMetadata {
  deviceLabel: string;
  browserName: string;
  osName: string;
}

export function parseDeviceMetadata(userAgent?: string | null): DeviceMetadata {
  if (!userAgent || typeof userAgent !== "string") {
    return {
      deviceLabel: "Unknown Device",
      browserName: "Web Browser",
      osName: "Unknown OS",
    };
  }

  let browserName = "Web Browser";
  let osName = "Unknown OS";
  let deviceLabel = "Desktop Device";

  // Browser detection
  if (userAgent.includes("Edg/")) {
    browserName = "Edge";
  } else if (userAgent.includes("Chrome/") && !userAgent.includes("Chromium/")) {
    browserName = "Chrome";
  } else if (userAgent.includes("Firefox/")) {
    browserName = "Firefox";
  } else if (userAgent.includes("Safari/") && !userAgent.includes("Chrome/")) {
    browserName = "Safari";
  } else if (userAgent.includes("OPR/") || userAgent.includes("Opera/")) {
    browserName = "Opera";
  }

  // OS & Device detection
  if (userAgent.includes("iPhone")) {
    osName = "iOS";
    deviceLabel = "iPhone";
  } else if (userAgent.includes("iPad")) {
    osName = "iPadOS";
    deviceLabel = "iPad";
  } else if (userAgent.includes("Android")) {
    osName = "Android";
    deviceLabel = userAgent.includes("Mobile") ? "Android Phone" : "Android Tablet";
  } else if (userAgent.includes("Mac OS X") || userAgent.includes("Macintosh")) {
    osName = "macOS";
    deviceLabel = "Mac";
  } else if (userAgent.includes("Windows NT 10.0") || userAgent.includes("Windows NT 11.0") || userAgent.includes("Windows")) {
    osName = "Windows";
    deviceLabel = "Windows PC";
  } else if (userAgent.includes("Linux") || userAgent.includes("X11")) {
    osName = "Linux";
    deviceLabel = "Linux PC";
  }

  return { deviceLabel, browserName, osName };
}

interface RotationGraceCacheEntry {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  user: AuthenticatedUser;
  expiresAt: Date;
  refreshExpiresAt: Date;
  rotatedAt: number;
}

interface VerifiedSessionCacheEntry {
  user: AuthenticatedUser;
  sessionId: string;
  userId: string;
  cachedAt: number;
  expiresAt: number;
}

export class SessionService {
  private static ACCESS_TOKEN_DURATION_MINUTES = 15;
  private static REFRESH_TOKEN_DURATION_DAYS = 7;
  private static ABSOLUTE_SESSION_DAYS = 30;

  // 60-second in-memory grace cache for concurrent refresh race-conditions
  private static recentRotationCache = new Map<string, RotationGraceCacheEntry>();
  private static inFlightRefreshes = new Map<string, Promise<RefreshResult>>();

  // 30-second cryptographically verified session cache for reducing DB auth roundtrips
  private static verifiedSessionCache = new Map<string, VerifiedSessionCacheEntry>();
  private static VERIFIED_CACHE_TTL_MS = 30 * 1000;

  public static invalidateSessionCache(options?: { sessionId?: string; userId?: string }): void {
    if (!options) {
      this.verifiedSessionCache.clear();
      return;
    }
    for (const [key, entry] of this.verifiedSessionCache.entries()) {
      if (
        (options.sessionId && entry.sessionId === options.sessionId) ||
        (options.userId && entry.userId === options.userId)
      ) {
        this.verifiedSessionCache.delete(key);
      }
    }
  }

  public static ACCESS_COOKIE_NAME = "app_access_token";
  public static COOKIE_NAME = "app_session"; // Backward compatibility cookie alias
  public static REFRESH_COOKIE_NAME = "app_refresh_token";

  /**
   * Derives a dedicated 256-bit encryption key for refresh token envelopes.
   */
  private static getSessionEncryptionKey(): Buffer {
    const rawSecret = config.APP_SESSION_SECRET || config.QUIZ_KEY_ENCRYPTION_SECRET || config.JWT_ACCESS_SECRET;
    return crypto.createHmac("sha256", rawSecret).update("prefix4mock_session_refresh_token_encryption_key_v1").digest();
  }

  /**
   * Encrypts an opaque refresh token using authenticated AES-256-GCM for distributed recovery.
   */
  public static encryptRefreshToken(token: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", this.getSessionEncryptionKey(), iv);
    let ciphertext = cipher.update(token, "utf8", "base64");
    ciphertext += cipher.final("base64");
    const tag = cipher.getAuthTag();
    return `${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext}`;
  }

  /**
   * Decrypts an authenticated AES-256-GCM refresh token envelope.
   */
  public static decryptRefreshToken(envelope: string): string | null {
    try {
      const parts = envelope.split(":");
      if (parts.length !== 3) return null;
      const iv = Buffer.from(parts[0], "base64");
      const tag = Buffer.from(parts[1], "base64");
      const decipher = crypto.createDecipheriv("aes-256-gcm", this.getSessionEncryptionKey(), iv);
      decipher.setAuthTag(tag);
      let decrypted = decipher.update(parts[2], "base64", "utf8");
      decrypted += decipher.final("utf8");
      return decrypted;
    } catch {
      return null;
    }
  }

  /**
   * Hashes an opaque refresh token using HMAC-SHA256 with the server refresh pepper.
   */
  public static hashRefreshToken(token: string): string {
    return crypto
      .createHmac("sha256", config.JWT_REFRESH_PEPPER)
      .update(token)
      .digest("hex");
  }

  /**
   * Issues a signed, short-lived JWT Access Token (15 minutes, HS256).
   */
  public static createAccessToken(
    user: AuthenticatedUser,
    sessionId: string
  ): { token: string; expiresAt: Date } {
    const expiresAt = new Date(
      Date.now() + this.ACCESS_TOKEN_DURATION_MINUTES * 60 * 1000
    );

    const payload: AppJwtPayload = {
      sub: user.id,
      sid: sessionId,
      jti: crypto.randomUUID(),
      email: user.email,
      role: user.role,
      accountStatus: user.accountStatus,
      onboardingCompleted: user.onboardingCompleted,
      iss: config.JWT_ISSUER,
      aud: config.JWT_AUDIENCE,
    };

    const token = jwt.sign(payload, config.JWT_ACCESS_SECRET, {
      algorithm: "HS256",
      expiresIn: `${this.ACCESS_TOKEN_DURATION_MINUTES}m`,
    });

    return { token, expiresAt };
  }

  /**
   * Creates a database-backed session with token family tracking,
   * generates an opaque Refresh Token, and returns a signed 15-minute Access Token.
   */
  static async createSession(
    user: AuthenticatedUser,
    req?: Request
  ): Promise<SessionCreationResult> {
    const BLOCKED_ACCOUNT_STATUSES = ["suspended", "blocked", "rejected", "deleted"];
    if (user.accountStatus && BLOCKED_ACCOUNT_STATUSES.includes(user.accountStatus.toLowerCase())) {
      throw new Error(`Cannot create session for ${user.accountStatus} user account.`);
    }

    // 1. Generate high-entropy opaque refresh token (256 bits / 32 bytes)
    const rawRefreshToken = crypto.randomBytes(32).toString("hex");
    const refreshHash = this.hashRefreshToken(rawRefreshToken);

    const now = Date.now();
    const accessExpiresAt = new Date(now + this.ACCESS_TOKEN_DURATION_MINUTES * 60 * 1000);
    const refreshExpiresAt = new Date(now + this.REFRESH_TOKEN_DURATION_DAYS * 24 * 60 * 60 * 1000);
    const absoluteExpiresAt = new Date(now + this.ABSOLUTE_SESSION_DAYS * 24 * 60 * 60 * 1000);
    const familyId = crypto.randomUUID();

    // Extract client IP and user agent safely
    let ipAddress: string | null = null;
    let userAgent: string | null = null;
    if (req) {
      const forwarded = req.headers["x-forwarded-for"];
      ipAddress = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.socket?.remoteAddress || null;
      userAgent = req.headers["user-agent"] || null;
    }

    const { deviceLabel, browserName, osName } = parseDeviceMetadata(userAgent);

    // 2. Insert into public.user_sessions directly via Prisma
    const encryptedToken = this.encryptRefreshToken(rawRefreshToken);
    const createdSession = await prisma.user_sessions.create({
      data: {
        user_id: user.id,
        session_token_hash: encryptedToken,
        refresh_token_hash: refreshHash,
        family_id: familyId,
        ip_address: ipAddress || undefined,
        user_agent: userAgent || undefined,
        device_label: deviceLabel,
        browser_name: browserName,
        os_name: osName,
        expires_at: refreshExpiresAt,
        refresh_expires_at: refreshExpiresAt,
        absolute_expires_at: absoluteExpiresAt,
        last_rotated_at: new Date(),
        is_revoked: false,
      },
      select: { id: true },
    });

    const sessionId = createdSession.id;

    // 3. Issue signed JWT Access Token
    const { token: accessToken } = this.createAccessToken(user, sessionId);

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      token: accessToken, // Backward compatibility alias
      sessionId,
      familyId,
      expiresAt: accessExpiresAt,
      refreshExpiresAt,
    };
  }

  /**
   * Rotates a Refresh Token atomically with reuse detection.
   * Includes an in-flight promise deduplicator, in-memory 60s cache, and database grace period
   * to safely handle concurrent refresh race-conditions without false-positive reuse revocation.
   */
  static async rotateRefreshToken(
    rawRefreshToken: string,
    req?: Request
  ): Promise<RefreshResult> {
    if (!rawRefreshToken || typeof rawRefreshToken !== "string") {
      return { success: false, error: "invalid_token" };
    }

    const trimmedToken = rawRefreshToken.trim();
    const oldHash = this.hashRefreshToken(trimmedToken);

    // If there is already an in-flight rotation for this exact refresh token hash, join it
    const existingFlight = this.inFlightRefreshes.get(oldHash);
    if (existingFlight) {
      logger.info(`[SessionService] Joining in-flight refresh execution for hash prefix ${oldHash.slice(0, 8)}`);
      return existingFlight;
    }

    const flightPromise = this.performRotateRefreshToken(trimmedToken, oldHash, req);
    this.inFlightRefreshes.set(oldHash, flightPromise);
    try {
      return await flightPromise;
    } finally {
      this.inFlightRefreshes.delete(oldHash);
    }
  }

  private static async performRotateRefreshToken(
    rawRefreshToken: string,
    oldHash: string,
    req?: Request
  ): Promise<RefreshResult> {
    const now = Date.now();

    // 1. Check in-memory 20-second grace cache for concurrent duplicate refresh requests
    const cached = this.recentRotationCache.get(oldHash);
    if (cached && (now - cached.rotatedAt) < 20_000) {
      logger.info(`[SessionService] Serving concurrent refresh from grace cache for session ${cached.sessionId}`);
      return {
        success: true,
        accessToken: cached.accessToken,
        refreshToken: undefined, // Zero-disclosure: never return refresh token on replay
        sessionId: cached.sessionId,
        user: cached.user,
        expiresAt: cached.expiresAt,
        refreshExpiresAt: cached.refreshExpiresAt,
      };
    }

    // Prune stale cache entries older than 60 seconds
    for (const [key, entry] of this.recentRotationCache.entries()) {
      if (now - entry.rotatedAt > 60_000) {
        this.recentRotationCache.delete(key);
      }
    }

    const newRefreshToken = crypto.randomBytes(32).toString("hex");
    const newHash = this.hashRefreshToken(newRefreshToken);

    const newRefreshExpiresAt = new Date(
      now + this.REFRESH_TOKEN_DURATION_DAYS * 24 * 60 * 60 * 1000
    );

    let ipAddress: string | null = null;
    let userAgent: string | null = null;
    if (req) {
      const forwarded = req.headers["x-forwarded-for"];
      ipAddress = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.socket?.remoteAddress || null;
      userAgent = req.headers["user-agent"] || null;
    }

    const { deviceLabel, browserName, osName } = parseDeviceMetadata(userAgent);

    // Call atomic PostgreSQL function with 60-second concurrency grace period
    const { rows } = await query(
      `SELECT * FROM public.rotate_refresh_token($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        oldHash,
        newHash,
        newRefreshExpiresAt.toISOString(),
        ipAddress,
        userAgent,
        deviceLabel,
        browserName,
        osName,
      ]
    );

    if (!rows || rows.length === 0) {
      logger.error("[SessionService] rotate_refresh_token failed: no rows returned");
      return { success: false, error: "invalid_token" };
    }

    const result = rows[0];

    // Handle benign concurrent refresh within 20s grace period
    if (result.out_status === "grace_period_replay") {
      logger.info(
        `[SessionService] Database recognized concurrent refresh within grace window for session ${result.out_session_id}`
      );

      const blockedStatuses = ["suspended", "blocked", "rejected", "deleted"];
      if (result.out_account_status && blockedStatuses.includes(result.out_account_status.toLowerCase())) {
        logger.warn(
          `[SessionService] Grace-period refresh rejected: User ${result.out_user_id} account status is ${result.out_account_status}.`
        );
        return { success: false, error: "user_blocked" };
      }

      const user: AuthenticatedUser = {
        id: result.out_user_id,
        email: result.out_email,
        role: result.out_role as UserRole,
        accountStatus: result.out_account_status,
        onboardingCompleted: result.out_onboarding_completed,
      };

      // ZERO-DISCLOSURE SECURITY ARCHITECTURE:
      // When an already-rotated old refresh token is replayed within the grace window,
      // the server NEVER discloses the canonical active refresh token or any refresh token.
      // Sibling tabs in legitimate browsers already hold the canonical active token in their shared cookie jar.
      // An adversary holding a stolen old token receives ZERO refresh tokens and CANNOT hijack or refresh the session.
      const { token: newAccessToken, expiresAt: accessExpiresAt } = this.createAccessToken(
        user,
        result.out_session_id
      );

      return {
        success: true,
        accessToken: newAccessToken,
        refreshToken: undefined, // Zero disclosure: never disclose canonical token to old token presenter
        sessionId: result.out_session_id,
        user,
        expiresAt: accessExpiresAt,
        refreshExpiresAt: newRefreshExpiresAt,
      };
    }

    if (result.out_status === "reuse_detected") {
      logger.warn(
        `[SessionService] CRITICAL: Genuine refresh token reuse detected for family ${result.out_family_id}! Session family revoked.`
      );
      return { success: false, error: "token_reuse_detected" };
    }

    if (result.out_status !== "success") {
      return { success: false, error: result.out_status };
    }

    const blockedStatuses = ["suspended", "blocked", "rejected", "deleted"];
    if (result.out_account_status && blockedStatuses.includes(result.out_account_status.toLowerCase())) {
      logger.warn(
        `[SessionService] Refresh rejected: User ${result.out_user_id} account status is ${result.out_account_status}.`
      );
      return { success: false, error: "user_blocked" };
    }

    const user: AuthenticatedUser = {
      id: result.out_user_id,
      email: result.out_email,
      role: result.out_role as UserRole,
      accountStatus: result.out_account_status,
      onboardingCompleted: result.out_onboarding_completed,
    };

    const { token: newAccessToken, expiresAt: accessExpiresAt } = this.createAccessToken(
      user,
      result.out_session_id
    );

    // Persist encrypted canonical token to public.user_sessions for distributed multi-instance recovery
    const encryptedToken = this.encryptRefreshToken(newRefreshToken);
    await query(
      `UPDATE public.user_sessions SET session_token_hash = $1 WHERE id = $2`,
      [encryptedToken, result.out_session_id]
    );

    const refreshResult: RefreshResult = {
      success: true,
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      sessionId: result.out_session_id,
      user,
      expiresAt: accessExpiresAt,
      refreshExpiresAt: newRefreshExpiresAt,
    };

    // Store in 60s grace cache to absorb immediate concurrent requests
    this.recentRotationCache.set(oldHash, {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      sessionId: result.out_session_id,
      user,
      expiresAt: accessExpiresAt,
      refreshExpiresAt: newRefreshExpiresAt,
      rotatedAt: now,
    });

    return refreshResult;
  }

  /**
   * Verifies an Access Token (or legacy application JWT), checks session revocation,
   * and returns the verified authenticated user.
   */
  static async verifySessionToken(token: string): Promise<AuthenticatedUser | null> {
    try {
      if (!token || typeof token !== "string") {
        return null;
      }

      // Check short-lived cryptographically hashed session cache
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const cached = this.verifiedSessionCache.get(tokenHash);
      if (cached) {
        if (Date.now() < cached.expiresAt) {
          return { ...cached.user };
        } else {
          this.verifiedSessionCache.delete(tokenHash);
        }
      }

      let decoded: AppJwtPayload | null = null;

      // 1. Try verifying with primary JWT_ACCESS_SECRET
      try {
        decoded = jwt.verify(token, config.JWT_ACCESS_SECRET, {
          algorithms: ["HS256"],
          issuer: [config.JWT_ISSUER, "prefix4mock-backend", "prefix4mock-api"],
          audience: [config.JWT_AUDIENCE, "prefix4mock-app", "prefix4mock-client"],
        }) as AppJwtPayload;
      } catch (err: any) {
        // Fallback to APP_SESSION_SECRET for backward-compatible active sessions
        if (config.APP_SESSION_SECRET && config.APP_SESSION_SECRET !== config.JWT_ACCESS_SECRET) {
          try {
            decoded = jwt.verify(token, config.APP_SESSION_SECRET, {
              algorithms: ["HS256"],
              issuer: [config.JWT_ISSUER, "prefix4mock-backend", "prefix4mock-api"],
              audience: [config.JWT_AUDIENCE, "prefix4mock-app", "prefix4mock-client"],
            }) as AppJwtPayload;
          } catch {
            return null;
          }
        } else {
          return null;
        }
      }

      if (!decoded || !decoded.sub || !decoded.sid) {
        return null;
      }

      // 2. Validate session & resolve user, roles, and admin authorization in ONE consolidated Prisma query
      const sessionRow = await prisma.user_sessions.findUnique({
        where: { id: decoded.sid },
        select: {
          user_id: true,
          revoked_at: true,
          is_revoked: true,
          expires_at: true,
          users: {
            select: {
              id: true,
              account_status: true,
              onboarding_completed: true,
              admin_profiles: {
                select: { id: true, admin_level: true },
              },
              partners_user: {
                select: { id: true, status: true },
              },
              user_roles: {
                orderBy: { is_primary: "desc" },
                select: {
                  is_primary: true,
                  roles: {
                    select: { code: true },
                  },
                },
              },
            },
          },
        },
      });

      if (
        !sessionRow ||
        sessionRow.user_id !== decoded.sub ||
        sessionRow.revoked_at ||
        sessionRow.is_revoked === true ||
        sessionRow.expires_at <= new Date() ||
        !sessionRow.users
      ) {
        return null;
      }

      const userRecord = sessionRow.users;
      const accountStatus = userRecord.account_status || decoded.accountStatus || "active";
      const blockedStatuses = ["suspended", "blocked", "rejected", "deleted"];
      if (blockedStatuses.includes(accountStatus.toLowerCase())) {
        logger.warn(`[verifySessionToken] User ${decoded.sub} account is ${accountStatus}. Access denied.`);
        return null;
      }

      const userRoles = userRecord.user_roles || [];
      let isPartnerOnly = false;
      let activeRoleCode: string | undefined;

      if (userRoles.length === 0) {
        if (!userRecord.partners_user) {
          logger.warn(`[verifySessionToken] User ${decoded.sub} has no assigned roles in public.user_roles`);
          return null;
        }
        // Mode A Partner-only user: authenticated strictly via Partner designation overlay without Student/Expert roles
        isPartnerOnly = true;
        activeRoleCode = "student";
      } else {
        // Resolve matching or primary role
        const matchedRole = decoded.role ? userRoles.find((r) => r.roles?.code === decoded.role) : null;
        activeRoleCode = matchedRole?.roles?.code || userRoles[0]?.roles?.code;
        if (!activeRoleCode) {
          logger.warn(`[verifySessionToken] User ${decoded.sub} has no resolvable role code`);
          return null;
        }
      }

      const role: UserRole = activeRoleCode as UserRole;
      const onboardingCompleted = userRecord.onboarding_completed ?? decoded.onboardingCompleted ?? false;
      const adminProfile = isPartnerOnly ? null : userRecord.admin_profiles || null;
      const hasAdminRole = !isPartnerOnly && userRoles.some((r) => r.roles?.code === "admin");
      const isAdminVerified = Boolean(adminProfile || hasAdminRole);

      // Touch last_seen_at asynchronously via Prisma (updateMany prevents P2025 error if session was cleaned up)
      prisma.user_sessions
        .updateMany({
          where: { id: decoded.sid },
          data: { last_seen_at: new Date() },
        })
        .catch(() => {});

      const authenticatedUser: AuthenticatedUser = {
        id: decoded.sub,
        email: decoded.email,
        role,
        accountStatus,
        onboardingCompleted,
        isPartnerOnly,
        isAdminVerified,
        adminProfile,
      };

      // Cache verified session for 30s or until token expiry (whichever is earlier)
      const tokenExpMs = decoded.exp ? decoded.exp * 1000 : Date.now() + this.VERIFIED_CACHE_TTL_MS;
      const cacheExpiresAt = Math.min(Date.now() + this.VERIFIED_CACHE_TTL_MS, tokenExpMs);
      if (cacheExpiresAt > Date.now()) {
        this.verifiedSessionCache.set(tokenHash, {
          user: authenticatedUser,
          sessionId: decoded.sid,
          userId: decoded.sub,
          cachedAt: Date.now(),
          expiresAt: cacheExpiresAt,
        });
      }

      return authenticatedUser;
    } catch {
      return null;
    }
  }

  /**
   * Sets the HttpOnly, Secure Access and Refresh cookies.
   */
  static setAuthCookies(
    res: Response,
    accessToken: string,
    refreshToken?: string,
    accessExpiresAt?: Date,
    refreshExpiresAt?: Date,
    explicitRole?: string
  ): void {
    const isProd = config.NODE_ENV === "production";
    const cookieDomain = process.env.COOKIE_DOMAIN || undefined;

    // 1. Access Token Cookie (15 min TTL, path: /)
    const accessCookieOptions = {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax" as const,
      path: "/",
      ...(cookieDomain ? { domain: cookieDomain } : {}),
      expires: accessExpiresAt || new Date(Date.now() + this.ACCESS_TOKEN_DURATION_MINUTES * 60 * 1000),
    };

    res.cookie(this.ACCESS_COOKIE_NAME, accessToken, accessCookieOptions);
    // Keep app_session in sync for backward compatibility
    res.cookie(this.COOKIE_NAME, accessToken, accessCookieOptions);

    const refreshExpiry = refreshExpiresAt || new Date(Date.now() + this.REFRESH_TOKEN_DURATION_DAYS * 24 * 60 * 60 * 1000);

    // 2. Refresh Token Cookie (7 days TTL, path: /) - strictly guarded so grace replays do NOT alter refresh token
    if (refreshToken) {
      res.cookie(this.REFRESH_COOKIE_NAME, refreshToken, {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax" as const,
        path: "/",
        ...(cookieDomain ? { domain: cookieDomain } : {}),
        expires: refreshExpiry,
      });
    }

    // 3. User Role Cookie (7 days TTL, path: /, accessible by middleware & frontend)
    let roleToSet = explicitRole;
    if (!roleToSet && accessToken) {
      try {
        const decoded = jwt.decode(accessToken) as any;
        if (decoded?.role) roleToSet = decoded.role;
      } catch (_) {}
    }

    if (roleToSet) {
      res.cookie("app_user_role", roleToSet, {
        httpOnly: false,
        secure: isProd,
        sameSite: "lax" as const,
        path: "/",
        ...(cookieDomain ? { domain: cookieDomain } : {}),
        expires: refreshExpiry,
      });
    }
  }

  /**
   * Backward-compatible alias for setting session cookie.
   */
  static setSessionCookie(res: Response, token: string, expiresAt?: Date): void {
    const isProd = config.NODE_ENV === "production";
    const cookieDomain = process.env.COOKIE_DOMAIN || undefined;
    const options = {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax" as const,
      path: "/",
      ...(cookieDomain ? { domain: cookieDomain } : {}),
      expires: expiresAt || new Date(Date.now() + this.ACCESS_TOKEN_DURATION_MINUTES * 60 * 1000),
    };
    res.cookie(this.ACCESS_COOKIE_NAME, token, options);
    res.cookie(this.COOKIE_NAME, token, options);

    try {
      const decoded = jwt.decode(token) as any;
      if (decoded?.role) {
        res.cookie("app_user_role", decoded.role, {
          httpOnly: false,
          secure: isProd,
          sameSite: "lax" as const,
          path: "/",
          ...(cookieDomain ? { domain: cookieDomain } : {}),
          expires: new Date(Date.now() + this.REFRESH_TOKEN_DURATION_DAYS * 24 * 60 * 60 * 1000),
        });
      }
    } catch (_) {}
  }

  /**
   * Clears all authentication cookies.
   */
  static clearAuthCookies(res: Response): void {
    const cookieDomain = process.env.COOKIE_DOMAIN || undefined;
    const baseOptions = {
      httpOnly: true,
      secure: config.NODE_ENV === "production",
      sameSite: "lax" as const,
      ...(cookieDomain ? { domain: cookieDomain } : {}),
    };

    res.clearCookie(this.ACCESS_COOKIE_NAME, { ...baseOptions, path: "/" });
    res.clearCookie(this.COOKIE_NAME, { ...baseOptions, path: "/" });
    res.clearCookie(this.REFRESH_COOKIE_NAME, { ...baseOptions, path: "/" });
    res.clearCookie("app_user_role", { ...baseOptions, httpOnly: false, path: "/" });
    // Also clear legacy path /api/auth just in case the browser has an old cookie cached
    res.clearCookie(this.REFRESH_COOKIE_NAME, { ...baseOptions, path: "/api/auth" });
    res.clearCookie("app_user_role", { ...baseOptions, httpOnly: false, path: "/api/auth" });
  }

  /**
   * Backward-compatible alias for clearing session cookie.
   */
  static clearSessionCookie(res: Response): void {
    this.clearAuthCookies(res);
  }

  /**
   * Revokes a session in the database with an explicit audit reason via Prisma.
   */
  static async revokeSession(sessionId: string, reason: string = "user_logout"): Promise<void> {
    try {
      this.invalidateSessionCache({ sessionId });
      await prisma.user_sessions.update({
        where: { id: sessionId },
        data: {
          revoked_at: new Date(),
          is_revoked: true,
          revocation_reason: reason,
        },
      });
    } catch (err: any) {
      logger.error("[SessionService] revokeSession error:", err.message);
    }
  }

  /**
   * Revokes all active sessions for a user, optionally keeping a specific session active via Prisma.
   */
  static async revokeAllUserSessions(
    userId: string,
    exceptSessionId?: string,
    reason: string = "user_logout_all"
  ): Promise<void> {
    try {
      this.invalidateSessionCache({ userId });
      await prisma.user_sessions.updateMany({
        where: {
          user_id: userId,
          revoked_at: null,
          is_revoked: false,
          ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
        },
        data: {
          revoked_at: new Date(),
          is_revoked: true,
          revocation_reason: reason,
        },
      });
    } catch (err: any) {
      logger.error("[SessionService] revokeAllUserSessions error:", err.message);
    }
  }

  /**
   * Lists sessions and login history for a user with rich device, browser & lifecycle metadata via Prisma.
   */
  static async getUserSessions(
    userId: string,
    currentSessionId?: string,
    options?: {
      includeHistorical?: boolean;
      limit?: number;
    }
  ): Promise<
    Array<{
      id: string;
      ipAddress: string | null;
      userAgent: string | null;
      deviceLabel: string;
      browserName: string;
      osName: string;
      createdAt: string;
      lastSeenAt: string;
      expiresAt: string;
      isCurrent: boolean;
      isRevoked: boolean;
      revokedAt: string | null;
      revocationReason: string | null;
      status: "ACTIVE" | "EXPIRED" | "REVOKED";
    }>
  > {
    try {
      const includeHistorical = options?.includeHistorical ?? true;
      const limit = options?.limit || 50;

      const whereClause: any = {
        user_id: userId,
      };

      if (!includeHistorical) {
        whereClause.revoked_at = null;
        whereClause.is_revoked = false;
        whereClause.OR = [
          { refresh_expires_at: { gt: new Date() } },
          { expires_at: { gt: new Date() } },
        ];
      }

      const sessions = await prisma.user_sessions.findMany({
        where: whereClause,
        select: {
          id: true,
          ip_address: true,
          user_agent: true,
          device_label: true,
          browser_name: true,
          os_name: true,
          created_at: true,
          last_seen_at: true,
          expires_at: true,
          refresh_expires_at: true,
          absolute_expires_at: true,
          revoked_at: true,
          is_revoked: true,
          revocation_reason: true,
        },
        orderBy: { created_at: "desc" },
        take: limit,
      });

      const now = Date.now();

      return sessions.map((row) => {
        const meta = parseDeviceMetadata(row.user_agent);
        const isRevoked = Boolean(row.is_revoked || row.revoked_at);

        // Determine session validity using refresh/absolute TTL
        const effectiveExpiry = row.refresh_expires_at || row.absolute_expires_at || row.expires_at;
        const isTimeExpired = effectiveExpiry ? new Date(effectiveExpiry).getTime() <= now : false;

        let status: "ACTIVE" | "EXPIRED" | "REVOKED" = "ACTIVE";
        if (isRevoked) {
          status = "REVOKED";
        } else if (isTimeExpired) {
          status = "EXPIRED";
        }

        return {
          id: row.id,
          ipAddress: row.ip_address,
          userAgent: row.user_agent,
          deviceLabel: row.device_label || meta.deviceLabel,
          browserName: row.browser_name || meta.browserName,
          osName: row.os_name || meta.osName,
          createdAt: row.created_at.toISOString(),
          lastSeenAt: row.last_seen_at.toISOString(),
          expiresAt: effectiveExpiry ? new Date(effectiveExpiry).toISOString() : row.expires_at.toISOString(),
          isCurrent: row.id === currentSessionId,
          isRevoked,
          revokedAt: row.revoked_at ? row.revoked_at.toISOString() : null,
          revocationReason: row.revocation_reason || null,
          status,
        };
      });
    } catch (err: any) {
      logger.error("[SessionService] getUserSessions error:", err.message);
      return [];
    }
  }

  /**
   * Rotates an active session token (session fixation prevention).
   */
  static async rotateSession(
    oldToken: string,
    req?: Request
  ): Promise<{ token: string; sessionId: string; expiresAt: Date; user: AuthenticatedUser } | null> {
    const user = await this.verifySessionToken(oldToken);
    if (!user) return null;

    try {
      const decoded = jwt.decode(oldToken) as AppJwtPayload;
      if (decoded?.sid) {
        await this.revokeSession(decoded.sid);
      }

      const newSession = await this.createSession(user, req);
      return { ...newSession, user };
    } catch (err: any) {
      logger.error("[SessionService] rotateSession error:", err.message);
      return null;
    }
  }
}
