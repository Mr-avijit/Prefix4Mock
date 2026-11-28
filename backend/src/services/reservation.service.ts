import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { logger } from "../utils/logger";

export interface ReservationConflictItem {
  question_id: string;
  question_code: string;
  reserved_by_session_id: string;
  reserved_by_session_code: string;
  reserved_by_session_title: string;
  lock_reason: string;
}

export class ReservationConflictError extends Error {
  statusCode = 409;
  conflicts: ReservationConflictItem[];

  constructor(message: string, conflicts: ReservationConflictItem[] = []) {
    super(message);
    this.name = "ReservationConflictError";
    this.conflicts = conflicts;
  }
}

export class ReservationForbiddenError extends Error {
  statusCode = 403;
  constructor(message: string) {
    super(message);
    this.name = "ReservationForbiddenError";
  }
}

export class ReservationBadRequestError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "ReservationBadRequestError";
  }
}

export class ReservationNotFoundError extends Error {
  statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = "ReservationNotFoundError";
  }
}

export class ReservationSchemaNotReadyError extends Error {
  statusCode = 503;
  code = "SCHEMA_MIGRATION_REQUIRED";
  missingElements: string[];

  constructor(missingElements: string[]) {
    super(
      `Question reservation engine is currently unavailable because required database schema elements are not applied (${missingElements.join(", ")}). Migration 0062 must be executed.`
    );
    this.name = "ReservationSchemaNotReadyError";
    this.missingElements = missingElements;
  }
}

export class ReservationConnectionPoolTimeoutError extends Error {
  statusCode = 503;
  code = "CONNECTION_POOL_TIMEOUT";
  missingElements: string[] = [];

  constructor(
    message = "Database connection pool is temporarily saturated. Please retry."
  ) {
    super(message);
    this.name = "ReservationConnectionPoolTimeoutError";
  }
}

export class ReservationDatabaseUnavailableError extends Error {
  statusCode = 503;
  code = "DATABASE_UNAVAILABLE";
  missingElements: string[] = [];

  constructor(
    message = "Database service is temporarily unavailable. Please try again shortly."
  ) {
    super(message);
    this.name = "ReservationDatabaseUnavailableError";
  }
}

export class ReservationOperationalError extends Error {
  statusCode = 500;
  code = "OPERATIONAL_ERROR";
  missingElements: string[] = [];

  constructor(
    message = "An operational error occurred while communicating with the database."
  ) {
    super(message);
    this.name = "ReservationOperationalError";
  }
}

export type SchemaCheckStatus =
  | "compatible"
  | "incompatible"
  | "connection_failure"
  | "pool_timeout"
  | "operational_error";

export interface SchemaReadinessResult {
  compatible: boolean;
  status: SchemaCheckStatus;
  tableExists: boolean;
  hasExpiresAt: boolean;
  hasLastHeartbeatAt: boolean;
  missingElements: string[];
  error?: string;
}

export function classifyDatabaseError(err: any): {
  status: "pool_timeout" | "connection_failure" | "operational_error";
  reason: string;
} {
  const code = (err?.code || "").toString().toUpperCase();
  const name = err?.name || "";
  const msg = (err?.message || String(err)).toLowerCase();

  // 1. Connection pool timeout: Prisma P2024 or explicit pool timeout messages
  if (
    code === "P2024" ||
    msg.includes("timed out fetching a new connection from the connection pool") ||
    msg.includes("timed out fetching a connection from the pool") ||
    msg.includes("connection pool") ||
    msg.includes("pool timeout")
  ) {
    return {
      status: "pool_timeout",
      reason: "Prisma connection pool acquisition timeout",
    };
  }

  // 2. Database connectivity failure or server unreachable
  if (
    code === "P1001" ||
    code === "P1002" ||
    code === "P1008" ||
    code === "P1017" ||
    name === "PrismaClientInitializationError" ||
    name === "PrismaClientRustPanicError" ||
    msg.includes("can't reach database server") ||
    msg.includes("connection refused") ||
    msg.includes("closed the connection") ||
    msg.includes("econnrefused") ||
    msg.includes("etimedout") ||
    msg.includes("econnreset") ||
    msg.includes("enotfound") ||
    msg.includes("ehostunreach") ||
    msg.includes("terminated unexpectedly") ||
    msg.includes("socket disconnected")
  ) {
    return {
      status: "connection_failure",
      reason: "Database connectivity failure or server unreachable",
    };
  }

  // 3. Generic operational database error
  return {
    status: "operational_error",
    reason: "Operational database failure during schema inspection",
  };
}

export const DEFAULT_LEASE_TTL_MINUTES = 30;

