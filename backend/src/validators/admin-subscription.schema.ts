// backend/src/validators/admin-subscription.schema.ts
import { z } from "zod";
import { ExpertPlanPermissionsSchema } from "../services/entitlement.service";

// =============================================================================
// MODULE B: TRIAL POLICY SCHEMAS
// =============================================================================

export const PublishTrialPolicySchema = z
  .object({
    role: z.enum(["student", "aspirant"]),
    duration_days: z
      .number()
      .int("duration_days must be an integer")
      .min(1, "Trial duration must be at least 1 day")
      .max(365, "Trial duration cannot exceed 365 days"),
    mock_quota: z
      .number()
      .int("mock_quota must be an integer")
      .min(0, "mock_quota cannot be negative"),
    quiz_quota: z
      .number()
      .int("quiz_quota must be an integer")
      .min(0, "quiz_quota cannot be negative"),
    is_enabled: z.boolean().default(true),
    change_summary: z
      .string()
      .min(3, "Change summary must be at least 3 characters")
      .max(500, "Change summary cannot exceed 500 characters")
      .optional(),
  })
  .refine(
    (data) => {
      if (data.is_enabled) {
        return data.mock_quota > 0 || data.quiz_quota > 0;
      }
      return true;
    },
    {
      message: "An enabled trial policy must configure at least one qualifying attempt (mock_quota > 0 or quiz_quota > 0)",
      path: ["mock_quota"],
    }
  );

export type PublishTrialPolicyInput = z.infer<typeof PublishTrialPolicySchema>;

export const DeactivateTrialPolicySchema = z.object({
  role: z.enum(["student", "aspirant"]),
  reason: z.string().min(3).max(500).optional(),
});

export type DeactivateTrialPolicyInput = z.infer<typeof DeactivateTrialPolicySchema>;

// =============================================================================
// MODULE G: MINOR SUBSCRIPTION & GUARDIAN POLICY SCHEMAS (Phase 7)
// =============================================================================

export const UpdateMinorSubscriptionPolicySchema = z.object({
  is_enforced: z.boolean().optional(),
  require_consent_for_checkout: z.boolean().optional(),
  require_consent_for_trial: z.boolean().optional(),
  require_consent_for_assessment: z.boolean().optional(),
  allow_age_unknown_checkout: z.boolean().optional(),
  allow_age_unknown_trial: z.boolean().optional(),
  allow_age_unknown_assessment: z.boolean().optional(),
  description: z.string().max(1000).optional(),
});

export type UpdateMinorSubscriptionPolicyInput = z.infer<typeof UpdateMinorSubscriptionPolicySchema>;

// =============================================================================
// MODULE C: ASSESSMENT FREQUENCY LIMIT SCHEMAS
// =============================================================================

export const UpsertFrequencyPolicySchema = z
  .object({
    role: z.enum(["student", "aspirant"]),
    applies_to: z.enum(["all", "trial", "paid"]),
    max_attempts_per_hour: z
      .number()
      .int("Hourly limit must be an integer")
      .min(1, "Hourly limit must be at least 1")
      .nullable()
      .optional(),
    max_attempts_per_day: z
      .number()
      .int("Daily limit must be an integer")
      .min(1, "Daily limit must be at least 1")
      .nullable()
      .optional(),
    max_attempts_per_week: z
      .number()
      .int("Weekly limit must be an integer")
      .min(1, "Weekly limit must be at least 1")
      .nullable()
      .optional(),
    max_attempts_per_month: z
      .number()
      .int("Monthly limit must be an integer")
      .min(1, "Monthly limit must be at least 1")
      .nullable()
      .optional(),
    count_scope: z.enum(["combined", "separate_by_type"]).default("combined"),
    is_enabled: z.boolean().default(false),
  })
  .refine(
    (data) => {
      if (data.is_enabled) {
        return (
          (data.max_attempts_per_hour !== null && data.max_attempts_per_hour !== undefined && data.max_attempts_per_hour > 0) ||
          (data.max_attempts_per_day !== null && data.max_attempts_per_day !== undefined && data.max_attempts_per_day > 0) ||
          (data.max_attempts_per_week !== null && data.max_attempts_per_week !== undefined && data.max_attempts_per_week > 0) ||
          (data.max_attempts_per_month !== null && data.max_attempts_per_month !== undefined && data.max_attempts_per_month > 0)
        );
      }
      return true;
    },
    {
      message: "At least one valid positive rolling window limit is required before enabling a frequency policy",
      path: ["is_enabled"],
    }
  );

export type UpsertFrequencyPolicyInput = z.infer<typeof UpsertFrequencyPolicySchema>;

export const ToggleFrequencyPolicyStatusSchema = z.object({
  role: z.enum(["student", "aspirant"]),
  applies_to: z.enum(["all", "trial", "paid"]),
  is_enabled: z.boolean(),
});

