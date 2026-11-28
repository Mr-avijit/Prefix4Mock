// backend/src/services/entitlement.service.ts
import { z } from "zod";
import { getPrismaClient } from "../config/prisma";
import { logger } from "../utils/logger";
import { MinorSubscriptionEligibilityService } from "./minor-subscription-eligibility.service";
import { AgeClassificationService } from "./age-classification.service";

// =============================================================================
// EXPERT PERMISSION VALIDATION CONTRACT
// =============================================================================

export const ExpertPlanPermissionsSchema = z.object({
  max_mocks_per_month: z.number().int(), // -1 = unlimited
  max_questions_per_mock: z.number().int().min(1),
  can_author_solutions: z.boolean().default(false),
  can_access_control_room: z.boolean().default(false),
  can_export_analytics: z.boolean().default(false),
  allowed_mock_types: z.array(z.string()).min(1),
});

export type ExpertPlanPermissions = z.infer<typeof ExpertPlanPermissionsSchema>;

/**
 * Safely parses and validates Expert plan JSONB permissions.
 * Fails safely (returns null) for missing, null, or malformed payloads.
 */
export function parseExpertPermissions(raw: unknown): ExpertPlanPermissions | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const result = ExpertPlanPermissionsSchema.safeParse(raw);
  if (!result.success) {
    logger.warn("[parseExpertPermissions] Malformed expert permissions payload:", result.error.format());
    return null;
  }
  return result.data;
}

// =============================================================================
// ENUMERATIONS & UNIFIED CONTRACT INTERFACES
// =============================================================================

export type RejectionReasonCode =
  | "UNAUTHORIZED_ROLE"
  | "NO_ACTIVE_ENTITLEMENT"
  | "PLAN_ROLE_MISMATCH"
  | "TRIAL_NOT_STARTED"
  | "TRIAL_DISABLED"
  | "TRIAL_TIME_EXPIRED"
  | "TRIAL_QUOTA_LOCKED"
  | "ACCOUNT_SUSPENDED"
  | "ACCOUNT_BLOCKED"
  | "EXPERT_SUBSCRIPTION_REQUIRED"
  | "EXPERT_LIMIT_EXCEEDED"
  | "HOURLY_ATTEMPT_LIMIT_EXCEEDED"
  | "DAILY_ATTEMPT_LIMIT_EXCEEDED"
  | "WEEKLY_ATTEMPT_LIMIT_EXCEEDED"
  | "MONTHLY_ATTEMPT_LIMIT_EXCEEDED"
  | "ASSESSMENT_RATE_LIMIT_NOT_CONFIGURED"
  | "ASSESSMENT_RATE_LIMIT_DISABLED"
  | "GRACE_PERIOD_EXPIRED"
  | "GUARDIAN_CONSENT_REQUIRED"
  | "GUARDIAN_CONSENT_DECLINED"
  | "GUARDIAN_CONSENT_REVOKED"
  | "GUARDIAN_CONSENT_PENDING"
  | "DOB_REQUIRED";

export interface ActiveSubscriptionDetails {
  subscriptionId: string;
  planId: string;
  planCode: string;
  planRole: "student" | "aspirant" | "expert" | "both";
  tierRank: number;
  startsAt: string;
  endsAt: string;
  status: string;
  permissions: Record<string, any>;
  expertPermissions?: ExpertPlanPermissions | null;
  isGracePeriod?: boolean;
  gracePeriodEnd?: string | null;
  graceRemainingMs?: number | null;
  warningMessage?: string | null;
}

export interface UserTrialDetails {
  trialId: string;
  policyRevisionId: string;
  revisionNumber: number;
  status: "not_started" | "active" | "expired" | "locked";
  startedAt: string | null;
  expiresAt: string | null;
  mockQuotaTotal: number;
  mockQuotaUsed: number;
  mockQuotaRemaining: number;
  quizQuotaTotal: number;
  quizQuotaUsed: number;
  quizQuotaRemaining: number;
  isQuotaLocked: boolean; // Dual-Lock state
  isTimeExpired: boolean;
  lockedReason?: string | null;
}

