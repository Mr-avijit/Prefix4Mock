/**
 * Prefix4Mock Safe Frontend Logger
 *
 * Enforces strict client & server log privacy:
 * - NEVER logs raw OTP codes, passwords, access/refresh tokens, cookies, or secrets.
 * - Masks email addresses (e.g. "ra***@gmail.com") and phone numbers (e.g. "******3210").
 * - Strips personal identifiable information (DOBs, addresses, postal codes).
 * - Silences verbose debug logging in production environments.
 */

const IS_PRODUCTION = process.env.NODE_ENV === "production";

// Sensitive keys to completely redact
const REDACT_KEYS = new Set([
  "otp",
  "token",
  "code",
  "password",
  "secret",
  "hash",
  "salt",
  "accesstoken",
  "refreshtoken",
  "sessiontoken",
  "authorization",
  "cookie",
  "app_session",
  "dob",
  "dateofbirth",
  "address",
  "addressline",
  "pincode",
  "postalcode",
]);

/**
 * Mask an email address to reveal only the first 2 characters of local part.
 */
export function maskEmail(email: string | null | undefined): string {
  if (!email || typeof email !== "string") return "";
  const parts = email.trim().toLowerCase().split("@");
  if (parts.length !== 2) return "[REDACTED_EMAIL]";
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

/**
 * Mask a phone number to reveal only the last 4 digits.
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone || typeof phone !== "string") return "";
  const cleaned = phone.replace(/[^\d+]/g, "");
  if (cleaned.length <= 4) return "******";
  return `${"*".repeat(cleaned.length - 4)}${cleaned.slice(-4)}`;
}

/**
 * Deeply redact sensitive values in objects, arrays, and strings.
 */
export function redactSensitiveData(data: any, seen = new WeakSet()): any {
  if (data === null || data === undefined) return data;

  if (typeof data === "string") {
    // Redact Bearer tokens
    let sanitized = data.replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, "Bearer [REDACTED_TOKEN]");
    // Redact JWT strings (header.payload.signature)
    sanitized = sanitized.replace(/eyJ[A-Za-z0-9\-_]{5,}\.eyJ[A-Za-z0-9\-_]{5,}\.[A-Za-z0-9\-_]*/g, "[REDACTED_JWT]");
    // Redact cookie assignments
    sanitized = sanitized.replace(/(app_session|app_access_token|app_refresh_token)=[^;\s]+/gi, "$1=[REDACTED_COOKIE]");
    // Redact 6-digit OTP codes in strings
    sanitized = sanitized.replace(/\b(otp|code|token)\s*[:=]\s*\d{6}\b/gi, "$1: [REDACTED_CODE]");
    return sanitized;
  }

  if (typeof data !== "object") return data;

  if (seen.has(data)) return "[Circular]";
  seen.add(data);

  if (Array.isArray(data)) {
    return data.map((item) => redactSensitiveData(item, seen));
  }

  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    const lowerKey = key.toLowerCase().replace(/[^a-z]/g, "");

    if (REDACT_KEYS.has(lowerKey)) {
      result[key] = "[REDACTED]";
    } else if (lowerKey.includes("email")) {
      result[key] = typeof value === "string" ? maskEmail(value) : "[REDACTED_EMAIL]";
    } else if (lowerKey.includes("phone") || lowerKey.includes("mobile")) {
      result[key] = typeof value === "string" ? maskPhone(value) : "[REDACTED_PHONE]";
    } else if (typeof value === "object" && value !== null) {
      result[key] = redactSensitiveData(value, seen);
    } else if (typeof value === "string") {
      result[key] = redactSensitiveData(value, seen);
    } else {
      result[key] = value;
    }
  }

  return result;
}

/**
 * Structured, safe logger instance
 */
export const logger = {
  info: (message: string, meta?: any) => {
    if (meta !== undefined) {
      console.log(`[INFO] ${message}`, redactSensitiveData(meta));
    } else {
      console.log(`[INFO] ${message}`);
    }
  },

  warn: (message: string, meta?: any) => {
    if (meta !== undefined) {
      console.warn(`[WARN] ${message}`, redactSensitiveData(meta));
    } else {
      console.warn(`[WARN] ${message}`);
    }
  },

  error: (message: string, meta?: any) => {
    if (meta !== undefined) {
      console.error(`[ERROR] ${message}`, redactSensitiveData(meta));
    } else {
      console.error(`[ERROR] ${message}`);
    }
  },

  debug: (message: string, meta?: any) => {
    if (IS_PRODUCTION) return;
    if (meta !== undefined) {
      console.debug(`[DEBUG] ${message}`, redactSensitiveData(meta));
    } else {
      console.debug(`[DEBUG] ${message}`);
    }
  },
};