export type ToggleFrequencyPolicyStatusInput = z.infer<typeof ToggleFrequencyPolicyStatusSchema>;

// =============================================================================
// MODULE D & E: SUBSCRIPTION PLAN & EXPERT PERMISSION SCHEMAS
// =============================================================================

export const PlanLibraryAccessSchema = z.object({
  access_type: z.enum(["none", "selected", "all_premium"]).default("all_premium"),
  exam_ids: z.array(z.string()).optional().default([]),
  exam_category_ids: z.array(z.string()).optional().default([]),
  subject_ids: z.array(z.string()).optional().default([]),
  topic_ids: z.array(z.string()).optional().default([]),
  resource_ids: z.array(z.string()).optional().default([]),
});

export type PlanLibraryAccess = z.infer<typeof PlanLibraryAccessSchema>;

export function parsePlanLibraryAccess(rawPermissions: unknown): PlanLibraryAccess | null {
  if (!rawPermissions || typeof rawPermissions !== "object") return null;
  const perms = rawPermissions as Record<string, any>;
  const rawAccess = perms.library_access;
  if (!rawAccess) return null;
  const parsed = PlanLibraryAccessSchema.safeParse(rawAccess);
  return parsed.success ? parsed.data : null;
}

export const CreateSubscriptionPlanSchema = z
  .object({
    name: z.string().min(2, "Plan name must be at least 2 characters").max(100),
    code: z
      .string()
      .min(2, "Plan code must be at least 2 characters")
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/, "Code must contain only alphanumeric characters, underscores, or hyphens"),
    description: z.string().max(1000).optional().nullable(),
    price: z.number().min(0, "Price cannot be negative"),
    currency: z.string().default("INR"),
    duration_days: z.number().int().min(1, "Plan duration must be at least 1 day"),
    visibility_type: z.enum(["student", "aspirant", "both", "expert"]),
    visibility: z.enum(["public", "private", "hidden"]).default("public"),
    accent_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "accent_color must be valid 6-char hex").default("#8b5cf6"),
    is_popular: z.boolean().default(false),
    is_recommended: z.boolean().default(false),
    tier_rank: z.number().int().min(0).default(0),
    permissions: z.record(z.string(), z.any()).default({}),
    library_access: PlanLibraryAccessSchema.optional(),
    status: z.enum(["active", "inactive", "archived"]).default("active"),
  })
  .refine(
    (data) => {
      // If plan is targeted at experts, strictly validate permissions against ExpertPlanPermissionsSchema
      if (data.visibility_type === "expert") {
        const parsed = ExpertPlanPermissionsSchema.safeParse(data.permissions);
        return parsed.success;
      }
      return true;
    },
    {
      message: "Expert plans must configure valid permissions conforming to ExpertPlanPermissionsSchema (max_mocks_per_month, max_questions_per_mock, allowed_mock_types)",
      path: ["permissions"],
    }
  );

export type CreateSubscriptionPlanInput = z.infer<typeof CreateSubscriptionPlanSchema>;

export const UpdateSubscriptionPlanSchema = z
  .object({
    name: z.string().min(2).max(100).optional(),
    description: z.string().max(1000).optional().nullable(),
    price: z.number().min(0).optional(),
    currency: z.string().optional(),
    duration_days: z.number().int().min(1).optional(),
    visibility_type: z.enum(["student", "aspirant", "both", "expert"]).optional(),
    visibility: z.enum(["public", "private", "hidden"]).optional(),
    accent_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    is_popular: z.boolean().optional(),
    is_recommended: z.boolean().optional(),
    tier_rank: z.number().int().min(0).optional(),
    permissions: z.record(z.string(), z.any()).optional(),
    library_access: PlanLibraryAccessSchema.optional(),
    status: z.enum(["active", "inactive", "archived"]).optional(),
  })
  .refine(
    (data) => {
      if (data.visibility_type === "expert" && data.permissions !== undefined) {
        const parsed = ExpertPlanPermissionsSchema.safeParse(data.permissions);
        return parsed.success;
      }
      return true;
    },
    {
      message: "Expert plans must configure valid permissions conforming to ExpertPlanPermissionsSchema",
      path: ["permissions"],
    }
  );

export type UpdateSubscriptionPlanInput = z.infer<typeof UpdateSubscriptionPlanSchema>;

export const TogglePlanStatusSchema = z.object({
  status: z.enum(["active", "inactive", "archived"]),
});

export type TogglePlanStatusInput = z.infer<typeof TogglePlanStatusSchema>;

// =============================================================================
// MODULE F: USER TRIAL MIGRATION & ADMIN OPERATIONS SCHEMAS (PHASE 1D.3)
// =============================================================================

export const MigrationStrategySchema = z.enum([
  "new_policy_assignment",
  "existing_trial_adjustment",
  "explicit_reinitialization",
  "new_policy_only",
  "adjust_existing",
  "explicit_reinitialize",
]);

export type MigrationStrategy = z.infer<typeof MigrationStrategySchema>;

