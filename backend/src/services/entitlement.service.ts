// backend/src/services/entitlement.service.ts
import { z } from "zod";
import { getPrismaClient } from "../config/prisma";
import { logger } from "../utils/logger";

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
  | "EXPERT_SUBSCRIPTION_REQUIRED"
  | "EXPERT_LIMIT_EXCEEDED"
  | "HOURLY_ATTEMPT_LIMIT_EXCEEDED"
  | "DAILY_ATTEMPT_LIMIT_EXCEEDED"
  | "WEEKLY_ATTEMPT_LIMIT_EXCEEDED"
  | "MONTHLY_ATTEMPT_LIMIT_EXCEEDED"
  | "ASSESSMENT_RATE_LIMIT_NOT_CONFIGURED"
  | "ASSESSMENT_RATE_LIMIT_DISABLED";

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
  role: "student" | "aspirant" | "expert";
  userId: string;
  activeSubscription?: ActiveSubscriptionDetails;
  trial?: UserTrialDetails;
  canAttemptMock: boolean;
  canAttemptQuiz: boolean;
  rejectionReasonCode?: RejectionReasonCode;
  rejectionMessage?: string;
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
    const role = (rawRole || "").toLowerCase().trim() as "student" | "aspirant" | "expert";
    const now = new Date();

    if (!["student", "aspirant", "expert"].includes(role)) {
      return {
        isAuthorized: false,
        accessType: "NONE",
        role: (rawRole as any) || "student",
        userId,
        canAttemptMock: false,
        canAttemptQuiz: false,
        rejectionReasonCode: "UNAUTHORIZED_ROLE",
        rejectionMessage: `Role '${rawRole}' is not recognized for entitlement resolution.`,
      };
    }

    // -------------------------------------------------------------------------
    // PRIORITY 1: Check Active Paid Subscriptions
    // -------------------------------------------------------------------------
    const activeSub = await prisma.user_subscriptions.findFirst({
      where: {
        user_id: userId,
        status: { in: ["active", "grace_period", "cancel_at_period_end"] },
        starts_at: { lte: now },
        ends_at: { gt: now },
      },
      include: {
        subscription_plans: true,
      },
      orderBy: {
        ends_at: "desc",
      },
    });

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

      return {
        isAuthorized: true,
        accessType: "PAID_SUBSCRIPTION",
        role,
        userId,
        canAttemptMock: true,
        canAttemptQuiz: true,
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
}

