import crypto from "crypto";
import { query } from "../config/db";
import { config } from "../config/env";
import { logger } from "../utils/logger";

export interface CreateOtpResult {
  success: boolean;
  otp?: string;
  error?: "cooldown" | "email_rate_limit" | "ip_rate_limit" | "server_error";
  message?: string;
  resendAvailableAt?: string;
  expiresAt?: string;
}

export interface VerifyOtpResult {
  success: boolean;
  error?: "invalid_or_expired" | "expired" | "max_attempts_exceeded" | "incorrect_otp" | "server_error";
  message?: string;
  attemptsRemaining?: number;
  metadata?: Record<string, any>;
}

export class OtpService {
  private static OTP_LENGTH = 6;
  private static OTP_TTL_MINUTES = 5;
  private static RESEND_COOLDOWN_SECONDS = 60;
  private static MAX_SENDS_PER_15M = 5;

  /**
   * Generates a cryptographically secure 6-digit OTP string.
   */
  static generateOtpCode(): string {
    const code = crypto.randomInt(100000, 1000000);
    return code.toString().padStart(this.OTP_LENGTH, "0");
  }

  /**
   * Generates a random cryptographic salt.
   */
  static generateSalt(): string {
    return crypto.randomBytes(16).toString("hex");
  }

  /**
   * Computes HMAC-SHA256 hash of the OTP using the server session secret and per-challenge salt.
   */
  static hashOtp(otp: string, salt: string): string {
    return crypto
      .createHmac("sha256", `${config.APP_SESSION_SECRET}:${salt}`)
      .update(otp)
      .digest("hex");
  }

  /**
   * Hashes client IP and User-Agent for privacy-preserving rate limiting and audit trails.
   */
  static hashClientContext(ip?: string, userAgent?: string): { ipHash: string | null; uaHash: string | null } {
    const ipHash = ip ? crypto.createHash("sha256").update(ip).digest("hex") : null;
    const uaHash = userAgent ? crypto.createHash("sha256").update(userAgent).digest("hex") : null;
    return { ipHash, uaHash };
  }

  /**
   * Issues a new OTP challenge in the database with race-condition safe rate limiting.
   */
  static async issueOtpChallenge({
    email,
    purpose,
    ip,
    userAgent,
    metadata = {},
  }: {
    email: string;
    purpose: "signin" | "signup" | "recovery";
    ip?: string;
    userAgent?: string;
    metadata?: Record<string, any>;
  }): Promise<CreateOtpResult> {
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const otp = this.generateOtpCode();
      const salt = this.generateSalt();
      const otpHashed = this.hashOtp(otp, salt);
      const expiresAt = new Date(Date.now() + this.OTP_TTL_MINUTES * 60 * 1000).toISOString();
      const { ipHash, uaHash } = this.hashClientContext(ip, userAgent);

      const { rows } = await query<{ result: any }>(
        `SELECT public.create_backend_otp_challenge($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) AS result`,
        [
          normalizedEmail,
          purpose,
          otpHashed,
          salt,
          expiresAt,
          this.RESEND_COOLDOWN_SECONDS,
          ipHash,
          uaHash,
          this.MAX_SENDS_PER_15M,
          JSON.stringify({ ...metadata, salt }),
        ]
      );

      const res = rows[0]?.result;
      if (!res || !res.success) {
        return {
          success: false,
          error: res?.error || "server_error",
          message: res?.message || "Request rate limit exceeded. Please try again later.",
        };
      }

      return {
        success: true,
        otp,
        resendAvailableAt: res.resend_available_at,
        expiresAt: res.expires_at,
      };
    } catch (err: any) {
      logger.error("[OtpService.issueOtpChallenge] Fatal error:", err.message || err);
      return {
        success: false,
        error: "server_error",
        message: "An internal security error occurred.",
      };
    }
  }

  /**
   * Verifies an OTP code against the active challenge in the database.
   */
  static async verifyOtpChallenge({
    email,
    purpose,
    token,
  }: {
    email: string;
    purpose: "signin" | "signup" | "recovery";
    token: string;
  }): Promise<VerifyOtpResult> {
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const cleanToken = token.trim();

      if (!/^\d{6}$/.test(cleanToken)) {
        return {
          success: false,
          error: "incorrect_otp",
          message: "Please enter a valid 6-digit verification code.",
        };
      }

      // 1. Fetch the active challenge's salt directly via pg.Pool
      const { rows: challengeRows } = await query(
        `SELECT id, salt, attempt_count, max_attempts, expires_at
         FROM public.auth_otps
         WHERE LOWER(email) = $1
           AND purpose = $2
           AND consumed_at IS NULL
           AND invalidated_at IS NULL
         ORDER BY created_at DESC
         LIMIT 1`,
        [normalizedEmail, purpose]
      );

      if (challengeRows.length === 0) {
        return {
          success: false,
          error: "invalid_or_expired",
          message: "Verification code is invalid or has expired. Please request a new code.",
        };
      }

      const activeChallenge = challengeRows[0];

      // Compute hash with retrieved challenge salt
      const calculatedHash = this.hashOtp(cleanToken, activeChallenge.salt);

      // 2. Consume OTP via atomic RPC in PostgreSQL
      const { rows: verifyRows } = await query<{ result: any }>(
        `SELECT public.verify_and_consume_backend_otp($1, $2, $3) AS result`,
        [normalizedEmail, purpose, calculatedHash]
      );

      const res = verifyRows[0]?.result;
      if (!res) {
        return {
          success: false,
          error: "server_error",
          message: "Verification service error. Please try again.",
        };
      }

      return {
        success: Boolean(res.success),
        error: res.error,
        message: res.message,
        attemptsRemaining: res.attempts_remaining,
        metadata: res.metadata,
      };
    } catch (err: any) {
      logger.error("[OtpService.verifyOtpChallenge] Fatal error:", err.message || err);
      return {
        success: false,
        error: "server_error",
        message: "An error occurred while verifying the code.",
      };
    }
  }

  /**
   * Log an authentication security event.
   */
  static async logSecurityEvent({
    userId,
    email,
    eventType,
    ip,
    userAgent,
    details = {},
  }: {
    userId?: string | null;
    email: string;
    eventType: string;
    ip?: string;
    userAgent?: string;
    details?: Record<string, any>;
  }): Promise<void> {
    try {
      await query(
        `INSERT INTO public.auth_security_events (
           user_id, email, event_type, ip_address, user_agent, details, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
        [
          userId || null,
          email.toLowerCase(),
          eventType,
          ip || null,
          userAgent || null,
          JSON.stringify(details),
        ]
      );
    } catch (err: any) {
      logger.error("[OtpService.logSecurityEvent] Audit log failure:", err.message);
    }
  }
}

