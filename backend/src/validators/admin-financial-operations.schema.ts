// backend/src/validators/admin-financial-operations.schema.ts
import { z } from "zod";
import { PayoutUuidSchema } from "./partner-payout.schema";
import { BILLING_RECON_DISCREPANCY_CODES } from "../services/billing-invoice-integrity.service";
import { SUBSCRIPTION_RECOVERY_CODES } from "../services/subscription-payment-recovery.service";

export const RECONCILIATION_DISCREPANCY_CODES = [
  "EARNING_WITHOUT_VALID_ATTRIBUTION",
  "DUPLICATE_PAYMENT_EARNING",
  "MISSING_EARNING_EVENTS",
  "EVENT_EARNING_AMOUNT_MISMATCH",
  "INVALID_EARNING_STATUS_TRANSITION",
  "RESERVED_EARNING_WITHOUT_ACTIVE_PAYOUT",
  "COMPLETED_PAYOUT_INCONSISTENT_RESERVATION",
  "ORPHAN_OR_INVALID_REVERSAL",
  "DUPLICATE_CLAWBACK_ALLOCATION",
  "UNRESOLVED_CLAWBACK_LIABILITY",
  "PARTNER_OWNERSHIP_MISMATCH",
  "INVALID_PAISE_AMOUNT_OR_EQUATION",
  "PAYOUT_SNAPSHOT_MISMATCH",
  "INCONSISTENT_PAYOUT_AMOUNT",
  "RESERVED_EARNINGS_MISMATCH",
  "DUPLICATE_ACTIVE_PAYOUT",
  "MISSING_RESERVATION_EVENT",
  "MISSING_SETTLEMENT_EVENT",
  "DUPLICATE_PROVIDER_REFERENCE",
  "UNRESOLVED_PAYOUT_TIMEOUT",
  "CLAWBACK_ALLOCATION_MISMATCH",
] as const;

const UTC_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidUtcDateString(value: string): boolean {
  if (!UTC_DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

export const AdminFinancialReconQuerySchema = z
  .object({
    partnerId: PayoutUuidSchema.optional(),
    code: z.enum(["all", ...RECONCILIATION_DISCREPANCY_CODES]).optional().default("all"),
    severity: z.enum(["all", "critical", "warning", "info"]).optional().default("all"),
    from: z
      .string()
      .trim()
      .refine(isValidUtcDateString, "from must be a valid UTC YYYY-MM-DD date")
      .optional(),
    to: z
      .string()
      .trim()
      .refine(isValidUtcDateString, "to must be a valid UTC YYYY-MM-DD date")
      .optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if ((val.from && !val.to) || (!val.from && val.to)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Both 'from' and 'to' UTC dates must be supplied together.",
      });
      return;
    }
    if (val.from && val.to) {
      const start = new Date(`${val.from}T00:00:00.000Z`).getTime();
      const end = new Date(`${val.to}T00:00:00.000Z`).getTime();
      if (start > end) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "'from' date cannot be after 'to' date.",
        });
      }
      const diffDays = Math.floor((end - start) / 86400000);
      if (diffDays > 366) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Custom date range cannot exceed 366 days.",
        });
      }
    }
  });

export const AdminFinancialAuditHistoryQuerySchema = z
  .object({
    category: z.enum(["all", "kyc", "reconciliation", "policy", "payout"]).optional().default("all"),
    partnerId: PayoutUuidSchema.optional(),
    page: z.coerce
      .number({ message: "page must be an integer" })
      .int("page must be an integer")
      .min(1, "page must be >= 1")
      .max(250, "page cannot exceed 250")
      .default(1),
    limit: z.coerce
      .number({ message: "limit must be an integer" })
      .int("limit must be an integer")
      .min(1, "limit must be >= 1")
      .max(50, "limit cannot exceed 50")
      .default(20),
  })
  .strict();

export const AdminFinancialPoliciesQuerySchema = z
  .object({
    category: z.string().trim().max(64).optional(),
    status: z.string().trim().max(32).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();

export const AdminFinancialPayoutsQuerySchema = z
  .object({
    status: z
      .enum(["all", "requested", "pending", "processing", "completed", "rejected", "failed", "reversed"])
      .optional()
      .default("all"),
    partnerId: PayoutUuidSchema.optional(),
    page: z.coerce.number().int().min(1).max(250).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const AdminFinancialBillingIntegrityQuerySchema = z
  .object({
    status: z
      .enum(["all", "pending", "paid", "partially_refunded", "refunded", "void", "cancelled"])
      .optional()
      .default("all"),
    integrityStatus: z
      .enum(["all", "PASSED", "FAILED", "BLOCKED", "NOT_VERIFIED"])
      .optional()
      .default("all"),
    findingCode: z
      .enum(["all", ...BILLING_RECON_DISCREPANCY_CODES])
      .optional()
      .default("all"),
    severity: z.enum(["all", "critical", "warning", "info"]).optional().default("all"),
    search: z.string().trim().max(100).optional().default(""),
    page: z.coerce.number().int().min(1).max(250).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const AdminFinancialSubscriptionOpsQuerySchema = z
  .object({
    status: z
      .enum(["all", "created", "pending", "authorized", "paid", "failed", "refunded", "partially_refunded", "cancelled"])
      .optional()
      .default("all"),
    severity: z.enum(["all", "critical", "warning", "info"]).optional().default("all"),
    code: z
      .enum(["all", ...SUBSCRIPTION_RECOVERY_CODES])
      .optional()
      .default("all"),
    from: z
      .string()
      .trim()
      .refine(isValidUtcDateString, "from must be a valid UTC YYYY-MM-DD date")
      .optional(),
    to: z
      .string()
      .trim()
      .refine(isValidUtcDateString, "to must be a valid UTC YYYY-MM-DD date")
      .optional(),
    search: z.string().trim().max(100).optional().default(""),
    page: z.coerce.number().int().min(1).max(250).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict()
  .superRefine((val, ctx) => {
    if ((val.from && !val.to) || (!val.from && val.to)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Both 'from' and 'to' UTC dates must be supplied together.",
      });
      return;
    }
    if (val.from && val.to) {
      const start = new Date(`${val.from}T00:00:00.000Z`).getTime();
      const end = new Date(`${val.to}T00:00:00.000Z`).getTime();
      if (start > end) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "'from' date cannot be after 'to' date.",
        });
      }
      const diffDays = Math.floor((end - start) / 86400000);
      if (diffDays > 366) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Custom date range cannot exceed 366 days.",
        });
      }
    }
  });

export type AdminFinancialReconQueryInput = z.infer<typeof AdminFinancialReconQuerySchema>;
export type AdminFinancialAuditHistoryQueryInput = z.infer<typeof AdminFinancialAuditHistoryQuerySchema>;
export type AdminFinancialPoliciesQueryInput = z.infer<typeof AdminFinancialPoliciesQuerySchema>;
export type AdminFinancialPayoutsQueryInput = z.infer<typeof AdminFinancialPayoutsQuerySchema>;
export type AdminFinancialBillingIntegrityQueryInput = z.infer<
  typeof AdminFinancialBillingIntegrityQuerySchema
>;
export type AdminFinancialSubscriptionOpsQueryInput = z.infer<
  typeof AdminFinancialSubscriptionOpsQuerySchema
>;
