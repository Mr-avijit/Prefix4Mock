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

