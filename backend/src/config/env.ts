import fs from "fs";
import dotenv from "dotenv";
import path from "path";
import crypto from "crypto";

// Load backend .env file robustly whether executed from repo root or backend folder
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(process.cwd(), "backend/.env") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

export interface ParsedAllowedOrigins {
  valid: string[];
  rejected: string[];
}

/**
 * Strictly parses and normalizes explicit HTTP(S) CORS/CSRF origins.
 * Rejects wildcards (`*`), `"null"`, credentials in URL, paths/queries/hashes, and non-HTTP(S) schemes.
 */
export function parseAllowedOrigins(
  rawCsv: string | undefined,
  extraOrigins: readonly string[] = []
): ParsedAllowedOrigins {
  const candidates = [
    ...(rawCsv ? rawCsv.split(",") : []),
    ...extraOrigins,
  ];
  const validSet = new Set<string>();
  const rejected: string[] = [];

  for (const item of candidates) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed) continue;

    if (trimmed === "*" || trimmed.includes("*") || trimmed.toLowerCase() === "null") {
      rejected.push(trimmed);
      continue;
    }

    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        rejected.push(trimmed);
        continue;
      }
      if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/") {
        rejected.push(trimmed);
        continue;
      }
      validSet.add(parsed.origin);
    } catch {
      rejected.push(trimmed);
    }
  }

  return {
    valid: Array.from(validSet),
    rejected,
  };
}

export interface BackendConfig {
  PORT: number;
  NODE_ENV: string;
  FRONTEND_URL: string;
  ALLOWED_ORIGINS: string[];
  REJECTED_ALLOWED_ORIGINS: string[];
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  DATABASE_URL?: string;
  DIRECT_URL?: string;
  DB_SSL_ROOT_CERT?: string;
  DB_POOL_MAX: number;
  GMAIL_SMTP_HOST: string;
  GMAIL_SMTP_PORT: number;
  GMAIL_SMTP_USER: string;
  GMAIL_SMTP_APP_PASSWORD: string;
  GMAIL_FROM_EMAIL: string;
  GMAIL_FROM_NAME: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  CRON_SECRET?: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  GOOGLE_CALLBACK_URL: string;
  APP_SESSION_SECRET: string;
  APP_SESSION_TTL: string;
  JWT_ACCESS_SECRET: string;
  JWT_ACCESS_TTL: string;
  JWT_REFRESH_PEPPER: string;
  JWT_REFRESH_TTL: string;
  JWT_REFRESH_ABSOLUTE_TTL: string;
  OTP_HMAC_SECRET: string;
  JWT_ISSUER: string;
  JWT_AUDIENCE: string;
  BACKEND_URL: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET_NAME: string;
  R2_ENDPOINT?: string;
  R2_PUBLIC_URL?: string;
  QUIZ_KEY_HMAC_SECRET: string;
  QUIZ_KEY_ENCRYPTION_SECRET: string;
}

const rawBackendUrl = process.env.BACKEND_URL || process.env.BACKEND_BASE_URL || `http://localhost:${process.env.PORT || "4000"}`;
const normalizedBackendUrl = rawBackendUrl.replace(/\/+$/, "").replace(/\/api\/?$/, "");

const rawFrontendUrl = (process.env.FRONTEND_URL || process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
const rawNodeEnv = process.env.NODE_ENV || "development";
const devLocalOrigins =
  rawNodeEnv === "development" || rawNodeEnv === "test"
    ? ["http://localhost:3000", "http://127.0.0.1:3000"]
    : [];
const parsedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS, [
  rawFrontendUrl,
  ...devLocalOrigins,
]);
const parsedPoolMax = parseInt(process.env.DB_POOL_MAX || "20", 10);

