/**
 * Centralized Sensitive Data Redactor for Prefix4Mock
 * Automatically redacts passwords, tokens, OTPs, auth headers, cookies, DOB, and address data
 * from log outputs, audit trails, and error payloads.
 */

const SENSITIVE_KEY_REGEX = /^(email|phone|mobile|password|pass|app_password|secret|app_session_secret|jwt_access_secret|jwt_refresh_pepper|otp_hmac_secret|token|access_token|refresh_token|session_token|authorization|cookie|cookies|otp|otp_code|code|otp_hash|salt|pepper|dob|date_of_birth|dateofbirth|address|address_line|addressline|pincode|postal_code|postalcode|uploadurl|presignedurl|upload_url|presigned_url|secretaccesskey|accesskeyid|guardian_email|guardian_phone|guardian_name|guardian_contact|contact_target|contact_phone|contact_email|pan|pan_number|pan_encrypted|pan_hash|account_number|account_number_encrypted|account_fingerprint_hash|upi_id|upi_id_encrypted|ifsc_code|ifsc|gstin|bank_account_details|payout_pii_encryption_key|payout_pii_hmac_key|payout_destination_snapshot|x_razorpay_signature|provider_webhook_secret|razorpay_webhook_secret|webhook_secret)$/i;

const PARTIAL_SENSITIVE_KEY_REGEX = /(password|secret|auth_token|access_token|refresh_token|session_secret|otp_hash|presigned|uploadurl|guardian_email|guardian_phone|pan_encrypted|pan_number|pan_hash|account_number_encrypted|account_fingerprint_hash|upi_id_encrypted|payout_pii_|webhook_secret|razorpay_signature|destination_snapshot|bank_account_details)/i;

/**
 * Normalizes camelCase and hyphenated header names to lowercase snake_case for key matching
 * without over-redacting unrelated words (e.g., "company", "panel", "payout_status").
 */
function normalizeSensitiveKeyName(key: string): string {
  return key
    .replace(/-/g, "_")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase();
}

const SAFE_MASKED_PAYOUT_KEYS = new Set([
  "account_number_last4",
  "account_number_masked",
  "pan_last4",
  "pan_masked",
  "upi_id_masked",
]);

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

  // Redact payout PII key/webhook secret env assignments in string logs
  sanitized = sanitized.replace(
    /(PAYOUT_PII_ENCRYPTION_KEY(?:_V\d+)?|PAYOUT_PII_HMAC_KEY|RAZORPAY_WEBHOOK_SECRET|PROVIDER_WEBHOOK_SECRET|x-razorpay-signature)\s*[:=]\s*[^\s,;]+/gi,
    "$1=[REDACTED]"
  );

  // Redact AES-256-GCM serialized ciphertext triplets (<12B iv>:<16B tag>:<ciphertext>)
  sanitized = sanitized.replace(
    /\b[0-9a-fA-F]{24}:[0-9a-fA-F]{32}:[0-9a-fA-F]{2,}\b/g,
    "[REDACTED_CIPHERTEXT]"
  );

  // Redact inline key=value financial PII assignments cleanly without over-matching *_last4 / *_masked / panel / company
  sanitized = sanitized.replace(
    /\b(pan_number|pan_encrypted|pan_hash|pan|account_number_encrypted|account_number|account_fingerprint_hash|upi_id_encrypted|upi_id|ifsc_code|ifsc|gstin|bank_account_details)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;}\]]+)/gi,
    "$1=[REDACTED]"
  );

  // Redact standalone uppercase Indian GSTIN & PAN tokens if accidentally embedded in error strings
  sanitized = sanitized.replace(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g, "[REDACTED_GSTIN]");
  sanitized = sanitized.replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, "[REDACTED_PAN]");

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
      const normalizedKey = normalizeSensitiveKeyName(key);
      if (
        !SAFE_MASKED_PAYOUT_KEYS.has(normalizedKey) &&
        (SENSITIVE_KEY_REGEX.test(key) ||
          SENSITIVE_KEY_REGEX.test(normalizedKey) ||
          PARTIAL_SENSITIVE_KEY_REGEX.test(key) ||
          PARTIAL_SENSITIVE_KEY_REGEX.test(normalizedKey))
      ) {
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
