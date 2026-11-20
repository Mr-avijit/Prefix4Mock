// frontend/types/admin-subscription.ts

export type RoleType = "student" | "aspirant";
export type ScopeType = "all" | "trial" | "paid";
export type CountScopeType = "combined" | "separate_by_type";
export type VisibilityType = "student" | "aspirant" | "both" | "expert";
export type PlanVisibility = "public" | "private" | "hidden";
export type PlanStatus = "active" | "inactive" | "archived";

export interface TrialPolicyRevision {
  id: string;
  role: RoleType;
  revisionNumber: number;
  durationDays: number;
  mockQuota: number;
  quizQuota: number;
  isEnabled: boolean;
  changeSummary: string | null;
  createdAt: string;
  isCurrentActive?: boolean;
  createdBy?: { id: string; email: string } | null;
}

export interface CurrentTrialPolicyResponse {
  role: RoleType;
  isConfigured: boolean;
  updatedAt?: string;
  activeRevision: TrialPolicyRevision | null;
}

export interface PublishTrialPolicyInput {
  role: RoleType;
  duration_days: number;
  mock_quota: number;
  quiz_quota: number;
  is_enabled: boolean;
  change_summary?: string;
}

export interface DeactivateTrialPolicyInput {
  role: RoleType;
  reason?: string;
}

export interface FrequencyPolicy {
  id: string;
  role: RoleType;
  appliesTo: ScopeType;
  isEnabled: boolean;
  maxAttemptsPerHour: number | null;
  maxAttemptsPerDay: number | null;
  maxAttemptsPerWeek: number | null;
  maxAttemptsPerMonth: number | null;
  countScope: CountScopeType;
  createdAt: string;
  updatedAt: string;
  updatedBy?: { id: string; email: string } | null;
}

export interface UpsertFrequencyPolicyInput {
  role: RoleType;
  applies_to: ScopeType;
  max_attempts_per_hour?: number | null;
  max_attempts_per_day?: number | null;
  max_attempts_per_week?: number | null;
  max_attempts_per_month?: number | null;
  count_scope?: CountScopeType;
  is_enabled?: boolean;
}

export interface ExpertPlanPermissions {
  max_mocks_per_month: number;
  max_questions_per_mock: number;
  can_author_solutions: boolean;
  can_access_control_room: boolean;
  can_export_analytics: boolean;
  allowed_mock_types: string[];
}

export type PlanLibraryAccessType = "none" | "selected" | "all_premium";

export interface PlanLibraryAccess {
  access_type: PlanLibraryAccessType;
  exam_ids?: string[];
  exam_category_ids?: string[];
  subject_ids?: string[];
  topic_ids?: string[];
  resource_ids?: string[];
}

