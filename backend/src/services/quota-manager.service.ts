// backend/src/services/quota-manager.service.ts
import { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import { logger } from "../utils/logger";
import { RejectionReasonCode } from "./entitlement.service";
import { AssessmentRateLimitService } from "./assessment-rate-limit.service";

export interface StartAssessmentAttemptOptions {
  sessionId?: string; // Pre-created session ID (e.g. for Open Mock wizard start)
  timeLimitSeconds?: number;
  questionIds?: string[];
}

export interface StartAssessmentAttemptResult {
  success: boolean;
  sessionId: string;
  accessMode: "PAID_SUBSCRIPTION" | "TRIAL";
  status: "active" | "resumed";
  remainingMockQuota?: number;
  remainingQuizQuota?: number;
  expiresAt?: string;
  error?: string;
  code?: RejectionReasonCode;
  retryAfter?: number;
}

export interface ReverseQuotaResult {
  success: boolean;
  userTrialId: string;
  reversedAttemptType: "mock" | "quiz";
  restoredRemainingQuota: number;
  error?: string;
}

export class QuotaManagerError extends Error {
  code: RejectionReasonCode;
  constructor(message: string, code: RejectionReasonCode) {
    super(message);
    this.name = "QuotaManagerError";
    this.code = code;
  }
}

export class QuotaManager {
  /**
   * Atomically initializes trial (if first qualifying attempt) and consumes assessment quota.
   *
   * Invariants enforced:
   * 1. Paid subscriptions bypass trial deductions.
   * 2. Policy is_enabled is verified inside transaction before first-time trial activation.
   * 3. Two-phase upsert (ON CONFLICT DO NOTHING) + SELECT ... FOR UPDATE eliminates race conditions.
   * 4. Dual-Lock rule: mock=0 OR quiz=0 locks trial for all new attempts.
   * 5. Append-only ledger entry with unique idempotency key.
   * 6. Atomic rollback on session creation failure.
   */
  static async startAssessmentAttempt(
    userId: string,
    rawRole: string,
    mockId: string | null,
    sessionType: "mock" | "quiz",
    options: StartAssessmentAttemptOptions = {}
  ): Promise<StartAssessmentAttemptResult> {
    const prisma = getPrismaClient();
    const role = (rawRole || "").toLowerCase().trim() as "student" | "aspirant" | "admin";
    const now = new Date();
    const timeLimitSeconds = options.timeLimitSeconds || 3600;

    if (role === "admin") {
      let sessionId = options.sessionId;
      const sessionExpiresAt = new Date(Date.now() + timeLimitSeconds * 1000);
      if (sessionId) {
        await prisma.test_sessions.update({
          where: { id: sessionId },
          data: {
            status: "active",
            started_at: now,
            expires_at: sessionExpiresAt,
            time_limit_seconds: timeLimitSeconds,
          },
        });
      } else {
        const newSession = await prisma.test_sessions.create({
          data: {
            mock_id: mockId,
            user_id: userId,
            status: "active",
            started_at: now,
            expires_at: sessionExpiresAt,
            time_limit_seconds: timeLimitSeconds,
            mock_session_type: sessionType,
            question_ids: options.questionIds || Prisma.JsonNull,
          },
        });
        sessionId = newSession.id;
      }
      return {
        success: true,
        sessionId,
        accessMode: "PAID_SUBSCRIPTION",
        status: "active",
      };
    }

    if (!["student", "aspirant"].includes(role)) {
      throw new QuotaManagerError(`Role '${rawRole}' is not eligible for trial assessment attempts.`, "UNAUTHORIZED_ROLE");
    }

    return await prisma.$transaction(
      async (tx) => {
        // =====================================================================
        // STEP 1: Check for Active Paid Subscription
        // =====================================================================
        const activeSub = await tx.user_subscriptions.findFirst({
          where: {
            user_id: userId,
            status: { in: ["active", "grace_period", "cancel_at_period_end"] },
            starts_at: { lte: now },
            ends_at: { gt: now },
          },
          include: {
            subscription_plans: true,
          },
        });

        if (activeSub && activeSub.subscription_plans) {
          const planVis = (activeSub.subscription_plans.visibility_type || "both").toLowerCase();
          const isCompatible = planVis === role || planVis === "both";

          if (isCompatible) {
            // Paid user: create or activate session directly with zero trial quota deduction
            let sessionId = options.sessionId;
            const sessionExpiresAt = new Date(Date.now() + timeLimitSeconds * 1000);

            if (sessionId) {
              await tx.test_sessions.update({
                where: { id: sessionId },
                data: {
                  status: "active",
                  started_at: now,
                  expires_at: sessionExpiresAt,
                  time_limit_seconds: timeLimitSeconds,
                },
              });
            } else {
              const newSession = await tx.test_sessions.create({
                data: {
                  mock_id: mockId,
                  user_id: userId,
                  status: "active",
                  started_at: now,
                  expires_at: sessionExpiresAt,
                  time_limit_seconds: timeLimitSeconds,
                  mock_session_type: sessionType,
                  question_ids: options.questionIds || Prisma.JsonNull,
                },
              });
              sessionId = newSession.id;
            }

            // Frequency limit check & record for Paid user
            const freqCheck = await AssessmentRateLimitService.validateAndRecordAssessmentStart(
              tx,
              userId,
              role,
              "paid",
              sessionId,
              sessionType,
              now
            );

            if (!freqCheck.isAllowed) {
              const err: any = new Error(freqCheck.error || "Assessment attempt frequency limit reached.");
              err.code = freqCheck.rejectionReason;
              err.retryAfter = freqCheck.retryAfter;
              throw err;
            }

            return {
              success: true,
              sessionId,
              accessMode: "PAID_SUBSCRIPTION",
              status: "active",
              expiresAt: activeSub.ends_at.toISOString(),
            };
          }
        }

        // =====================================================================
        // STEP 2: Resolve Authoritative Policy Revision & Check is_enabled
        // =====================================================================
        // Query active policy pointer for role
        const policyRecords = await tx.$queryRaw<
          Array<{
            role: string;
            current_revision_id: string | null;
            revision_id: string | null;
            revision_number: number | null;
            is_enabled: boolean | null;
            duration_days: number | null;
            mock_quota: number | null;
            quiz_quota: number | null;
          }>
        >`
          SELECT 
            tp.role, 
            tp.current_revision_id,
            tpr.id AS revision_id,
            tpr.revision_number,
            tpr.is_enabled,
            tpr.duration_days,
            tpr.mock_quota,
            tpr.quiz_quota
          FROM public.trial_policies tp
          LEFT JOIN public.trial_policy_revisions tpr ON tpr.id = tp.current_revision_id
          WHERE tp.role = ${role}
          LIMIT 1;
        `;

        const activePolicy = policyRecords[0];

        // Check if user already holds a trial record
        const existingTrials = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM public.user_trials 
          WHERE user_id = ${userId}::uuid AND role = ${role} 
          LIMIT 1;
        `;
        const hasExistingTrial = existingTrials.length > 0;

        // Invariant: If user has NO existing trial, policy must exist and be is_enabled = true
        if (!hasExistingTrial) {
          if (!activePolicy || !activePolicy.revision_id || activePolicy.is_enabled !== true) {
            throw new QuotaManagerError(
              `Free trials are currently inactive for the ${role} program. Please purchase a subscription.`,
              "TRIAL_DISABLED"
            );
          }
        }

        // =====================================================================
        // STEP 3: Two-Phase Atomic Upsert & Exclusive Row Lock
        // =====================================================================
        if (!hasExistingTrial && activePolicy && activePolicy.revision_id) {
          // Phase 1: Conflict-safe insert ensures the row exists without race collisions
          await tx.$executeRaw`
            INSERT INTO public.user_trials (
              id, user_id, role, policy_revision_id, status, started_at, expires_at,
              mock_quota_total, mock_quota_used, quiz_quota_total, quiz_quota_used,
              created_at, updated_at
            )
            VALUES (
              gen_random_uuid(), ${userId}::uuid, ${role}, ${activePolicy.revision_id}::uuid,
              'not_started', NULL, NULL,
              ${activePolicy.mock_quota ?? 0}, 0, ${activePolicy.quiz_quota ?? 0}, 0,
              NOW(), NOW()
            )
            ON CONFLICT (user_id, role) DO NOTHING;
          `;
        }

        // Phase 2: Acquire exclusive row lock on the user_trials row
        const lockedTrials = await tx.$queryRaw<
          Array<{
            id: string;
            user_id: string;
            role: string;
            policy_revision_id: string;
            status: string;
            started_at: Date | null;
            expires_at: Date | null;
            mock_quota_total: number;
            mock_quota_used: number;
            quiz_quota_total: number;
            quiz_quota_used: number;
            duration_days: number;
          }>
        >`
          SELECT 
            ut.id, ut.user_id, ut.role, ut.policy_revision_id, ut.status,
            ut.started_at, ut.expires_at,
            ut.mock_quota_total, ut.mock_quota_used,
            ut.quiz_quota_total, ut.quiz_quota_used,
            tpr.duration_days
          FROM public.user_trials ut
          JOIN public.trial_policy_revisions tpr ON tpr.id = ut.policy_revision_id
          WHERE ut.user_id = ${userId}::uuid AND ut.role = ${role}
          FOR UPDATE;
        `;

        if (!lockedTrials || lockedTrials.length === 0) {
          throw new QuotaManagerError("Failed to initialize or acquire trial record.", "NO_ACTIVE_ENTITLEMENT");
        }

        const trial = lockedTrials[0];

        // =====================================================================
        // STEP 4: First Attempt Countdown Initialization
        // =====================================================================
        // Countdown begins ONLY when the first qualifying attempt starts
        let trialStartedAt = trial.started_at;
        let trialExpiresAt = trial.expires_at;

        if (!trialStartedAt) {
          trialStartedAt = now;
          trialExpiresAt = new Date(now.getTime() + trial.duration_days * 24 * 60 * 60 * 1000);
        }

        // =====================================================================
        // STEP 5: Temporal Expiration Check (server-authoritative)
        // =====================================================================
        if (trialExpiresAt && now.getTime() >= trialExpiresAt.getTime()) {
          await tx.$executeRaw`
            UPDATE public.user_trials 
            SET status = 'expired', updated_at = NOW() 
            WHERE id = ${trial.id}::uuid;
          `;
          throw new QuotaManagerError("Your trial period has expired. Please subscribe to continue practicing.", "TRIAL_TIME_EXPIRED");
        }

        // =====================================================================
        // STEP 6: Dual-Lock Rule Check
        // =====================================================================
        const remMock = trial.mock_quota_total - trial.mock_quota_used;
        const remQuiz = trial.quiz_quota_total - trial.quiz_quota_used;

        if (remMock <= 0 || remQuiz <= 0) {
          await tx.$executeRaw`
            UPDATE public.user_trials 
            SET status = 'locked', locked_reason = 'quota_exhausted', updated_at = NOW() 
            WHERE id = ${trial.id}::uuid;
          `;
          throw new QuotaManagerError(
            "Your trial quota has been exhausted. Trial access is locked for all assessments.",
            "TRIAL_QUOTA_LOCKED"
          );
        }

        // =====================================================================
        // STEP 7: Quota Consumption for Requested Session Type
        // =====================================================================
        let deltaMock = 0;
        let deltaQuiz = 0;

        if (sessionType === "mock") {
          if (remMock <= 0) {
            throw new QuotaManagerError("Mock attempt quota exhausted.", "TRIAL_QUOTA_LOCKED");
          }
          deltaMock = 1;
        } else if (sessionType === "quiz") {
          if (remQuiz <= 0) {
            throw new QuotaManagerError("Quiz attempt quota exhausted.", "TRIAL_QUOTA_LOCKED");
          }
          deltaQuiz = 1;
        }

        const newMockUsed = trial.mock_quota_used + deltaMock;
        const newQuizUsed = trial.quiz_quota_used + deltaQuiz;
        const newRemMock = trial.mock_quota_total - newMockUsed;
        const newRemQuiz = trial.quiz_quota_total - newQuizUsed;

        // Check if this deduction locks the trial for subsequent attempts
        const willBeLocked = newRemMock <= 0 || newRemQuiz <= 0;
        const newStatus = willBeLocked ? "locked" : "active";
        const lockedReason = willBeLocked ? "quota_exhausted" : null;

        // Update user_trials state atomically
        await tx.$executeRaw`
          UPDATE public.user_trials
          SET 
            started_at = ${trialStartedAt},
            expires_at = ${trialExpiresAt},
            mock_quota_used = ${newMockUsed},
            quiz_quota_used = ${newQuizUsed},
            status = ${newStatus},
            locked_reason = ${lockedReason},
            updated_at = NOW()
          WHERE id = ${trial.id}::uuid;
        `;

        // =====================================================================
        // STEP 8: Create or Activate Assessment Session
        // =====================================================================
        let sessionId = options.sessionId;
        const sessionExpiresAt = new Date(Date.now() + timeLimitSeconds * 1000);

        if (sessionId) {
          await tx.test_sessions.update({
            where: { id: sessionId },
            data: {
              status: "active",
              started_at: now,
              expires_at: sessionExpiresAt,
              time_limit_seconds: timeLimitSeconds,
            },
          });
        } else {
          const newSession = await tx.test_sessions.create({
            data: {
              mock_id: mockId,
              user_id: userId,
              status: "active",
              started_at: now,
              expires_at: sessionExpiresAt,
              time_limit_seconds: timeLimitSeconds,
              mock_session_type: sessionType,
              question_ids: options.questionIds || Prisma.JsonNull,
            },
          });
          sessionId = newSession.id;
        }

        // =====================================================================
        // STEP 9: Append-Only Usage Ledger Entry
        // =====================================================================
        const idempotencyKey = `attempt_deduct:${sessionId}:${sessionType}`;

        await tx.$executeRaw`
          INSERT INTO public.trial_usage_logs (
            id, idempotency_key, user_trial_id, user_id, session_id,
            attempt_type, action_type, delta_mock, delta_quiz,
            remaining_mock_quota, remaining_quiz_quota, created_at, reason
          )
          VALUES (
            gen_random_uuid(), ${idempotencyKey}, ${trial.id}::uuid, ${userId}::uuid, ${sessionId}::uuid,
            ${sessionType}, 'deduction', ${deltaMock}, ${deltaQuiz},
            ${newRemMock}, ${newRemQuiz}, NOW(), 'assessment_attempt_start'
          );
        `;

        // =====================================================================
        // STEP 10: Frequency Limit Check & Record for Trial user
        // =====================================================================
        const freqCheck = await AssessmentRateLimitService.validateAndRecordAssessmentStart(
          tx,
          userId,
          role,
          "trial",
          sessionId,
          sessionType,
          now
        );

        if (!freqCheck.isAllowed) {
          const err: any = new Error(freqCheck.error || "Assessment attempt frequency limit reached.");
          err.code = freqCheck.rejectionReason;
          err.retryAfter = freqCheck.retryAfter;
          throw err;
        }

        return {
          success: true,
          sessionId,
          accessMode: "TRIAL",
          status: "active",
          remainingMockQuota: newRemMock,
          remainingQuizQuota: newRemQuiz,
          expiresAt: trialExpiresAt.toISOString(),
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
   * Compensating Ledger Reversal: Safely reverses an assessment quota deduction.
   *
   * Historical usage records are NEVER deleted; an append-only compensating entry is written.
   */
  static async reverseAttemptQuota(
    sessionId: string,
    userId: string,
    reason: string = "administrative_reversal"
  ): Promise<ReverseQuotaResult> {
    const prisma = getPrismaClient();

    return await prisma.$transaction(async (tx) => {
      // Find original deduction log
      const logs = await tx.$queryRaw<
        Array<{
          id: string;
          user_trial_id: string;
          attempt_type: string;
          delta_mock: number;
          delta_quiz: number;
        }>
      >`
        SELECT id, user_trial_id, attempt_type, delta_mock, delta_quiz
        FROM public.trial_usage_logs
        WHERE session_id = ${sessionId}::uuid AND action_type = 'deduction'
        LIMIT 1;
      `;

      if (!logs || logs.length === 0) {
        throw new Error(`No deduction record found for session ${sessionId}.`);
      }

      const originalLog = logs[0];
      const attemptType = originalLog.attempt_type as "mock" | "quiz";
      const reversalIdempotencyKey = `attempt_reversal:${sessionId}:${attemptType}`;

      // Check if already reversed
      const existingReversal = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM public.trial_usage_logs 
        WHERE idempotency_key = ${reversalIdempotencyKey} 
        LIMIT 1;
      `;

      if (existingReversal.length > 0) {
        logger.info(`[reverseAttemptQuota] Session ${sessionId} already reversed.`);
        const trialState = await tx.user_trials.findUniqueOrThrow({ where: { id: originalLog.user_trial_id } });
        const remaining =
          attemptType === "mock"
            ? trialState.mock_quota_total - trialState.mock_quota_used
            : trialState.quiz_quota_total - trialState.quiz_quota_used;
        return {
          success: true,
          userTrialId: originalLog.user_trial_id,
          reversedAttemptType: attemptType,
          restoredRemainingQuota: remaining,
        };
      }

      // Lock user_trials row
      const lockedTrials = await tx.$queryRaw<
        Array<{
          id: string;
          mock_quota_total: number;
          mock_quota_used: number;
          quiz_quota_total: number;
          quiz_quota_used: number;
          expires_at: Date | null;
        }>
      >`
        SELECT id, mock_quota_total, mock_quota_used, quiz_quota_total, quiz_quota_used, expires_at
        FROM public.user_trials
        WHERE id = ${originalLog.user_trial_id}::uuid
        FOR UPDATE;
      `;

      const trial = lockedTrials[0];
      const newMockUsed = Math.max(0, trial.mock_quota_used - originalLog.delta_mock);
      const newQuizUsed = Math.max(0, trial.quiz_quota_used - originalLog.delta_quiz);
      const newRemMock = trial.mock_quota_total - newMockUsed;
      const newRemQuiz = trial.quiz_quota_total - newQuizUsed;

      // Re-evaluate locked state
      const now = new Date();
      const isExpired = !!trial.expires_at && now.getTime() >= trial.expires_at.getTime();
      let newStatus = "active";
      let lockedReason: string | null = null;

      if (isExpired) {
        newStatus = "expired";
        lockedReason = "time_expired";
      } else if (newRemMock <= 0 || newRemQuiz <= 0) {
        newStatus = "locked";
        lockedReason = "quota_exhausted";
      }

      await tx.$executeRaw`
        UPDATE public.user_trials
        SET 
          mock_quota_used = ${newMockUsed},
          quiz_quota_used = ${newQuizUsed},
          status = ${newStatus},
          locked_reason = ${lockedReason},
          updated_at = NOW()
        WHERE id = ${trial.id}::uuid;
      `;

      // Append compensating reversal log with negative delta
      await tx.$executeRaw`
        INSERT INTO public.trial_usage_logs (
          id, idempotency_key, user_trial_id, user_id, session_id,
          attempt_type, action_type, delta_mock, delta_quiz,
          remaining_mock_quota, remaining_quiz_quota, created_at, reason
        )
        VALUES (
          gen_random_uuid(), ${reversalIdempotencyKey}, ${trial.id}::uuid, ${userId}::uuid, ${sessionId}::uuid,
          ${attemptType}, 'reversal', ${-originalLog.delta_mock}, ${-originalLog.delta_quiz},
          ${newRemMock}, ${newRemQuiz}, NOW(), ${reason}
        );
      `;

      const restoredQuota = attemptType === "mock" ? newRemMock : newRemQuiz;

      return {
        success: true,
        userTrialId: trial.id,
        reversedAttemptType: attemptType,
        restoredRemainingQuota: restoredQuota,
      };
    });
  }
}

