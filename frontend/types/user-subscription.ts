// frontend/types/user-subscription.ts

export type UserCategory = "student" | "aspirant" | "expert";

export type LifecycleStatus =
  | "trial_not_started"
  | "trial_active"
  | "trial_expired"
  | "trial_exhausted"
  | "paid_active"
  | "paid_grace_period"
  | "paid_renewal_pending"
  | "paid_expired"
  | "expert_subscription_required"
  | "no_active_subscription";

export interface EntitlementInfo {
  accessType: "PAID_SUBSCRIPTION" | "ACTIVE_TRIAL" | "NONE";
  isAuthorized: boolean;
  canAttemptMock: boolean;
  canAttemptQuiz: boolean;
  rejectionReasonCode: string | null;
  rejectionMessage: string | null;
  enabledFeatures: string[];
  restrictedFeatures: string[];
}

export interface UserTrialInfo {
  status: string;
  statusLabel: string;
  startedAt: string | null;
  expiresAt: string | null;
  remainingDays: number;
  mockQuotaTotal: number;
  mockQuotaUsed: number;
  mockQuotaRemaining: number;
  quizQuotaTotal: number;
  quizQuotaUsed: number;
  quizQuotaRemaining: number;
  isQuotaLocked: boolean;
  isTimeExpired: boolean;
  lockedReason: string | null;
  revisionNumber: number;
}

export interface ExpertSubscriptionInfo {
  hasPaidSubscription: boolean;
  monthlyMocksAllowed: number; // -1 for unlimited
  monthlyMocksUsed: number;
  monthlyMocksRemaining: number;
  maxQuestionsPerMock: number;
  allowedMockTypes: string[];
  canAuthorSolutions: boolean;
  canAccessControlRoom: boolean;
  canExportAnalytics: boolean;
}

export interface SubscriptionPlanDurationItem {
  id: string;
  plan_id: string;
  duration_type: string;
  original_price: number;
  discount_price: number;
  offer_label: string | null;
  is_best_value: boolean;
  is_popular: boolean;
}

export interface CatalogPlanItem {
  id: string;
  name: string;
  code: string;
  description: string | null;
  price: number;
  currency: string;
  durationDays: number;
  visibilityType: "student" | "aspirant" | "expert" | "both";
  visibility: string;
  accentColor: string;
  isPopular: boolean;
  isRecommended: boolean;
  tierRank: number;
  permissions: Record<string, any>;
  expertPermissions?: any;
  durations: SubscriptionPlanDurationItem[];
}

export interface PlanComparisonRow {
  feature: string;
  student: string;
  aspirant: string;
  expert: string;
}

export interface PlanCatalogResponse {
  plans: CatalogPlanItem[];
  comparisonMatrix: PlanComparisonRow[];
}

export interface UsageHistoryItem {
  id: string;
  createdAt: string;
  assessmentType: string;
  actionType: string;
  quotaConsumed: number;
  remainingMockQuota: number;
  remainingQuizQuota: number;
  entitlementSource: string;
  status: string;
  reason: string;
}

export interface UsageHistoryResponse {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  items: UsageHistoryItem[];
}

export interface UserSubscriptionDetailsResponse {
  userRole: UserCategory;
  lifecycleStatus: LifecycleStatus;
  statusLabel: string;
  isTrialActive: boolean;
  isPaidActive: boolean;
  entitlement: EntitlementInfo;
  trial: UserTrialInfo | null;
  expert: ExpertSubscriptionInfo | null;
  grace?: {
    isActive: boolean;
    gracePeriodEnd: string | null;
    remainingHours: number;
    warningMessage: string | null;
  } | null;
  plans: any[];
  currentSubscription: any;
  userSub: any;
  history: any[];
  invoices: any[];
  payments: any[];
  minorEligibility?: any;
}

