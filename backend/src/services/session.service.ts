import jwt from "jsonwebtoken";
import crypto from "crypto";
import { Response, Request } from "express";
import { query } from "../config/db";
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

export class SessionService {
  private static ACCESS_TOKEN_DURATION_MINUTES = 15;
  private static REFRESH_TOKEN_DURATION_DAYS = 7;
  private static ABSOLUTE_SESSION_DAYS = 30;

  public static ACCESS_COOKIE_NAME = "app_access_token";
  public static COOKIE_NAME = "app_session"; // Backward compatibility cookie alias
  public static REFRESH_COOKIE_NAME = "app_refresh_token";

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

    // 2. Insert into public.user_sessions directly via pg.Pool
    const { rows: sessionRows } = await query<{ id: string }>(
      `INSERT INTO public.user_sessions (
         user_id, session_token_hash, refresh_token_hash, family_id,
         ip_address, user_agent, expires_at, refresh_expires_at, absolute_expires_at,
         last_rotated_at, created_at, last_seen_at, is_revoked
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW(), NOW(), false)
       RETURNING id`,
      [
        user.id,
        refreshHash,
        refreshHash,
        familyId,
        ipAddress,
        userAgent,
        refreshExpiresAt.toISOString(),
        refreshExpiresAt.toISOString(),
        absoluteExpiresAt.toISOString(),
      ]
    );

    if (!sessionRows || sessionRows.length === 0) {
      logger.error("[SessionService] Failed to persist session in DB via pg.Pool");
      throw new Error("Failed to create application session.");
    }

    const sessionId = sessionRows[0].id;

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
   * If token reuse is detected, revokes the entire token family.
   */
  static async rotateRefreshToken(
    rawRefreshToken: string,
    req?: Request
  ): Promise<RefreshResult> {
    if (!rawRefreshToken || typeof rawRefreshToken !== "string") {
      return { success: false, error: "invalid_token" };
    }

    const oldHash = this.hashRefreshToken(rawRefreshToken.trim());
    const newRefreshToken = crypto.randomBytes(32).toString("hex");
    const newHash = this.hashRefreshToken(newRefreshToken);

    const newRefreshExpiresAt = new Date(
      Date.now() + this.REFRESH_TOKEN_DURATION_DAYS * 24 * 60 * 60 * 1000
    );

    let ipAddress: string | null = null;
    let userAgent: string | null = null;
    if (req) {
      const forwarded = req.headers["x-forwarded-for"];
      ipAddress = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.socket?.remoteAddress || null;
      userAgent = req.headers["user-agent"] || null;
    }

    // Call atomic PostgreSQL function directly via pg.Pool
    const { rows } = await query(
      `SELECT * FROM public.rotate_refresh_token($1, $2, $3, $4, $5)`,
      [oldHash, newHash, newRefreshExpiresAt.toISOString(), ipAddress, userAgent]
    );

    if (!rows || rows.length === 0) {
      logger.error("[SessionService] rotate_refresh_token failed: no rows returned");
      return { success: false, error: "invalid_token" };
    }

    const result = rows[0];

    if (result.out_status === "reuse_detected") {
      logger.warn(
        `[SessionService] CRITICAL: Refresh token reuse detected for family ${result.out_family_id}! All sessions revoked.`
      );
      return { success: false, error: "token_reuse_detected" };
    }

    if (result.out_status !== "success") {
      return { success: false, error: result.out_status };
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

    return {
      success: true,
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      sessionId: result.out_session_id,
      user,
      expiresAt: accessExpiresAt,
      refreshExpiresAt: newRefreshExpiresAt,
    };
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

      // 2. Validate session in public.user_sessions directly via pg.Pool
      const { rows: sessionRows } = await query(
        `SELECT id, revoked_at, is_revoked, expires_at
         FROM public.user_sessions
         WHERE id = $1 AND user_id = $2
         LIMIT 1`,
        [decoded.sid, decoded.sub]
      );

      if (!sessionRows || sessionRows.length === 0) {
        return null;
      }

      const sessionRow = sessionRows[0];
      if (
        sessionRow.revoked_at ||
        sessionRow.is_revoked === true ||
        new Date(sessionRow.expires_at) <= new Date()
      ) {
        return null;
      }

      // 3. Resolve fresh role, account status, and profile directly from DB via pg.Pool
      const [userRes, roleRes, profileRes] = await Promise.all([
        query(`SELECT account_status FROM public.users WHERE id = $1 LIMIT 1`, [decoded.sub]),
        query(
          `SELECT r.code FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE ur.user_id = $1 LIMIT 1`,
          [decoded.sub]
        ),
        query(`SELECT onboarding_completed FROM public.user_profiles WHERE user_id = $1 LIMIT 1`, [decoded.sub]),
      ]);

      const accountStatus = userRes.rows[0]?.account_status || decoded.accountStatus || "active";
      if (accountStatus === "suspended" || accountStatus === "blocked" || accountStatus === "rejected") {
        return null;
      }

      const role: UserRole = (roleRes.rows[0]?.code as UserRole) || decoded.role || "student";
      const onboardingCompleted = profileRes.rows[0]?.onboarding_completed ?? decoded.onboardingCompleted ?? false;

      // Touch last_seen_at asynchronously
      query(`UPDATE public.user_sessions SET last_seen_at = NOW() WHERE id = $1`, [decoded.sid]).catch(() => {});

      return {
        id: decoded.sub,
        email: decoded.email,
        role,
        accountStatus,
        onboardingCompleted,
      };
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
    refreshToken: string,
    accessExpiresAt?: Date,
    refreshExpiresAt?: Date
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

    // 2. Refresh Token Cookie (7 days TTL, path: /)
    res.cookie(this.REFRESH_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax" as const,
      path: "/",
      ...(cookieDomain ? { domain: cookieDomain } : {}),
      expires: refreshExpiresAt || new Date(Date.now() + this.REFRESH_TOKEN_DURATION_DAYS * 24 * 60 * 60 * 1000),
    });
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
    // Also clear legacy path /api/auth just in case the browser has an old cookie cached
    res.clearCookie(this.REFRESH_COOKIE_NAME, { ...baseOptions, path: "/api/auth" });
  }

