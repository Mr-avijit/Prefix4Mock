import { Response } from "express";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { prisma } from "../config/prisma";
import { SubscriptionService } from "../services/subscription.service";
import { CouponService } from "../services/coupon.service";
import { EntitlementService, parseExpertPermissions } from "../services/entitlement.service";
import { MinorSubscriptionEligibilityService } from "../services/minor-subscription-eligibility.service";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class SubscriptionController {
  /**
   * GET /api/subscription/details
   * Complete user subscription, trial quota, and entitlement status overview.
   */
  static async getSubscriptionDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const roleData = await prisma.user_roles.findFirst({
        where: { user_id: req.user.id },
        include: { roles: true },
      });

      const userRole = (roleData?.roles?.code || "student").toLowerCase() as "student" | "aspirant" | "expert";
      const settings = await SubscriptionService.getSettings();

      // Authoritative Entitlement & Minor Eligibility Resolution
      const entitlement = await EntitlementService.resolveEntitlement(req.user.id, userRole);
      const minorEligibility = (entitlement as any).minorEligibility || await MinorSubscriptionEligibilityService.evaluateUserEligibility({
        userId: req.user.id,
        role: userRole,
      });

      const plansData = await prisma.subscription_plans.findMany({
        where: { is_archived: false, status: "active" },
        include: { subscription_plan_durations: true },
        orderBy: [{ tier_rank: "asc" }, { display_order: "asc" }],
      });

      const filteredPlans = (plansData || []).filter((p: any) => {
        if (p.visibility === "hidden") return false;
        if (!p.visible_roles || p.visible_roles.length === 0) {
          if (userRole === "expert") return p.visibility_type === "expert";
          return p.visibility_type === userRole || p.visibility_type === "both";
        }
        return p.visible_roles.includes("all") || p.visible_roles.includes(userRole);
      });

      const currentSub = await prisma.user_subscriptions.findFirst({
        where: {
          user_id: req.user.id,
          status: { in: ["active" as any, "grace_period" as any, "renewal_pending" as any, "cancel_at_period_end" as any] },
        },
        include: { subscription_plans: true },
        orderBy: { created_at: "desc" },
      });

      const pastSubs = await prisma.user_subscriptions.findMany({
        where: { user_id: req.user.id },
        include: { subscription_plans: true },
        orderBy: { created_at: "desc" },
        take: 10,
      });

      const invoices = await prisma.billing_invoices.findMany({
        where: { user_id: req.user.id },
        orderBy: { created_at: "desc" },
        take: 10,
      });

      // Determine Lifecycle Status & Labels
      let lifecycleStatus = "no_active_subscription";
      let statusLabel = "No Active Subscription";
      let isTrialActive = false;
      let isPaidActive = false;

      if (entitlement.rejectionReasonCode === "GRACE_PERIOD_EXPIRED" || (currentSub?.status === "grace_period" && currentSub.grace_period_end && new Date(currentSub.grace_period_end).getTime() <= Date.now())) {
        lifecycleStatus = "paid_expired";
        statusLabel = "Grace Period Expired (Payment Required)";
        isPaidActive = false;
      } else if (entitlement.accessType === "PAID_SUBSCRIPTION") {
        isPaidActive = true;
        if (currentSub?.status === "grace_period") {
          lifecycleStatus = "paid_grace_period";
          statusLabel = "Grace Period (24h Window)";
        } else if (currentSub?.status === "renewal_pending") {
          lifecycleStatus = "paid_renewal_pending";
          statusLabel = "Renewal Pending";
        } else if (currentSub?.status === "cancel_at_period_end") {
          lifecycleStatus = "paid_cancelling";
          statusLabel = "Cancelling at Period End";
        } else {
          lifecycleStatus = "paid_active";
          statusLabel = "Paid Active";
        }
      } else if (userRole === "expert") {
        lifecycleStatus = "expert_subscription_required";
        statusLabel = "Subscription Required";
      } else if (entitlement.trial) {
        if (entitlement.trial.status === "not_started") {
          lifecycleStatus = "trial_not_started";
          statusLabel = "Trial Not Initialized";
        } else if (entitlement.trial.isTimeExpired || entitlement.rejectionReasonCode === "TRIAL_TIME_EXPIRED") {
          lifecycleStatus = "trial_expired";
          statusLabel = "Trial Expired";
        } else if (entitlement.trial.isQuotaLocked || entitlement.rejectionReasonCode === "TRIAL_QUOTA_LOCKED") {
          lifecycleStatus = "trial_exhausted";
          statusLabel = "Trial Exhausted";
        } else {
          lifecycleStatus = "trial_active";
          statusLabel = "Trial Active";
          isTrialActive = true;
        }
      }

      // Expert Faculty Specifics
      let expertInfo = null;
      if (userRole === "expert") {
        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);

        const monthlyMocksUsed = await prisma.mocks.count({
          where: {
            created_by: req.user.id,
            created_at: { gte: startOfMonth },
          },
        });

        const expertPermissions = entitlement.activeSubscription?.expertPermissions || null;
        const maxMocks = expertPermissions ? expertPermissions.max_mocks_per_month : 0;
        const maxQuestions = expertPermissions ? expertPermissions.max_questions_per_mock : 0;
        const allowedTypes = expertPermissions ? expertPermissions.allowed_mock_types : [];

        expertInfo = {
          hasPaidSubscription: isPaidActive,
          monthlyMocksAllowed: maxMocks,
          monthlyMocksUsed,
          monthlyMocksRemaining: maxMocks === -1 ? -1 : Math.max(0, maxMocks - monthlyMocksUsed),
          maxQuestionsPerMock: maxQuestions,
          allowedMockTypes: allowedTypes,
          canAuthorSolutions: expertPermissions?.can_author_solutions ?? false,
          canAccessControlRoom: expertPermissions?.can_access_control_room ?? false,
          canExportAnalytics: expertPermissions?.can_export_analytics ?? false,
        };
      }

      // Student / Aspirant Trial Specifics
      let trialInfo = null;
      if (userRole !== "expert" && entitlement.trial) {
        const t = entitlement.trial;
        let remainingDays = 0;
        if (t.expiresAt) {
          const diffMs = new Date(t.expiresAt).getTime() - Date.now();
          remainingDays = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
        }
        trialInfo = {
          status: t.status,
          statusLabel,
          startedAt: t.startedAt,
          expiresAt: t.expiresAt,
          remainingDays,
          mockQuotaTotal: t.mockQuotaTotal,
          mockQuotaUsed: t.mockQuotaUsed,
          mockQuotaRemaining: t.mockQuotaRemaining,
          quizQuotaTotal: t.quizQuotaTotal,
          quizQuotaUsed: t.quizQuotaUsed,
          quizQuotaRemaining: t.quizQuotaRemaining,
          isQuotaLocked: t.isQuotaLocked,
          isTimeExpired: t.isTimeExpired,
          lockedReason: t.lockedReason,
          revisionNumber: t.revisionNumber,
        };
      }

      // Enabled and Restricted Features List
      const enabledFeatures: string[] = [];
      const restrictedFeatures: string[] = [];

      if (isPaidActive) {
        enabledFeatures.push("Unlimited Mock Tests", "All Exam Streams", "AI Analytics", "Live Leaderboards", "Comprehensive Solutions");
        if (userRole === "expert") {
          if (expertInfo?.canAuthorSolutions) enabledFeatures.push("Solution Authoring");
          if (expertInfo?.canAccessControlRoom) enabledFeatures.push("Live Control Room & Invigilation");
          if (expertInfo?.canExportAnalytics) enabledFeatures.push("Gradebook & Analytics Export");
        }
      } else if (isTrialActive) {
        enabledFeatures.push(
          `Trial Mock Quota (${trialInfo?.mockQuotaRemaining || 0} remaining)`,
          `Trial Quiz Quota (${trialInfo?.quizQuotaRemaining || 0} remaining)`,
          "Basic Performance Analytics",
          "Question Solutions"
        );
        restrictedFeatures.push("Unlimited Assessments (Locked to Trial Quota)", "Live Invigilation Room", "Full Multi-Year Past Papers");
      } else if (lifecycleStatus === "trial_not_started") {
        enabledFeatures.push(
          `Trial Mock Allowance (${trialInfo?.mockQuotaTotal || 0} attempts on start)`,
          `Trial Quiz Allowance (${trialInfo?.quizQuotaTotal || 0} attempts on start)`
        );
        restrictedFeatures.push("Trial not yet started — begins on first test attempt");
      } else {
        restrictedFeatures.push("Mock Test Creation & Taking", "Practice Quizzes", "Live Leaderboards", "Downloadable In-Depth Analytics");
      }

      // Backward compatible userSub for existing BillingClient
      const userSubData: any = {
        planName: isPaidActive ? currentSub?.subscription_plans?.name : (isTrialActive ? "Free Trial" : (lifecycleStatus === "trial_not_started" ? "Trial Ready" : "Free Plan")),
        status: isPaidActive ? (currentSub?.status?.toUpperCase() || "ACTIVE") : (isTrialActive ? "FREE_TRIAL" : (lifecycleStatus === "trial_expired" ? "EXPIRED" : "FREE")),
        remainingDays: isPaidActive
          ? (currentSub?.ends_at ? Math.max(0, Math.ceil((new Date(currentSub.ends_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24))) : 0)
          : (trialInfo?.remainingDays || 0),
        renewalDate: isPaidActive && currentSub?.ends_at ? new Date(currentSub.ends_at).toLocaleDateString() : "—",
        currentDuration: isPaidActive ? (currentSub?.duration_type || "—") : (trialInfo ? `${trialInfo.remainingDays} Days` : "—"),
        currentCost: isPaidActive && currentSub?.price ? `₹${currentSub.price}` : "₹0",
        purchasedOn: isPaidActive && currentSub?.starts_at ? new Date(currentSub.starts_at).toLocaleDateString() : (trialInfo?.startedAt ? new Date(trialInfo.startedAt).toLocaleDateString() : "—"),
        expiresOn: isPaidActive && currentSub?.ends_at ? new Date(currentSub.ends_at).toLocaleDateString() : (trialInfo?.expiresAt ? new Date(trialInfo.expiresAt).toLocaleDateString() : "—"),
        tier_rank: isPaidActive ? (currentSub?.subscription_plans?.tier_rank || 1) : 0,
        autoRenew: currentSub?.auto_renew || false,
      };

      sendSuccess(res, {
        settings,
        userRole,
        lifecycleStatus,
        statusLabel,
        isTrialActive,
        isPaidActive,
        entitlement: {
          accessType: entitlement.accessType,
          isAuthorized: entitlement.isAuthorized,
          canAttemptMock: entitlement.canAttemptMock,
          canAttemptQuiz: entitlement.canAttemptQuiz,
          rejectionReasonCode: entitlement.rejectionReasonCode || null,
          rejectionMessage: entitlement.rejectionMessage || null,
          enabledFeatures,
          restrictedFeatures,
        },
        trial: trialInfo,
        expert: expertInfo,
        userSub: userSubData,
        minorEligibility,
        grace: currentSub?.status === "grace_period" ? {
          isActive: isPaidActive,
          gracePeriodEnd: currentSub.grace_period_end ? new Date(currentSub.grace_period_end).toISOString() : null,
          remainingHours: currentSub.grace_period_end ? Math.max(0, Math.ceil((new Date(currentSub.grace_period_end).getTime() - Date.now()) / (1000 * 60 * 60))) : 0,
          warningMessage: isPaidActive
            ? "Payment Failed — Your Access Is Temporarily Active. Please complete payment before your 24-hour grace period expires."
            : "Subscription Payment Required: Your 24-hour billing grace period has expired.",
        } : null,
        plans: filteredPlans.map((p: any) => ({
          ...p,
          durations: p.subscription_plan_durations || [],
        })),
        currentSubscription: currentSub
          ? {
              ...currentSub,
              plan: currentSub.subscription_plans,
            }
          : null,
        history: pastSubs.map((s) => ({
          ...s,
          plan: s.subscription_plans,
        })),
        invoices: invoices || [],
        payments: [],
      });
    } catch (err: any) {
      logger.error("[SubscriptionController.getSubscriptionDetails] Error:", err.message || err);
      sendError(res, err.message || "Failed to load subscription details", 500);
    }
  }

  /**
   * GET /api/subscription/catalog
   * Public / Authenticated catalog of published subscription plans.
   */
  static async getPlanCatalog(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const roleParam = (req.query.role as string || "all").toLowerCase();
      const authenticatedUser = req.user;
      const userRole = authenticatedUser?.role?.toLowerCase();

      // Enforce strict security & role isolation rules:
      // 1. If an unauthenticated caller attempts to query expert plans
      if (!authenticatedUser && roleParam === "expert") {
        sendError(res, "Authentication required to access expert subscription plans", 401);
        return;
      }

      // 2. If an authenticated candidate (student/aspirant) attempts to query expert plans
      if (authenticatedUser && (userRole === "student" || userRole === "aspirant") && roleParam === "expert") {
        sendError(res, "Access denied: expert plans are only available to verified expert accounts", 403);
        return;
      }

      // 3. If an authenticated expert attempts to query candidate plans
      if (authenticatedUser && userRole === "expert" && (roleParam === "student" || roleParam === "aspirant")) {
        sendError(res, "Access denied: candidate plans are not available to expert accounts", 403);
        return;
      }

      // Base query: only active, non-archived, non-hidden plans
      const whereClause: any = {
        is_archived: false,
        status: "active",
        visibility: { not: "hidden" },
      };

      if (authenticatedUser && userRole === "expert") {
        // Authenticated expert: strictly return expert plans only
        whereClause.visibility_type = "expert";
      } else if (authenticatedUser && userRole === "student") {
        // Authenticated student: strictly return student or both plans
        whereClause.visibility_type = { in: ["student", "both"] };
      } else if (authenticatedUser && userRole === "aspirant") {
        // Authenticated aspirant: strictly return aspirant or both plans
        whereClause.visibility_type = { in: ["aspirant", "both"] };
      } else if (authenticatedUser && (userRole === "admin" || userRole === "superadmin")) {
        // Admin: can query specific role or all
        if (roleParam === "expert") {
          whereClause.visibility_type = "expert";
        } else if (roleParam === "student") {
          whereClause.visibility_type = { in: ["student", "both"] };
        } else if (roleParam === "aspirant") {
          whereClause.visibility_type = { in: ["aspirant", "both"] };
        }
      } else {
        // Public / Unauthenticated user:
        // EXPERT PLANS ARE ALWAYS EXCLUDED FROM PUBLIC / UNAUTHENTICATED CATALOG
        if (roleParam === "student") {
          whereClause.visibility_type = { in: ["student", "both"] };
        } else if (roleParam === "aspirant") {
          whereClause.visibility_type = { in: ["aspirant", "both"] };
        } else {
          whereClause.visibility_type = { in: ["student", "aspirant", "both"] };
        }
      }

      const plans = await prisma.subscription_plans.findMany({
        where: whereClause,
        include: {
          subscription_plan_durations: {
            orderBy: { original_price: "asc" },
          },
        },
        orderBy: [{ tier_rank: "asc" }, { display_order: "asc" }],
      });

      const formattedPlans = plans.map((p) => {
        let expertPermissions = null;
        if (p.visibility_type === "expert") {
          expertPermissions = parseExpertPermissions(p.permissions);
        }

        let libraryAccessSummary = "Free Smart Library Access";
        const libAccess =
          p.permissions && typeof p.permissions === "object"
            ? (p.permissions as any).library_access
            : null;

        if (libAccess) {
          if (libAccess.access_type === "all_premium") {
            libraryAccessSummary = "Full Premium Smart Library Included";
          } else if (libAccess.access_type === "selected") {
            const parts: string[] = [];
            if (libAccess.exam_ids?.length) parts.push(`${libAccess.exam_ids.length} Exams`);
            if (libAccess.subject_ids?.length) parts.push(`${libAccess.subject_ids.length} Subjects`);
            if (libAccess.resource_ids?.length) parts.push(`${libAccess.resource_ids.length} Resources`);
            libraryAccessSummary =
              parts.length > 0
                ? `Selected Library Content (${parts.join(", ")})`
                : "Selected Premium Library Content Included";
          } else if (libAccess.access_type === "none") {
            libraryAccessSummary = "Free Smart Library Access";
          }
        } else if (Number(p.price) > 0) {
          // Legacy paid plan fallback for existing subscribers
          libraryAccessSummary = "Full Premium Smart Library Included";
        }

        return {
          id: p.id,
          name: p.name,
          code: p.code,
          description: p.description,
          price: Number(p.price),
          currency: p.currency,
          durationDays: p.duration_days,
          visibilityType: p.visibility_type,
          visibility: p.visibility,
          accentColor: p.accent_color,
          isPopular: p.is_popular,
          isRecommended: p.is_recommended,
          tierRank: p.tier_rank,
          permissions: p.permissions,
          libraryAccess: libAccess,
          libraryAccessSummary,
          expertPermissions,
          durations: p.subscription_plan_durations || [],
        };
      });

      // Role-isolated Comparison Matrix: Expert tier is NEVER exposed in candidate/public comparison matrix
      const isExpert = (authenticatedUser && userRole === "expert") || roleParam === "expert";
      const comparisonMatrix = isExpert
        ? []
        : [
            {
              feature: "Mock Exam Generation & Taking",
              student: "Unlimited (All Academic Tracks)",
              aspirant: "Unlimited (Multi-Exam Pass)",
            },
            {
              feature: "Chapter Tests & Practice Quizzes",
              student: "Included with Instant Solutions",
              aspirant: "Included with Comprehensive Explanations",
            },
            {
              feature: "AI Analytics & Percentile Tracking",
              student: "Subject-wise & Topic Breakdown",
              aspirant: "All-India Percentile & Live Ranks",
            },
            {
              feature: "Previous Year Questions (PYQs)",
              student: "Last 5 Years Solved",
              aspirant: "Complete 15-Year Archive Solved",
            },
            {
              feature: "Live Invigilation & Control Room",
              student: "Secure Candidate Mode",
              aspirant: "Secure Candidate Mode",
            },
            {
              feature: "Support & Guidance",
              student: "Community & Platform Support",
              aspirant: "Priority 24/7 Academic Support",
            },
          ];

      sendSuccess(res, {
        plans: formattedPlans,
        comparisonMatrix,
      });
    } catch (err: any) {
      logger.error("[SubscriptionController.getPlanCatalog] Error:", err.message || err);
      sendError(res, "Failed to load subscription plan catalog", 500);
    }
  }

  /**
   * GET /api/subscription/usage-history
   * Authenticated user-facing quota & assessment usage ledger.
   */
  static async getUsageHistory(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string, 10) || 10));
      const offset = (page - 1) * limit;
      const typeFilter = req.query.type as string;

      const whereClause: any = {
        user_id: req.user.id,
      };

      if (typeFilter && typeFilter !== "all") {
        whereClause.attempt_type = typeFilter;
      }

      const [total, logs] = await Promise.all([
        prisma.trial_usage_logs.count({ where: whereClause }),
        prisma.trial_usage_logs.findMany({
          where: whereClause,
          orderBy: { created_at: "desc" },
          skip: offset,
          take: limit,
        }),
      ]);

      const items = logs.map((log) => ({
        id: log.id,
        createdAt: log.created_at.toISOString(),
        assessmentType: log.attempt_type,
        actionType: log.action_type,
        quotaConsumed: Math.max(log.delta_mock, log.delta_quiz, 1),
        remainingMockQuota: log.remaining_mock_quota,
        remainingQuizQuota: log.remaining_quiz_quota,
        entitlementSource: "Trial Quota",
        status: "recorded",
        reason: log.reason || "Assessment Attempt Started",
      }));

      sendSuccess(res, {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
        items,
      });
    } catch (err: any) {
      logger.error("[SubscriptionController.getUsageHistory] Error:", err.message || err);
      sendError(res, "Failed to load usage history", 500);
    }
  }

  /**
   * GET /api/subscription/entitlement
   * Fast real-time entitlement resolution endpoint.
   */
  static async getEntitlementStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user || !req.user.id) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const roleData = await prisma.user_roles.findFirst({
        where: { user_id: req.user.id },
        include: { roles: true },
      });
      const userRole = roleData?.roles?.code || "student";

      const entitlement = await EntitlementService.resolveEntitlement(req.user.id, userRole);
      sendSuccess(res, entitlement);
    } catch (err: any) {
      logger.error("[SubscriptionController.getEntitlementStatus] Error:", err.message || err);
      sendError(res, "Failed to resolve entitlement status", 500);
    }
  }

  /**
   * GET /api/subscription/minor-eligibility
   * Server-authoritative check of user age classification, guardian consent status, and checkout eligibility.
   */
  static async getMinorEligibility(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const role = (req.user.role || "student").toLowerCase();
      const eligibility = await MinorSubscriptionEligibilityService.evaluateUserEligibility({
        userId: req.user.id,
        role,
        action: "checkout",
      });

      sendSuccess(res, eligibility, "Subscription eligibility evaluated successfully");
    } catch (err: any) {
      logger.error("[SubscriptionController.getMinorEligibility] Error:", err.message || err);
      sendError(res, "Failed to evaluate subscription eligibility", 500);
    }
  }

  /**
   * GET /api/subscription/eligibility
   */
  static async checkEligibility(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const planId = req.query.planId as string;
      const durationType = req.query.durationType as string;

      // 1. Authoritative Minor Eligibility Check
      const role = (req.user.role || "student").toLowerCase();
      const minorEligibility = await MinorSubscriptionEligibilityService.evaluateCheckoutEligibility(
        req.user.id,
        role
      );

      if (!minorEligibility.canCheckout) {
        sendSuccess(res, {
          eligible: false,
          action: "RESTRICTED",
          code: minorEligibility.restrictionCode,
          reason: minorEligibility.restrictionMessage,
          minorEligibility,
        });
        return;
      }

      if (!planId || !durationType) {
        // General eligibility overview without target plan
        sendSuccess(res, {
          eligible: true,
          action: "ELIGIBLE",
          reason: "User is eligible to checkout subscriptions",
          minorEligibility,
        });
        return;
      }

      const entitlement = await SubscriptionService.getSubscriptionEntitlement(req.user.id);

      const targetPlan = await prisma.subscription_plans.findUnique({
        where: { id: planId },
        include: { subscription_plan_durations: true },
      });

      if (!targetPlan) {
        sendError(res, "Target plan not found", 404);
        return;
      }

      const durationRec = (targetPlan.subscription_plan_durations || []).find(
        (d: any) => d.duration_type === durationType
      );
      const originalPrice = durationRec
        ? Number(durationRec.discount_price || durationRec.original_price)
        : Number(targetPlan.price || 0);

      sendSuccess(res, {
        eligible: true,
        action: "AVAILABLE",
        reason: "Plan available for purchase",
        currentPlan: entitlement.plan || null,
        targetPlan: {
          ...targetPlan,
          durations: targetPlan.subscription_plan_durations,
        },
        targetDuration: durationType,
        originalPrice,
        credit: 0,
        payableAmount: originalPrice,
        creditApplied: false,
        minorEligibility,
      });
    } catch (err: any) {
      logger.error("[SubscriptionController.checkEligibility] Error:", err.message || err);
      sendError(res, err.message || "Eligibility check failed", 500);
    }
  }

  /**
   * POST /api/subscription/create-checkout
   */
  static async createCheckout(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { planId, durationType, couponCode, autoRenew } = req.body;
      if (!planId) {
        sendError(res, "Plan ID is required", 400);
        return;
      }

      const result = await SubscriptionService.createCheckoutOrder({
        userId: req.user.id,
        planId,
        durationType: durationType || "1m",
        couponCode,
        autoRenew: Boolean(autoRenew),
      });

      if (!result.success) {
        const isMinorRestriction =
          result.code === "GUARDIAN_CONSENT_REQUIRED" ||
          result.code === "GUARDIAN_CONSENT_DECLINED" ||
          result.code === "GUARDIAN_CONSENT_REVOKED" ||
          result.code === "GUARDIAN_CONSENT_PENDING" ||
          result.code === "DOB_REQUIRED";

        if (isMinorRestriction) {
          res.status(403).json({
            success: false,
            error: result.message || "Guardian authorization required before checkout.",
            code: result.code,
            ageClassification: (result as any).ageClassification,
            guardianWorkflowStatus: (result as any).guardianWorkflowStatus,
          });
          return;
        }

        sendError(res, result.message || "Failed to create checkout order", 400);
        return;
      }

      sendSuccess(res, result, "Checkout order created");
    } catch (err: any) {
      logger.error("[SubscriptionController.createCheckout] Error:", err.message || err);
      sendError(res, err.message || "Failed to create checkout order", 500);
    }
  }

  /**
   * POST /api/subscription/create-order
   */
  static async createOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { planId, durationType, couponCode, autoRenew } = req.body;
      if (!planId) {
        sendError(res, "Plan ID is required", 400);
        return;
      }

      const result = await SubscriptionService.createCheckoutOrder({
        userId: req.user.id,
        planId,
        durationType: durationType || "1m",
        couponCode,
        autoRenew: Boolean(autoRenew),
      });

      if (!result.success) {
        const isMinorRestriction =
          result.code === "GUARDIAN_CONSENT_REQUIRED" ||
          result.code === "GUARDIAN_CONSENT_DECLINED" ||
          result.code === "GUARDIAN_CONSENT_REVOKED" ||
          result.code === "GUARDIAN_CONSENT_PENDING" ||
          result.code === "DOB_REQUIRED";

        if (isMinorRestriction) {
          res.status(403).json({
            success: false,
            error: result.message || "Guardian authorization required before checkout.",
            code: result.code,
            ageClassification: (result as any).ageClassification,
            guardianWorkflowStatus: (result as any).guardianWorkflowStatus,
          });
          return;
        }

        sendError(res, result.message || "Failed to create payment order", 400);
        return;
      }

      sendSuccess(res, result, "Order created successfully");
    } catch (err: any) {
      logger.error("[SubscriptionController.createOrder] Error:", err.message || err);
      sendError(res, err.message || "Failed to create payment order", 500);
    }
  }

  /**
   * POST /api/subscription/verify-payment
   */
  static async verifyPayment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { orderId, paymentId, signature, razorpaySubscriptionId } = req.body;

      if (!paymentId || !signature) {
        sendError(res, "Missing payment ID or signature verification fields", 400);
        return;
      }

      const result = await SubscriptionService.verifyPayment({
        userId: req.user.id,
        orderId,
        paymentId,
        signature,
        razorpaySubscriptionId,
      });

      sendSuccess(res, result, "Payment verified and subscription activated successfully");
    } catch (err: any) {
      logger.error("[SubscriptionController.verifyPayment] Error:", err.message || err);
      sendError(res, err.message || "Payment verification failed", 500);
    }
  }

  /**
   * GET /api/subscription/coupons/public
   * Discovers active, public, non-exhausted coupons applicable to a given plan or role.
   */
  static async getPublicCoupons(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const planId = (req.query.planId as string) || (req.query.plan_id as string) || undefined;
      const userRole = (req.query.userRole as string) || req.user?.role || undefined;

      const coupons = await CouponService.getPublicCoupons({
        planId,
        userRole,
      });

      sendSuccess(res, { coupons });
    } catch (err: any) {
      logger.error("[SubscriptionController.getPublicCoupons] Error:", err.message || err);
      sendError(res, err.message || "Failed to load public coupons", 500);
    }
  }

  /**
   * POST /api/subscription/validate-coupon
   */
  static async validateCoupon(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const code = String(req.body.code || req.body.couponCode || "").trim().toUpperCase();
      const planId = String(req.body.planId || req.body.plan_id || "").trim();
      if (!code) {
        sendError(res, "Coupon code is required", 400);
        return;
      }

      const validation = await CouponService.validateCoupon(
        code,
        planId,
        req.user.id
      );

      sendSuccess(res, validation);
    } catch (err: any) {
      logger.error("[SubscriptionController.validateCoupon] Error:", err.message || err);
      sendError(res, err.message || "Failed to validate coupon", 500);
    }
  }

  /**
   * POST /api/subscription/calculate-proration
   */
  static async calculateProration(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { newPlanId } = req.body;
      if (!newPlanId) {
        sendError(res, "newPlanId is required", 400);
        return;
      }

      const proration = await SubscriptionService.calculateProration(req.user.id, newPlanId);
      sendSuccess(res, proration);
    } catch (err: any) {
      logger.error("[SubscriptionController.calculateProration] Error:", err.message || err);
      sendError(res, err.message || "Failed to calculate proration", 500);
    }
  }

  /**
   * POST /api/subscription/cancel-autorenew
   */
  static async cancelAutoRenew(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { subscriptionId } = req.body;
      if (!subscriptionId) {
        sendError(res, "Subscription ID is required", 400);
        return;
      }

      const result = await SubscriptionService.cancelAutoRenew(req.user.id, subscriptionId);
      sendSuccess(res, result, result.message || "Auto-renewal cancelled successfully");
    } catch (err: any) {
      logger.error("[SubscriptionController.cancelAutoRenew] Error:", err.message || err);
      sendError(res, err.message || "Failed to cancel auto-renewal", 400);
    }
  }

  /**
   * POST /api/subscription/request-refund
   * User-initiated refund request for a completed payment.
   */
  static async requestRefund(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { paymentId, reason } = req.body;
      if (!paymentId) {
        sendError(res, "Payment ID is required", 400);
        return;
      }
      if (!reason || reason.trim().length < 5) {
        sendError(res, "A detailed refund reason is required (minimum 5 characters)", 400);
        return;
      }

      const result = await SubscriptionService.requestRefund(req.user.id, paymentId, reason);
      sendSuccess(res, result, result.message);
    } catch (err: any) {
      logger.error("[SubscriptionController.requestRefund] Error:", err.message || err);
      sendError(res, err.message || "Failed to submit refund request", 400);
    }
  }

  /**
   * GET /api/subscription/refunds
   * Fetch user refund requests and processed refunds history.
   */
  static async getUserRefunds(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const refunds = await SubscriptionService.getUserRefunds(req.user.id);
      sendSuccess(res, { refunds }, "Refunds retrieved successfully");
    } catch (err: any) {
      logger.error("[SubscriptionController.getUserRefunds] Error:", err.message || err);
      sendError(res, err.message || "Failed to load refund history", 500);
    }
  }

  /**
   * GET /api/subscription/billing-address
   */
  static async getBillingAddress(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }

      const address = await prisma.billing_addresses.findFirst({
        where: { user_id: req.user.id, is_default: true },
      });

      const profile = await prisma.user_profiles.findFirst({
        where: { user_id: req.user.id },
        select: { display_name: true, first_name: true, last_name: true },
      });

      const userData = await prisma.public_users.findUnique({
        where: { id: req.user.id },
        select: { email: true, phone: true },
      });

      let fullName = profile?.display_name || [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") || "User";

      sendSuccess(res, {
        address: address || null,
        userInfo: {
          fullName,
          email: userData?.email || req.user.email,
          phone: userData?.phone || null,
        },
      });
    } catch (err: any) {
      logger.error("[SubscriptionController.getBillingAddress] Error:", err.message || err);
      sendError(res, err.message || "Failed to load billing address", 500);
    }
  }

  /**
   * POST /api/subscription/billing-address
   */
  static async saveBillingAddress(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const addressData = req.body;

      const existing = await prisma.billing_addresses.findFirst({
        where: { user_id: req.user.id, is_default: true },
      });

      let address;
      if (existing) {
        address = await prisma.billing_addresses.update({
          where: { id: existing.id },
          data: {
            street: addressData.street,
            locality: addressData.locality,
            district_city: addressData.district_city || addressData.city,
            state: addressData.state,
            pincode: addressData.pincode,
            is_default: true,
            updated_at: new Date(),
          },
        });
      } else {
        address = await prisma.billing_addresses.create({
          data: {
            user_id: req.user.id,
            street: addressData.street,
            locality: addressData.locality,
            district_city: addressData.district_city || addressData.city,
            state: addressData.state,
            pincode: addressData.pincode,
            is_default: true,
          },
        });
      }

      sendSuccess(res, { address }, "Billing address saved");
    } catch (err: any) {
      logger.error("[SubscriptionController.saveBillingAddress] Error:", err.message || err);
      sendError(res, err.message || "Failed to save billing address", 500);
    }
  }

  /**
   * GET /api/subscription/invoices/:id/pdf
   */
  static async generateInvoicePdf(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { id } = req.params;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      if (!isUuid) {
        sendError(res, "Invoice not found", 404);
        return;
      }

      const invoice = await prisma.billing_invoices.findUnique({
        where: { id },
        include: {
          users: { select: { email: true, phone: true } },
          payments: { select: { gateway_payment_id: true, payment_method: true, amount: true } },
        },
      });

      if (!invoice) {
        sendError(res, "Invoice not found", 404);
        return;
      }

      if (invoice.user_id !== req.user.id && req.user.role !== "admin") {
        sendError(res, "Forbidden", 403);
        return;
      }

      // Generate PDF using pdf-lib
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([595.28, 841.89]); // A4
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      const { height } = page.getSize();
      let y = height - 50;

      page.drawText("TAX INVOICE", { x: 50, y, size: 20, font: boldFont, color: rgb(0.1, 0.1, 0.2) });
      page.drawText(`Invoice No: ${invoice.invoice_id || invoice.id.slice(0, 8)}`, { x: 400, y, size: 10, font });
      y -= 25;

      page.drawText(`Date: ${new Date(invoice.created_at).toLocaleDateString()}`, { x: 400, y, size: 10, font });
      y -= 40;

      page.drawText(`Billed To:`, { x: 50, y, size: 12, font: boldFont });
      y -= 15;
      page.drawText(`Email: ${invoice.users?.email || "N/A"}`, { x: 50, y, size: 10, font });
      y -= 15;
      page.drawText(`Phone: ${invoice.users?.phone || "N/A"}`, { x: 50, y, size: 10, font });
      y -= 40;

      page.drawText(`Description`, { x: 50, y, size: 11, font: boldFont });
      page.drawText(`Amount (INR)`, { x: 450, y, size: 11, font: boldFont });
      y -= 20;

      page.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 1, color: rgb(0.8, 0.8, 0.8) });
      y -= 20;

      page.drawText(`Subscription Plan Assessment Access`, { x: 50, y, size: 10, font });
      page.drawText(`Rs. ${invoice.amount}`, { x: 450, y, size: 10, font });
      y -= 40;

      page.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 1, color: rgb(0.8, 0.8, 0.8) });
      y -= 20;

      page.drawText(`Total Amount Paid:`, { x: 320, y, size: 12, font: boldFont });
      page.drawText(`Rs. ${invoice.amount}`, { x: 450, y, size: 12, font: boldFont, color: rgb(0.1, 0.6, 0.2) });

      const pdfBytes = await pdfDoc.save();

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="Invoice-${invoice.invoice_id || invoice.id.slice(0, 8)}.pdf"`);
      res.status(200).send(Buffer.from(pdfBytes));
    } catch (err: any) {
      logger.error("[SubscriptionController.generateInvoicePdf] Error:", err.message || err);
      sendError(res, err.message || "Failed to generate invoice PDF", 500);
    }
  }

  static async toggleAutoRenew(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user) {
        sendError(res, "Unauthorized", 401);
        return;
      }
      const { subscriptionId, autoRenew } = req.body;
      if (!subscriptionId || typeof autoRenew !== "boolean") {
        sendError(res, "subscriptionId and autoRenew (boolean) are required", 400);
        return;
      }

      const sub = await prisma.user_subscriptions.findUnique({
        where: { id: subscriptionId },
      });

      if (!sub) {
        sendError(res, "Subscription not found", 404);
        return;
      }

      if (sub.user_id !== req.user.id) {
        sendError(res, "Forbidden", 403);
        return;
      }

      if (sub.status !== "active") {
        sendError(res, `Cannot toggle auto-renew on a '${sub.status}' subscription`, 400);
        return;
      }

      const updated = await prisma.user_subscriptions.update({
        where: { id: subscriptionId },
        data: {
          auto_renew: autoRenew,
          updated_at: new Date(),
        },
      });

      sendSuccess(res, {
        id: updated.id,
        autoRenew: updated.auto_renew,
      }, "Auto-renew setting updated");
    } catch (err: any) {
      logger.error("[SubscriptionController.toggleAutoRenew] Error:", err.message || err);
      sendError(res, err.message || "Failed to toggle auto-renew", 500);
    }
  }
}