export interface LibraryEntitlementOptions {
  exams: Array<{ id: string; name: string; code: string; exam_type: string }>;
  exam_categories: Array<{ id: string; name: string; code: string }>;
  subjects: Array<{ id: string; name: string; code: string }>;
  topics: Array<{ id: string; name: string; subject_id: string }>;
  resources: Array<{
    id: string;
    title: string;
    resource_type: string;
    file_extension: string;
    audience_type: string;
    subject_id?: string | null;
  }>;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  code: string;
  description: string | null;
  price: number;
  currency: string;
  durationDays: number;
  visibilityType: VisibilityType;
  visibility: PlanVisibility;
  status: PlanStatus;
  accentColor: string;
  isPopular: boolean;
  isRecommended: boolean;
  tierRank: number;
  permissions: Record<string, any>;
  libraryAccess?: PlanLibraryAccess;
  libraryAccessSummary?: string;
  isArchived: boolean;
  activeSubscribersCount?: number;
  totalSubscribersCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSubscriptionPlanInput {
  name: string;
  code: string;
  description?: string | null;
  price: number;
  currency?: string;
  duration_days: number;
  visibility_type: VisibilityType;
  visibility?: PlanVisibility;
  accent_color?: string;
  is_popular?: boolean;
  is_recommended?: boolean;
  tier_rank?: number;
  permissions?: Record<string, any>;
  library_access?: PlanLibraryAccess;
  status?: PlanStatus;
}

export interface UpdateSubscriptionPlanInput {
  name?: string;
  description?: string | null;
  price?: number;
  currency?: string;
  duration_days?: number;
  visibility_type?: VisibilityType;
  visibility?: PlanVisibility;
  accent_color?: string;
  is_popular?: boolean;
  is_recommended?: boolean;
  tier_rank?: number;
  permissions?: Record<string, any>;
  library_access?: PlanLibraryAccess;
  status?: PlanStatus;
}

export interface AuditLog {
  id: string;
  actorUserId: string;
  actorEmail: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  beforeData: any;
  afterData: any;
  reason: string | null;
  createdAt: string;
}

export interface AuditLogsResponse {
  total: number;
  limit: number;
  offset: number;
  logs: AuditLog[];
}

// =============================================================================
// PHASE 1D.3: USER TRIAL MIGRATION & ADMIN OPS TYPES
// =============================================================================

export type MigrationStrategy = "new_policy_only" | "adjust_existing" | "explicit_reinitialize";

export type MigrationJobStatus =
  | "draft"
  | "previewed"
  | "queued"
  | "running"
  | "completed"
  | "completed_with_errors"
  | "failed"
  | "cancelled";

export interface MigrationMetrics {
  total_users: number;
  students_count: number;
  aspirants_count: number;
  active_trials_count: number;
  expired_trials_count: number;
  exhausted_trials_count: number;
  uninitialized_trials_count: number;
  migrated_users_count: number;
  jobs_count: {
    pending: number;
    running: number;
    completed: number;
    failed: number;
    cancelled: number;
  };
}

export interface UserMigrationItem {
  id: string;
  email: string;
  fullName: string;
  role: RoleType;
  isPaidSubscriber: boolean;
  trialStatus: "uninitialized" | "active" | "expired" | "exhausted";
  trial: {
    id: string;
    startedAt: string | null;
    expiresAt: string | null;
    mockQuotaTotal: number;
    mockQuotaUsed: number;
    quizQuotaTotal: number;
    quizQuotaUsed: number;
    policyRevisionId: string | null;
    policyRevision: {
      revisionNumber: number;
      role: RoleType;
    } | null;
  } | null;
}

export interface ListMigrationUsersResponse {
  total: number;
  limit: number;
  offset: number;
  users: UserMigrationItem[];
}

export interface CohortFilters {
  role?: RoleType;
  trial_status?: "all" | "uninitialized" | "active" | "expired" | "exhausted";
  policy_revision_id?: string;
  created_after?: string;
  created_before?: string;
}

export interface MigrationPreviewInput {
  target_policy_revision_id: string;
  strategy: MigrationStrategy;
  cohort_filters?: CohortFilters;
}

export interface MigrationPreviewResponse {
  target_revision: {
    id: string;
    role: RoleType;
    revision_number: number;
    mock_quota: number;
    quiz_quota: number;
    duration_days: number;
  };
  strategy: MigrationStrategy;
  total_cohort_users: number;
  eligible_for_migration: number;
  ineligible_paid_subscribers: number;
  already_on_target_revision: number;
  expired_trial_users: number;
  exhausted_trial_users: number;
  uninitialized_trial_users: number;
  action_summary: string;
}

export interface CreateMigrationJobInput {
  target_policy_revision_id: string;
  strategy: MigrationStrategy;
  cohort_filters?: CohortFilters;
  description?: string;
}

export interface MigrationJobItem {
  id: string;
  userId: string;
  status: "success" | "failed" | "skipped";
  beforeSnapshot: Record<string, any> | null;
  afterSnapshot: Record<string, any> | null;
  errorMessage: string | null;
  processedAt: string;
  user?: {
    id: string;
    email: string;
    fullName: string;
  };
}

export interface MigrationJob {
  id: string;
  sourceRole: RoleType;
  targetPolicyRevisionId: string;
  strategy: MigrationStrategy;
  status: MigrationJobStatus;
  totalTargetUsers: number;
  processedUsers: number;
  successfulUsers: number;
  failedUsers: number;
  skippedUsers: number;
  startedAt: string | null;
  completedAt: string | null;
  errorMessage: string | null;
  createdAt: string;
  targetPolicyRevision?: TrialPolicyRevision;
  items?: MigrationJobItem[];
}

export interface ListMigrationJobsResponse {
  total: number;
  limit: number;
  offset: number;
  jobs: MigrationJob[];
}

export interface UserTrialUsageLog {
  id: string;
  assessmentType: string;
  assessmentId: string | null;
  attemptType: string;
  quotaConsumed: number;
  createdAt: string;
}

export interface UserTrialDetailResponse {
  user: {
    id: string;
    email: string;
    fullName: string;
    role: RoleType;
    isPaidSubscriber: boolean;
  };
  trial: {
    id: string;
    status: "uninitialized" | "active" | "expired" | "exhausted";
    startedAt: string | null;
    expiresAt: string | null;
    mockQuotaTotal: number;
    mockQuotaUsed: number;
    quizQuotaTotal: number;
    quizQuotaUsed: number;
    mockQuotaRemaining: number;
    quizQuotaRemaining: number;
    policyRevision: {
      id: string;
      revisionNumber: number;
      role: RoleType;
      durationDays: number;
      mockQuota: number;
      quizQuota: number;
      isEnabled: boolean;
    } | null;
  } | null;
  usageLogs: UserTrialUsageLog[];
  migrationHistory: Array<{
    id: string;
    migrationId: string;
    status: string;
    beforeSnapshot: Record<string, any> | null;
    afterSnapshot: Record<string, any> | null;
    errorMessage: string | null;
    processedAt: string;
  }>;
}

export interface UserTrialOverrideInput {
  mock_quota_total?: number;
  quiz_quota_total?: number;
  expires_at?: string;
  reason: string;
}

export interface IndividualUserMigrateInput {
  target_policy_revision_id: string;
  strategy: MigrationStrategy;
  reason: string;
}

export interface WindowFrequencyStatus {
  count: number;
  limit: number | null;
  isExceeded: boolean;
}

export interface UserFrequencyStatusResponse {
  userId: string;
  role: RoleType;
  isPaidSubscriber: boolean;
  applicablePolicy: {
    id: string;
    role: RoleType;
    appliesTo: ScopeType;
    isEnabled: boolean;
    maxAttemptsPerHour: number | null;
    maxAttemptsPerDay: number | null;
    maxAttemptsPerWeek: number | null;
    maxAttemptsPerMonth: number | null;
    countScope: CountScopeType;
  } | null;
  windows: {
    pastHour: WindowFrequencyStatus;
    pastDay: WindowFrequencyStatus;
    pastWeek: WindowFrequencyStatus;
    pastMonth: WindowFrequencyStatus;
  };
  lockStatus: {
    isLocked: boolean;
    lockReason: string | null;
    lockedAt: string | null;
    resetAt: string | null;
  };
}

export interface FrequencyResetInput {
  reason: string;
}


