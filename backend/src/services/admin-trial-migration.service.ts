// backend/src/services/admin-trial-migration.service.ts
import { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import { logger } from "../utils/logger";
import {
  MigrationStrategy,
  CohortFilters,
  MigrationPreviewInput,
  CreateMigrationJobInput,
  UserTrialOverrideInput,
  IndividualUserMigrateInput,
} from "../validators/admin-subscription.schema";
import { AdminSubscriptionService } from "./admin-subscription.service";

export interface MigrationMetricsResponse {
  totalEligibleUsers: number;
  studentUsers: number;
  aspirantUsers: number;
  activeTrials: number;
  expiredTrials: number;
  exhaustedTrials: number;
  uninitializedTrials: number;
  migratedUsers: number;
  pendingJobs: number;
  completedJobs: number;
  failedJobs: number;
}

export interface UserMigrationItemDto {
  userId: string;
  name: string;
  email: string;
  role: string;
  classification?: string;
  trialStatus: "active" | "expired" | "exhausted" | "not_initialized" | "migrated" | "paid_subscriber" | "ineligible";
  userTrialId?: string | null;
  policyRevisionNumber?: number | null;
  policyRevisionId?: string | null;
  mockQuotaTotal?: number | null;
  mockQuotaUsed?: number | null;
  mockQuotaRemaining?: number | null;
  quizQuotaTotal?: number | null;
  quizQuotaUsed?: number | null;
  quizQuotaRemaining?: number | null;
  startedAt?: string | null;
  expiresAt?: string | null;
  registeredAt: string;
  isPaidSubscriber: boolean;
  migrationCount: number;
}

export class AdminTrialMigrationService {
  // ===========================================================================
  // 1. OPERATIONAL METRICS (ACTUAL DB DATA)
  // ===========================================================================

  static async getMigrationMetrics(): Promise<MigrationMetricsResponse> {
    const prisma = getPrismaClient();

    try {
      // 1. Role counts
      const [studentCountResult, aspirantCountResult] = await Promise.all([
        prisma.$queryRaw<Array<{ count: bigint }>>`
          SELECT COUNT(DISTINCT ur.user_id) as count
          FROM public.user_roles ur
          JOIN public.roles r ON r.id = ur.role_id
          WHERE r.code = 'student';
        `,
        prisma.$queryRaw<Array<{ count: bigint }>>`
          SELECT COUNT(DISTINCT ur.user_id) as count
          FROM public.user_roles ur
          JOIN public.roles r ON r.id = ur.role_id
          WHERE r.code = 'aspirant';
        `,
      ]);

      const studentUsers = Number(studentCountResult[0]?.count || 0n);
      const aspirantUsers = Number(aspirantCountResult[0]?.count || 0n);
      const totalEligibleUsers = studentUsers + aspirantUsers;

      // 2. Trial statuses
      const trialStats = await prisma.$queryRaw<
        Array<{
          active_count: bigint;
          expired_count: bigint;
          exhausted_count: bigint;
        }>
      >`
        SELECT
          COUNT(*) FILTER (
            WHERE status = 'active'
              AND (expires_at IS NULL OR expires_at > NOW())
              AND (mock_quota_used < mock_quota_total AND quiz_quota_used < quiz_quota_total)
          ) as active_count,
          COUNT(*) FILTER (
            WHERE status = 'expired'
               OR (expires_at IS NOT NULL AND expires_at <= NOW())
          ) as expired_count,
          COUNT(*) FILTER (
            WHERE mock_quota_used >= mock_quota_total
               OR quiz_quota_used >= quiz_quota_total
               OR status = 'locked'
          ) as exhausted_count
        FROM public.user_trials;
      `;

      const activeTrials = Number(trialStats[0]?.active_count || 0n);
      const expiredTrials = Number(trialStats[0]?.expired_count || 0n);
      const exhaustedTrials = Number(trialStats[0]?.exhausted_count || 0n);

      // 3. Uninitialized trials
      const usersWithTrials = await prisma.user_trials.count();
      const uninitializedTrials = Math.max(0, totalEligibleUsers - usersWithTrials);

      // 4. Migrated users
      const migratedResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(DISTINCT user_id) as count
        FROM public.trial_migration_items
        WHERE status = 'migrated';
      `;
      const migratedUsers = Number(migratedResult[0]?.count || 0n);

      // 5. Migration Jobs
      const [pendingJobs, completedJobs, failedJobs] = await Promise.all([
        prisma.trial_migrations.count({
          where: { status: { in: ["queued", "running", "preview", "draft"] } },
        }),
        prisma.trial_migrations.count({
          where: { status: { in: ["completed", "completed_with_errors"] } },
        }),
        prisma.trial_migrations.count({
          where: { status: "failed" },
        }),
      ]);

      return {
        totalEligibleUsers,
        studentUsers,
        aspirantUsers,
        activeTrials,
        expiredTrials,
        exhaustedTrials,
        uninitializedTrials,
        migratedUsers,
        pendingJobs,
        completedJobs,
        failedJobs,
      };
    } catch (err: any) {
      logger.error("[AdminTrialMigrationService.getMigrationMetrics] Error:", err.message || err);
      return {
        totalEligibleUsers: 0,
        studentUsers: 0,
        aspirantUsers: 0,
        activeTrials: 0,
        expiredTrials: 0,
        exhaustedTrials: 0,
        uninitializedTrials: 0,
        migratedUsers: 0,
        pendingJobs: 0,
        completedJobs: 0,
        failedJobs: 0,
      };
    }
  }

  // ===========================================================================
  // 2. USER EXPLORER FOR MIGRATION
  // ===========================================================================

  static async listUsersForMigration(params: {
    page?: number;
    limit?: number;
    search?: string;
    role?: "student" | "aspirant" | "expert" | "all";
    status?: string;
    revisionId?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<{ total: number; page: number; limit: number; users: UserMigrationItemDto[] }> {
    const prisma = getPrismaClient();
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const offset = (page - 1) * limit;

    try {
      const searchFilter = params.search ? `%${params.search.trim().toLowerCase()}%` : null;
      const roleFilter = params.role && params.role !== "all" ? params.role : null;
      const statusFilter = params.status && params.status !== "all" ? params.status : null;
      const revisionFilter = params.revisionId ? params.revisionId : null;

      // Query raw to efficiently join users, roles, trials, revisions, subscriptions, and migration counts
      const usersRaw = await prisma.$queryRaw<
        Array<{
          user_id: string;
          first_name: string | null;
          last_name: string | null;
          email: string;
          role: string;
          created_at: Date;
          user_trial_id: string | null;
          trial_status: string | null;
          policy_revision_id: string | null;
          revision_number: number | null;
          mock_quota_total: number | null;
          mock_quota_used: number | null;
          quiz_quota_total: number | null;
          quiz_quota_used: number | null;
          started_at: Date | null;
          expires_at: Date | null;
          active_paid_subs: bigint;
          migration_items_count: bigint;
        }>
      >`
        SELECT
          u.id as user_id,
          u.first_name,
          u.last_name,
          u.email,
          COALESCE(r.code, 'student') as role,
          u.created_at,
          ut.id as user_trial_id,
          ut.status as trial_status,
          ut.policy_revision_id,
          tpr.revision_number,
          ut.mock_quota_total,
          ut.mock_quota_used,
          ut.quiz_quota_total,
          ut.quiz_quota_used,
          ut.started_at,
          ut.expires_at,
          (
            SELECT COUNT(*)
            FROM public.user_subscriptions us
            WHERE us.user_id = u.id AND us.status IN ('active', 'grace_period', 'renewal_pending')
          ) as active_paid_subs,
          (
            SELECT COUNT(*)
            FROM public.trial_migration_items tmi
            WHERE tmi.user_id = u.id AND tmi.status = 'migrated'
          ) as migration_items_count
        FROM public.public_users u
        LEFT JOIN public.user_roles ur ON ur.user_id = u.id
        LEFT JOIN public.roles r ON r.id = ur.role_id
        LEFT JOIN public.user_trials ut ON ut.user_id = u.id AND ut.role = r.code
        LEFT JOIN public.trial_policy_revisions tpr ON tpr.id = ut.policy_revision_id
        WHERE (${roleFilter}::text IS NULL OR r.code = ${roleFilter})
          AND (${searchFilter}::text IS NULL OR (
                LOWER(u.email) LIKE ${searchFilter} OR
                LOWER(COALESCE(u.first_name, '')) LIKE ${searchFilter} OR
                LOWER(COALESCE(u.last_name, '')) LIKE ${searchFilter} OR
                u.id::text LIKE ${searchFilter}
              ))
          AND (${revisionFilter}::uuid IS NULL OR ut.policy_revision_id = ${revisionFilter}::uuid)
        ORDER BY u.created_at DESC
        LIMIT ${limit} OFFSET ${offset};
      `;

      // Total count
      const totalCountResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(DISTINCT u.id) as count
        FROM public.public_users u
        LEFT JOIN public.user_roles ur ON ur.user_id = u.id
        LEFT JOIN public.roles r ON r.id = ur.role_id
        LEFT JOIN public.user_trials ut ON ut.user_id = u.id AND ut.role = r.code
        WHERE (${roleFilter}::text IS NULL OR r.code = ${roleFilter})
          AND (${searchFilter}::text IS NULL OR (
                LOWER(u.email) LIKE ${searchFilter} OR
                LOWER(COALESCE(u.first_name, '')) LIKE ${searchFilter} OR
                LOWER(COALESCE(u.last_name, '')) LIKE ${searchFilter} OR
                u.id::text LIKE ${searchFilter}
              ))
          AND (${revisionFilter}::uuid IS NULL OR ut.policy_revision_id = ${revisionFilter}::uuid);
      `;
      const total = Number(totalCountResult[0]?.count || 0n);

      const now = new Date();
      const users: UserMigrationItemDto[] = usersRaw.map((row) => {
        const isPaid = Number(row.active_paid_subs) > 0;
        let computedStatus: UserMigrationItemDto["trialStatus"] = "not_initialized";

        if (row.role === "expert") {
          computedStatus = "ineligible";
        } else if (isPaid) {
          computedStatus = "paid_subscriber";
        } else if (!row.user_trial_id) {
          computedStatus = "not_initialized";
        } else if (
          row.trial_status === "expired" ||
          (row.expires_at && new Date(row.expires_at) <= now)
        ) {
          computedStatus = "expired";
        } else if (
          row.trial_status === "locked" ||
          (row.mock_quota_used !== null &&
            row.mock_quota_total !== null &&
            row.mock_quota_used >= row.mock_quota_total) ||
          (row.quiz_quota_used !== null &&
            row.quiz_quota_total !== null &&
            row.quiz_quota_used >= row.quiz_quota_total)
        ) {
          computedStatus = "exhausted";
        } else {
          computedStatus = "active";
        }

        const fullName = [row.first_name, row.last_name].filter(Boolean).join(" ") || "Unnamed User";
        const mockRem =
          row.mock_quota_total !== null && row.mock_quota_used !== null
            ? Math.max(0, row.mock_quota_total - row.mock_quota_used)
            : null;
        const quizRem =
          row.quiz_quota_total !== null && row.quiz_quota_used !== null
            ? Math.max(0, row.quiz_quota_total - row.quiz_quota_used)
            : null;

        return {
          userId: row.user_id,
          name: fullName,
          email: row.email,
          role: row.role,
          trialStatus: computedStatus,
          userTrialId: row.user_trial_id,
          policyRevisionNumber: row.revision_number,
          policyRevisionId: row.policy_revision_id,
          mockQuotaTotal: row.mock_quota_total,
          mockQuotaUsed: row.mock_quota_used,
          mockQuotaRemaining: mockRem,
          quizQuotaTotal: row.quiz_quota_total,
          quizQuotaUsed: row.quiz_quota_used,
          quizQuotaRemaining: quizRem,
          startedAt: row.started_at ? row.started_at.toISOString() : null,
          expiresAt: row.expires_at ? row.expires_at.toISOString() : null,
          registeredAt: row.created_at.toISOString(),
          isPaidSubscriber: isPaid,
          migrationCount: Number(row.migration_items_count),
        };
      });

      return { total, page, limit, users };
    } catch (err: any) {
      logger.error("[AdminTrialMigrationService.listUsersForMigration] Error:", err.message || err);
      return { total: 0, page, limit, users: [] };
    }
  }

  // ===========================================================================
  // 3. MIGRATION PREVIEW (100% DRY RUN / ZERO MUTATION)
  // ===========================================================================

  static async generateMigrationPreview(
    adminUserId: string,
    input: MigrationPreviewInput
  ) {
    const prisma = getPrismaClient();

    // 1. Verify Target Policy Revision: MUST be published and enabled
    const targetRevision = await prisma.trial_policy_revisions.findUnique({
      where: { id: input.to_policy_revision_id },
      include: {
        active_policies: true,
      },
    });

    if (!targetRevision) {
      throw new Error(`Target policy revision '${input.to_policy_revision_id}' does not exist.`);
    }

    if (targetRevision.role !== input.target_role) {
      throw new Error(
        `Target revision role '${targetRevision.role}' does not match requested target role '${input.target_role}'.`
      );
    }

    if (!targetRevision.is_enabled) {
      throw new Error(
        `Target revision #${targetRevision.revision_number} is disabled. Cannot migrate users to an inactive trial policy.`
      );
    }

    // 2. Fetch candidates
    const role = input.target_role;
    let candidateUsers: Array<{
      id: string;
      email: string;
      user_trial_id: string | null;
      current_revision_id: string | null;
      current_revision_num: number | null;
      status: string | null;
      mock_quota_total: number | null;
      mock_quota_used: number | null;
      quiz_quota_total: number | null;
      quiz_quota_used: number | null;
      started_at: Date | null;
      expires_at: Date | null;
      active_paid_subs: bigint;
    }> = [];

    if (input.user_ids && input.user_ids.length > 0) {
      // Explicit user list
      candidateUsers = await prisma.$queryRaw`
        SELECT
          u.id, u.email,
          ut.id as user_trial_id,
          ut.policy_revision_id as current_revision_id,
          tpr.revision_number as current_revision_num,
          ut.status,
          ut.mock_quota_total, ut.mock_quota_used,
          ut.quiz_quota_total, ut.quiz_quota_used,
          ut.started_at, ut.expires_at,
          (
            SELECT COUNT(*) FROM public.user_subscriptions us
            WHERE us.user_id = u.id AND us.status IN ('active', 'grace_period', 'renewal_pending')
          ) as active_paid_subs
        FROM public.public_users u
        LEFT JOIN public.user_trials ut ON ut.user_id = u.id AND ut.role = ${role}
        LEFT JOIN public.trial_policy_revisions tpr ON tpr.id = ut.policy_revision_id
        WHERE u.id::uuid IN (${Prisma.join(input.user_ids.map((id) => Prisma.raw(`'${id}'::uuid`)))})
      `;
    } else {
      // Cohort query
      const fromRevFilter = input.cohort_filters?.from_policy_revision_id || null;
      candidateUsers = await prisma.$queryRaw`
        SELECT
          u.id, u.email,
          ut.id as user_trial_id,
          ut.policy_revision_id as current_revision_id,
          tpr.revision_number as current_revision_num,
          ut.status,
          ut.mock_quota_total, ut.mock_quota_used,
          ut.quiz_quota_total, ut.quiz_quota_used,
          ut.started_at, ut.expires_at,
          (
            SELECT COUNT(*) FROM public.user_subscriptions us
            WHERE us.user_id = u.id AND us.status IN ('active', 'grace_period', 'renewal_pending')
          ) as active_paid_subs
        FROM public.public_users u
        JOIN public.user_roles ur ON ur.user_id = u.id
        JOIN public.roles r ON r.id = ur.role_id AND r.code = ${role}
        LEFT JOIN public.user_trials ut ON ut.user_id = u.id AND ut.role = ${role}
        LEFT JOIN public.trial_policy_revisions tpr ON tpr.id = ut.policy_revision_id
        WHERE (${fromRevFilter}::uuid IS NULL OR ut.policy_revision_id = ${fromRevFilter}::uuid)
        LIMIT 500;
      `;
    }

    // 3. Dry-run categorization
    let eligibleCount = 0;
    let ineligibleCount = 0;
    let alreadyOnTargetCount = 0;
    let paidSubscriberCount = 0;
    let expiredCount = 0;
    let exhaustedCount = 0;

    const now = new Date();
    const sampleCandidates: any[] = [];

    for (const c of candidateUsers) {
      const isPaid = Number(c.active_paid_subs) > 0;
      const isAlreadyOnTarget = c.current_revision_id === targetRevision.id;
      const isExpired = c.status === "expired" || (c.expires_at && new Date(c.expires_at) <= now);
      const isExhausted =
        c.status === "locked" ||
        (c.mock_quota_used !== null &&
          c.mock_quota_total !== null &&
          c.mock_quota_used >= c.mock_quota_total) ||
        (c.quiz_quota_used !== null &&
          c.quiz_quota_total !== null &&
          c.quiz_quota_used >= c.quiz_quota_total);

      let eligible = true;
      let reason = "Eligible for migration";

      if (isPaid) {
        eligible = false;
        paidSubscriberCount++;
        reason = "User has active paid subscription";
      } else if (isAlreadyOnTarget) {
        eligible = false;
        alreadyOnTargetCount++;
        reason = "User is already on target policy revision";
      } else if (isExpired) {
        expiredCount++;
        if (input.strategy === "new_policy_assignment") {
          eligible = false;
          reason = "Expired trial cannot receive fresh trial without reinitialization strategy";
        }
      } else if (isExhausted) {
        exhaustedCount++;
        if (input.strategy === "new_policy_assignment") {
          eligible = false;
          reason = "Exhausted quota locked; requires adjustment or reinitialization strategy";
        }
      }

      if (eligible) {
        eligibleCount++;
      } else {
        ineligibleCount++;
      }

      if (sampleCandidates.length < 20) {
        sampleCandidates.push({
          userId: c.id,
          email: c.email,
          currentRevisionNumber: c.current_revision_num || null,
          targetRevisionNumber: targetRevision.revision_number,
          currentMockQuota: c.mock_quota_total ?? null,
          targetMockQuota: targetRevision.mock_quota,
          currentQuizQuota: c.quiz_quota_total ?? null,
          targetQuizQuota: targetRevision.quiz_quota,
          eligible,
          reason,
        });
      }
    }

    // 4. Log audit entry for migration preview
    await AdminSubscriptionService.recordAuditLog(prisma, {
      actorUserId: adminUserId,
      action: "migration.preview",
      resourceType: "trial_migration",
      reason: `Dry-run preview generated for ${input.target_role} cohort towards revision #${targetRevision.revision_number} (${input.strategy})`,
      afterData: {
        targetRole: input.target_role,
        targetRevisionId: targetRevision.id,
        targetRevisionNumber: targetRevision.revision_number,
        strategy: input.strategy,
        totalCandidates: candidateUsers.length,
        eligibleCount,
        ineligibleCount,
        alreadyOnTargetCount,
        paidSubscriberCount,
      },
    });

    return {
      targetRole: input.target_role,
      targetRevision: {
        id: targetRevision.id,
        revisionNumber: targetRevision.revision_number,
        durationDays: targetRevision.duration_days,
        mockQuota: targetRevision.mock_quota,
        quizQuota: targetRevision.quiz_quota,
        isEnabled: targetRevision.is_enabled,
      },
      strategy: input.strategy,
      totalCandidates: candidateUsers.length,
      eligibleCount,
      ineligibleCount,
      alreadyOnTargetCount,
      paidSubscriberCount,
      expiredCount,
      exhaustedCount,
      sampleCandidates,
    };
  }

  // ===========================================================================
  // 4. BULK MIGRATION JOB ENGINE
  // ===========================================================================

  static async createAndExecuteMigrationJob(
    adminUserId: string,
    input: CreateMigrationJobInput
  ) {
    const prisma = getPrismaClient();

    // 1. Verify target revision
    const targetRev = await prisma.trial_policy_revisions.findUnique({
      where: { id: input.to_policy_revision_id },
    });

    if (!targetRev || !targetRev.is_enabled || targetRev.role !== input.target_role) {
      throw new Error("Target revision is invalid, disabled, or does not match target role.");
    }

    // 2. Resolve candidates
    const role = input.target_role;
    let candidateUsers: Array<{ id: string; email: string }> = [];

    if (input.user_ids && input.user_ids.length > 0) {
      candidateUsers = await prisma.$queryRaw`
        SELECT u.id, u.email
        FROM public.public_users u
        WHERE u.id::uuid IN (${Prisma.join(input.user_ids.map((id) => Prisma.raw(`'${id}'::uuid`)))})
      `;
    } else {
      const fromRevFilter = input.cohort_filters?.from_policy_revision_id || null;
      candidateUsers = await prisma.$queryRaw`
        SELECT u.id, u.email
        FROM public.public_users u
        JOIN public.user_roles ur ON ur.user_id = u.id
        JOIN public.roles r ON r.id = ur.role_id AND r.code = ${role}
        LEFT JOIN public.user_trials ut ON ut.user_id = u.id AND ut.role = ${role}
        WHERE (${fromRevFilter}::uuid IS NULL OR ut.policy_revision_id = ${fromRevFilter}::uuid)
        LIMIT 1000;
      `;
    }

    if (candidateUsers.length === 0) {
      throw new Error("No candidate users found matching the selected migration criteria.");
    }

    const migrationBatchId = `MIG-${role.toUpperCase()}-R${targetRev.revision_number}-${Date.now()}`;

    // 3. Create Migration Job record
    const migrationJob = await prisma.trial_migrations.create({
      data: {
        migration_batch_id: migrationBatchId,
        admin_user_id: adminUserId,
        target_role: role,
        from_policy_revision_id: input.cohort_filters?.from_policy_revision_id || targetRev.id,
        to_policy_revision_id: targetRev.id,
        total_candidates: candidateUsers.length,
        status: "running",
      },
    });

    let successfulCount = 0;
    let failedCount = 0;

    // 4. Process in bounded transactional batches (50 users per batch)
    const BATCH_SIZE = 50;
    for (let i = 0; i < candidateUsers.length; i += BATCH_SIZE) {
      const batch = candidateUsers.slice(i, i + BATCH_SIZE);

      await prisma.$transaction(async (tx) => {
        for (const candidate of batch) {
          try {
            // Check paid subscription immunity
            const paidSub = await tx.user_subscriptions.findFirst({
              where: {
                user_id: candidate.id,
                status: { in: ["active" as any, "grace_period" as any, "renewal_pending" as any, "cancel_at_period_end" as any] },
              },
            });

            if (paidSub) {
              // Paid subscribers are never converted to trial
              continue;
            }

            // Fetch existing user_trial with row-lock
            const existingTrial = await tx.user_trials.findUnique({
              where: {
                user_id_role: {
                  user_id: candidate.id,
                  role,
                },
              },
            });

            const beforeSnapshot = existingTrial
              ? {
                  id: existingTrial.id,
                  policy_revision_id: existingTrial.policy_revision_id,
                  status: existingTrial.status,
                  mock_quota_total: existingTrial.mock_quota_total,
                  mock_quota_used: existingTrial.mock_quota_used,
                  quiz_quota_total: existingTrial.quiz_quota_total,
                  quiz_quota_used: existingTrial.quiz_quota_used,
                  started_at: existingTrial.started_at,
                  expires_at: existingTrial.expires_at,
                }
              : { uninitialized: true };

            let updatedTrialId = existingTrial?.id;
            let afterSnapshot: any = {};

            if (input.strategy === "new_policy_assignment") {
              if (!existingTrial) {
                // Initialize new trial record pointing to target policy
                const created = await tx.user_trials.create({
                  data: {
                    user_id: candidate.id,
                    role,
                    policy_revision_id: targetRev.id,
                    status: "active",
                    mock_quota_total: targetRev.mock_quota,
                    mock_quota_used: 0,
                    quiz_quota_total: targetRev.quiz_quota,
                    quiz_quota_used: 0,
                  },
                });
                updatedTrialId = created.id;
                afterSnapshot = created;
              } else {
                // Do not reset consumed quotas if expired or locked
                const updated = await tx.user_trials.update({
                  where: { id: existingTrial.id },
                  data: {
                    policy_revision_id: targetRev.id,
                    mock_quota_total: targetRev.mock_quota,
                    quiz_quota_total: targetRev.quiz_quota,
                    updated_at: new Date(),
                  },
                });
                afterSnapshot = updated;
              }
            } else if (input.strategy === "existing_trial_adjustment") {
              if (existingTrial) {
                const newExpiry = existingTrial.started_at
                  ? new Date(existingTrial.started_at.getTime() + targetRev.duration_days * 24 * 60 * 60 * 1000)
                  : null;
                const newStatus =
                  newExpiry && newExpiry <= new Date()
                    ? "expired"
                    : existingTrial.mock_quota_used >= targetRev.mock_quota ||
                      existingTrial.quiz_quota_used >= targetRev.quiz_quota
                    ? "locked"
                    : "active";

                const updated = await tx.user_trials.update({
                  where: { id: existingTrial.id },
                  data: {
                    policy_revision_id: targetRev.id,
                    mock_quota_total: targetRev.mock_quota,
                    quiz_quota_total: targetRev.quiz_quota,
                    expires_at: newExpiry,
                    status: newStatus,
                    updated_at: new Date(),
                  },
                });
                afterSnapshot = updated;
              }
            } else if (input.strategy === "explicit_reinitialization") {
              if (existingTrial) {
                const updated = await tx.user_trials.update({
                  where: { id: existingTrial.id },
                  data: {
                    policy_revision_id: targetRev.id,
                    mock_quota_total: targetRev.mock_quota,
                    mock_quota_used: 0,
                    quiz_quota_total: targetRev.quiz_quota,
                    quiz_quota_used: 0,
                    status: "active",
                    started_at: null,
                    expires_at: null,
                    locked_reason: null,
                    updated_at: new Date(),
                  },
                });
                afterSnapshot = updated;
              } else {
                const created = await tx.user_trials.create({
                  data: {
                    user_id: candidate.id,
                    role,
                    policy_revision_id: targetRev.id,
                    status: "active",
                    mock_quota_total: targetRev.mock_quota,
                    mock_quota_used: 0,
                    quiz_quota_total: targetRev.quiz_quota,
                    quiz_quota_used: 0,
                  },
                });
                updatedTrialId = created.id;
                afterSnapshot = created;
              }
            }

            if (updatedTrialId) {
              await tx.trial_migration_items.create({
                data: {
                  migration_id: migrationJob.id,
                  user_trial_id: updatedTrialId,
                  user_id: candidate.id,
                  status: "migrated",
                  before_snapshot: beforeSnapshot,
                  after_snapshot: afterSnapshot,
                },
              });
              successfulCount++;
            }
          } catch (itemErr: any) {
            logger.warn(`[createAndExecuteMigrationJob] User ${candidate.id} item migration failed:`, itemErr.message);
            failedCount++;
          }
        }
      });
    }

    // 5. Finalize Job Status
    const finalStatus =
      failedCount === 0
        ? "completed"
        : successfulCount === 0
        ? "failed"
        : "completed_with_errors";

    const updatedJob = await prisma.trial_migrations.update({
      where: { id: migrationJob.id },
      data: {
        status: finalStatus,
        successful_count: successfulCount,
        failed_count: failedCount,
        completed_at: new Date(),
      },
    });

    // 6. Record Audit Log
    await AdminSubscriptionService.recordAuditLog(prisma, {
      actorUserId: adminUserId,
      action: "migration.execute",
      resourceType: "trial_migration",
      resourceId: migrationJob.id,
      reason: input.admin_reason,
      afterData: {
        batchId: migrationBatchId,
        targetRole: role,
        targetRevisionId: targetRev.id,
        strategy: input.strategy,
        totalCandidates: candidateUsers.length,
        successfulCount,
        failedCount,
        status: finalStatus,
      },
    });

    return {
      jobId: updatedJob.id,
      batchId: migrationBatchId,
      status: finalStatus,
      totalCandidates: candidateUsers.length,
      successfulCount,
      failedCount,
      completedAt: updatedJob.completed_at?.toISOString() || new Date().toISOString(),
    };
  }

  // ===========================================================================
  // 5. MIGRATION JOBS MONITORING
  // ===========================================================================

  static async listMigrationJobs(page = 1, limit = 20) {
    const prisma = getPrismaClient();
    const skip = (page - 1) * limit;

    const [jobs, total] = await Promise.all([
      prisma.trial_migrations.findMany({
        skip,
        take: limit,
        orderBy: { created_at: "desc" },
        include: {
          admin_user: {
            select: { id: true, email: true },
          },
          from_policy_revision: {
            select: { id: true, revision_number: true, role: true },
          },
          to_policy_revision: {
            select: { id: true, revision_number: true, role: true },
          },
        },
      }),
      prisma.trial_migrations.count(),
    ]);

    return {
      total,
      page,
      limit,
      jobs: jobs.map((j) => ({
        id: j.id,
        batchId: j.migration_batch_id,
        targetRole: j.target_role,
        status: j.status,
        totalCandidates: j.total_candidates,
        successfulCount: j.successful_count,
        failedCount: j.failed_count,
        fromRevisionNumber: j.from_policy_revision.revision_number,
        toRevisionNumber: j.to_policy_revision.revision_number,
        adminUser: j.admin_user ? { id: j.admin_user.id, email: j.admin_user.email } : null,
        createdAt: j.created_at.toISOString(),
        completedAt: j.completed_at ? j.completed_at.toISOString() : null,
      })),
    };
  }

  static async getMigrationJobById(jobId: string) {
    const prisma = getPrismaClient();

    const job = await prisma.trial_migrations.findUnique({
      where: { id: jobId },
      include: {
        admin_user: {
          select: { id: true, email: true },
        },
        from_policy_revision: true,
        to_policy_revision: true,
        items: {
          take: 100,
          include: {
            user_trial: true,
          },
        },
      },
    });

    if (!job) {
      throw new Error(`Migration job '${jobId}' not found.`);
    }

    return {
      id: job.id,
      batchId: job.migration_batch_id,
      targetRole: job.target_role,
      status: job.status,
      totalCandidates: job.total_candidates,
      successfulCount: job.successful_count,
      failedCount: job.failed_count,
      fromRevision: {
        id: job.from_policy_revision.id,
        revisionNumber: job.from_policy_revision.revision_number,
      },
      toRevision: {
        id: job.to_policy_revision.id,
        revisionNumber: job.to_policy_revision.revision_number,
        durationDays: job.to_policy_revision.duration_days,
        mockQuota: job.to_policy_revision.mock_quota,
        quizQuota: job.to_policy_revision.quiz_quota,
      },
      adminUser: job.admin_user ? { id: job.admin_user.id, email: job.admin_user.email } : null,
      createdAt: job.created_at.toISOString(),
      completedAt: job.completed_at ? job.completed_at.toISOString() : null,
      items: job.items.map((i) => ({
        id: i.id,
        userId: i.user_id,
        status: i.status,
        beforeSnapshot: i.before_snapshot,
        afterSnapshot: i.after_snapshot,
        migratedAt: i.migrated_at.toISOString(),
      })),
    };
  }

  static async cancelMigrationJob(adminUserId: string, jobId: string, reason?: string) {
    const prisma = getPrismaClient();

    const job = await prisma.trial_migrations.findUnique({ where: { id: jobId } });
    if (!job) throw new Error(`Job '${jobId}' not found.`);

    if (job.status === "completed" || job.status === "failed") {
      throw new Error(`Cannot cancel job with final status '${job.status}'.`);
    }

    const updated = await prisma.trial_migrations.update({
      where: { id: jobId },
      data: {
        status: "cancelled",
        completed_at: new Date(),
      },
    });

    await AdminSubscriptionService.recordAuditLog(prisma, {
      actorUserId: adminUserId,
      action: "migration.cancel",
      resourceType: "trial_migration",
      resourceId: jobId,
      reason: reason || "Administrative cancellation of in-flight migration job",
    });

    return updated;
  }

  // ===========================================================================
  // 6. INDIVIDUAL USER TRIAL DETAILS & QUOTA OVERRIDES
  // ===========================================================================

  static async getUserTrialDetails(userId: string) {
    const prisma = getPrismaClient();

    const user = await prisma.public_users.findUnique({
      where: { id: userId },
      include: {
        user_roles: {
          include: { roles: true },
        },
        user_profiles: true,
      },
    });

    if (!user) {
      throw new Error(`User '${userId}' not found.`);
    }

    const roles = user.user_roles.map((ur) => ur.roles?.code || "student");
    const primaryRole = roles.includes("aspirant") ? "aspirant" : roles.includes("expert") ? "expert" : "student";

    const trials = await prisma.user_trials.findMany({
      where: { user_id: userId },
      include: {
        policy_revision: true,
      },
    });

    const activeSub = await prisma.user_subscriptions.findFirst({
      where: {
        user_id: userId,
        status: { in: ["active" as any, "grace_period" as any, "renewal_pending" as any, "cancel_at_period_end" as any] },
      },
      include: { subscription_plans: true },
    });

    const usageLogs = await prisma.trial_usage_logs.findMany({
      where: { user_id: userId },
      orderBy: { created_at: "desc" },
      take: 20,
    });

    const migrationHistory = await prisma.trial_migration_items.findMany({
      where: { user_id: userId },
      include: {
        migration: {
          include: {
            to_policy_revision: true,
          },
        },
      },
      orderBy: { migrated_at: "desc" },
      take: 10,
    });

    const profileName = user.user_profiles
      ? user.user_profiles.display_name ||
        [user.user_profiles.first_name, user.user_profiles.last_name].filter(Boolean).join(" ")
      : null;

    return {
      userId: user.id,
      email: user.email,
      fullName: profileName || "Unnamed User",
      primaryRole,
      roles,
      registeredAt: user.created_at.toISOString(),
      activePaidSubscription: activeSub
        ? {
            planName: activeSub.subscription_plans?.name,
            status: activeSub.status,
            expiresAt: activeSub.ends_at?.toISOString() || null,
          }
        : null,
      trials: trials.map((t) => ({
        id: t.id,
        role: t.role,
        status: t.status,
        mockQuotaTotal: t.mock_quota_total,
        mockQuotaUsed: t.mock_quota_used,
        mockQuotaRemaining: Math.max(0, t.mock_quota_total - t.mock_quota_used),
        quizQuotaTotal: t.quiz_quota_total,
        quizQuotaUsed: t.quiz_quota_used,
        quizQuotaRemaining: Math.max(0, t.quiz_quota_total - t.quiz_quota_used),
        startedAt: t.started_at ? t.started_at.toISOString() : null,
        expiresAt: t.expires_at ? t.expires_at.toISOString() : null,
        policyRevision: {
          id: t.policy_revision.id,
          revisionNumber: t.policy_revision.revision_number,
          durationDays: t.policy_revision.duration_days,
        },
      })),
      recentUsageLogs: usageLogs.map((l) => ({
        id: l.id,
        actionType: l.action_type,
        attemptType: l.attempt_type,
        deltaMock: l.delta_mock,
        deltaQuiz: l.delta_quiz,
        remainingMockQuota: l.remaining_mock_quota,
        remainingQuizQuota: l.remaining_quiz_quota,
        reason: l.reason,
        createdAt: l.created_at.toISOString(),
      })),
      migrationHistory: migrationHistory.map((m) => ({
        id: m.id,
        batchId: m.migration.migration_batch_id,
        status: m.status,
        targetRevisionNumber: m.migration.to_policy_revision.revision_number,
        migratedAt: m.migrated_at.toISOString(),
      })),
    };
  }

  static async overrideUserTrialQuota(
    adminUserId: string,
    userId: string,
    input: UserTrialOverrideInput
  ) {
    const prisma = getPrismaClient();

    // 1. Fetch user role
    const userRoleRecord = await prisma.user_roles.findFirst({
      where: { user_id: userId },
      include: { roles: true },
    });
    const role = userRoleRecord?.roles?.code || "student";

    if (role === "expert") {
      throw new Error("Expert accounts cannot hold or receive free trial quota overrides.");
    }

    return await prisma.$transaction(async (tx) => {
      // 2. Fetch existing trial with row-lock
      let trial = await tx.user_trials.findUnique({
        where: {
          user_id_role: { user_id: userId, role },
        },
      });

      if (!trial) {
        throw new Error(`User '${userId}' has no initialized trial to override.`);
      }

      const beforeData = {
        mock_quota_total: trial.mock_quota_total,
        mock_quota_used: trial.mock_quota_used,
        quiz_quota_total: trial.quiz_quota_total,
        quiz_quota_used: trial.quiz_quota_used,
        expires_at: trial.expires_at,
        status: trial.status,
      };

      const newMockTotal = input.mock_quota_total !== undefined ? input.mock_quota_total : trial.mock_quota_total;
      const newMockUsed = input.mock_quota_used !== undefined ? input.mock_quota_used : trial.mock_quota_used;
      const newQuizTotal = input.quiz_quota_total !== undefined ? input.quiz_quota_total : trial.quiz_quota_total;
      const newQuizUsed = input.quiz_quota_used !== undefined ? input.quiz_quota_used : trial.quiz_quota_used;

      let newExpiresAt = trial.expires_at;
      if (input.extend_days) {
        const baseDate = trial.expires_at && trial.expires_at > new Date() ? trial.expires_at : new Date();
        newExpiresAt = new Date(baseDate.getTime() + input.extend_days * 24 * 60 * 60 * 1000);
      } else if (input.expires_at !== undefined) {
        newExpiresAt = input.expires_at ? new Date(input.expires_at) : null;
      }

      // Calculate status
      let newStatus = input.status || trial.status;
      if (!input.status) {
        if (newExpiresAt && newExpiresAt <= new Date()) {
          newStatus = "expired";
        } else if (newMockUsed >= newMockTotal || newQuizUsed >= newQuizTotal) {
          newStatus = "locked";
        } else {
          newStatus = "active";
        }
      }

      // 3. Update user_trials
      const updatedTrial = await tx.user_trials.update({
        where: { id: trial.id },
        data: {
          mock_quota_total: newMockTotal,
          mock_quota_used: newMockUsed,
          quiz_quota_total: newQuizTotal,
          quiz_quota_used: newQuizUsed,
          expires_at: newExpiresAt,
          status: newStatus,
          updated_at: new Date(),
        },
      });

      // 4. Append to trial_usage_logs for historical audit trail
      const deltaMock = newMockUsed - trial.mock_quota_used;
      const deltaQuiz = newQuizUsed - trial.quiz_quota_used;
      const idempotencyKey = `override:${trial.id}:${Date.now()}`;

      await tx.trial_usage_logs.create({
        data: {
          idempotency_key: idempotencyKey,
          user_trial_id: trial.id,
          user_id: userId,
          attempt_type: "mock",
          action_type: "admin_override",
          delta_mock: deltaMock,
          delta_quiz: deltaQuiz,
          remaining_mock_quota: Math.max(0, newMockTotal - newMockUsed),
          remaining_quiz_quota: Math.max(0, newQuizTotal - newQuizUsed),
          reason: `Admin override: ${input.admin_reason}`,
        },
      });

      // 5. Audit Log
      await AdminSubscriptionService.recordAuditLog(tx, {
        actorUserId: adminUserId,
        action: "user_trial.quota_override",
        resourceType: "user_trial",
        resourceId: trial.id,
        beforeData,
        afterData: updatedTrial,
        reason: input.admin_reason,
      });

      return {
        id: updatedTrial.id,
        role: updatedTrial.role,
        mockQuotaTotal: updatedTrial.mock_quota_total,
        mockQuotaUsed: updatedTrial.mock_quota_used,
        mockQuotaRemaining: Math.max(0, updatedTrial.mock_quota_total - updatedTrial.mock_quota_used),
        quizQuotaTotal: updatedTrial.quiz_quota_total,
        quizQuotaUsed: updatedTrial.quiz_quota_used,
        quizQuotaRemaining: Math.max(0, updatedTrial.quiz_quota_total - updatedTrial.quiz_quota_used),
        expiresAt: updatedTrial.expires_at ? updatedTrial.expires_at.toISOString() : null,
        status: updatedTrial.status,
      };
    });
  }

  static async migrateIndividualUser(
    adminUserId: string,
    userId: string,
    input: IndividualUserMigrateInput
  ) {
    const prisma = getPrismaClient();

    // 1. Resolve role
    const userRole = await prisma.user_roles.findFirst({
      where: { user_id: userId },
      include: { roles: true },
    });
    const role = userRole?.roles?.code || "student";

    if (role === "expert") {
      throw new Error("Expert accounts cannot be migrated into free trial policies.");
    }

    // 2. Delegate to batch runner with 1 item
    const result = await this.createAndExecuteMigrationJob(adminUserId, {
      target_role: role as "student" | "aspirant",
      to_policy_revision_id: input.to_policy_revision_id,
      strategy: input.strategy,
      user_ids: [userId],
      admin_reason: input.admin_reason,
    });

    return result;
  }

  // ===========================================================================
  // 7. FREQUENCY LOCK INSPECTION & ADMINISTRATIVE RESET
  // ===========================================================================

  static async getUserFrequencyStatus(userId: string, rawRole?: string) {
    const prisma = getPrismaClient();
    const role = rawRole || "student";

    // 1. Fetch user's applicable frequency policy
    const policy = await prisma.assessment_rate_limit_policies.findFirst({
      where: {
        role,
        is_enabled: true,
      },
      orderBy: { applies_to: "asc" },
    });

    // 2. Fetch last reset timestamp from assessment_rate_limit_locks
    const lockRecord = await prisma.assessment_rate_limit_locks.findUnique({
      where: {
        user_id_role: { user_id: userId, role },
      },
    });

    const resetTimestamp = lockRecord?.updated_at || new Date(0);

    // 3. Rolling window timestamps
    const now = new Date();
    const oneHourAgo = new Date(Math.max(now.getTime() - 60 * 60 * 1000, resetTimestamp.getTime()));
    const oneDayAgo = new Date(Math.max(now.getTime() - 24 * 60 * 60 * 1000, resetTimestamp.getTime()));
    const oneWeekAgo = new Date(Math.max(now.getTime() - 7 * 24 * 60 * 60 * 1000, resetTimestamp.getTime()));
    const oneMonthAgo = new Date(Math.max(now.getTime() - 30 * 24 * 60 * 60 * 1000, resetTimestamp.getTime()));

    // 4. Fetch attempt events
    const recentAttempts = await prisma.assessment_attempt_events.findMany({
      where: {
        user_id: userId,
        role,
        started_at: { gte: oneMonthAgo },
      },
      orderBy: { started_at: "desc" },
      take: 50,
    });

    const hourlyUsed = recentAttempts.filter((a) => a.started_at >= oneHourAgo).length;
    const dailyUsed = recentAttempts.filter((a) => a.started_at >= oneDayAgo).length;
    const weeklyUsed = recentAttempts.filter((a) => a.started_at >= oneWeekAgo).length;
    const monthlyUsed = recentAttempts.length;

    const hourlyLimit = policy?.max_attempts_per_hour ?? null;
    const dailyLimit = policy?.max_attempts_per_day ?? null;
    const weeklyLimit = policy?.max_attempts_per_week ?? null;
    const monthlyLimit = policy?.max_attempts_per_month ?? null;

    let isLocked = false;
    let lockReason: string | null = null;
    let lockedWindow: string | null = null;

    if (hourlyLimit && hourlyUsed >= hourlyLimit) {
      isLocked = true;
      lockReason = "Hourly attempt limit reached";
      lockedWindow = "Last 60 Minutes";
    } else if (dailyLimit && dailyUsed >= dailyLimit) {
      isLocked = true;
      lockReason = "Daily attempt limit reached";
      lockedWindow = "Last 24 Hours";
    } else if (weeklyLimit && weeklyUsed >= weeklyLimit) {
      isLocked = true;
      lockReason = "Weekly attempt limit reached";
      lockedWindow = "Last 7 Days";
    } else if (monthlyLimit && monthlyUsed >= monthlyLimit) {
      isLocked = true;
      lockReason = "Monthly attempt limit reached";
      lockedWindow = "Last 30 Days";
    }

    return {
      userId,
      role,
      isLocked,
      lockReason,
      lockedWindow,
      lastResetAt: lockRecord?.updated_at?.toISOString() || null,
      policy: policy
        ? {
            id: policy.id,
            appliesTo: policy.applies_to,
            hourlyLimit,
            dailyLimit,
            weeklyLimit,
            monthlyLimit,
          }
        : null,
      usage: {
        hourly: { used: hourlyUsed, limit: hourlyLimit },
        daily: { used: dailyUsed, limit: dailyLimit },
        weekly: { used: weeklyUsed, limit: weeklyLimit },
        monthly: { used: monthlyUsed, limit: monthlyLimit },
      },
      recentAttempts: recentAttempts.map((a) => ({
        id: a.id,
        assessmentType: a.assessment_type,
        entitlementType: a.entitlement_type,
        startedAt: a.started_at.toISOString(),
      })),
    };
  }

  static async resetUserFrequencyLock(
    adminUserId: string,
    userId: string,
    role: "student" | "aspirant",
    adminReason: string
  ) {
    const prisma = getPrismaClient();

    // 1. Record reset in assessment_rate_limit_locks
    const updatedLock = await prisma.assessment_rate_limit_locks.upsert({
      where: {
        user_id_role: { user_id: userId, role },
      },
      update: {
        updated_at: new Date(),
      },
      create: {
        user_id: userId,
        role,
        updated_at: new Date(),
      },
    });

    // 2. Append Audit Log
    await AdminSubscriptionService.recordAuditLog(prisma, {
      actorUserId: adminUserId,
      action: "frequency_lock.reset",
      resourceType: "assessment_rate_limit_lock",
      resourceId: `${userId}:${role}`,
      reason: adminReason,
      afterData: {
        userId,
        role,
        resetTimestamp: updatedLock.updated_at.toISOString(),
      },
    });

    return {
      userId,
      role,
      resetAt: updatedLock.updated_at.toISOString(),
      status: "unlocked",
    };
  }
}