export const config: BackendConfig = {
  PORT: parseInt(process.env.PORT || "4000", 10),
  NODE_ENV: rawNodeEnv,
  FRONTEND_URL: rawFrontendUrl,
  ALLOWED_ORIGINS: parsedOrigins.valid,
  REJECTED_ALLOWED_ORIGINS: parsedOrigins.rejected,
  BACKEND_URL: normalizedBackendUrl,
  SUPABASE_URL: process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "",
  SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "",
  DATABASE_URL: process.env.DATABASE_URL,
  DIRECT_URL: process.env.DIRECT_URL,
  DB_SSL_ROOT_CERT: process.env.DB_SSL_ROOT_CERT || process.env.PGSSLROOTCERT || process.env.SUPABASE_DB_CA_CERT_PATH,
  DB_POOL_MAX: Number.isFinite(parsedPoolMax) && parsedPoolMax > 0 && parsedPoolMax <= 100 ? parsedPoolMax : 20,
  GMAIL_SMTP_HOST: process.env.GMAIL_SMTP_HOST || process.env.SMTP_HOST || "smtp.gmail.com",
  GMAIL_SMTP_PORT: parseInt(process.env.GMAIL_SMTP_PORT || process.env.SMTP_PORT || "587", 10),
  GMAIL_SMTP_USER: process.env.GMAIL_SMTP_USER || process.env.SMTP_USER || "",
  GMAIL_SMTP_APP_PASSWORD: process.env.GMAIL_SMTP_APP_PASSWORD || process.env.SMTP_PASS || "",
  GMAIL_FROM_EMAIL: process.env.GMAIL_FROM_EMAIL || process.env.SMTP_FROM || process.env.GMAIL_SMTP_USER || "noreply@prefix.com",
  GMAIL_FROM_NAME: process.env.GMAIL_FROM_NAME || process.env.SMTP_FROM_NAME || "PREFIX 4 MOCK",
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
  RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
  CRON_SECRET: process.env.CRON_SECRET,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || "",
  GOOGLE_CALLBACK_URL: process.env.GOOGLE_CALLBACK_URL || `${normalizedBackendUrl}/api/auth/google/callback`,
  APP_SESSION_SECRET: process.env.APP_SESSION_SECRET || process.env.JWT_ACCESS_SECRET || "prefix4mock-super-secure-app-session-secret-key-32chars!",
  APP_SESSION_TTL: process.env.APP_SESSION_TTL || "7d",
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || process.env.APP_SESSION_SECRET || "prefix4mock-access-token-secret-key-at-least-32chars!",
  JWT_ACCESS_TTL: process.env.JWT_ACCESS_TTL || "15m",
  JWT_REFRESH_PEPPER: process.env.JWT_REFRESH_PEPPER || "prefix4mock-refresh-pepper-secret-key-at-least-32chars!",
  JWT_REFRESH_TTL: process.env.JWT_REFRESH_TTL || "7d",
  JWT_REFRESH_ABSOLUTE_TTL: process.env.JWT_REFRESH_ABSOLUTE_TTL || "30d",
  OTP_HMAC_SECRET:
    process.env.OTP_HMAC_SECRET ||
    (process.env.NODE_ENV === "production"
      ? ""
      : crypto
          .createHmac("sha256", process.env.APP_SESSION_SECRET || "prefix4mock-dev-fallback-secret-key-32chars")
          .update("prefix4mock-otp-hmac-isolated-salt-v1")
          .digest("hex")),
  JWT_ISSUER: process.env.JWT_ISSUER || "prefix4mock-api",
  JWT_AUDIENCE: process.env.JWT_AUDIENCE || "prefix4mock-client",
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
  R2_BUCKET_NAME: process.env.R2_BUCKET_NAME || "prefix4mock",
  R2_ENDPOINT: process.env.R2_ENDPOINT,
  R2_PUBLIC_URL: process.env.R2_PUBLIC_URL || process.env.R2_PUBLIC_BASE_URL,
  QUIZ_KEY_HMAC_SECRET: process.env.QUIZ_KEY_HMAC_SECRET || "",
  QUIZ_KEY_ENCRYPTION_SECRET: process.env.QUIZ_KEY_ENCRYPTION_SECRET || "",
};

