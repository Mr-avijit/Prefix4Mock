/**
 * Centralized Sensitive Data Redactor for Prefix4Mock
 * Automatically redacts passwords, tokens, OTPs, auth headers, cookies, DOB, and address data
 * from log outputs, audit trails, and error payloads.
 */

const SENSITIVE_KEY_REGEX = /^(email|phone|mobile|password|pass|app_password|secret|app_session_secret|jwt_access_secret|jwt_refresh_pepper|otp_hmac_secret|token|access_token|refresh_token|session_token|authorization|cookie|cookies|otp|otp_code|code|otp_hash|salt|pepper|dob|date_of_birth|dateofbirth|address|address_line|addressline|pincode|postal_code|postalcode|uploadurl|presignedurl|upload_url|presigned_url|secretaccesskey|accesskeyid|guardian_email|guardian_phone|guardian_name|guardian_contact|contact_target|contact_phone|contact_email)$/i;

const PARTIAL_SENSITIVE_KEY_REGEX = /(password|secret|auth_token|access_token|refresh_token|session_secret|otp_hash|presigned|uploadurl|guardian_email|guardian_phone)/i;

/**
 * Masks an email address: e.g. 'john.doe@example.com' -> 'jo***@example.com'
 */
export function maskEmail(email?: string | null): string {
  if (!email || typeof email !== "string") return "***";
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf("@");
  if (atIdx <= 1) return "***@" + (trimmed.split("@")[1] || "prefix.com");
  const localPart = trimmed.slice(0, atIdx);
  const domainPart = trimmed.slice(atIdx + 1);
  const visible = localPart.slice(0, 2);
  return `${visible}***@${domainPart}`;
}

/**
 * Masks a phone number: e.g. '+919876543210' -> '******3210'
 */
export function maskPhone(phone?: string | null): string {
  if (!phone || typeof phone !== "string") return "***";
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return "****";
  const last4 = digits.slice(-4);
  return `******${last4}`;
}

/**
 * Sanitizes a string for tokens, passwords, cookies, and bearer credentials.
 */
export function sanitizeString(val: string): string {
  if (!val) return val;

  let sanitized = val;

  // Redact Bearer tokens
  sanitized = sanitized.replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED_TOKEN]");

  // Redact JWT tokens
  sanitized = sanitized.replace(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/g, "[REDACTED_JWT]");

  // Redact cookie token assignments
  sanitized = sanitized.replace(/(app_access_token|app_session|app_refresh_token)=[^;]+/gi, "$1=[REDACTED_COOKIE]");

  // Redact passwords in connection strings: postgres://user:password@host
  sanitized = sanitized.replace(/(postgres(?:ql)?:\/\/[^:]+:)([^@]+)(@)/gi, "$1[REDACTED_PASSWORD]$3");

  // Redact AWS / R2 presigned URL signature & credential parameters
  sanitized = sanitized.replace(/([?&])X-Amz-Signature=[a-fA-F0-9]+/g, "$1X-Amz-Signature=[REDACTED]");
  sanitized = sanitized.replace(/([?&])X-Amz-Credential=[^&\s"'`]+/g, "$1X-Amz-Credential=[REDACTED]");
  sanitized = sanitized.replace(/([?&])X-Amz-Security-Token=[^&\s"'`]+/g, "$1X-Amz-Security-Token=[REDACTED]");
  sanitized = sanitized.replace(/([?&])X-Amz-Date=[^&\s"'`]+/g, "$1X-Amz-Date=[REDACTED]");

  return sanitized;
}

/**
 * Recursively redacts sensitive keys and values from objects, arrays, and primitives.
 */
export function redactSensitiveData(data: any, seen = new WeakSet()): any {
  if (data === null || data === undefined) return data;

  if (typeof data === "string") {
    return sanitizeString(data);
  }

  if (typeof data === "number" || typeof data === "boolean" || typeof data === "bigint") {
    return data;
  }

  if (data instanceof Error) {
    return {
      name: data.name,
      message: sanitizeString(data.message),
      stack: data.stack ? sanitizeString(data.stack) : undefined,
    };
  }

  if (data instanceof Date) {
    return data.toISOString();
  }

  if (Buffer.isBuffer(data)) {
    return `[Buffer: ${data.length} bytes]`;
  }

  if (typeof data === "object") {
    if (seen.has(data)) {
      return "[Circular]";
    }
    seen.add(data);

    if (Array.isArray(data)) {
      return data.map((item) => redactSensitiveData(item, seen));
    }

    const redactedObj: Record<string, any> = {};
    for (const [key, val] of Object.entries(data)) {
      if (SENSITIVE_KEY_REGEX.test(key) || PARTIAL_SENSITIVE_KEY_REGEX.test(key)) {
        if (key.toLowerCase().includes("email") || (typeof val === "string" && key.toLowerCase().includes("contact") && val.includes("@"))) {
          redactedObj[key] = typeof val === "string" ? maskEmail(val) : "[REDACTED_EMAIL]";
        } else if (key.toLowerCase().includes("phone") || key.toLowerCase().includes("mobile") || (typeof val === "string" && key.toLowerCase().includes("contact") && !val.includes("@"))) {
          redactedObj[key] = typeof val === "string" ? maskPhone(val) : "[REDACTED_PHONE]";
        } else if (key.toLowerCase().includes("uploadurl") || key.toLowerCase().includes("presigned")) {
          redactedObj[key] = typeof val === "string" ? (val.split("?")[0] + "?[REDACTED_QUERY]") : "[REDACTED_PRESIGNED_URL]";
        } else {
          redactedObj[key] = "[REDACTED]";
        }
      } else {
        redactedObj[key] = redactSensitiveData(val, seen);
      }
    }
    return redactedObj;
  }

  return data;
}