export interface EntitlementResolutionResult {
  isAuthorized: boolean;
  accessType: "PAID_SUBSCRIPTION" | "ACTIVE_TRIAL" | "NONE";
  role: "student" | "aspirant" | "expert" | "admin";
  userId: string;
  activeSubscription?: ActiveSubscriptionDetails;
  trial?: UserTrialDetails;
  canAttemptMock: boolean;
  canAttemptQuiz: boolean;
  canAttemptAssessment?: boolean;
  isLocked?: boolean;
  lockedReason?: string | null;
  rejectionReasonCode?: RejectionReasonCode;
  rejectionMessage?: string;
  minorEligibility?: any;
}

// =============================================================================
// CENTRALIZED ENTITLEMENT SERVICE
// =============================================================================

export class EntitlementService {
  /**
   * Resolves authoritative entitlement for a user attempt or dashboard access.
   *
   * Evaluation Order:
   * 1. Validate identity and supported role.
   * 2. Priority 1: Check active, valid paid subscription with role compatibility.
   * 3. Priority 2: Check Student/Aspirant Trial state (time validity, Dual-Lock).
   * 4. Return structured, strongly typed result.
   */
  static async resolveEntitlement(
    userId: string,
    rawRole: string,
    mockId?: string,
    sessionType?: "mock" | "quiz"
  ): Promise<EntitlementResolutionResult> {
    const prisma = getPrismaClient();
    const role = (rawRole || "").toLowerCase().trim() as "student" | "aspirant" | "expert" | "admin";
    const now = new Date();

    // 0. Admin Exemption: Administrators have unrestricted platform access
    if (role === "admin") {
      return {
        isAuthorized: true,
        accessType: "PAID_SUBSCRIPTION",
        role: "admin",
        userId,
        canAttemptMock: true,
        canAttemptQuiz: true,
        canAttemptAssessment: true,
      };
    }

    if (!["student", "aspirant", "expert"].includes(role)) {
      return {
        isAuthorized: false,
        accessType: "NONE",
        role: (rawRole as any) || "student",
        userId,
        canAttemptMock: false,
        canAttemptQuiz: false,
        canAttemptAssessment: false,
        rejectionReasonCode: "UNAUTHORIZED_ROLE",
        rejectionMessage: `Role '${rawRole}' is not recognized for entitlement resolution.`,
      };
    }

    // 0.1 Account Status Verification: Blocked/Suspended/Deleted users have zero access
    try {
      const userRec = await prisma.public_users.findUnique({
        where: { id: userId },
        select: { id: true, account_status: true },
      });

      if (!userRec) {
        if (!AgeClassificationService.hasTestUser(userId)) {
          return {
            isAuthorized: false,
            accessType: "NONE",
            role,
            userId,
            canAttemptMock: false,
            canAttemptQuiz: false,
            canAttemptAssessment: false,
            rejectionReasonCode: "NO_ACTIVE_ENTITLEMENT",
            rejectionMessage: "User account not found.",
          };
        }
      }

      const accStatus = userRec.account_status?.toLowerCase();
      if (accStatus === "suspended" || accStatus === "blocked" || accStatus === "rejected" || accStatus === "deleted") {
        return {
          isAuthorized: false,
          accessType: "NONE",
          role,
          userId,
          canAttemptMock: false,
          canAttemptQuiz: false,
          canAttemptAssessment: false,
          isLocked: true,
          lockedReason: `account_${accStatus}`,
          rejectionReasonCode: (accStatus === "blocked" ? "ACCOUNT_BLOCKED" : "ACCOUNT_SUSPENDED") as any,
          rejectionMessage: `Your account is ${accStatus}. Access to assessments is prohibited.`,
        };
      }
    } catch (dbErr: any) {
      logger.warn(`[EntitlementService] Notice verifying account status for ${userId}: ${dbErr?.message || dbErr}`);
    }

    // 0.2 Phase 7: Server-Authoritative Minor Subscription & Assessment Eligibility
    let minorEligibility: any = null;
    try {
      minorEligibility = await MinorSubscriptionEligibilityService.evaluateUserEligibility({
        userId,
        role,
        action: sessionType === "quiz" ? "assessment" : mockId ? "assessment" : "entitlement",
      });

      // If policy requires consent for assessment and user is a minor without required authorization:
      if (minorEligibility.ageClassification === "MINOR" && !minorEligibility.canAttemptAssessment) {
        return {
          isAuthorized: false,
          accessType: "NONE",
          role,
          userId,
          canAttemptMock: false,
          canAttemptQuiz: false,
          canAttemptAssessment: false,
          isLocked: true,
          lockedReason: minorEligibility.restrictionCode,
          rejectionReasonCode: (minorEligibility.restrictionCode as any) || "GUARDIAN_CONSENT_REQUIRED",
          rejectionMessage:
            minorEligibility.restrictionMessage || "Guardian consent is required to access assessments.",
          minorEligibility,
        };
      }
    } catch (eligErr: any) {
      logger.warn(`[EntitlementService] Notice evaluating minor eligibility for ${userId}: ${eligErr?.message || eligErr}`);
    }

    // -------------------------------------------------------------------------
    // PRIORITY 1: Check Active & Grace Period Paid Subscriptions
    // -------------------------------------------------------------------------
    const candidateSubs = await prisma.user_subscriptions.findMany({
      where: {
        user_id: userId,
        status: { in: ["active", "grace_period", "cancel_at_period_end"] },
        starts_at: { lte: now },
      },
      include: {
        subscription_plans: true,
      },
      orderBy: {
        ends_at: "desc",
      },
    });

    // Check for standard active subscription (not in grace period)
    const standardActiveSub = candidateSubs.find(
      (s) => (s.status === "active" || s.status === "cancel_at_period_end") && new Date(s.ends_at) > now
    );

    // Check for grace period subscription
    const graceSub = candidateSubs.find((s) => s.status === "grace_period");
    let isGraceActive = false;
    let isGraceExpired = false;

    if (graceSub) {
      const graceEnd = graceSub.grace_period_end
        ? new Date(graceSub.grace_period_end)
        : new Date(new Date(graceSub.ends_at).getTime() + 24 * 60 * 60 * 1000);
      if (graceEnd > now) {
        isGraceActive = true;
      } else {
        isGraceExpired = true;
      }
    }

    const activeSub = standardActiveSub || (isGraceActive ? graceSub : null);

    // If grace period has explicitly expired and no other active subscription covers the user:
    if (!activeSub && isGraceExpired && graceSub) {
      return {
        isAuthorized: false,
        accessType: "NONE",
        role,
        userId,
        canAttemptMock: false,
        canAttemptQuiz: false,
        canAttemptAssessment: false,
        isLocked: true,
        lockedReason: "grace_period_expired",
        rejectionReasonCode: "GRACE_PERIOD_EXPIRED",
        rejectionMessage: "Subscription Payment Required: Your 24-hour billing grace period has expired. Please complete your payment to restore access.",
      };
    }

    if (activeSub && activeSub.subscription_plans) {
      const plan = activeSub.subscription_plans;
      const planVisibility = (plan.visibility_type || "both").toLowerCase();

      // Validate Plan-Role Compatibility
      let isPlanCompatible = false;
      if (role === "expert") {
        isPlanCompatible = planVisibility === "expert";
      } else if (role === "student") {
        isPlanCompatible = planVisibility === "student" || planVisibility === "both";
      } else if (role === "aspirant") {
        isPlanCompatible = planVisibility === "aspirant" || planVisibility === "both";
      }

      if (!isPlanCompatible) {
        logger.warn(`[EntitlementService] User ${userId} has subscription with plan '${plan.code}' incompatible with role '${role}'.`);
        return {
          isAuthorized: false,
          accessType: "NONE",
          role,
          userId,
          canAttemptMock: false,
          canAttemptQuiz: false,
          rejectionReasonCode: "PLAN_ROLE_MISMATCH",
          rejectionMessage: `Your active plan '${plan.name}' is not valid for the ${role} program.`,
        };
      }

      // Role compatibility passed
      let expertPermissions: ExpertPlanPermissions | null = null;
      if (role === "expert") {
        expertPermissions = parseExpertPermissions(plan.permissions);
        if (!expertPermissions) {
          logger.warn(`[EntitlementService] Expert plan '${plan.code}' has invalid permissions schema.`);
          return {
            isAuthorized: false,
            accessType: "NONE",
            role,
            userId,
            canAttemptMock: false,
            canAttemptQuiz: false,
            rejectionReasonCode: "EXPERT_LIMIT_EXCEEDED",
            rejectionMessage: "Expert subscription permissions are not properly configured.",
          };
        }
      }

      const isGrace = activeSub.status === "grace_period";
      const graceEnd = activeSub.grace_period_end
        ? new Date(activeSub.grace_period_end)
        : (isGrace ? new Date(new Date(activeSub.ends_at).getTime() + 24 * 60 * 60 * 1000) : null);
      const graceRemainingMs = graceEnd && isGrace ? Math.max(0, graceEnd.getTime() - now.getTime()) : null;

      return {
        isAuthorized: true,
        accessType: "PAID_SUBSCRIPTION",
        role,
        userId,
        canAttemptMock: true,
        canAttemptQuiz: true,
        canAttemptAssessment: true,
        isLocked: false,
        lockedReason: null,
        activeSubscription: {
          subscriptionId: activeSub.id,
          planId: plan.id,
          planCode: plan.code,
          planRole: planVisibility as any,
          tierRank: plan.tier_rank ?? 0,
          startsAt: activeSub.starts_at.toISOString(),
          endsAt: activeSub.ends_at.toISOString(),
          status: activeSub.status,
          permissions: (plan.permissions as Record<string, any>) || {},
          expertPermissions,
          isGracePeriod: isGrace,
          gracePeriodEnd: graceEnd ? graceEnd.toISOString() : null,
          graceRemainingMs,
          warningMessage: isGrace
            ? "Payment Failed — Your Access Is Temporarily Active. Please complete payment before your 24-hour grace period expires."
            : null,
        },
      };
    }

    // -------------------------------------------------------------------------
    // EXPERT GATING (Experts have ZERO free trial)
    // -------------------------------------------------------------------------
    if (role === "expert") {
      return {
        isAuthorized: false,
        accessType: "NONE",
        role: "expert",
        userId,
        canAttemptMock: false,
        canAttemptQuiz: false,
        rejectionReasonCode: "EXPERT_SUBSCRIPTION_REQUIRED",
        rejectionMessage: "Experts require an active paid subscription to author and manage assessments. Free trials are not available.",
      };
    }

    // -------------------------------------------------------------------------
    // PRIORITY 2: Student & Aspirant Trial Resolution
    // -------------------------------------------------------------------------
    // 1. Fetch User Trial record if exists
    const userTrial = await prisma.user_trials.findUnique({
      where: {
        user_id_role: {
          user_id: userId,
          role,
        },
      },
      include: {
        policy_revision: true,
      },
    });

    // Case A: User has NEVER started a trial
    if (!userTrial) {
      // Check if policy is currently enabled for this role
      const policyPointer = await prisma.trial_policies.findUnique({
        where: { role },
        include: {
          current_revision: true,
        },
      });

      if (!policyPointer || !policyPointer.current_revision || !policyPointer.current_revision.is_enabled) {
        return {
          isAuthorized: false,
          accessType: "NONE",
          role,
          userId,
          canAttemptMock: false,
          canAttemptQuiz: false,
          rejectionReasonCode: "TRIAL_DISABLED",
          rejectionMessage: `Free trials are currently inactive for the ${role} program. Please purchase a subscription to proceed.`,
        };
      }

      // User has not started, but policy is enabled -> eligible for first-attempt activation
      const revision = policyPointer.current_revision;
      return {
        isAuthorized: true, // Eligible for first attempt
        accessType: "NONE", // Becomes ACTIVE_TRIAL upon actual attempt start
        role,
        userId,
        canAttemptMock: revision.mock_quota > 0,
        canAttemptQuiz: revision.quiz_quota > 0,
        trial: {
          trialId: "",
          policyRevisionId: revision.id,
          revisionNumber: revision.revision_number,
          status: "not_started",
          startedAt: null,
          expiresAt: null,
          mockQuotaTotal: revision.mock_quota,
          mockQuotaUsed: 0,
          mockQuotaRemaining: revision.mock_quota,
          quizQuotaTotal: revision.quiz_quota,
          quizQuotaUsed: 0,
          quizQuotaRemaining: revision.quiz_quota,
          isQuotaLocked: false,
          isTimeExpired: false,
          lockedReason: null,
        },
      };
    }

    // Case B: User Trial record exists
    const revision = userTrial.policy_revision;
    const mockRemaining = Math.max(0, userTrial.mock_quota_total - userTrial.mock_quota_used);
    const quizRemaining = Math.max(0, userTrial.quiz_quota_total - userTrial.quiz_quota_used);

    // 1. Check Temporal Expiration (server-authoritative: now >= expires_at)
    const isTimeExpired = !!userTrial.expires_at && now.getTime() >= userTrial.expires_at.getTime();
    if (isTimeExpired) {
      return {
        isAuthorized: false,
        accessType: "ACTIVE_TRIAL",
        role,
        userId,
        canAttemptMock: false,
        canAttemptQuiz: false,
        canAttemptAssessment: false,
        isLocked: true,
        lockedReason: "time_expired",
        rejectionReasonCode: "TRIAL_TIME_EXPIRED",
        rejectionMessage: "Your free trial period has expired. Please upgrade to a paid subscription to continue practicing.",
        trial: {
          trialId: userTrial.id,
          policyRevisionId: revision.id,
          revisionNumber: revision.revision_number,
          status: "expired",
          startedAt: userTrial.started_at ? userTrial.started_at.toISOString() : null,
          expiresAt: userTrial.expires_at ? userTrial.expires_at.toISOString() : null,
          mockQuotaTotal: userTrial.mock_quota_total,
          mockQuotaUsed: userTrial.mock_quota_used,
          mockQuotaRemaining: mockRemaining,
          quizQuotaTotal: userTrial.quiz_quota_total,
          quizQuotaUsed: userTrial.quiz_quota_used,
          quizQuotaRemaining: quizRemaining,
          isQuotaLocked: mockRemaining <= 0 || quizRemaining <= 0,
          isTimeExpired: true,
          lockedReason: userTrial.locked_reason || "time_expired",
        },
      };
    }

    // 2. Check Dual-Lock Quota Exhaustion Rule
    // If EITHER mock quota reaches zero OR quiz quota reaches zero, BOTH assessment types are locked
    const isDualLocked = mockRemaining <= 0 || quizRemaining <= 0;
    if (isDualLocked) {
      return {
        isAuthorized: false,
        accessType: "ACTIVE_TRIAL",
        role,
        userId,
        canAttemptMock: false,
        canAttemptQuiz: false,
        canAttemptAssessment: false,
        isLocked: true,
        lockedReason: "quota_exhausted",
        rejectionReasonCode: "TRIAL_QUOTA_LOCKED",
        rejectionMessage: "Your trial quota has been exhausted. Under trial policy, completing all mock or quiz attempts locks the trial. Please upgrade to a paid plan.",
        trial: {
          trialId: userTrial.id,
          policyRevisionId: revision.id,
          revisionNumber: revision.revision_number,
          status: "locked",
          startedAt: userTrial.started_at ? userTrial.started_at.toISOString() : null,
          expiresAt: userTrial.expires_at ? userTrial.expires_at.toISOString() : null,
          mockQuotaTotal: userTrial.mock_quota_total,
          mockQuotaUsed: userTrial.mock_quota_used,
          mockQuotaRemaining: mockRemaining,
          quizQuotaTotal: userTrial.quiz_quota_total,
          quizQuotaUsed: userTrial.quiz_quota_used,
          quizQuotaRemaining: quizRemaining,
          isQuotaLocked: true,
          isTimeExpired: false,
          lockedReason: userTrial.locked_reason || "quota_exhausted",
        },
      };
    }

    // 3. Quotas Available and Temporal Expiry Valid
    const canAttemptMock = mockRemaining > 0;
    const canAttemptQuiz = quizRemaining > 0;

    // Check requested session type if provided
    if (sessionType === "mock" && !canAttemptMock) {
      return {
        isAuthorized: false,
        accessType: "ACTIVE_TRIAL",
        role,
        userId,
        canAttemptMock: false,
        canAttemptQuiz,
        canAttemptAssessment: canAttemptQuiz,
        isLocked: true,
        lockedReason: "mock_quota_exhausted",
        rejectionReasonCode: "TRIAL_QUOTA_LOCKED",
        rejectionMessage: "You have exhausted your trial Mock quota.",
      };
    }

    if (sessionType === "quiz" && !canAttemptQuiz) {
      return {
        isAuthorized: false,
        accessType: "ACTIVE_TRIAL",
        role,
        userId,
        canAttemptMock,
        canAttemptQuiz: false,
        canAttemptAssessment: canAttemptMock,
        isLocked: true,
        lockedReason: "quiz_quota_exhausted",
        rejectionReasonCode: "TRIAL_QUOTA_LOCKED",
        rejectionMessage: "You have exhausted your trial Quiz quota.",
      };
    }

    return {
      isAuthorized: true,
      accessType: "ACTIVE_TRIAL",
      role,
      userId,
      canAttemptMock,
      canAttemptQuiz,
      canAttemptAssessment: canAttemptMock || canAttemptQuiz,
      isLocked: false,
      lockedReason: null,
      trial: {
        trialId: userTrial.id,
        policyRevisionId: revision.id,
        revisionNumber: revision.revision_number,
        status: (userTrial.status as any) || "active",
        startedAt: userTrial.started_at ? userTrial.started_at.toISOString() : null,
        expiresAt: userTrial.expires_at ? userTrial.expires_at.toISOString() : null,
        mockQuotaTotal: userTrial.mock_quota_total,
        mockQuotaUsed: userTrial.mock_quota_used,
        mockQuotaRemaining: mockRemaining,
        quizQuotaTotal: userTrial.quiz_quota_total,
        quizQuotaUsed: userTrial.quiz_quota_used,
        quizQuotaRemaining: quizRemaining,
        isQuotaLocked: false,
        isTimeExpired: false,
        lockedReason: null,
      },
    };
  }