export const CohortFiltersSchema = z.object({
  role: z.enum(["student", "aspirant", "all"]).optional(),
  status: z.enum(["all", "active", "expired", "exhausted", "not_started", "uninitialized"]).optional(),
  trial_status: z.enum(["all", "active", "expired", "exhausted", "not_started", "uninitialized"]).optional(),
  from_policy_revision_id: z.string().uuid().optional(),
  policy_revision_id: z.string().uuid().optional(),
  registered_after: z.string().optional(),
  registered_before: z.string().optional(),
  created_after: z.string().optional(),
  created_before: z.string().optional(),
});

export type CohortFilters = z.infer<typeof CohortFiltersSchema>;

export const MigrationPreviewSchema = z.object({
  target_role: z.enum(["student", "aspirant"]).optional(),
  to_policy_revision_id: z.string().uuid("to_policy_revision_id must be a valid UUID").optional(),
  target_policy_revision_id: z.string().uuid("target_policy_revision_id must be a valid UUID").optional(),
  strategy: MigrationStrategySchema,
  cohort_filters: CohortFiltersSchema.optional(),
  user_ids: z.array(z.string().uuid()).optional(),
}).refine(
  (data) => !!(data.to_policy_revision_id || data.target_policy_revision_id),
  { message: "Either to_policy_revision_id or target_policy_revision_id must be provided", path: ["to_policy_revision_id"] }
);

export type MigrationPreviewInput = z.infer<typeof MigrationPreviewSchema>;

export const CreateMigrationJobSchema = z.object({
  target_role: z.enum(["student", "aspirant"]).optional(),
  to_policy_revision_id: z.string().uuid("to_policy_revision_id must be a valid UUID").optional(),
  target_policy_revision_id: z.string().uuid("target_policy_revision_id must be a valid UUID").optional(),
  strategy: MigrationStrategySchema,
  cohort_filters: CohortFiltersSchema.optional(),
  user_ids: z.array(z.string().uuid()).optional(),
  admin_reason: z.string().min(5, "Administrative reason must be at least 5 characters").max(500).optional(),
  reason: z.string().min(5, "Administrative reason must be at least 5 characters").max(500).optional(),
  description: z.string().max(500).optional(),
}).refine(
  (data) => !!(data.to_policy_revision_id || data.target_policy_revision_id),
  { message: "Either to_policy_revision_id or target_policy_revision_id must be provided", path: ["to_policy_revision_id"] }
);

export type CreateMigrationJobInput = z.infer<typeof CreateMigrationJobSchema>;

export const UserTrialOverrideSchema = z.object({
  mock_quota_total: z.number().int().min(0).optional(),
  mock_quota_used: z.number().int().min(0).optional(),
  quiz_quota_total: z.number().int().min(0).optional(),
  quiz_quota_used: z.number().int().min(0).optional(),
  expires_at: z.string().nullable().optional(),
  extend_days: z.number().int().min(1).max(365).optional(),
  status: z.enum(["active", "expired", "locked", "completed", "exhausted"]).optional(),
  admin_reason: z.string().min(5, "Administrative reason must be at least 5 characters").max(500).optional(),
  reason: z.string().min(5, "Administrative reason must be at least 5 characters").max(500).optional(),
}).refine(
  (data) => !!(data.admin_reason || data.reason),
  { message: "An administrative reason (min 5 chars) is strictly required", path: ["admin_reason"] }
);

export type UserTrialOverrideInput = z.infer<typeof UserTrialOverrideSchema>;

export const IndividualUserMigrateSchema = z.object({
  to_policy_revision_id: z.string().uuid("to_policy_revision_id must be a valid UUID").optional(),
  target_policy_revision_id: z.string().uuid("target_policy_revision_id must be a valid UUID").optional(),
  strategy: MigrationStrategySchema,
  admin_reason: z.string().min(5, "Administrative reason must be at least 5 characters").max(500).optional(),
  reason: z.string().min(5, "Administrative reason must be at least 5 characters").max(500).optional(),
}).refine(
  (data) => !!(data.to_policy_revision_id || data.target_policy_revision_id),
  { message: "Either to_policy_revision_id or target_policy_revision_id must be provided", path: ["to_policy_revision_id"] }
);

export type IndividualUserMigrateInput = z.infer<typeof IndividualUserMigrateSchema>;

export const FrequencyResetSchema = z.object({
  role: z.enum(["student", "aspirant"]).optional(),
  admin_reason: z.string().min(5, "Administrative reason must be at least 5 characters").max(500).optional(),
  reason: z.string().min(5, "Administrative reason must be at least 5 characters").max(500).optional(),
}).refine(
  (data) => !!(data.admin_reason || data.reason),
  { message: "An administrative reason (min 5 chars) is strictly required", path: ["admin_reason"] }
);

export type FrequencyResetInput = z.infer<typeof FrequencyResetSchema>;

