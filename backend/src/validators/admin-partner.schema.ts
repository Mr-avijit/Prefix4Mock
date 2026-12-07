import { z } from "zod";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PARTNER_CODE_REGEX = /^[A-Z0-9_-]{3,50}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[0-9\s()-]{7,20}$/;

/**
 * Keys a client is NEVER permitted to supply when creating/designating a partner.
 * Rejected fail-closed so client tampering cannot spoof status, roles, verification,
 * ownership, or privilege flags.
 */
export const FORBIDDEN_PARTNER_OVERRIDE_KEYS = new Set([
  "id",
  "partnerId",
  "partner_id",
  "role",
  "roles",
  "status",
  "accountStatus",
  "account_status",
  "verificationStatus",
  "verification_status",
  "isAdmin",
  "is_admin",
  "isPartner",
  "is_partner",
  "createdBy",
  "created_by",
  "payoutCapabilities",
  "payout_capabilities",
  "onboardingCompleted",
  "onboarding_completed",
]);

export function findForbiddenOverrideKeys(rawBody: unknown): string[] {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return [];
  }
  return Object.keys(rawBody).filter((key) => FORBIDDEN_PARTNER_OVERRIDE_KEYS.has(key));
}

function validatePhoneOptional(val: string | null | undefined, ctx: z.RefinementCtx) {
  if (val === undefined || val === null) return;
  const trimmed = val.trim();
  if (!trimmed) return;
  if (trimmed.length > 20 || !PHONE_REGEX.test(trimmed)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Contact phone must be a valid phone number (7-20 characters, digits/+/-/spaces).",
    });
    return;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Contact phone must contain between 7 and 15 digits.",
    });
  }
}

function validateSharePercentageValue(val: number, ctx: z.RefinementCtx) {
  if (typeof val !== "number" || !Number.isFinite(val)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Share percentage must be a valid finite number.",
    });
    return;
  }
  if (val < 0 || val > 100) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Share percentage must be between 0.00 and 100.00 percent.",
    });
    return;
  }
  const factor = Math.round(val * 100);
  if (Math.abs(val - factor / 100) > 0.00001) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Share percentage cannot have more than 2 decimal places.",
    });
  }
}

const BasePartnerConfigSchema = z.object({
  partnerCode: z
    .string({ message: "Partner code is required and must be a string." })
    .transform((v) => v.trim().toUpperCase())
    .refine((v) => v.length >= 3 && v.length <= 50, {
      message: "Partner code must be between 3 and 50 characters.",
    })
    .refine((v) => PARTNER_CODE_REGEX.test(v), {
      message: "Partner code may only contain uppercase letters, numbers, hyphens, and underscores.",
    }),
  displayName: z
    .string({ message: "Display name is required." })
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1, { message: "Display name is required." })
    .refine((v) => v.length <= 150, { message: "Display name cannot exceed 150 characters." }),
  contactEmail: z
    .string({ message: "Contact email is required." })
    .transform((v) => v.trim().toLowerCase())
    .refine((v) => v.length <= 320 && EMAIL_REGEX.test(v), {
      message: "Contact email must be a valid email address.",
    }),
  contactPhone: z
    .string()
    .nullable()
    .optional()
    .superRefine(validatePhoneOptional)
    .transform((v) => (v && v.trim() ? v.trim() : null)),
  sharePercentage: z.coerce
    .number({ message: "Share percentage must be a valid number." })
    .superRefine(validateSharePercentageValue)
    .transform((v) => Number(v.toFixed(2))),
  notes: z
    .string()
    .max(2000, "Notes cannot exceed 2000 characters.")
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : null)),
});

export const AdminCreatePartnerModeASchema = BasePartnerConfigSchema.extend({
  mode: z.literal("create_user"),
  firstName: z
    .string()
    .max(100, "First name cannot exceed 100 characters.")
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
  lastName: z
    .string()
    .max(100, "Last name cannot exceed 100 characters.")
    .nullable()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : undefined)),
}).strict();

export const AdminDesignatePartnerModeBSchema = BasePartnerConfigSchema.extend({
  mode: z.literal("link_expert").optional(),
  userId: z
    .string({ message: "User ID is required for Expert designation." })
    .trim()
    .regex(UUID_REGEX, "Invalid user ID: must be a valid UUID."),
  bankAccountDetails: z.record(z.string(), z.unknown()).optional(),
}).strict();

export type ParsedCreatePartnerModeA = z.infer<typeof AdminCreatePartnerModeASchema>;
export type ParsedDesignatePartnerModeB = z.infer<typeof AdminDesignatePartnerModeBSchema>;
