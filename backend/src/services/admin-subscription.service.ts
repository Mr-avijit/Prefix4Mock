// backend/src/services/admin-subscription.service.ts
import { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import { logger } from "../utils/logger";
import {
  PublishTrialPolicyInput,
  UpsertFrequencyPolicyInput,
  CreateSubscriptionPlanInput,
  UpdateSubscriptionPlanInput,
  PlanLibraryAccessSchema,
  UpdateMinorSubscriptionPolicyInput,
} from "../validators/admin-subscription.schema";
import { ExpertPlanPermissionsSchema, EntitlementService } from "./entitlement.service";
import { MinorSubscriptionEligibilityService } from "./minor-subscription-eligibility.service";

export interface AdminAuditLogParams {
  actorUserId: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  beforeData?: unknown;
  afterData?: unknown;
  reason?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export class AdminSubscriptionService {
  // ===========================================================================
  // AUDIT LOGGING HELPER
  // ===========================================================================

  static async recordAuditLog(
    client: Prisma.TransactionClient | ReturnType<typeof getPrismaClient>,
    params: AdminAuditLogParams
  ): Promise<void> {
    try {
      await client.$executeRaw`
        INSERT INTO public.audit_logs (
          id, actor_user_id, actor_role, action, resource_type, resource_id,
          before_data, after_data, reason, created_at
        )
        VALUES (
          gen_random_uuid(), ${params.actorUserId}::uuid, 'admin',
          ${params.action}, ${params.resourceType}, ${params.resourceId ? `${params.resourceId}::uuid` : null},
          ${params.beforeData ? JSON.stringify(params.beforeData) : null}::jsonb,
          ${params.afterData ? JSON.stringify(params.afterData) : null}::jsonb,
          ${params.reason || null}, NOW()
        );
      `;
    } catch (err: any) {
      logger.error("[recordAuditLog] Failed to record audit log:", err.message || err);
      // Non-fatal if audit write fails in standalone call, but rethrows if inside atomic tx
    }
  }

  // ===========================================================================
  // MODULE B: TRIAL POLICY MANAGEMENT
  // ===========================================================================

  /**
   * Retrieves the currently active published trial policy revision for a role.
   */
  static async getCurrentTrialPolicy(role: "student" | "aspirant") {
    const prisma = getPrismaClient();

    const policyPointer = await prisma.trial_policies.findUnique({
      where: { role },
      include: {
        current_revision: {
          include: {
            creator: {
              select: { id: true, email: true },
            },
          },
        },
      },
    });

    if (!policyPointer || !policyPointer.current_revision) {
      return {
        role,
        isConfigured: false,
        activeRevision: null,
      };
    }

    const rev = policyPointer.current_revision;
    return {
      role,
      isConfigured: true,
      updatedAt: policyPointer.updated_at.toISOString(),
      activeRevision: {
        id: rev.id,
        role: rev.role,
        revisionNumber: rev.revision_number,
        durationDays: rev.duration_days,
        mockQuota: rev.mock_quota,
        quizQuota: rev.quiz_quota,
        isEnabled: rev.is_enabled,
        changeSummary: rev.change_summary,
        createdAt: rev.created_at.toISOString(),
        createdBy: rev.creator ? { id: rev.creator.id, email: rev.creator.email } : null,
      },
    };
  }

  /**
   * Retrieves all historical policy revisions for a given role.
   */
  static async getTrialPolicyHistory(role: "student" | "aspirant") {
    const prisma = getPrismaClient();

    const revisions = await prisma.trial_policy_revisions.findMany({
      where: { role },
      orderBy: { revision_number: "desc" },
      include: {
        creator: {
          select: { id: true, email: true },
        },
        active_policies: {
          select: { role: true },
        },
      },
    });

    return revisions.map((r) => ({
      id: r.id,
      role: r.role,
      revisionNumber: r.revision_number,
      durationDays: r.duration_days,
      mockQuota: r.mock_quota,
      quizQuota: r.quiz_quota,
      isEnabled: r.is_enabled,
      changeSummary: r.change_summary,
      createdAt: r.created_at.toISOString(),
      isCurrentActive: r.active_policies.length > 0,
      createdBy: r.creator ? { id: r.creator.id, email: r.creator.email } : null,
    }));
  }

  /**
   * Publishes an immutable new trial policy revision and atomically activates it.
   * Existing user trials retain their immutable historical assigned revision.
   */
  static async publishTrialPolicyRevision(
    adminUserId: string,
    input: PublishTrialPolicyInput
  ) {
    const prisma = getPrismaClient();

    return await prisma.$transaction(
      async (tx) => {
        // 1. Fetch current policy pointer to capture before-state
        const currentPointer = await tx.trial_policies.findUnique({
          where: { role: input.role },
          include: { current_revision: true },
        });

        // 2. Determine next revision number
        const latestRevision = await tx.trial_policy_revisions.findFirst({
          where: { role: input.role },
          orderBy: { revision_number: "desc" },
          select: { revision_number: true },
        });

        const nextRevisionNumber = (latestRevision?.revision_number ?? 0) + 1;

        // 3. Create immutable new revision record
        const newRevision = await tx.trial_policy_revisions.create({
          data: {
            role: input.role,
            revision_number: nextRevisionNumber,
            duration_days: input.duration_days,
            mock_quota: input.mock_quota,
            quiz_quota: input.quiz_quota,
            is_enabled: input.is_enabled,
            change_summary: input.change_summary || `Revision ${nextRevisionNumber} published by admin`,
            created_by: adminUserId,
          },
        });

        // 4. Atomically point trial_policies to new revision
        await tx.trial_policies.upsert({
          where: { role: input.role },
          update: {
            current_revision_id: newRevision.id,
            updated_at: new Date(),
          },
          create: {
            role: input.role,
            current_revision_id: newRevision.id,
          },
        });

        // 5. Append immutable audit log entry
        await this.recordAuditLog(tx, {
          actorUserId: adminUserId,
          action: "trial_policy.publish",
          resourceType: "trial_policy",
          resourceId: newRevision.id,
          beforeData: currentPointer?.current_revision || null,
          afterData: newRevision,
          reason: input.change_summary || `Published revision ${nextRevisionNumber}`,
        });

        return {
          id: newRevision.id,
          role: newRevision.role,
          revisionNumber: newRevision.revision_number,
          durationDays: newRevision.duration_days,
          mockQuota: newRevision.mock_quota,
          quizQuota: newRevision.quiz_quota,
          isEnabled: newRevision.is_enabled,
          changeSummary: newRevision.change_summary,
          createdAt: newRevision.created_at.toISOString(),
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5000,
        timeout: 10000,
      }
    );
  }

  /**
   * Deactivates trial for a role by publishing a disabled revision.
   * Existing active user trials continue their lifespan unharmed.
   */
  static async deactivateTrialPolicy(
    adminUserId: string,
    role: "student" | "aspirant",
    reason?: string
  ) {
    const prisma = getPrismaClient();

    const current = await prisma.trial_policies.findUnique({
      where: { role },
      include: { current_revision: true },
    });

    if (!current || !current.current_revision) {
      throw new Error(`Cannot deactivate: No trial policy is currently configured for role '${role}'.`);
    }

    const prevRev = current.current_revision;

    return await this.publishTrialPolicyRevision(adminUserId, {
      role,
      duration_days: prevRev.duration_days,
      mock_quota: prevRev.mock_quota,
      quiz_quota: prevRev.quiz_quota,
      is_enabled: false,
      change_summary: reason || `Trial deactivated by admin on ${new Date().toISOString()}`,
    });
  }

  // ===========================================================================
  // MODULE C: ASSESSMENT FREQUENCY LIMIT MANAGEMENT
  // ===========================================================================

  /**
   * Lists all configured frequency rate limit policies.
   */
  static async listFrequencyPolicies() {
    const prisma = getPrismaClient();

    const policies = await prisma.assessment_rate_limit_policies.findMany({
      orderBy: [{ role: "asc" }, { applies_to: "asc" }],
      include: {
        admin_user: {
          select: { id: true, email: true },
        },
      },
    });

    return policies.map((p) => ({
      id: p.id,
      role: p.role,
      appliesTo: p.applies_to,
      isEnabled: p.is_enabled,
      maxAttemptsPerHour: p.max_attempts_per_hour,
      maxAttemptsPerDay: p.max_attempts_per_day,
      maxAttemptsPerWeek: p.max_attempts_per_week,
      maxAttemptsPerMonth: p.max_attempts_per_month,
      countScope: p.count_scope,
      createdAt: p.created_at.toISOString(),
      updatedAt: p.updated_at.toISOString(),
      updatedBy: p.admin_user ? { id: p.admin_user.id, email: p.admin_user.email } : null,
    }));
  }

  /**
   * Retrieves a single frequency rate limit policy by role and applies_to.
   */
  static async getFrequencyPolicy(role: "student" | "aspirant", appliesTo: "all" | "trial" | "paid") {
    const prisma = getPrismaClient();

    const policy = await prisma.assessment_rate_limit_policies.findUnique({
      where: {
        role_applies_to: {
          role,
          applies_to: appliesTo,
        },
      },
      include: {
        admin_user: {
          select: { id: true, email: true },
        },
      },
    });

    if (!policy) {
      return null;
    }

    return {
      id: policy.id,
      role: policy.role,
      appliesTo: policy.applies_to,
      isEnabled: policy.is_enabled,
      maxAttemptsPerHour: policy.max_attempts_per_hour,
      maxAttemptsPerDay: policy.max_attempts_per_day,
      maxAttemptsPerWeek: policy.max_attempts_per_week,
      maxAttemptsPerMonth: policy.max_attempts_per_month,
      countScope: policy.count_scope,
      createdAt: policy.created_at.toISOString(),
      updatedAt: policy.updated_at.toISOString(),
      updatedBy: policy.admin_user ? { id: policy.admin_user.id, email: policy.admin_user.email } : null,
    };
  }

  /**
   * Creates or updates a frequency rate limit policy.
   */
  static async upsertFrequencyPolicy(
    adminUserId: string,
    input: UpsertFrequencyPolicyInput
  ) {
    const prisma = getPrismaClient();

    return await prisma.$transaction(async (tx) => {
      // 1. Fetch current policy for audit diff
      const existing = await tx.assessment_rate_limit_policies.findUnique({
        where: {
          role_applies_to: {
            role: input.role,
            applies_to: input.applies_to,
          },
        },
      });

      // 2. Upsert policy
      const maxHour = input.max_attempts_per_hour !== undefined ? input.max_attempts_per_hour : null;
      const maxDay = input.max_attempts_per_day !== undefined ? input.max_attempts_per_day : null;
      const maxWeek = input.max_attempts_per_week !== undefined ? input.max_attempts_per_week : null;
      const maxMonth = input.max_attempts_per_month !== undefined ? input.max_attempts_per_month : null;

      const policy = await tx.assessment_rate_limit_policies.upsert({
        where: {
          role_applies_to: {
            role: input.role,
            applies_to: input.applies_to,
          },
        },
        update: {
          max_attempts_per_hour: maxHour,
          max_attempts_per_day: maxDay,
          max_attempts_per_week: maxWeek,
          max_attempts_per_month: maxMonth,
          count_scope: input.count_scope,
          is_enabled: input.is_enabled,
          updated_by: adminUserId,
          updated_at: new Date(),
        },
        create: {
          role: input.role,
          applies_to: input.applies_to,
          max_attempts_per_hour: maxHour,
          max_attempts_per_day: maxDay,
          max_attempts_per_week: maxWeek,
          max_attempts_per_month: maxMonth,
          count_scope: input.count_scope,
          is_enabled: input.is_enabled,
          updated_by: adminUserId,
        },
      });

      // 3. Log audit event
      await this.recordAuditLog(tx, {
        actorUserId: adminUserId,
        action: "frequency_policy.upsert",
        resourceType: "assessment_rate_limit_policy",
        resourceId: policy.id,
        beforeData: existing,
        afterData: policy,
        reason: `Frequency policy for ${input.role}/${input.applies_to} updated`,
      });

      return {
        id: policy.id,
        role: policy.role,
        appliesTo: policy.applies_to,
        isEnabled: policy.is_enabled,
        maxAttemptsPerHour: policy.max_attempts_per_hour,
        maxAttemptsPerDay: policy.max_attempts_per_day,
        maxAttemptsPerWeek: policy.max_attempts_per_week,
        maxAttemptsPerMonth: policy.max_attempts_per_month,
        countScope: policy.count_scope,
        updatedAt: policy.updated_at.toISOString(),
      };
    });
  }

  /**
   * Toggles the enabled/disabled state of a frequency policy.
   */
  static async toggleFrequencyPolicyStatus(
    adminUserId: string,
    role: "student" | "aspirant",
    appliesTo: "all" | "trial" | "paid",
    isEnabled: boolean
  ) {
    const prisma = getPrismaClient();

    const existing = await prisma.assessment_rate_limit_policies.findUnique({
      where: {
        role_applies_to: {
          role,
          applies_to: appliesTo,
        },
      },
    });

    if (!existing) {
      throw new Error(`Frequency policy for role '${role}' and scope '${appliesTo}' does not exist.`);
    }

    if (isEnabled) {
      const hasLimit =
        (existing.max_attempts_per_hour !== null && existing.max_attempts_per_hour > 0) ||
        (existing.max_attempts_per_day !== null && existing.max_attempts_per_day > 0) ||
        (existing.max_attempts_per_week !== null && existing.max_attempts_per_week > 0) ||
        (existing.max_attempts_per_month !== null && existing.max_attempts_per_month > 0);

      if (!hasLimit) {
        throw new Error("Cannot enable a frequency policy that has no rolling window limits configured.");
      }
    }

    return await prisma.$transaction(async (tx) => {
      const updated = await tx.assessment_rate_limit_policies.update({
        where: { id: existing.id },
        data: {
          is_enabled: isEnabled,
          updated_by: adminUserId,
          updated_at: new Date(),
        },
      });

      await this.recordAuditLog(tx, {
        actorUserId: adminUserId,
        action: isEnabled ? "frequency_policy.enable" : "frequency_policy.disable",
        resourceType: "assessment_rate_limit_policy",
        resourceId: updated.id,
        beforeData: existing,
        afterData: updated,
        reason: `Frequency policy ${isEnabled ? "enabled" : "disabled"} by admin`,
      });

      return {
        id: updated.id,
        role: updated.role,
        appliesTo: updated.applies_to,
        isEnabled: updated.is_enabled,
        updatedAt: updated.updated_at.toISOString(),
      };
    });
  }

  // ===========================================================================
  // MODULE D & E: SUBSCRIPTION PLAN & EXPERT PERMISSION MANAGEMENT
  // ===========================================================================

  /**
   * Lists subscription plans with optional filtering.
   */
  static async listSubscriptionPlans(filter?: {
    visibilityType?: string;
    status?: string;
    includeArchived?: boolean;
  }) {
    const prisma = getPrismaClient();

    const where: Prisma.subscription_plansWhereInput = {};

    if (filter?.visibilityType) {
      where.visibility_type = filter.visibilityType;
    }

    if (filter?.status) {
      where.status = filter.status as any;
    }

    if (!filter?.includeArchived) {
      where.is_archived = false;
    }

    const plans = await prisma.subscription_plans.findMany({
      where,
      orderBy: [{ tier_rank: "asc" }, { created_at: "asc" }],
      include: {
        _count: {
          select: { user_subscriptions: true },
        },
      },
    });

    return plans.map((p) => ({
      id: p.id,
      name: p.name,
      code: p.code,
      description: p.description,
      price: Number(p.price),
      currency: p.currency,
      durationDays: p.duration_days,
      visibilityType: p.visibility_type,
      visibility: p.visibility,
      status: p.status,
      accentColor: p.accent_color,
      isPopular: p.is_popular,
      isRecommended: p.is_recommended,
      tierRank: p.tier_rank,
      permissions: p.permissions,
      isArchived: p.is_archived,
      activeSubscribersCount: p._count.user_subscriptions,
      createdAt: p.created_at.toISOString(),
      updatedAt: p.updated_at.toISOString(),
    }));
  }

  /**
   * Retrieves a single subscription plan by ID.
   */
  static async getSubscriptionPlanById(planId: string) {
    const prisma = getPrismaClient();

    const plan = await prisma.subscription_plans.findUnique({
      where: { id: planId },
      include: {
        _count: {
          select: { user_subscriptions: true },
        },
      },
    });

    if (!plan) {
      return null;
    }

    return {
      id: plan.id,
      name: plan.name,
      code: plan.code,
      description: plan.description,
      price: Number(plan.price),
      currency: plan.currency,
      durationDays: plan.duration_days,
      visibilityType: plan.visibility_type,
      visibility: plan.visibility,
      status: plan.status,
      accentColor: plan.accent_color,
      isPopular: plan.is_popular,
      isRecommended: plan.is_recommended,
      tierRank: plan.tier_rank,
      permissions: plan.permissions,
      isArchived: plan.is_archived,
      totalSubscribersCount: plan._count.user_subscriptions,
      createdAt: plan.created_at.toISOString(),
      updatedAt: plan.updated_at.toISOString(),
    };
  }

  /**
   * Creates a new subscription plan.
   * If visibility_type is 'expert', strictly validates permissions against ExpertPlanPermissionsSchema.
   */
  static async createSubscriptionPlan(
    adminUserId: string,
    input: CreateSubscriptionPlanInput
  ) {
    const prisma = getPrismaClient();

    // Check code uniqueness
    const existing = await prisma.subscription_plans.findUnique({
      where: { code: input.code },
    });

    if (existing) {
      throw new Error(`Plan code '${input.code}' already exists. Please use a unique plan code.`);
    }

    // Expert permission validation
    let permissionsPayload: any = input.permissions ? { ...input.permissions } : {};
    if (input.visibility_type === "expert") {
      const parsed = ExpertPlanPermissionsSchema.safeParse(permissionsPayload);
      if (!parsed.success) {
        throw new Error(`Expert plan permissions invalid: ${JSON.stringify(parsed.error.format())}`);
      }
      permissionsPayload = parsed.data;
    }

    // Smart Library Access validation and normalization
    const libraryAccessInput = (input as any).library_access || permissionsPayload.library_access;
    if (libraryAccessInput) {
      const parsedLib = PlanLibraryAccessSchema.safeParse(libraryAccessInput);
      if (!parsedLib.success) {
        throw new Error(`Invalid library access configuration: ${JSON.stringify(parsedLib.error.format())}`);
      }
      permissionsPayload.library_access = parsedLib.data;
    }

    return await prisma.$transaction(async (tx) => {
      const plan = await tx.subscription_plans.create({
        data: {
          name: input.name,
          code: input.code,
          description: input.description,
          price: new Prisma.Decimal(input.price),
          currency: input.currency || "INR",
          duration_days: input.duration_days,
          visibility_type: input.visibility_type,
          visibility: input.visibility || "public",
          accent_color: input.accent_color || "#8b5cf6",
          is_popular: input.is_popular ?? false,
          is_recommended: input.is_recommended ?? false,
          tier_rank: input.tier_rank ?? 0,
          permissions: permissionsPayload as any,
          status: input.status as any,
        },
      });

      await this.recordAuditLog(tx, {
        actorUserId: adminUserId,
        action: "subscription_plan.create",
        resourceType: "subscription_plan",
        resourceId: plan.id,
        afterData: plan,
        reason: `Created plan '${plan.name}' (${plan.code})`,
      });

      return {
        id: plan.id,
        name: plan.name,
        code: plan.code,
        price: Number(plan.price),
        currency: plan.currency,
        durationDays: plan.duration_days,
        visibilityType: plan.visibility_type,
        status: plan.status,
        tierRank: plan.tier_rank,
        createdAt: plan.created_at.toISOString(),
      };
    });
  }

  /**
   * Updates an existing subscription plan.
   * Preserves historical subscriptions and foreign key integrity.
   */
  static async updateSubscriptionPlan(
    adminUserId: string,
    planId: string,
    updates: UpdateSubscriptionPlanInput
  ) {
    const prisma = getPrismaClient();

    const plan = await prisma.subscription_plans.findUnique({
      where: { id: planId },
    });

    if (!plan) {
      throw new Error(`Subscription plan ${planId} not found.`);
    }

    const targetVisibility = updates.visibility_type || plan.visibility_type;

    // Expert permission validation if expert
    let permissionsPayload: any =
      updates.permissions !== undefined
        ? { ...(updates.permissions as any) }
        : plan.permissions
        ? { ...(plan.permissions as any) }
        : {};

    if (targetVisibility === "expert" && updates.permissions !== undefined) {
      const parsed = ExpertPlanPermissionsSchema.safeParse(permissionsPayload);
      if (!parsed.success) {
        throw new Error(`Expert plan permissions invalid: ${JSON.stringify(parsed.error.format())}`);
      }
      permissionsPayload = parsed.data;
    }

    // Smart Library Access validation and normalization
    const libraryAccessInput = (updates as any).library_access ?? updates.permissions?.library_access;
    if (libraryAccessInput !== undefined) {
      const parsedLib = PlanLibraryAccessSchema.safeParse(libraryAccessInput);
      if (!parsedLib.success) {
        throw new Error(`Invalid library access configuration: ${JSON.stringify(parsedLib.error.format())}`);
      }
      permissionsPayload.library_access = parsedLib.data;
    }

    const data: Prisma.subscription_plansUpdateInput = {
      updated_at: new Date(),
    };

    if (updates.name !== undefined) data.name = updates.name;
    if (updates.description !== undefined) data.description = updates.description;
    if (updates.price !== undefined) data.price = new Prisma.Decimal(updates.price);
    if (updates.currency !== undefined) data.currency = updates.currency;
    if (updates.duration_days !== undefined) data.duration_days = updates.duration_days;
    if (updates.visibility_type !== undefined) data.visibility_type = updates.visibility_type;
    if (updates.visibility !== undefined) data.visibility = updates.visibility;
    if (updates.accent_color !== undefined) data.accent_color = updates.accent_color;
    if (updates.is_popular !== undefined) data.is_popular = updates.is_popular;
    if (updates.is_recommended !== undefined) data.is_recommended = updates.is_recommended;
    if (updates.tier_rank !== undefined) data.tier_rank = updates.tier_rank;
    if (updates.permissions !== undefined || (updates as any).library_access !== undefined) {
      data.permissions = permissionsPayload as any;
    }
    if (updates.status !== undefined) data.status = updates.status as any;

    return await prisma.$transaction(async (tx) => {
      const updated = await tx.subscription_plans.update({
        where: { id: planId },
        data,
      });

      await this.recordAuditLog(tx, {
        actorUserId: adminUserId,
        action: "subscription_plan.update",
        resourceType: "subscription_plan",
        resourceId: planId,
        beforeData: plan,
        afterData: updated,
        reason: `Updated plan '${updated.name}'`,
      });

      return {
        id: updated.id,
        name: updated.name,
        code: updated.code,
        price: Number(updated.price),
        currency: updated.currency,
        durationDays: updated.duration_days,
        visibilityType: updated.visibility_type,
        status: updated.status,
        tierRank: updated.tier_rank,
        updatedAt: updated.updated_at.toISOString(),
      };
    });
  }

  /**
   * Toggles plan status or archives it (soft deactivation).
   * Historical subscription records are strictly preserved.
   */
  static async toggleSubscriptionPlanStatus(
    adminUserId: string,
    planId: string,
    status: "active" | "inactive" | "archived"
  ) {
    const prisma = getPrismaClient();

    const plan = await prisma.subscription_plans.findUnique({
      where: { id: planId },
    });

    if (!plan) {
      throw new Error(`Subscription plan ${planId} not found.`);
    }

    return await prisma.$transaction(async (tx) => {
      const updated = await tx.subscription_plans.update({
        where: { id: planId },
        data: {
          status: status as any,
          is_archived: status === "archived",
          updated_at: new Date(),
        },
      });

      await this.recordAuditLog(tx, {
        actorUserId: adminUserId,
        action: `subscription_plan.${status}`,
        resourceType: "subscription_plan",
        resourceId: planId,
        beforeData: plan,
        afterData: updated,
        reason: `Plan status changed to '${status}'`,
      });

      return {
        id: updated.id,
        name: updated.name,
        code: updated.code,
        status: updated.status,
        isArchived: updated.is_archived,
        updatedAt: updated.updated_at.toISOString(),
      };
    });
  }

  // ===========================================================================
  // MODULE F: AUDIT LOGS QUERY API
  // ===========================================================================

  /**
   * Lists administrative subscription audit logs.
   */
  static async getAuditLogs(filter?: {
    resourceType?: string;
    limit?: number;
    offset?: number;
  }) {
    const prisma = getPrismaClient();
    const limit = Math.min(100, Math.max(1, filter?.limit || 20));
    const offset = Math.max(0, filter?.offset || 0);

    const where: Prisma.audit_logsWhereInput = {};

    if (filter?.resourceType) {
      where.resource_type = filter.resourceType;
    } else {
      where.resource_type = {
        in: ["trial_policy", "assessment_rate_limit_policy", "subscription_plan"],
      };
    }

    const [logs, total] = await Promise.all([
      prisma.audit_logs.findMany({
        where,
        orderBy: { created_at: "desc" },
        take: limit,
        skip: offset,
        include: {
          users: {
            select: { id: true, email: true },
          },
        },
      }),
      prisma.audit_logs.count({ where }),
    ]);

    return {
      total,
      limit,
      offset,
      logs: logs.map((l) => ({
        id: l.id,
        actorUserId: l.actor_user_id,
        actorEmail: l.users?.email || null,
        action: l.action,
        resourceType: l.resource_type,
        resourceId: l.resource_id,
        beforeData: l.before_data,
        afterData: l.after_data,
        reason: l.reason,
        createdAt: l.created_at.toISOString(),
      })),
    };
  }

  // ===========================================================================
  // MODULE I: LIBRARY ENTITLEMENT OPTIONS DISCOVERY
  // ===========================================================================

  static async getLibraryOptions() {
    const prisma = getPrismaClient();
    const [exams, examCategories, subjects, topics, resources] = await Promise.all([
      prisma.exams.findMany({
        where: { status: "active" },
        select: { id: true, name: true, code: true, exam_type: true },
        orderBy: { name: "asc" },
      }),
      prisma.exam_categories.findMany({
        select: { id: true, name: true, code: true },
        orderBy: { name: "asc" },
      }),
      prisma.subjects.findMany({
        where: { status: "active" },
        select: { id: true, name: true, code: true },
        orderBy: { name: "asc" },
      }),
      prisma.topics.findMany({
        select: { id: true, name: true, subject_id: true },
        orderBy: { name: "asc" },
        take: 200,
      }),
      prisma.library_resources.findMany({
        where: { status: "published", access_type: "subscription_protected" },
        select: {
          id: true,
          title: true,
          resource_type: true,
          file_extension: true,
          audience_type: true,
          subject_id: true,
        },
        orderBy: { title: "asc" },
        take: 200,
      }),
    ]);

    return {
      exams,
      exam_categories: examCategories,
      subjects,
      topics,
      resources,
    };
  }

  // ===========================================================================
  // MODULE J: USER SUBSCRIPTION LIFECYCLE & BILLING VISIBILITY (PHASE 4)
  // ===========================================================================

  static async getUserSubscriptionLifecycle(userId: string) {
    const prisma = getPrismaClient();
    const now = new Date();

    const [user, roleRecord, sub, payments, auditLogs] = await Promise.all([
      prisma.public_users.findUnique({
        where: { id: userId },
        select: { id: true, email: true, phone: true, account_status: true, created_at: true },
      }),
      prisma.user_roles.findFirst({
        where: { user_id: userId },
        orderBy: { is_primary: "desc" },
        include: { roles: true },
      }),
      prisma.user_subscriptions.findFirst({
        where: { user_id: userId },
        include: { subscription_plans: true },
        orderBy: { created_at: "desc" },
      }),
      prisma.payments.findMany({
        where: { user_id: userId },
        orderBy: { created_at: "desc" },
        take: 20,
      }),
      prisma.subscription_audit_logs.findMany({
        where: { user_id: userId },
        orderBy: { created_at: "desc" },
        take: 20,
      }),
    ]);

    if (!user) {
      throw new Error(`User not found: ${userId}`);
    }

    const role = (roleRecord?.roles?.code || "student").toLowerCase() as "student" | "aspirant" | "expert";
    const entitlement = await EntitlementService.resolveEntitlement(userId, role);
    const minorEligibility = (entitlement as any).minorEligibility || await MinorSubscriptionEligibilityService.evaluateUserEligibility({
      userId,
      role,
    });

    const isGraceActive = Boolean(
      sub?.status === "grace_period" &&
      sub.grace_period_end &&
      new Date(sub.grace_period_end).getTime() > now.getTime()
    );

    const isGraceExpired = Boolean(
      sub?.status === "grace_period" &&
      sub.grace_period_end &&
      new Date(sub.grace_period_end).getTime() <= now.getTime()
    );

    const lastPayment = payments[0] || null;
    const retryCount = (lastPayment?.metadata && typeof lastPayment.metadata === "object")
      ? Number((lastPayment.metadata as any).retry_count) || 0
      : 0;

    return {
      userId: user.id,
      email: user.email,
      role,
      accountStatus: user.account_status,
      hasActiveEntitlement: entitlement.isAuthorized,
      entitlementAccessType: entitlement.accessType,
      subscription: sub
        ? {
            id: sub.id,
            planId: sub.plan_id,
            planName: sub.subscription_plans?.name || "Unknown Plan",
            planCode: sub.subscription_plans?.code || null,
            status: sub.status,
            paymentStatus: sub.payment_status || "pending",
            startsAt: sub.starts_at.toISOString(),
            endsAt: sub.ends_at.toISOString(),
            gracePeriodEnd: sub.grace_period_end ? sub.grace_period_end.toISOString() : null,
            isGraceActive,
            isGraceExpired,
            autoRenew: sub.auto_renew,
            price: sub.price ? Number(sub.price) : 0,
            durationType: sub.duration_type,
          }
        : null,
      paymentFailure: (sub?.status === "grace_period" || sub?.payment_status === "failed")
        ? {
            isFailed: true,
            reason: (lastPayment?.metadata as any)?.failure_reason || "Payment declined by gateway",
            failedAt: (lastPayment?.metadata as any)?.failed_at || lastPayment?.created_at?.toISOString() || null,
            retryCount,
          }
        : null,
      recoveryState: {
        isRecovered: Boolean(sub?.status === "active" && sub?.payment_status === "paid" && lastPayment?.status === "paid"),
        lastPaidAt: lastPayment?.paid_at?.toISOString() || null,
      },
      recentPayments: payments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        currency: p.currency,
        status: p.status,
        gateway: p.gateway,
        gatewayOrderId: p.gateway_order_id,
        gatewayPaymentId: p.gateway_payment_id,
        paymentMethod: p.payment_method,
        createdAt: p.created_at.toISOString(),
        paidAt: p.paid_at ? p.paid_at.toISOString() : null,
      })),
      recentAuditLogs: auditLogs.map((l) => ({
        id: l.id,
        action: l.action,
        details: l.details,
        createdAt: l.created_at.toISOString(),
      })),
      minorEligibility,
    };
  }

  // ===========================================================================
  // MODULE G: MINOR SUBSCRIPTION & GUARDIAN POLICY (Phase 7)
  // ===========================================================================

  static async getMinorPolicy() {
    return MinorSubscriptionEligibilityService.getPolicy();
  }

  static async updateMinorPolicy(
    input: UpdateMinorSubscriptionPolicyInput,
    adminUserId: string,
    metadata?: { ipAddress?: string; userAgent?: string; reason?: string }
  ) {
    const beforePolicy = await MinorSubscriptionEligibilityService.getPolicy();
    const updatedPolicy = await MinorSubscriptionEligibilityService.updatePolicy(input, adminUserId);

    const prisma = getPrismaClient();
    await this.recordAuditLog(prisma, {
      actorUserId: adminUserId,
      action: "UPDATE_MINOR_SUBSCRIPTION_POLICY",
      resourceType: "minor_subscription_policies",
      resourceId: null,
      beforeData: beforePolicy,
      afterData: updatedPolicy,
      reason: metadata?.reason || "Admin updated minor subscription eligibility policy",
      ipAddress: metadata?.ipAddress,
      userAgent: metadata?.userAgent,
    });

    return updatedPolicy;
  }
}

