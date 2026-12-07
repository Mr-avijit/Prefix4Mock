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
  PAYOUT_PROFILE_ALREADY_EXISTS: "PAYOUT_PROFILE_ALREADY_EXISTS",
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

export const PayoutPreferredMethodSchema = z.enum(["bank_transfer", "upi"], {
  message: "Preferred method must be 'bank_transfer' or 'upi'",
});

export const KycStatusFilterSchema = z.enum(["unverified", "pending_review", "verified", "rejected"], {
  message: "KYC status must be 'unverified', 'pending_review', 'verified', or 'rejected'",
});

export const BankVerificationStatusFilterSchema = z.enum(["unverified", "pending", "verified", "failed"], {
  message: "Bank verification status must be 'unverified', 'pending', 'verified', or 'failed'",
});

/**
 * Strictly bounded query schema for read-only Admin Partner KYC Queue (P2C.4B.2C).
 * Rejects unknown query keys, arbitrary Prisma filter expressions, and unbounded pagination.
 */
export const AdminPartnerKycQueueQuerySchema = z
  .object({
    kycStatus: KycStatusFilterSchema.optional(),
    bankVerificationStatus: BankVerificationStatusFilterSchema.optional(),
    preferredMethod: PayoutPreferredMethodSchema.optional(),
    page: z.coerce
      .number({ message: "Page must be a positive integer" })
      .int("Page must be an integer")
      .min(1, "Page must be at least 1")
      .max(250, "Page cannot exceed 250")
      .default(1),
    limit: z.coerce
      .number({ message: "Limit must be a positive integer" })
      .int("Limit must be an integer")
      .min(1, "Limit must be at least 1")
      .max(100, "Limit cannot exceed 100")
      .default(20),
  })
  .strict()
  .refine((data) => (data.page - 1) * data.limit <= 5000, {
    message: "Pagination offset exceeds safe maximum (5000)",
    path: ["page"],
  });

export const AdminPartnerKycProfileParamsSchema = z
  .object({
    profileId: PayoutUuidSchema,
  })
  .strict();

export type AdminPartnerKycQueueQueryInput = z.infer<typeof AdminPartnerKycQueueQuerySchema>;
export type AdminPartnerKycProfileParamsInput = z.infer<typeof AdminPartnerKycProfileParamsSchema>;

export const AccountHolderNameSchema = z
  .string({ message: "Account holder name is required" })
  .trim()
  .min(2, "Account holder name must be at least 2 characters")
  .max(150, "Account holder name cannot exceed 150 characters");

export const BankNameSchema = z
  .string({ message: "Bank name is required" })
  .trim()
  .min(2, "Bank name must be at least 2 characters")
  .max(120, "Bank name cannot exceed 120 characters");

export const CreatePartnerPayoutProfileSchema = z
  .object({
    preferredMethod: PayoutPreferredMethodSchema,
    accountHolderName: AccountHolderNameSchema,
    bankName: BankNameSchema.optional(),
    ifscCode: IfscCodeSchema.optional(),
    accountNumber: BankAccountNumberSchema.optional(),
    upiId: UpiVpaSchema.optional(),
    panNumber: PanNumberSchema.optional(),
    gstin: GstinSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.preferredMethod === "bank_transfer") {
      if (!data.bankName) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["bankName"], message: "Bank name is required for bank transfer" });
      }
      if (!data.ifscCode) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["ifscCode"], message: "IFSC code is required for bank transfer" });
      }
      if (!data.accountNumber) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["accountNumber"], message: "Account number is required for bank transfer" });
      }
      if (data.upiId !== undefined) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["upiId"], message: "UPI ID cannot be set when preferred method is bank_transfer" });
      }
    } else if (data.preferredMethod === "upi") {
      if (!data.upiId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["upiId"], message: "UPI ID is required for upi method" });
      }
      if (data.bankName !== undefined || data.ifscCode !== undefined || data.accountNumber !== undefined) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["preferredMethod"], message: "Bank details cannot be set when preferred method is upi" });
      }
    }
  });

export const UpdatePartnerPayoutProfileSchema = z
  .object({
    preferredMethod: PayoutPreferredMethodSchema.optional(),
    accountHolderName: AccountHolderNameSchema.optional(),
    bankName: BankNameSchema.optional(),
    ifscCode: IfscCodeSchema.optional(),
    accountNumber: BankAccountNumberSchema.optional(),
    upiId: UpiVpaSchema.optional(),
    panNumber: PanNumberSchema.optional(),
    gstin: GstinSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasAnyField = Object.values(data).some((v) => v !== undefined);
    if (!hasAnyField) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [], message: "At least one payout profile field must be provided for update" });
    }
    if (data.preferredMethod === "bank_transfer" && data.upiId !== undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["upiId"], message: "UPI ID cannot be set when preferred method is bank_transfer" });
    }
    if (data.preferredMethod === "upi" && (data.bankName !== undefined || data.ifscCode !== undefined || data.accountNumber !== undefined)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["preferredMethod"], message: "Bank details cannot be set when preferred method is upi" });
    }
    if (
      data.upiId !== undefined &&
      (data.bankName !== undefined || data.ifscCode !== undefined || data.accountNumber !== undefined)
    ) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [], message: "Cannot supply both bank transfer and UPI destination details in one update" });
    }
  });

export type CreatePartnerPayoutProfileInput = z.infer<typeof CreatePartnerPayoutProfileSchema>;
export type UpdatePartnerPayoutProfileInput = z.infer<typeof UpdatePartnerPayoutProfileSchema>;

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
