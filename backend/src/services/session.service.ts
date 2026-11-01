import jwt from "jsonwebtoken";
import crypto from "crypto";
import { Response, Request } from "express";
import { getAdminClient } from "../config/supabase";
import { config } from "../config/env";
import { AuthenticatedUser, UserRole } from "../types";
import { logger } from "../utils/logger";

export interface AppJwtPayload {
  sub: string;
  sid: string;
  email: string;
  role: UserRole;
  accountStatus: string;
  onboardingCompleted: boolean;
  iss: string;
  aud: string;
  iat?: number;
  exp?: number;
}

export class SessionService {
  private static SESSION_DURATION_DAYS = 7;
  private static JWT_ISSUER = "prefix4mock-backend";
  private static JWT_AUDIENCE = "prefix4mock-app";
  public static COOKIE_NAME = "app_session";

  /**
   * Creates a database-backed session and returns a signed application JWT.
   */
  static async createSession(
    user: AuthenticatedUser,
    req?: Request
  ): Promise<{ token: string; sessionId: string; expiresAt: Date }> {
    const adminClient = getAdminClient();

    // 1. Generate cryptographically random opaque session token and SHA-256 hash
    const rawSessionToken = crypto.randomBytes(32).toString("hex");
    const sessionTokenHash = crypto
      .createHash("sha256")
      .update(rawSessionToken)
      .digest("hex");

    const expiresAt = new Date(
      Date.now() + this.SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000
    );

    // Extract client IP and user agent safely
    let ipAddress: string | null = null;
    let userAgent: string | null = null;
    if (req) {
      const forwarded = req.headers["x-forwarded-for"];
      ipAddress = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.socket?.remoteAddress || null;
      userAgent = req.headers["user-agent"] || null;
    }

    // 2. Insert into public.user_sessions
    const { data: sessionRow, error: sessionError } = await adminClient
      .from("user_sessions")
      .insert({
        user_id: user.id,
        session_token_hash: sessionTokenHash,
        ip_address: ipAddress,
        user_agent: userAgent,
        expires_at: expiresAt.toISOString(),
        created_at: new Date().toISOString(),
        last_seen_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (sessionError || !sessionRow) {
      logger.error("[SessionService] Failed to persist session in DB:", sessionError?.message);
      throw new Error("Failed to create application session.");
    }

    const sessionId = sessionRow.id;

    // 3. Issue signed Application JWT
    const payload: AppJwtPayload = {
      sub: user.id,
      sid: sessionId,
      email: user.email,
      role: user.role,
      accountStatus: user.accountStatus,
      onboardingCompleted: user.onboardingCompleted,
      iss: this.JWT_ISSUER,
      aud: this.JWT_AUDIENCE,
    };

    const token = jwt.sign(payload, config.APP_SESSION_SECRET, {
      algorithm: "HS256",
      expiresIn: `${this.SESSION_DURATION_DAYS}d`,
    });

    return { token, sessionId, expiresAt };
  }

  /**
   * Verifies an application JWT, validates session revocation status, and returns authenticated user.
   */
  static async verifySessionToken(token: string): Promise<AuthenticatedUser | null> {
    try {
      if (!token || typeof token !== "string") {
        return null;
      }

      // 1. Verify JWT signature, algorithm, issuer, and audience
      const decoded = jwt.verify(token, config.APP_SESSION_SECRET, {
        algorithms: ["HS256"],
        issuer: this.JWT_ISSUER,
        audience: this.JWT_AUDIENCE,
      }) as AppJwtPayload;

      if (!decoded.sub || !decoded.sid) {
        return null;
      }

      const adminClient = getAdminClient();

      // 2. Validate session in public.user_sessions (check revocation & expiration)
      const { data: sessionRow, error: sessionError } = await adminClient
        .from("user_sessions")
        .select("id, revoked_at, expires_at")
        .eq("id", decoded.sid)
        .eq("user_id", decoded.sub)
        .maybeSingle();

      if (sessionError || !sessionRow) {
        return null;
      }

      if (sessionRow.revoked_at || new Date(sessionRow.expires_at) <= new Date()) {
        return null;
      }

      // 3. Resolve fresh role, account status, and profile from DB
      const [userRes, roleRes, profileRes] = await Promise.all([
        adminClient.from("users").select("account_status").eq("id", decoded.sub).maybeSingle(),
        adminClient.from("user_roles").select("roles(code)").eq("user_id", decoded.sub).maybeSingle(),
        adminClient.from("user_profiles").select("onboarding_completed").eq("user_id", decoded.sub).maybeSingle(),
      ]);

      const accountStatus = userRes.data?.account_status || decoded.accountStatus || "active";

      let role: UserRole = decoded.role || "student";
      const joinedRole = Array.isArray(roleRes.data?.roles) ? roleRes.data.roles[0] : roleRes.data?.roles;
      if (joinedRole && typeof joinedRole === "object" && "code" in joinedRole) {
        role = (joinedRole as { code: UserRole }).code;
      }

      const onboardingCompleted = profileRes.data?.onboarding_completed ?? decoded.onboardingCompleted ?? false;

      return {
        id: decoded.sub,
        email: decoded.email,
        role,
        accountStatus,
        onboardingCompleted,
      };
    } catch {
      // Signature error, token expired, or malformed
      return null;
    }
  }

  /**
   * Revokes a session in the database.
   */
  static async revokeSession(sessionId: string): Promise<void> {
    try {
      const adminClient = getAdminClient();
      await adminClient
        .from("user_sessions")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", sessionId);
    } catch (err: any) {
      logger.error("[SessionService] revokeSession error:", err.message);
    }
  }

  /**
   * Revokes all active sessions for a user.
   */
  static async revokeAllUserSessions(userId: string): Promise<void> {
    try {
      const adminClient = getAdminClient();
      await adminClient
        .from("user_sessions")
        .update({ revoked_at: new Date().toISOString() })
        .eq("user_id", userId)
        .is("revoked_at", null);
    } catch (err: any) {
      logger.error("[SessionService] revokeAllUserSessions error:", err.message);
    }
  }

  /**
   * Sets the HttpOnly, Secure, SameSite application session cookie.
   */
  static setSessionCookie(res: Response, token: string, expiresAt?: Date): void {
    const isProd = config.NODE_ENV === "production";
    res.cookie(this.COOKIE_NAME, token, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      expires: expiresAt || new Date(Date.now() + this.SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000),
    });
  }

  /**
   * Clears the application session cookie.
   */
  static clearSessionCookie(res: Response): void {
    res.clearCookie(this.COOKIE_NAME, {
      httpOnly: true,
      secure: config.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });
  }
}