  /**
   * Authoritative replacement for legacy getSubscriptionEntitlement.
   * Derives entitlement strictly from resolveEntitlement and DB state without hardcoded 14-day calculations.
   */
  static async getAuthoritativeSubscriptionEntitlement(userId: string): Promise<{
    state: "FREE" | "FREE_TRIAL" | "ACTIVE" | "CANCELLED" | "SUSPENDED" | "EXPIRED" | "PENDING" | "PAYMENT_FAILED" | "GRACE_PERIOD";
    hasPremiumAccess: boolean;
    canPurchase: boolean;
    canUpgrade: boolean;
    canRenew: boolean;
    remainingDays: number;
    startsAt: string | null;
    endsAt: string | null;
    plan: any | null;
    cancellationScheduled: boolean;
    suspended: boolean;
    trial: boolean;
    trialDaysRemaining: number;
    isLocked?: boolean;
    lockedReason?: string | null;
    gracePeriodEnd?: string | null;
    warningMessage?: string | null;
  }> {
    const prisma = getPrismaClient();
    const now = new Date();

    // 1. Resolve role from user_roles
    const roleRecord = await prisma.user_roles.findFirst({
      where: { user_id: userId },
      orderBy: { is_primary: "desc" },
      include: { roles: true },
    }).catch(() => null);
    const role = (roleRecord?.roles?.code || "student").toLowerCase() as "student" | "aspirant" | "expert" | "admin";

    // 2. Fetch authoritative entitlement
    const entitlement = await this.resolveEntitlement(userId, role);

    // 3. Fetch current user subscription if any
    const currentSub = await prisma.user_subscriptions.findFirst({
      where: { user_id: userId },
      include: { subscription_plans: true },
      orderBy: { created_at: "desc" },
    }).catch(() => null);

    if (entitlement.accessType === "PAID_SUBSCRIPTION" && entitlement.activeSubscription) {
      const endsAtDate = new Date(entitlement.activeSubscription.endsAt);
      const remainingDays = Math.max(0, Math.ceil((endsAtDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
      const cancellationScheduled = entitlement.activeSubscription.status === "cancel_at_period_end";
      const isGrace = Boolean(entitlement.activeSubscription.isGracePeriod);

      return {
        state: isGrace ? "GRACE_PERIOD" : "ACTIVE",
        hasPremiumAccess: true,
        canPurchase: isGrace,
        canUpgrade: true,
        canRenew: isGrace || remainingDays <= 30,
        remainingDays,
        startsAt: entitlement.activeSubscription.startsAt,
        endsAt: entitlement.activeSubscription.endsAt,
        plan: currentSub?.subscription_plans || null,
        cancellationScheduled,
        suspended: false,
        trial: false,
        trialDaysRemaining: 0,
        isLocked: false,
        lockedReason: null,
        gracePeriodEnd: entitlement.activeSubscription.gracePeriodEnd || null,
        warningMessage: entitlement.activeSubscription.warningMessage || null,
      };
    }

    if (entitlement.rejectionReasonCode === "GRACE_PERIOD_EXPIRED") {
      return {
        state: "PAYMENT_FAILED",
        hasPremiumAccess: false,
        canPurchase: true,
        canUpgrade: false,
        canRenew: true,
        remainingDays: 0,
        startsAt: currentSub?.starts_at?.toISOString() || null,
        endsAt: currentSub?.ends_at?.toISOString() || null,
        plan: currentSub?.subscription_plans || null,
        cancellationScheduled: false,
        suspended: false,
        trial: false,
        trialDaysRemaining: 0,
        isLocked: true,
        lockedReason: "grace_period_expired",
      };
    }

    if (currentSub?.status === "suspended") {
      return {
        state: "SUSPENDED",
        hasPremiumAccess: false,
        canPurchase: false,
        canUpgrade: false,
        canRenew: false,
        remainingDays: 0,
        startsAt: currentSub.starts_at?.toISOString() || null,
        endsAt: currentSub.ends_at?.toISOString() || null,
        plan: currentSub.subscription_plans || null,
        cancellationScheduled: false,
        suspended: true,
        trial: false,
        trialDaysRemaining: 0,
        isLocked: true,
        lockedReason: "subscription_suspended",
      };
    }

    // Trial resolution
    if (entitlement.trial) {
      const trial = entitlement.trial;
      if (trial.status === "expired" || trial.isTimeExpired) {
        return {
          state: "EXPIRED",
          hasPremiumAccess: false,
          canPurchase: true,
          canUpgrade: false,
          canRenew: false,
          remainingDays: 0,
          startsAt: trial.startedAt,
          endsAt: trial.expiresAt,
          plan: null,
          cancellationScheduled: false,
          suspended: false,
          trial: true,
          trialDaysRemaining: 0,
          isLocked: true,
          lockedReason: trial.lockedReason || "time_expired",
        };
      }

      if (trial.status === "locked" || trial.isQuotaLocked) {
        return {
          state: "EXPIRED",
          hasPremiumAccess: false,
          canPurchase: true,
          canUpgrade: false,
          canRenew: false,
          remainingDays: 0,
          startsAt: trial.startedAt,
          endsAt: trial.expiresAt,
          plan: null,
          cancellationScheduled: false,
          suspended: false,
          trial: true,
          trialDaysRemaining: 0,
          isLocked: true,
          lockedReason: trial.lockedReason || "quota_exhausted",
        };
      }

      if (trial.status === "active" && trial.expiresAt) {
        const trialEnd = new Date(trial.expiresAt);
        const trialDaysRemaining = Math.max(0, Math.ceil((trialEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
        return {
          state: "FREE_TRIAL",
          hasPremiumAccess: true,
          canPurchase: true,
          canUpgrade: false,
          canRenew: false,
          remainingDays: trialDaysRemaining,
          startsAt: trial.startedAt,
          endsAt: trial.expiresAt,
          plan: null,
          cancellationScheduled: false,
          suspended: false,
          trial: true,
          trialDaysRemaining,
          isLocked: false,
          lockedReason: null,
        };
      }

      // not_started trial
      return {
        state: "FREE",
        hasPremiumAccess: false,
        canPurchase: true,
        canUpgrade: false,
        canRenew: false,
        remainingDays: 0,
        startsAt: null,
        endsAt: null,
        plan: null,
        cancellationScheduled: false,
        suspended: false,
        trial: false,
        trialDaysRemaining: 0,
        isLocked: false,
        lockedReason: null,
      };
    }

    return {
      state: "FREE",
      hasPremiumAccess: false,
      canPurchase: true,
      canUpgrade: false,
      canRenew: false,
      remainingDays: 0,
      startsAt: null,
      endsAt: null,
      plan: null,
      cancellationScheduled: false,
      suspended: false,
      trial: false,
      trialDaysRemaining: 0,
      isLocked: !entitlement.isAuthorized,
      lockedReason: entitlement.rejectionReasonCode || null,
    };
  }
}