export function getLeaseTTLMs(): number {
  const envMinutes = process.env.RESERVATION_LEASE_TTL_MINUTES;
  if (envMinutes) {
    const parsed = parseInt(envMinutes, 10);
    if (!isNaN(parsed) && parsed > 0) {
      return parsed * 60 * 1000;
    }
  }
  return DEFAULT_LEASE_TTL_MINUTES * 60 * 1000;
}

export function isPersistentStatus(sessionStatus: string): boolean {
  return [
    "pending_review",
    "ready_for_review",
    "resubmitted",
    "approved",
    "scheduled",
    "live",
  ].includes(sessionStatus);
}

export function deriveLockReason(sessionStatus: string): string {
  switch (sessionStatus) {
    case "pending_review":
    case "ready_for_review":
    case "resubmitted":
      return "pending_review";
    case "approved":
      return "approved";
    case "scheduled":
      return "scheduled";
    case "live":
      return "live";
    default:
      return "session_draft";
  }
}

export function isTerminalOrReleasedStatus(sessionStatus: string): boolean {
  return ["rejected", "completed", "archived"].includes(sessionStatus);
}

type TxClient = Prisma.TransactionClient;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ReservationService {
  private static hasLoggedSchemaWarning = false;
  private static schemaReadinessCache: SchemaReadinessResult | null = null;
  private static lastSchemaCheckAt = 0;
  private static readonly SCHEMA_CHECK_CACHE_TTL_MS = 60000;

  /**
   * Reset the schema check cache (useful for testing or after migration execution).
   */
  static resetSchemaCheckCache(): void {
    ReservationService.schemaReadinessCache = null;
    ReservationService.lastSchemaCheckAt = 0;
    ReservationService.hasLoggedSchemaWarning = false;
  }

  /**
   * Override schema compatibility result for deterministic unit testing.
   */
  static setSchemaCompatibilityOverride(override: Partial<SchemaReadinessResult> | null): void {
    if (override) {
      const status: SchemaCheckStatus =
        override.status || (override.compatible ? "compatible" : "incompatible");
      ReservationService.schemaReadinessCache = {
        compatible: override.compatible ?? false,
        status,
        tableExists: override.tableExists ?? false,
        hasExpiresAt: override.hasExpiresAt ?? false,
        hasLastHeartbeatAt: override.hasLastHeartbeatAt ?? false,
        missingElements: override.missingElements ?? [],
        error: override.error,
      };
      ReservationService.lastSchemaCheckAt = Date.now() + 1000000000;
    } else {
      ReservationService.schemaReadinessCache = null;
      ReservationService.lastSchemaCheckAt = 0;
    }
  }

  /**
   * Safely inspects the connected database to determine if the reservation table
   * and all required lifecycle columns (expires_at, last_heartbeat_at) exist.
   * Confirmed schema inspection results are cached for 60 seconds.
   * Operational failures (timeouts, network drops) are NOT cached to prevent poisoning.
   */
  static async checkSchemaCompatibility(forceRefresh = false): Promise<SchemaReadinessResult> {
    const now = Date.now();
    if (
      !forceRefresh &&
      ReservationService.schemaReadinessCache &&
      now - ReservationService.lastSchemaCheckAt < ReservationService.SCHEMA_CHECK_CACHE_TTL_MS
    ) {
      return ReservationService.schemaReadinessCache;
    }

    try {
      const rows = await prisma.$queryRaw<Array<{ column_name: string }>>`
        SELECT column_name
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'session_question_reservations'
      `;

      const columns = new Set((rows || []).map((r) => r.column_name.toLowerCase()));
      const tableExists = columns.size > 0;
      const hasExpiresAt = columns.has("expires_at");
      const hasLastHeartbeatAt = columns.has("last_heartbeat_at");

      const missingElements: string[] = [];
      if (!tableExists) {
        missingElements.push("table public.session_question_reservations");
      } else {
        if (!hasExpiresAt) missingElements.push('column "expires_at"');
        if (!hasLastHeartbeatAt) missingElements.push('column "last_heartbeat_at"');
      }

      const compatible = tableExists && hasExpiresAt && hasLastHeartbeatAt;
      const result: SchemaReadinessResult = {
        compatible,
        status: compatible ? "compatible" : "incompatible",
        tableExists,
        hasExpiresAt,
        hasLastHeartbeatAt,
        missingElements,
      };

      // Successfully queried schema: cache result
      ReservationService.schemaReadinessCache = result;
      ReservationService.lastSchemaCheckAt = now;
      return result;
    } catch (err: any) {
      const classified = classifyDatabaseError(err);
      const errorMessage = err?.message || String(err);

      if (classified.status === "pool_timeout") {
        logger.error(
          `[ReservationService] Connection pool acquisition timeout during schema check: ${errorMessage}`
        );
      } else if (classified.status === "connection_failure") {
        logger.error(
          `[ReservationService] Database connectivity failure during schema check: ${errorMessage}`
        );
      } else {
        logger.error(
          `[ReservationService] Operational error during schema check: ${errorMessage}`
        );
      }

      const result: SchemaReadinessResult = {
        compatible: false,
        status: classified.status,
        tableExists: false,
        hasExpiresAt: false,
        hasLastHeartbeatAt: false,
        missingElements: [], // CRITICAL: do NOT claim schema elements are missing on operational failure!
        error: `${classified.reason}: ${errorMessage}`,
      };

      // CRITICAL: DO NOT cache operational failures!
      // This prevents poisoning the 60-second cache so subsequent requests or retries can succeed immediately.
      return result;
    }
  }

  /**
   * Asserts that the database schema is compatible with Phase 2 reservation operations.
   * Throws targeted error types depending on the failure root cause:
   * - ReservationSchemaNotReadyError (HTTP 503, SCHEMA_MIGRATION_REQUIRED) on confirmed missing schema
   * - ReservationConnectionPoolTimeoutError (HTTP 503, CONNECTION_POOL_TIMEOUT) on pool saturation
   * - ReservationDatabaseUnavailableError (HTTP 503, DATABASE_UNAVAILABLE) on connectivity loss
   * - ReservationOperationalError (HTTP 500, OPERATIONAL_ERROR) on other runtime errors
   */
  static async assertSchemaReady(): Promise<void> {
    const readiness = await ReservationService.checkSchemaCompatibility();
    if (readiness.compatible) {
      return;
    }

    if (readiness.status === "incompatible") {
      throw new ReservationSchemaNotReadyError(readiness.missingElements);
    }
    if (readiness.status === "pool_timeout") {
      throw new ReservationConnectionPoolTimeoutError(
        readiness.error || "Database connection pool is temporarily saturated. Please retry."
      );
    }
    if (readiness.status === "connection_failure") {
      throw new ReservationDatabaseUnavailableError(
        readiness.error || "Database service is temporarily unavailable. Please try again shortly."
      );
    }
    throw new ReservationOperationalError(
      readiness.error || "An operational error occurred while communicating with the database."
    );
  }

  /**
   * Lock `mocks` row FOR UPDATE inside tx and assert ownership + editability.
   */
  static async lockAndAuthorizeSessionTx(
    tx: TxClient,
    sessionId: string,
    userId: string,
    role: string,
    allowPublishedEditForAdmin = true
  ) {
    if (!UUID_RE.test(sessionId)) {
      throw new ReservationBadRequestError("Invalid session ID format.");
    }

    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        mock_code: string;
        title: string;
        created_by: string | null;
        owner_role: string;
        session_type: string;
        status: string;
        total_marks: any;
      }>
    >(Prisma.sql`
      SELECT id, mock_code, title, created_by, owner_role, session_type, status::text AS status, total_marks
      FROM public.mocks
      WHERE id = ${sessionId}::uuid
      FOR UPDATE
    `);

    const session = rows[0];
    if (!session) {
      throw new ReservationNotFoundError("Session not found.");
    }

    if (role !== "admin" && session.created_by !== userId) {
      throw new ReservationForbiddenError("Forbidden: You do not own this session.");
    }

    if (["completed", "archived"].includes(session.status)) {
      throw new ReservationBadRequestError(
        `Cannot modify questions on a ${session.status} session.`
      );
    }

    if (role === "expert") {
      if (session.session_type === "quiz" && session.status === "live") {
        throw new ReservationBadRequestError(
          "Cannot modify questions on an active live Quiz session."
        );
      }
      if (
        session.session_type === "mock" &&
        !["draft", "rejected", "pending_review"].includes(session.status)
      ) {
        throw new ReservationBadRequestError(
          `Experts cannot modify Mock questions in '${session.status}' status.`
        );
      }
    } else if (!allowPublishedEditForAdmin && session.status === "live") {
      throw new ReservationBadRequestError("Cannot modify questions on an active live session.");
    }

    return session;
  }

  /**
   * Synchronize a session's ordered question_ids atomically with row locks + partial unique reservation enforcement.
   * Releases removed questions and reserves newly added questions with lease TTL for drafts or persistent locks.
   */
  static async syncSessionQuestionsTx(
    tx: TxClient,
    params: {
      sessionId: string;
      questionIds: string[];
      userId: string;
      role: string;
      sessionType: string;
      sessionStatus: string;
    }
  ): Promise<{ reservedCount: number; releasedCount: number; totalMarks: number }> {
    await ReservationService.assertSchemaReady();

    const { sessionId, userId, role, sessionType, sessionStatus } = params;
    const orderedIds = Array.from(
      new Set(
        (params.questionIds || [])
          .map((id) => String(id || "").trim())
          .filter((id) => UUID_RE.test(id))
      )
    );

    const terminal = isTerminalOrReleasedStatus(sessionStatus);

    // 1. Existing active reservations for this session (soft or persistent)
    const existingActive = await tx.$queryRaw<Array<{ question_id: string }>>(Prisma.sql`
      SELECT question_id::text AS question_id
      FROM public.session_question_reservations
      WHERE session_id = ${sessionId}::uuid
        AND status IN ('active', 'reserved_soft', 'reserved_persistent')
      FOR UPDATE
    `);
    const existingSet = new Set(existingActive.map((r) => r.question_id));
    const targetSet = new Set(orderedIds);

    const toRelease = existingActive
      .map((r) => r.question_id)
      .filter((qId) => terminal || !targetSet.has(qId));

    let releasedCount = 0;
    if (toRelease.length > 0) {
      const releaseReason =
        sessionStatus === "rejected"
          ? "rejected_by_admin"
          : sessionStatus === "completed"
          ? "session_completed"
          : sessionStatus === "archived"
          ? "session_cancelled"
          : "removed_from_session";

      await tx.$executeRaw(Prisma.sql`
        UPDATE public.session_question_reservations
        SET status = 'released',
            released_at = NOW(),
            release_reason = ${releaseReason},
            updated_at = NOW()
        WHERE session_id = ${sessionId}::uuid
          AND status IN ('active', 'reserved_soft', 'reserved_persistent')
          AND question_id = ANY(${toRelease}::uuid[])
      `);
      releasedCount = toRelease.length;
    }

    let reservedCount = 0;
    let totalMarks = 0;

    if (orderedIds.length > 0) {
      // 2. Lock target questions in sorted order to prevent deadlocks
      const sortedIds = [...orderedIds].sort();
      const qRows = await tx.$queryRaw<
        Array<{
          id: string;
          question_code: string;
          created_by: string | null;
          session_type: string | null;
          status: string;
          is_active: boolean;
          marks: any;
        }>
      >(Prisma.sql`
        SELECT id::text AS id, question_code, created_by::text AS created_by,
               session_type, status::text AS status, is_active, marks
        FROM public.questions
        WHERE id = ANY(${sortedIds}::uuid[])
        ORDER BY id ASC
        FOR UPDATE
      `);

      const qMap = new Map(qRows.map((q) => [q.id, q]));
      for (const qId of orderedIds) {
        const q = qMap.get(qId);
        if (!q || !q.is_active) {
          throw new ReservationBadRequestError(`Question ${qId} does not exist or is inactive.`);
        }
        if (["rejected", "archived", "suspended"].includes(q.status)) {
          throw new ReservationBadRequestError(
            `Question ${q.question_code} cannot be used because its status is '${q.status}'.`
          );
        }
        // Strict assessment eligibility: Live, scheduled, and approved sessions can ONLY contain approved questions
        if (["scheduled", "live", "approved"].includes(sessionStatus) && q.status !== "approved") {
          throw new ReservationBadRequestError(
            `Question ${q.question_code} cannot be published in an active session because its status is '${q.status}'. Only Admin-approved questions are eligible for scheduled or live assessments.`
          );
        }
        if (role === "expert") {
          const isOwn = q.created_by === userId;
          const isApprovedMock = q.session_type === "mock" && q.status === "approved";
          if (!isOwn && !isApprovedMock) {
            throw new ReservationForbiddenError(
              `Forbidden: You do not have access to question ${q.question_code}.`
            );
          }
        }
        totalMarks += Number(q.marks || 1);
      }

      if (!terminal) {
        // 3a. Lazily release any expired soft leases on target questions
        await tx.$executeRaw(Prisma.sql`
          UPDATE public.session_question_reservations
          SET status = 'released',
              released_at = NOW(),
              release_reason = 'lease_expired',
              updated_at = NOW()
          WHERE question_id = ANY(${sortedIds}::uuid[])
            AND status IN ('active', 'reserved_soft')
            AND expires_at IS NOT NULL
            AND expires_at <= NOW()
        `);

        // 3b. Check active, non-expired reservations on all target questions held by OTHER sessions
        const conflictsRaw = await tx.$queryRaw<
          Array<{
            question_id: string;
            session_id: string;
            lock_reason: string;
            mock_code: string;
            title: string;
          }>
        >(Prisma.sql`
          SELECT r.question_id::text AS question_id,
                 r.session_id::text AS session_id,
                 r.lock_reason,
                 m.mock_code,
                 m.title
          FROM public.session_question_reservations r
          JOIN public.mocks m ON m.id = r.session_id
          WHERE r.question_id = ANY(${sortedIds}::uuid[])
            AND r.status IN ('active', 'reserved_soft', 'reserved_persistent')
            AND r.session_id <> ${sessionId}::uuid
            AND (r.expires_at IS NULL OR r.expires_at > NOW())
          FOR UPDATE OF r
        `);

        if (conflictsRaw.length > 0) {
          const conflicts: ReservationConflictItem[] = conflictsRaw.map((c) => ({
            question_id: c.question_id,
            question_code: qMap.get(c.question_id)?.question_code || c.question_id,
            reserved_by_session_id: c.session_id,
            reserved_by_session_code: c.mock_code,
            reserved_by_session_title: c.title,
            lock_reason: c.lock_reason,
          }));
          const first = conflicts[0];
          throw new ReservationConflictError(
            `Question ${first.question_code} is already reserved by session #${first.reserved_by_session_code} ("${first.reserved_by_session_title}").`,
            conflicts
          );
        }

        const lockReason = deriveLockReason(sessionStatus);
        const isDraft = !isPersistentStatus(sessionStatus);
        const newStatus = isDraft ? "reserved_soft" : "reserved_persistent";
        const ttlMs = getLeaseTTLMs();
        const ttlSeconds = Math.floor(ttlMs / 1000);
        const expiresAt = isDraft ? new Date(Date.now() + ttlMs) : null;
        const lastHeartbeatAt = isDraft ? new Date() : null;

        // Update lock_reason and extend lease on already held reservations
        if (existingSet.size > 0) {
          if (isDraft) {
            await tx.$executeRaw(Prisma.sql`
              UPDATE public.session_question_reservations
              SET lock_reason = ${lockReason},
                  session_type = ${sessionType},
                  status = 'reserved_soft',
                  expires_at = NOW() + (${ttlSeconds} || ' seconds')::interval,
                  last_heartbeat_at = NOW(),
                  updated_at = NOW()
              WHERE session_id = ${sessionId}::uuid
                AND status IN ('active', 'reserved_soft', 'reserved_persistent')
                AND question_id = ANY(${sortedIds}::uuid[])
            `);
          } else {
            await tx.$executeRaw(Prisma.sql`
              UPDATE public.session_question_reservations
              SET lock_reason = ${lockReason},
                  session_type = ${sessionType},
                  status = 'reserved_persistent',
                  expires_at = NULL,
                  updated_at = NOW()
              WHERE session_id = ${sessionId}::uuid
                AND status IN ('active', 'reserved_soft', 'reserved_persistent')
                AND question_id = ANY(${sortedIds}::uuid[])
            `);
          }
        }

        const newlyAdding = sortedIds.filter((qId) => !existingSet.has(qId));
        if (newlyAdding.length > 0) {
          try {
            await tx.session_question_reservations.createMany({
              data: newlyAdding.map((qId) => ({
                question_id: qId,
                session_id: sessionId,
                reserved_by: userId,
                reserved_role: role,
                session_type: sessionType,
                status: newStatus,
                lock_reason: lockReason,
                expires_at: expiresAt,
                last_heartbeat_at: lastHeartbeatAt,
              })),
            });
            reservedCount = newlyAdding.length;
          } catch (err: any) {
            if (err?.code === "P2002" || String(err?.message || "").includes("23505")) {
              throw new ReservationConflictError(
                "One or more selected questions were concurrently locked by another session."
              );
            }
            throw err;
          }
        }
      }
    }

    // 4. Rebuild mock_questions ordering safely
    await tx.mock_questions.deleteMany({
      where: { mock_id: sessionId },
    });

    if (orderedIds.length > 0) {
      await tx.mock_questions.createMany({
        data: orderedIds.map((qId, idx) => ({
          mock_id: sessionId,
          question_id: qId,
          question_order: idx + 1,
          is_locked: !terminal,
        })),
      });
    }

    return { reservedCount, releasedCount, totalMarks };
  }

  /**
   * Renew the soft reservation lease (heartbeat) for an active draft session.
   */
  static async renewSessionReservationLease(params: {
    sessionId: string;
    userId: string;
    role: string;
  }): Promise<{
    sessionId: string;
    renewedCount: number;
    expiresAt: string;
  }> {
    await ReservationService.assertSchemaReady();

    const { sessionId, userId, role } = params;
    const ttlMs = getLeaseTTLMs();
    const ttlSeconds = Math.floor(ttlMs / 1000);

    return await prisma.$transaction(
      async (tx) => {
        const session = await ReservationService.lockAndAuthorizeSessionTx(
          tx,
          sessionId,
          userId,
          role
        );

        if (!["draft", "rejected"].includes(session.status)) {
          throw new ReservationBadRequestError(
            `Heartbeat lease renewal is only permitted for draft sessions (current status: '${session.status}').`
          );
        }

        const expiresAt = new Date(Date.now() + ttlMs);

        const renewed = await tx.$executeRaw(Prisma.sql`
          UPDATE public.session_question_reservations
          SET expires_at = NOW() + (${ttlSeconds} || ' seconds')::interval,
              last_heartbeat_at = NOW(),
              updated_at = NOW()
          WHERE session_id = ${sessionId}::uuid
            AND status IN ('active', 'reserved_soft')
        `);

        return {
          sessionId,
          renewedCount: Number(renewed || 0),
          expiresAt: expiresAt.toISOString(),
        };
      },
      { timeout: 10000 }
    );
  }

  /**
   * Periodically cleans up expired soft draft reservations across all abandoned sessions.
   * Gracefully pauses if required schema (migration 0062) has not been applied.
   */
  static async cleanupExpiredSoftReservations(): Promise<{
    releasedCount: number;
    expiredSessionIds: string[];
    pausedReason?: string;
  }> {
    const readiness = await ReservationService.checkSchemaCompatibility();
    if (!readiness.compatible) {
      if (readiness.status === "incompatible") {
        if (!ReservationService.hasLoggedSchemaWarning) {
          logger.warn(
            `[ReservationService] Soft lease cleanup worker is paused: database schema is missing required elements (${readiness.missingElements.join(", ")}). Migration 0062_session_question_reservations_and_locking.sql must be applied to activate soft lease TTL cleanup.`
          );
          ReservationService.hasLoggedSchemaWarning = true;
        }
        return {
          releasedCount: 0,
          expiredSessionIds: [],
          pausedReason: "schema_incompatible",
        };
      }

      // Operational failures (pool timeout, connectivity failure, operational error)
      logger.warn(
        `[ReservationService] Soft lease cleanup worker skipped cycle due to database operational state (${readiness.status}): ${readiness.error || "unavailable"}. Will retry next cycle.`
      );
      return {
        releasedCount: 0,
        expiredSessionIds: [],
        pausedReason: readiness.status,
      };
    }

    if (ReservationService.hasLoggedSchemaWarning) {
      logger.info(
        "[ReservationService] Database schema compatibility confirmed. Resuming soft lease cleanup background worker."
      );
      ReservationService.hasLoggedSchemaWarning = false;
    }

    return await prisma.$transaction(
      async (tx) => {
        const expiredRows = await tx.$queryRaw<
          Array<{ id: string; session_id: string; question_id: string }>
        >(Prisma.sql`
          SELECT id::text AS id, session_id::text AS session_id, question_id::text AS question_id
          FROM public.session_question_reservations
          WHERE status IN ('active', 'reserved_soft')
            AND expires_at IS NOT NULL
            AND expires_at <= NOW()
          FOR UPDATE SKIP LOCKED
          LIMIT 500
        `);

        if (expiredRows.length === 0) {
          return { releasedCount: 0, expiredSessionIds: [] };
        }

        const expiredIds = expiredRows.map((r) => r.id);
        const sessionIds = Array.from(new Set(expiredRows.map((r) => r.session_id)));

        await tx.$executeRaw(Prisma.sql`
          UPDATE public.session_question_reservations
          SET status = 'released',
              released_at = NOW(),
              release_reason = 'lease_expired',
              updated_at = NOW()
          WHERE id = ANY(${expiredIds}::uuid[])
        `);

        // Unlock mock_questions for expired items in a single atomic query
        await tx.$executeRaw(Prisma.sql`
          UPDATE public.mock_questions mq
          SET is_locked = false
          WHERE (mq.mock_id, mq.question_id) IN (
            SELECT session_id, question_id
            FROM public.session_question_reservations
            WHERE id = ANY(${expiredIds}::uuid[])
          )
        `);

        return {
          releasedCount: expiredIds.length,
          expiredSessionIds: sessionIds,
        };
      },
      { timeout: 15000 }
    );
  }

  /**
   * @deprecated In-process background cleanup worker has been retired in Phase 2.
   * Periodic cleanup is executed via external scheduler endpoint POST /api/cron/reservations/cleanup.
   */
  static startCleanupWorker(intervalMs: number = 60000): void {
    logger.warn(
      `[ReservationService] In-process background cleanup worker has been retired in Phase 2. Automatic interval execution is disabled. Use external cron API /api/cron/reservations/cleanup.`
    );
  }

  /**
   * @deprecated In-process background cleanup worker has been retired in Phase 2.
   */
  static stopCleanupWorker(): void {
    // No-op: in-process worker is retired
  }

  /**
   * Check whether an in-process background worker is active.
   * Always returns false following Phase 2 worker retirement.
   */
  static isWorkerRunning(): boolean {
    return false;
  }

  /**
   * Atomically reserve & append one or more questions to an existing session.
   * Returns 409 Conflict if any question is already actively reserved by another session.
   */
  static async reserveQuestionsForSession(params: {
    sessionId: string;
    questionIds: string[];
    userId: string;
    role: string;
  }) {
    await ReservationService.assertSchemaReady();

    const { sessionId, userId, role } = params;
    const requestedIds = Array.from(
      new Set(
        (params.questionIds || [])
          .map((id) => String(id || "").trim())
          .filter((id) => UUID_RE.test(id))
      )
    );

    if (requestedIds.length === 0) {
      throw new ReservationBadRequestError("At least one valid question ID is required.");
    }

    return await prisma.$transaction(
      async (tx) => {
        const session = await ReservationService.lockAndAuthorizeSessionTx(
          tx,
          sessionId,
          userId,
          role
        );

        const existingRows = await tx.mock_questions.findMany({
          where: { mock_id: sessionId },
          orderBy: { question_order: "asc" },
          select: { question_id: true },
        });
        const existingOrdered = existingRows.map((r) => r.question_id);
        const existingSet = new Set(existingOrdered);
        const mergedOrdered = [...existingOrdered];
        for (const qId of requestedIds) {
          if (!existingSet.has(qId)) {
            mergedOrdered.push(qId);
            existingSet.add(qId);
          }
        }

        const syncRes = await ReservationService.syncSessionQuestionsTx(tx, {
          sessionId,
          questionIds: mergedOrdered,
          userId,
          role,
          sessionType: session.session_type,
          sessionStatus: session.status,
        });

        await tx.mocks.update({
          where: { id: sessionId },
          data: {
            total_marks: syncRes.totalMarks,
            updated_at: new Date(),
          },
        });

        return {
          sessionId,
          questionIds: mergedOrdered,
          reservedAdded: syncRes.reservedCount,
          totalQuestions: mergedOrdered.length,
          totalMarks: syncRes.totalMarks,
        };
      },
      { timeout: 15000 }
    );
  }

  /**
   * Atomically remove & unlock a single question from a session, re-sequencing question_order.
   */
  static async removeQuestionFromSession(params: {
    sessionId: string;
    questionId: string;
    userId: string;
    role: string;
    reason?: string;
  }) {
    const { sessionId, questionId, userId, role, reason } = params;
    if (!UUID_RE.test(questionId)) {
      throw new ReservationBadRequestError("Invalid question ID format.");
    }

    return await prisma.$transaction(
      async (tx) => {
        await ReservationService.lockAndAuthorizeSessionTx(tx, sessionId, userId, role);

        await tx.$executeRaw(Prisma.sql`
          UPDATE public.session_question_reservations
          SET status = 'released',
              released_at = NOW(),
              release_reason = ${reason || "removed_from_session"},
              updated_at = NOW()
          WHERE session_id = ${sessionId}::uuid
            AND question_id = ${questionId}::uuid
            AND status IN ('active', 'reserved_soft', 'reserved_persistent')
        `);

        await tx.mock_questions.deleteMany({
          where: {
            mock_id: sessionId,
            question_id: questionId,
          },
        });

        const remaining = await tx.mock_questions.findMany({
          where: { mock_id: sessionId },
          orderBy: { question_order: "asc" },
          include: {
            questions: { select: { marks: true } },
          },
        });

        if (remaining.length > 0) {
          // Two-phase bump prevents unique (mock_id, question_order) collision
          await tx.$executeRaw(Prisma.sql`
            UPDATE public.mock_questions
            SET question_order = question_order + 100000
            WHERE mock_id = ${sessionId}::uuid
          `);

          for (let i = 0; i < remaining.length; i++) {
            await tx.mock_questions.update({
              where: { id: remaining[i].id },
              data: { question_order: i + 1 },
            });
          }
        }

        const totalMarks = remaining.reduce(
          (sum, row) => sum + Number(row.marks_override ?? row.questions?.marks ?? 0),
          0
        );

        await tx.mocks.update({
          where: { id: sessionId },
          data: {
            total_marks: totalMarks,
            updated_at: new Date(),
          },
        });

        return {
          sessionId,
          removedQuestionId: questionId,
          totalQuestions: remaining.length,
          totalMarks,
        };
      },
      { timeout: 15000 }
    );
  }

  /**
   * Atomically reorder attached questions inside a session.
   */
  static async reorderSessionQuestions(params: {
    sessionId: string;
    orderedQuestionIds: string[];
    userId: string;
    role: string;
  }) {
    const { sessionId, orderedQuestionIds, userId, role } = params;
    const requested = Array.from(
      new Set(
        (orderedQuestionIds || [])
          .map((id) => String(id || "").trim())
          .filter((id) => UUID_RE.test(id))
      )
    );

    return await prisma.$transaction(
      async (tx) => {
        await ReservationService.lockAndAuthorizeSessionTx(tx, sessionId, userId, role);

        const existing = await tx.mock_questions.findMany({
          where: { mock_id: sessionId },
          orderBy: { question_order: "asc" },
          select: { id: true, question_id: true },
        });

        if (existing.length === 0) {
          return { sessionId, orderedQuestionIds: [] };
        }

        const existingByQuestion = new Map(existing.map((r) => [r.question_id, r.id]));
        const finalOrder: string[] = [];
        for (const qId of requested) {
          if (existingByQuestion.has(qId)) {
            finalOrder.push(qId);
          }
        }
        for (const row of existing) {
          if (!finalOrder.includes(row.question_id)) {
            finalOrder.push(row.question_id);
          }
        }

        await tx.$executeRaw(Prisma.sql`
          UPDATE public.mock_questions
          SET question_order = question_order + 100000
          WHERE mock_id = ${sessionId}::uuid
        `);

        for (let i = 0; i < finalOrder.length; i++) {
          const mqId = existingByQuestion.get(finalOrder[i])!;
          await tx.mock_questions.update({
            where: { id: mqId },
            data: { question_order: i + 1 },
          });
        }

        return { sessionId, orderedQuestionIds: finalOrder };
      },
      { timeout: 15000 }
    );
  }

  /**
   * Release all active reservations held by a session (rejection, completion, cancellation, discard).
   */
  static async releaseAllForSessionTx(
    tx: TxClient,
    sessionId: string,
    reason: string
  ): Promise<number> {
    const released = await tx.$executeRaw(Prisma.sql`
      UPDATE public.session_question_reservations
      SET status = 'released',
          released_at = NOW(),
          release_reason = ${reason},
          updated_at = NOW()
      WHERE session_id = ${sessionId}::uuid
        AND status IN ('active', 'reserved_soft', 'reserved_persistent')
    `);

    await tx.mock_questions.updateMany({
      where: { mock_id: sessionId },
      data: { is_locked: false },
    });

    return Number(released || 0);
  }

  /**
   * Update lock_reason on active reservations when session status advances (e.g. draft -> pending_review -> approved/scheduled/live).
   * Transitions draft soft reservations to persistent reservations or refreshes draft leases.
   */
  static async updateLockReasonForSessionTx(
    tx: TxClient,
    sessionId: string,
    newSessionStatus: string
  ): Promise<void> {
    // Strict assessment eligibility: Live, scheduled, and approved sessions can ONLY contain approved questions
    if (["scheduled", "live", "approved"].includes(newSessionStatus)) {
      const unapproved = await tx.$queryRaw<Array<{ id: string; question_code: string; status: string }>>(Prisma.sql`
        SELECT q.id::text AS id, q.question_code, q.status::text AS status
        FROM public.session_question_reservations r
        JOIN public.questions q ON q.id = r.question_id
        WHERE r.session_id = ${sessionId}::uuid
          AND r.status IN ('active', 'reserved_soft', 'reserved_persistent')
          AND q.status != 'approved'
        LIMIT 1
      `);
      if (unapproved.length > 0) {
        throw new ReservationBadRequestError(
          `Cannot publish or schedule session: Question ${unapproved[0].question_code} is '${unapproved[0].status}'. Only Admin-approved questions are eligible for active assessments.`
        );
      }
    }

    const lockReason = deriveLockReason(newSessionStatus);
    const isDraft = !isPersistentStatus(newSessionStatus);
    const newStatus = isDraft ? "reserved_soft" : "reserved_persistent";
    const ttlSeconds = Math.floor(getLeaseTTLMs() / 1000);

    if (isDraft) {
      await tx.$executeRaw(Prisma.sql`
        UPDATE public.session_question_reservations
        SET lock_reason = ${lockReason},
            status = ${newStatus},
            expires_at = NOW() + (${ttlSeconds} || ' seconds')::interval,
            last_heartbeat_at = NOW(),
            updated_at = NOW()
        WHERE session_id = ${sessionId}::uuid
          AND status IN ('active', 'reserved_soft', 'reserved_persistent')
      `);
    } else {
      await tx.$executeRaw(Prisma.sql`
        UPDATE public.session_question_reservations
        SET lock_reason = ${lockReason},
            status = ${newStatus},
            expires_at = NULL,
            updated_at = NOW()
        WHERE session_id = ${sessionId}::uuid
          AND status IN ('active', 'reserved_soft', 'reserved_persistent')
      `);
    }
  }
}
