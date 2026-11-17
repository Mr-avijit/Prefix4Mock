// backend/src/services/mid-exam-guard.service.ts
import { getPrismaClient } from "../config/prisma";
import { logger } from "../utils/logger";

export interface MidExamGuardValidationResult {
  isValid: boolean;
  isTerminated: boolean;
  terminationReason?: string;
  code?: string;
  error?: string;
  serverTimeRemaining?: number;
  session?: {
    id: string;
    userId: string;
    status: string;
    mockId: string | null;
    mockSessionType: string;
    startedAt: Date | null;
    expiresAt: Date | null;
    timeLimitSeconds: number | null;
  };
}

export class MidExamGuard {
  /**
   * Server-authoritative in-flight assessment session validator.
   * Protects active assessment sessions from unauthorized mutations and enforces trial time expiry.
   *
   * Invariants:
   * 1. Quota exhaustion or frequency exhaustion NEVER terminates an active in-flight session.
   * 2. Only actual Trial temporal expiry (now >= user_trials.expires_at) terminates a trial-backed session.
   * 3. Terminated sessions preserve all previously saved answers.
   */
  static async validateInFlightSession(
    sessionId: string,
    userId: string,
    rawRole?: string,
    forcedNow?: Date
  ): Promise<MidExamGuardValidationResult> {
    const prisma = getPrismaClient();
    const now = forcedNow || new Date();
    const role = (rawRole || "student").toLowerCase();

    // 1. Fetch Session
    const session = await prisma.test_sessions.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        user_id: true,
        mock_id: true,
        mock_session_type: true,
        status: true,
        started_at: true,
        expires_at: true,
        time_limit_seconds: true,
        termination_reason: true,
      },
    });

    if (!session) {
      return {
        isValid: false,
        isTerminated: false,
        code: "SESSION_NOT_FOUND",
        error: "Assessment session not found.",
      };
    }

    // 2. Strict Ownership Check
    if (session.user_id !== userId) {
      logger.warn(`[MidExamGuard] Unauthorized session access: user ${userId} tried accessing session ${sessionId}`);
      return {
        isValid: false,
        isTerminated: false,
        code: "UNAUTHORIZED_SESSION_ACCESS",
        error: "Unauthorized: You do not own this assessment session.",
      };
    }

    // 3. Check already terminated states
    if (session.status === "force_submitted" || session.status === "submitted" || session.status === "expired") {
      return {
        isValid: false,
        isTerminated: true,
        terminationReason: session.termination_reason || session.status,
        code: "EXAM_ALREADY_TERMINATED",
        error: `Assessment session is already terminated (${session.termination_reason || session.status}).`,
        session: {
          id: session.id,
          userId: session.user_id,
          status: session.status,
          mockId: session.mock_id,
          mockSessionType: session.mock_session_type,
          startedAt: session.started_at,
          expiresAt: session.expires_at,
          timeLimitSeconds: session.time_limit_seconds,
        },
      };
    }

    if (session.status !== "active" && session.status !== "created") {
      return {
        isValid: false,
        isTerminated: false,
        code: "EXAM_NOT_ACTIVE",
        error: `Assessment session is in state '${session.status}' and cannot accept mutations.`,
      };
    }

    // 4. Session Exam Timer Check
    let examExpiresAtMs = session.expires_at ? session.expires_at.getTime() : null;
    if (!examExpiresAtMs && session.started_at && session.time_limit_seconds) {
      examExpiresAtMs = session.started_at.getTime() + session.time_limit_seconds * 1000;
    }

    if (examExpiresAtMs && now.getTime() >= examExpiresAtMs) {
      // Normal exam time elapsed: mark expired or force_submitted with 'time_limit_reached'
      await this.forceTerminateSession(sessionId, "time_limit_reached", now);
      return {
        isValid: false,
        isTerminated: true,
        terminationReason: "time_limit_reached",
        code: "EXAM_TIME_EXPIRED",
        error: "Assessment time limit has expired.",
        serverTimeRemaining: 0,
      };
    }

    // 5. Mid-Exam Trial Temporal Expiry Check
    // Determine if this session is Trial-backed
    const trialLog = await prisma.trial_usage_logs.findFirst({
      where: {
        session_id: sessionId,
        action_type: "deduction",
      },
      select: {
        user_trial_id: true,
      },
    });

    if (trialLog) {
      // Session is Trial-backed: check trial expiration timestamp
      const userTrial = await prisma.user_trials.findUnique({
        where: { id: trialLog.user_trial_id },
        select: {
          id: true,
          status: true,
          expires_at: true,
        },
      });

      if (userTrial && userTrial.expires_at) {
        if (now.getTime() >= userTrial.expires_at.getTime()) {
          // Trial time has expired mid-exam!
          logger.warn(`[MidExamGuard] Trial expired mid-exam for session ${sessionId}, user ${userId}. Force-terminating.`);
          await this.forceTerminateSession(sessionId, "trial_expired", now);

          return {
            isValid: false,
            isTerminated: true,
            terminationReason: "trial_expired",
            code: "EXAM_TERMINATED_TRIAL_EXPIRED",
            error: "Your free trial duration has expired during the exam. The session has been auto-submitted.",
            serverTimeRemaining: 0,
          };
        }
      }
    }

    // 6. Valid & Active
    const serverTimeRemaining = examExpiresAtMs
      ? Math.max(0, Math.round((examExpiresAtMs - now.getTime()) / 1000))
      : session.time_limit_seconds || 3600;

    return {
      isValid: true,
      isTerminated: false,
      serverTimeRemaining,
      session: {
        id: session.id,
        userId: session.user_id,
        status: session.status,
        mockId: session.mock_id,
        mockSessionType: session.mock_session_type,
        startedAt: session.started_at,
        expiresAt: session.expires_at,
        timeLimitSeconds: session.time_limit_seconds,
      },
    };
  }

  /**
   * Idempotently force-terminates an active session while preserving all previously saved answers.
   */
  static async forceTerminateSession(
    sessionId: string,
    reason: string = "trial_expired",
    terminationTime?: Date
  ): Promise<void> {
    const prisma = getPrismaClient();
    const now = terminationTime || new Date();

    try {
      await prisma.$executeRaw`
        UPDATE public.test_sessions
        SET 
          status = 'force_submitted'::test_session_status_enum,
          termination_reason = ${reason},
          submitted_at = COALESCE(submitted_at, ${now}),
          updated_at = ${now}
        WHERE id = ${sessionId}::uuid
          AND status IN ('created'::test_session_status_enum, 'active'::test_session_status_enum, 'paused'::test_session_status_enum);
      `;
      logger.info(`[MidExamGuard] Session ${sessionId} marked as force_submitted (reason: ${reason})`);
    } catch (err: any) {
      logger.error(`[MidExamGuard] Error force-terminating session ${sessionId}:`, err.message || err);
    }
  }
}

