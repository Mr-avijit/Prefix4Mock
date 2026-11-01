import crypto from "crypto";
import { getAdminClient } from "../config/supabase";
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

      const adminClient = getAdminClient();
      const { data, error } = await adminClient.rpc("create_backend_otp_challenge", {
        p_email: normalizedEmail,
        p_purpose: purpose,
        p_otp_hash: otpHashed,
        p_salt: salt,
        p_expires_at: expiresAt,
        p_cooldown_seconds: this.RESEND_COOLDOWN_SECONDS,
        p_ip_hash: ipHash,
        p_user_agent_hash: uaHash,
        p_max_sends_15m: this.MAX_SENDS_PER_15M,
        p_metadata: { ...metadata, salt },
      });

      if (error) {
        logger.error("[OtpService.issueOtpChallenge] RPC error:", error.message);
        return {
          success: false,
          error: "server_error",
          message: "Unable to process verification code request. Please try again.",
        };
      }

      const res = data as any;
      if (!res.success) {
        return {
          success: false,
          error: res.error,
          message: res.message || "Request rate limit exceeded. Please try again later.",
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

      const adminClient = getAdminClient();

      // Fetch the active challenge's salt
      const { data: activeChallenge, error: fetchError } = await adminClient
        .from("auth_otps")
        .select("id, salt, attempt_count, max_attempts, expires_at")
        .eq("email", normalizedEmail)
        .eq("purpose", purpose)
        .is("consumed_at", null)
        .is("invalidated_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (fetchError || !activeChallenge) {
        return {
          success: false,
          error: "invalid_or_expired",
          message: "Verification code is invalid or has expired. Please request a new code.",
        };
      }

      // Compute hash with retrieved challenge salt
      const calculatedHash = this.hashOtp(cleanToken, activeChallenge.salt);

      // Consume OTP via atomic RPC
      const { data, error } = await adminClient.rpc("verify_and_consume_backend_otp", {
        p_email: normalizedEmail,
        p_purpose: purpose,
        p_otp_hash: calculatedHash,
      });

      if (error) {
        logger.error("[OtpService.verifyOtpChallenge] RPC error:", error.message);
        return {
          success: false,
          error: "server_error",
          message: "Verification service error. Please try again.",
        };
      }

      const res = data as any;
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
      const adminClient = getAdminClient();
      await adminClient.from("auth_security_events").insert({
        user_id: userId || null,
        email: email.toLowerCase(),
        event_type: eventType,
        ip_address: ip || null,
        user_agent: userAgent || null,
        details,
      });
    } catch (err: any) {
      logger.error("[OtpService.logSecurityEvent] Audit log failure:", err.message);
    }
  }
}