export function validateEnv() {
  const missing: string[] = [];
  if (!config.SUPABASE_URL) missing.push("SUPABASE_URL");
  if (!config.SUPABASE_SERVICE_ROLE_KEY) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (!config.GOOGLE_CLIENT_ID) missing.push("GOOGLE_CLIENT_ID");
  if (!config.GOOGLE_CLIENT_SECRET) missing.push("GOOGLE_CLIENT_SECRET");
  if (!config.JWT_ACCESS_SECRET || config.JWT_ACCESS_SECRET.length < 32) {
    missing.push("JWT_ACCESS_SECRET (must be >= 32 characters)");
  }
  if (!config.JWT_REFRESH_PEPPER || config.JWT_REFRESH_PEPPER.length < 32) {
    missing.push("JWT_REFRESH_PEPPER (must be >= 32 characters)");
  }
  if (!config.APP_SESSION_SECRET || config.APP_SESSION_SECRET.length < 32) {
    missing.push("APP_SESSION_SECRET (must be >= 32 characters)");
  }
  if (!config.OTP_HMAC_SECRET || config.OTP_HMAC_SECRET.length < 32) {
    missing.push("OTP_HMAC_SECRET (must be >= 32 characters)");
  }
  if (!config.QUIZ_KEY_HMAC_SECRET || config.QUIZ_KEY_HMAC_SECRET.length < 32) {
    missing.push("QUIZ_KEY_HMAC_SECRET (must be >= 32 characters or 32 bytes hex)");
  }
  if (!config.QUIZ_KEY_ENCRYPTION_SECRET || config.QUIZ_KEY_ENCRYPTION_SECRET.length < 32) {
    missing.push("QUIZ_KEY_ENCRYPTION_SECRET (must be >= 32 characters or 64 hex chars decoding to 32 bytes)");
  }
  if (config.QUIZ_KEY_HMAC_SECRET && config.QUIZ_KEY_ENCRYPTION_SECRET && config.QUIZ_KEY_HMAC_SECRET === config.QUIZ_KEY_ENCRYPTION_SECRET) {
    missing.push("QUIZ_KEY_HMAC_SECRET and QUIZ_KEY_ENCRYPTION_SECRET must be independent distinct values");
  }

  const smtpUser = config.GMAIL_SMTP_USER;
  const smtpPass = config.GMAIL_SMTP_APP_PASSWORD;
  if (!smtpUser || !smtpPass) {
    missing.push("SMTP_USER / SMTP_PASS");
  }

  if (!config.R2_ACCESS_KEY_ID || !config.R2_SECRET_ACCESS_KEY) {
    if (config.NODE_ENV === "production") {
      missing.push("R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY");
    } else {
      console.warn("[Config] Cloudflare R2 credentials not set; R2 object storage operations will fail.");
    }
  }

  if (config.REJECTED_ALLOWED_ORIGINS.length > 0) {
    missing.push(`ALLOWED_ORIGINS contains malformed or unsafe entries (${config.REJECTED_ALLOWED_ORIGINS.join(", ")})`);
  }

  if (config.NODE_ENV === "production" || config.NODE_ENV === "staging") {
    if (!config.DATABASE_URL) {
      missing.push("DATABASE_URL");
    }
    if (config.ALLOWED_ORIGINS.length === 0) {
      missing.push("ALLOWED_ORIGINS (at least one valid HTTP/HTTPS origin required)");
    }
    if (config.DB_SSL_ROOT_CERT) {
      const resolvedCa = path.resolve(config.DB_SSL_ROOT_CERT);
      if (!fs.existsSync(resolvedCa)) {
        missing.push(`DB_SSL_ROOT_CERT file not found (${resolvedCa})`);
      }
    }
  }

  if (missing.length > 0 && (config.NODE_ENV === "production" || config.NODE_ENV === "staging")) {
    console.error(`[FATAL] Missing/invalid required ${config.NODE_ENV} environment configuration: ${missing.join(", ")}`);
    process.exit(1);
  } else if (missing.length > 0) {
    console.warn(`[WARNING] Missing environment variables for full operation: ${missing.join(", ")}. Running in development fallback mode.`);
  } else {
    console.log("[Config] All required authentication & environment variables validated successfully.");
  }
}
