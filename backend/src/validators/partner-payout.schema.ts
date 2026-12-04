// backend/src/validators/partner-payout.schema.ts
import { z } from "zod";
import { Response } from "express";
import { sendError } from "../utils/response";
import { sanitizeString } from "../utils/redactor";

// =============================================================================
// STANDARD PAYOUT ERROR CODES & DOMAIN ERROR HIERARCHY
// =============================================================================

export const PAYOUT_ERROR_CODES = {
  FINANCIAL_POLICY_UNAPPROVED: "FINANCIAL_POLICY_UNAPPROVED",
  PAYOUT_NOT_FOUND: "PAYOUT_NOT_FOUND",
  PAYOUT_PROFILE_NOT_FOUND: "PAYOUT_PROFILE_NOT_FOUND",
  ACTIVE_PAYOUT_IN_FLIGHT: "ACTIVE_PAYOUT_IN_FLIGHT",
  PAYOUT_IN_FLIGHT_PROFILE_LOCKED: "PAYOUT_IN_FLIGHT_PROFILE_LOCKED",
  IDEMPOTENCY_PAYLOAD_MISMATCH: "IDEMPOTENCY_PAYLOAD_MISMATCH",
  INVALID_PAYOUT_TRANSITION: "INVALID_PAYOUT_TRANSITION",
  SELF_ACTION_FORBIDDEN: "SELF_ACTION_FORBIDDEN",
  DUAL_CONTROL_VIOLATION: "DUAL_CONTROL_VIOLATION",
  INSUFFICIENT_PAYOUT_PERMISSION: "INSUFFICIENT_PAYOUT_PERMISSION",
  KYC_NOT_VERIFIED: "KYC_NOT_VERIFIED",
  PII_CRYPTO_NOT_CONFIGURED: "PII_CRYPTO_NOT_CONFIGURED",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  PARTNER_INACTIVE: "PARTNER_INACTIVE",
  INSUFFICIENT_WITHDRAWABLE_BALANCE: "INSUFFICIENT_WITHDRAWABLE_BALANCE",
  RATE_LIMIT_EXCEEDED: "RATE_LIMIT_EXCEEDED",
} as const;

export type PayoutErrorCode = (typeof PAYOUT_ERROR_CODES)[keyof typeof PAYOUT_ERROR_CODES];

export class PartnerPayoutDomainError extends Error {
  readonly statusCode: number;
  readonly code: PayoutErrorCode;

  constructor(message: string, statusCode: number, code: PayoutErrorCode) {
    super(message);
    this.name = "PartnerPayoutDomainError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Formats a PartnerPayoutDomainError cleanly into the repository's standard sendError envelope.
 */
export function sendPayoutErrorResponse(res: Response, err: unknown, fallbackMessage = "Request failed"): Response {
  if (err instanceof PartnerPayoutDomainError) {
    return sendError(res, err.message, err.statusCode, err.code);
  }
  return sendError(res, fallbackMessage, 500);
}

// =============================================================================
// REUSABLE ZOD VALIDATION SCHEMAS FOR PAYOUTS & KYC
// =============================================================================

export const PayoutUuidSchema = z
  .string({ message: "UUID string is required" })
  .trim()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i, "Invalid UUID format");

export const IdempotencyKeySchema = z
  .string({ message: "Idempotency-Key header is required" })
  .trim()
  .min(8, "Idempotency-Key must be at least 8 characters")
  .max(128, "Idempotency-Key cannot exceed 128 characters")
  .regex(/^[A-Za-z0-9._:-]+$/, "Idempotency-Key contains invalid characters");

export const PanNumberSchema = z
  .string({ message: "PAN number is required" })
  .trim()
  .transform((val) => val.toUpperCase())
  .refine((val) => /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(val), {
    message: "Invalid Indian PAN format (expected 5 uppercase letters, 4 digits, 1 uppercase letter)",
  });

export const IfscCodeSchema = z
  .string({ message: "IFSC code is required" })
  .trim()
  .transform((val) => val.toUpperCase())
  .refine((val) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(val), {
    message: "Invalid IFSC format (expected 4 uppercase letters, 0, and 6 alphanumeric characters)",
  });

export const BankAccountNumberSchema = z
  .string({ message: "Bank account number is required" })
  .trim()
  .transform((val) => val.replace(/\s+/g, ""))
  .refine((val) => /^\d{9,18}$/.test(val), {
    message: "Bank account number must contain 9 to 18 digits",
  });

export const UpiVpaSchema = z
  .string({ message: "UPI ID (VPA) is required" })
  .trim()
  .min(5, "UPI ID is too short")
  .max(120, "UPI ID cannot exceed 120 characters")
  .refine((val) => /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}@[a-zA-Z0-9.-]{2,40}$/.test(val), {
    message: "Invalid UPI VPA format (expected handle@provider)",
  });

export const GstinSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .refine((val) => /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(val), {
    message: "Invalid 15-character GSTIN format",
  })
  .nullable()
  .optional();

export const AuditReasonSchema = z
  .string({ message: "Audit reason is required" })
  .trim()
  .min(5, "Audit reason must be at least 5 non-whitespace characters")
  .max(500, "Audit reason cannot exceed 500 characters");

export const BoundedNotesSchema = z
  .string()
  .trim()
  .max(500, "Notes cannot exceed 500 characters")
  .nullable()
  .optional();

/**
 * Extracts concise, PII-safe Zod validation diagnostics without echoing submitted values.
 */
export function formatSafePayoutZodError(zodError: z.ZodError): string {
  const segments: string[] = [];
  for (const issue of zodError.issues) {
    const fieldPath = issue.path && issue.path.length > 0 ? issue.path.join(".") : "payload";
    const safeMsg = sanitizeString(issue.message || "Invalid value");
    segments.push(`${fieldPath}: ${safeMsg}`);
    if (segments.length >= 5) break;
  }
  return segments.length > 0 ? segments.join("; ") : "Request validation failed";
}

/**
 * Wraps a Zod validation failure into a PII-safe 400 PartnerPayoutDomainError.
 */
export function createSafeZodValidationError(zodError: z.ZodError): PartnerPayoutDomainError {
  return new PartnerPayoutDomainError(
    formatSafePayoutZodError(zodError),
    400,
    PAYOUT_ERROR_CODES.VALIDATION_ERROR
  );
}
