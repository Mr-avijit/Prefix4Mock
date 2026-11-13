import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";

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
  /**
   * Lock `mocks` row FOR UPDATE inside tx and assert ownership + editability.
   */
  private static async lockAndAuthorizeSessionTx(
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
   * Releases removed questions and reserves newly added questions.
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
    const { sessionId, userId, role, sessionType, sessionStatus } = params;
    const orderedIds = Array.from(
      new Set(
        (params.questionIds || [])
          .map((id) => String(id || "").trim())
          .filter((id) => UUID_RE.test(id))
      )
    );

    const terminal = isTerminalOrReleasedStatus(sessionStatus);

    // 1. Existing active reservations for this session
    const existingActive = await tx.$queryRaw<Array<{ question_id: string }>>(Prisma.sql`
      SELECT question_id::text AS question_id
      FROM public.session_question_reservations
      WHERE session_id = ${sessionId}::uuid AND status = 'active'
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
          AND status = 'active'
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
        // 3. Check active reservations on all target questions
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
            AND r.status = 'active'
            AND r.session_id <> ${sessionId}::uuid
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

        // Update lock_reason on already held reservations
        if (existingSet.size > 0) {
          await tx.$executeRaw(Prisma.sql`
            UPDATE public.session_question_reservations
            SET lock_reason = ${lockReason},
                session_type = ${sessionType},
                updated_at = NOW()
            WHERE session_id = ${sessionId}::uuid
              AND status = 'active'
              AND question_id = ANY(${sortedIds}::uuid[])
          `);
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
                status: "active",
                lock_reason: lockReason,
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
   * Atomically reserve & append one or more questions to an existing session.
   * Returns 409 Conflict if any question is already actively reserved by another session.
   */
  static async reserveQuestionsForSession(params: {
    sessionId: string;
    questionIds: string[];
    userId: string;
    role: string;
  }) {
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
            AND status = 'active'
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
        // Append any missing IDs so reordering never drops existing items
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
        AND status = 'active'
    `);

    await tx.mock_questions.updateMany({
      where: { mock_id: sessionId },
      data: { is_locked: false },
    });

    return Number(released || 0);
  }

  /**
   * Update lock_reason on active reservations when session status advances (e.g. pending_review -> approved/scheduled/live).
   */
  static async updateLockReasonForSessionTx(
    tx: TxClient,
    sessionId: string,
    newSessionStatus: string
  ): Promise<void> {
    const lockReason = deriveLockReason(newSessionStatus);
    await tx.$executeRaw(Prisma.sql`
      UPDATE public.session_question_reservations
      SET lock_reason = ${lockReason},
          updated_at = NOW()
      WHERE session_id = ${sessionId}::uuid
        AND status = 'active'
    `);
  }
}