  /**
   * Backward-compatible alias for clearing session cookie.
   */
  static clearSessionCookie(res: Response): void {
    this.clearAuthCookies(res);
  }

  /**
   * Revokes a session in the database.
   */
  static async revokeSession(sessionId: string): Promise<void> {
    try {
      await query(
        `UPDATE public.user_sessions
         SET revoked_at = NOW(), is_revoked = true
         WHERE id = $1`,
        [sessionId]
      );
    } catch (err: any) {
      logger.error("[SessionService] revokeSession error:", err.message);
    }
  }

  /**
   * Revokes all active sessions for a user, optionally keeping a specific session active.
   */
  static async revokeAllUserSessions(userId: string, exceptSessionId?: string): Promise<void> {
    try {
      if (exceptSessionId) {
        await query(
          `UPDATE public.user_sessions
           SET revoked_at = NOW(), is_revoked = true
           WHERE user_id = $1 AND revoked_at IS NULL AND id != $2`,
          [userId, exceptSessionId]
        );
      } else {
        await query(
          `UPDATE public.user_sessions
           SET revoked_at = NOW(), is_revoked = true
           WHERE user_id = $1 AND revoked_at IS NULL`,
          [userId]
        );
      }
    } catch (err: any) {
      logger.error("[SessionService] revokeAllUserSessions error:", err.message);
    }
  }

  /**
   * Lists all active sessions for a user.
   */
  static async getUserSessions(
    userId: string,
    currentSessionId?: string
  ): Promise<
    Array<{
      id: string;
      ipAddress: string | null;
      userAgent: string | null;
      createdAt: string;
      lastSeenAt: string;
      expiresAt: string;
      isCurrent: boolean;
    }>
  > {
    try {
      const { rows } = await query(
        `SELECT id, ip_address, user_agent, created_at, last_seen_at, expires_at
         FROM public.user_sessions
         WHERE user_id = $1
           AND revoked_at IS NULL
           AND is_revoked = false
           AND expires_at > NOW()
         ORDER BY last_seen_at DESC`,
        [userId]
      );

      return (rows || []).map((row: any) => ({
        id: row.id,
        ipAddress: row.ip_address,
        userAgent: row.user_agent,
        createdAt: row.created_at,
        lastSeenAt: row.last_seen_at,
        expiresAt: row.expires_at,
        isCurrent: row.id === currentSessionId,
      }));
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
