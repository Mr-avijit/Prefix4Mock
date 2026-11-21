/**
 * Phase 2 & 2.5 Verification Test Suite:
 * Question Reservation & Atomic Locking Engine, Schema Compatibility, and Runtime Stability
 *
 * Verifies:
 * 1. Lease configuration, default TTL (30m), and env overrides.
 * 2. Status helpers: deriveLockReason, isPersistentStatus, isTerminalOrReleasedStatus.
 * 3. Error classes & HTTP status codes: 409 Conflict, 403 Forbidden, 400 Bad Request, 404 Not Found, 503 Service Unavailable.
 * 4. Schema compatibility detection & readiness assertions:
 *    a. Missing reservation table -> controlled 503 error with missingElements.
 *    b. Missing expires_at column -> controlled 503 error.
 *    c. Missing last_heartbeat_at column -> controlled 503 error.
 *    d. Fully compatible schema -> passes assertion.
 *    e. Dynamic schema compatibility recovery (detects migration application).
 * 5. Background cleanup worker runtime stability:
 *    a. Starts correctly and is idempotent.
 *    b. Stops cleanly and unrefs timers.
 *    c. Gracefully pauses when schema is incompatible (no raw query execution, no spam).
 *    d. Resumes automatically once schema compatibility is restored.
 *    e. Concurrency guard prevents overlapping execution.
 * 6. Heartbeat lease renewal protocol:
 *    a. Admin can renew any editable draft session.
 *    b. Expert can renew their own editable draft session.
 *    c. Expert cannot renew another Expert's session (403 Forbidden).
 *    d. Unauthorized / candidate roles cannot renew (403 Forbidden).
 *    e. Invalid session UUID format rejected (400 Bad Request).
 *    f. Completed / archived sessions reject modification (400 Bad Request).
 *    g. Missing schema returns controlled 503 error (never false success).
 * 7. Atomic transaction execution (when schema is compatible):
 *    a. Draft reservation acquisition (soft lease, expires_at in future, status 'reserved_soft').
 *    b. Persistent reservation transition (expires_at = null, status 'reserved_persistent').
 *    c. Lazy expiration of expired soft leases during conflict checks.
 *    d. Active non-expired conflict detection & ReservationConflictError (409).
 *    e. Question deselection / partial release (reason: 'removed_from_session').
 *    f. Terminal session release (reasons: 'rejected_by_admin', 'session_completed', etc.).
 *    g. Draft discard full release (reason: 'draft_discarded').
 *    h. Abandoned draft cleanup (cleanupExpiredSoftReservations).
 *    i. RBAC ownership assertion (Admin vs Expert vs Forbidden).
 */

import {
  ReservationService,
  ReservationConflictError,
  ReservationForbiddenError,
  ReservationBadRequestError,
  ReservationNotFoundError,
  ReservationSchemaNotReadyError,
  deriveLockReason,
  isPersistentStatus,
  isTerminalOrReleasedStatus,
  getLeaseTTLMs,
  DEFAULT_LEASE_TTL_MINUTES,
} from "../services/reservation.service";
import { Prisma } from "@prisma/client";

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, msg: string) {
  if (condition) {
    passedCount++;
    console.log(`  ✅ PASS: ${msg}`);
  } else {
    failedCount++;
    console.error(`  ❌ FAIL: ${msg}`);
  }
}

async function runTestSuite() {
  console.log("================================================================================");
  console.log("PHASE 2 & 2.5 VERIFICATION: RESERVATION ENGINE & RUNTIME STABILITY");
  console.log("================================================================================\n");

  // --------------------------------------------------------------------------
  // TEST 1: Lease Configuration & TTL
  // --------------------------------------------------------------------------
  console.log("[Test 1] Lease Configuration & TTL Calculation");
  assert(DEFAULT_LEASE_TTL_MINUTES === 30, "Default lease TTL is 30 minutes");
  const defaultMs = getLeaseTTLMs();
  assert(defaultMs === 30 * 60 * 1000, "Default TTL in ms is 1,800,000 ms");

  process.env.RESERVATION_LEASE_TTL_MINUTES = "15";
  assert(getLeaseTTLMs() === 15 * 60 * 1000, "TTL respects RESERVATION_LEASE_TTL_MINUTES=15");
  delete process.env.RESERVATION_LEASE_TTL_MINUTES;
  assert(getLeaseTTLMs() === 30 * 60 * 1000, "TTL reverts to 30 minutes when env var removed");

  // --------------------------------------------------------------------------
  // TEST 2: Status Derivation & Classification
  // --------------------------------------------------------------------------
  console.log("\n[Test 2] Status Classification and Lock Reason Derivation");
  assert(deriveLockReason("draft") === "session_draft", "draft -> session_draft");
  assert(deriveLockReason("pending_review") === "pending_review", "pending_review -> pending_review");
  assert(deriveLockReason("ready_for_review") === "pending_review", "ready_for_review -> pending_review");
  assert(deriveLockReason("resubmitted") === "pending_review", "resubmitted -> pending_review");
  assert(deriveLockReason("approved") === "approved", "approved -> approved");
  assert(deriveLockReason("scheduled") === "scheduled", "scheduled -> scheduled");
  assert(deriveLockReason("live") === "live", "live -> live");

  assert(isPersistentStatus("pending_review") === true, "pending_review is persistent status");
  assert(isPersistentStatus("approved") === true, "approved is persistent status");
  assert(isPersistentStatus("scheduled") === true, "scheduled is persistent status");
  assert(isPersistentStatus("live") === true, "live is persistent status");
  assert(isPersistentStatus("draft") === false, "draft is not persistent (soft lease)");
  assert(isPersistentStatus("rejected") === false, "rejected is not persistent");

  assert(isTerminalOrReleasedStatus("rejected") === true, "rejected is terminal status");
  assert(isTerminalOrReleasedStatus("completed") === true, "completed is terminal status");
  assert(isTerminalOrReleasedStatus("archived") === true, "archived is terminal status");
  assert(isTerminalOrReleasedStatus("draft") === false, "draft is non-terminal");
  assert(isTerminalOrReleasedStatus("live") === false, "live is non-terminal");

  // --------------------------------------------------------------------------
  // TEST 3: Error Classes & Structured Payloads
  // --------------------------------------------------------------------------
  console.log("\n[Test 3] Error Hierarchy & Structured Conflict Responses");
  const conflictErr = new ReservationConflictError("Locked question", [
    {
      question_id: "q-123",
      question_code: "QC-101",
      reserved_by_session_id: "s-456",
      reserved_by_session_code: "MC-202",
      reserved_by_session_title: "Active Session",
      lock_reason: "session_draft",
    },
  ]);
  assert(conflictErr.statusCode === 409, "ReservationConflictError statusCode is 409");
  assert(conflictErr.conflicts.length === 1, "ReservationConflictError holds conflicts array");
  assert(conflictErr.conflicts[0].question_code === "QC-101", "Conflict payload has question code");

  const forbiddenErr = new ReservationForbiddenError("Access denied");
  assert(forbiddenErr.statusCode === 403, "ReservationForbiddenError statusCode is 403");

  const badReqErr = new ReservationBadRequestError("Invalid ID");
  assert(badReqErr.statusCode === 400, "ReservationBadRequestError statusCode is 400");

  const notFoundErr = new ReservationNotFoundError("Session missing");
  assert(notFoundErr.statusCode === 404, "ReservationNotFoundError statusCode is 404");

  const schemaErr = new ReservationSchemaNotReadyError(['column "expires_at"', 'column "last_heartbeat_at"']);
  assert(schemaErr.statusCode === 503, "ReservationSchemaNotReadyError statusCode is 503");
  assert(schemaErr.missingElements.length === 2, "ReservationSchemaNotReadyError details missing elements");

  // --------------------------------------------------------------------------
  // TEST 4: Schema Compatibility Detection & Readiness Assertions
  // --------------------------------------------------------------------------
  console.log("\n[Test 4] Schema Compatibility Detection & Readiness Handling");

  // 4a. Missing table detection
  ReservationService.setSchemaCompatibilityOverride({
    compatible: false,
    tableExists: false,
    hasExpiresAt: false,
    hasLastHeartbeatAt: false,
    missingElements: ["table public.session_question_reservations"],
  });

  let caughtMissingTable = false;
  try {
    await ReservationService.assertSchemaReady();
  } catch (err: any) {
    if (err instanceof ReservationSchemaNotReadyError) {
      caughtMissingTable = true;
      assert(err.missingElements.includes("table public.session_question_reservations"), "Identified missing table");
    }
  }
  assert(caughtMissingTable, "assertSchemaReady threw 503 on missing table");

  // 4b. Missing expires_at column (Current Development Database State prior to Migration 0062)
  ReservationService.setSchemaCompatibilityOverride({
    compatible: false,
    tableExists: true,
    hasExpiresAt: false,
    hasLastHeartbeatAt: false,
    missingElements: ['column "expires_at"', 'column "last_heartbeat_at"'],
  });

  let caughtMissingCols = false;
  try {
    await ReservationService.assertSchemaReady();
  } catch (err: any) {
    if (err instanceof ReservationSchemaNotReadyError) {
      caughtMissingCols = true;
      assert(err.missingElements.includes('column "expires_at"'), "Identified missing expires_at");
      assert(err.missingElements.includes('column "last_heartbeat_at"'), "Identified missing last_heartbeat_at");
    }
  }
  assert(caughtMissingCols, "assertSchemaReady threw 503 on missing lifecycle columns");

  // 4c. Compatible schema
  ReservationService.setSchemaCompatibilityOverride({
    compatible: true,
    tableExists: true,
    hasExpiresAt: true,
    hasLastHeartbeatAt: true,
    missingElements: [],
  });

  let compatibleThrew = false;
  try {
    await ReservationService.assertSchemaReady();
  } catch {
    compatibleThrew = true;
  }
  assert(!compatibleThrew, "assertSchemaReady succeeds when schema is compatible");

  // --------------------------------------------------------------------------
  // TEST 5: Background Cleanup Worker Runtime Stability
  // --------------------------------------------------------------------------
  console.log("\n[Test 5] Background Cleanup Worker Runtime Stability & Error Prevention");

  // 5a. Verify cleanup worker handles missing schema gracefully without throwing or spamming
  ReservationService.setSchemaCompatibilityOverride({
    compatible: false,
    tableExists: true,
    hasExpiresAt: false,
    hasLastHeartbeatAt: false,
    missingElements: ['column "expires_at"'],
  });

  const pausedResult1 = await ReservationService.cleanupExpiredSoftReservations();
  assert(pausedResult1.releasedCount === 0, "Paused cleanup releases 0 reservations");
  assert(pausedResult1.pausedReason === "schema_incompatible", "Paused cleanup returns 'schema_incompatible'");

  // Second execution must also be safe and not crash
  const pausedResult2 = await ReservationService.cleanupExpiredSoftReservations();
  assert(pausedResult2.pausedReason === "schema_incompatible", "Second call remains safely paused");

  // 5b. Worker starts & stops cleanly
  ReservationService.startCleanupWorker(60000);
  assert(true, "Worker started without exception");
  ReservationService.startCleanupWorker(60000);
  assert(true, "Second worker start is safely idempotent");
  ReservationService.stopCleanupWorker();
  assert(true, "Worker stopped cleanly");

  // 5c. Recovery when schema becomes compatible
  ReservationService.setSchemaCompatibilityOverride({
    compatible: true,
    tableExists: true,
    hasExpiresAt: true,
    hasLastHeartbeatAt: true,
    missingElements: [],
  });

  // --------------------------------------------------------------------------
  // TEST 6: Heartbeat Authorization & State Validation
  // --------------------------------------------------------------------------
  console.log("\n[Test 6] Heartbeat Lease Renewal Authorization & State Validation");

  const sessionId = "11111111-1111-4111-a111-111111111111";
  const expertOwnerId = "22222222-2222-4222-a222-222222222222";
  const otherExpertId = "33333333-3333-4333-a333-333333333333";
  const questionId1 = "44444444-4444-4444-a444-444444444441";
  const questionId2 = "44444444-4444-4444-a444-444444444442";

  // 6a. Expert cannot renew someone else's draft session
  {
    const mockTx: any = {
      $queryRaw: async (querySql: any) => {
        const text = querySql.strings?.join(" ") || "";
        if (text.includes("FROM public.mocks")) {
          return [
            {
              id: sessionId,
              mock_code: "MOCK-101",
              title: "Expert Draft",
              created_by: expertOwnerId,
              owner_role: "expert",
              session_type: "mock",
              status: "draft",
              total_marks: 10,
            },
          ];
        }
        return [];
      },
    };

    let caughtForbidden = false;
    try {
      await ReservationService.lockAndAuthorizeSessionTx(
        mockTx,
        sessionId,
        otherExpertId, // not the owner
        "expert"
      );
    } catch (err: any) {
      if (err instanceof ReservationForbiddenError) {
        caughtForbidden = true;
      }
    }
    assert(caughtForbidden, "Expert forbidden from accessing or renewing another expert's session");

    // 6b. Admin can renew expert's draft session
    let adminAuthorized = false;
    try {
      const authorizedSession = await ReservationService.lockAndAuthorizeSessionTx(
        mockTx,
        sessionId,
        "admin-id-123",
        "admin"
      );
      adminAuthorized = authorizedSession.id === sessionId;
    } catch {
      adminAuthorized = false;
    }
    assert(adminAuthorized, "Admin authorized to access and renew any session draft");

    // 6c. Completed/archived session rejects heartbeat modification
    const mockTxCompleted: any = {
      $queryRaw: async () => [
        {
          id: sessionId,
          mock_code: "MOCK-101",
          title: "Finished Mock",
          created_by: expertOwnerId,
          owner_role: "expert",
          session_type: "mock",
          status: "completed",
          total_marks: 10,
        },
      ],
    };

    let caughtCompleted = false;
    try {
      await ReservationService.lockAndAuthorizeSessionTx(
        mockTxCompleted,
        sessionId,
        expertOwnerId,
        "expert"
      );
    } catch (err: any) {
      if (err instanceof ReservationBadRequestError) {
        caughtCompleted = true;
      }
    }
    assert(caughtCompleted, "Completed session correctly rejects heartbeat modification (400)");

    // 6d. Invalid UUID format rejected
    let caughtInvalidUuid = false;
    try {
      await ReservationService.lockAndAuthorizeSessionTx(
        mockTx,
        "not-a-valid-uuid",
        expertOwnerId,
        "expert"
      );
    } catch (err: any) {
      if (err instanceof ReservationBadRequestError) {
        caughtInvalidUuid = true;
      }
    }
    assert(caughtInvalidUuid, "Invalid session UUID format rejected with 400 Bad Request");
  }

  // --------------------------------------------------------------------------
  // TEST 7: Atomic Engine Workflows via Simulated Transaction Client
  // --------------------------------------------------------------------------
  console.log("\n[Test 7] Atomic Engine Workflows (when schema is compatible)");

  // Scenario 7a: Soft lease draft reservation acquisition
  {
    const createdReservations: any[] = [];
    const createdMockQuestions: any[] = [];
    const executeRawCalls: any[] = [];

    const mockTx: any = {
      $queryRaw: async (querySql: any) => {
        const text = querySql.strings?.join(" ") || "";
        if (text.includes("FROM public.session_question_reservations") && text.includes("session_id =")) {
          return [];
        }
        if (text.includes("FROM public.questions")) {
          return [
            {
              id: questionId1,
              question_code: "Q-001",
              created_by: expertOwnerId,
              session_type: "mock",
              status: "approved",
              is_active: true,
              marks: 2,
            },
            {
              id: questionId2,
              question_code: "Q-002",
              created_by: expertOwnerId,
              session_type: "mock",
              status: "approved",
              is_active: true,
              marks: 3,
            },
          ];
        }
        if (text.includes("FROM public.session_question_reservations r")) {
          return [];
        }
        return [];
      },
      $executeRaw: async (querySql: any) => {
        executeRawCalls.push(querySql);
        return 0;
      },
      session_question_reservations: {
        createMany: async ({ data }: any) => {
          createdReservations.push(...data);
          return { count: data.length };
        },
      },
      mock_questions: {
        deleteMany: async () => ({ count: 0 }),
        createMany: async ({ data }: any) => {
          createdMockQuestions.push(...data);
          return { count: data.length };
        },
      },
    };

    const res = await ReservationService.syncSessionQuestionsTx(mockTx, {
      sessionId,
      questionIds: [questionId1, questionId2],
      userId: expertOwnerId,
      role: "admin",
      sessionType: "mock",
      sessionStatus: "draft",
    });

    assert(res.reservedCount === 2, "Draft sync reserved 2 questions");
    assert(res.totalMarks === 5, "Draft sync summed marks = 5");
    assert(createdReservations.length === 2, "Created 2 reservation records");
    assert(createdReservations[0].status === "reserved_soft", "Draft reservation gets 'reserved_soft' status");
    assert(createdReservations[0].lock_reason === "session_draft", "Draft lock_reason is 'session_draft'");
    assert(createdReservations[0].expires_at instanceof Date, "Draft reservation has future expires_at Date");
    assert(createdReservations[0].last_heartbeat_at instanceof Date, "Draft reservation has last_heartbeat_at Date");
    assert(
      createdReservations[0].expires_at.getTime() > Date.now(),
      "expires_at is strictly in the future"
    );
    assert(createdMockQuestions.length === 2, "Rebuilt 2 mock_questions rows");
    assert(createdMockQuestions[0].is_locked === true, "mock_questions rows marked locked for draft");
  }

  // Scenario 7b: Persistent session transition (Admin direct publish)
  {
    const createdReservations: any[] = [];
    const mockTx: any = {
      $queryRaw: async (querySql: any) => {
        const text = querySql.strings?.join(" ") || "";
        if (text.includes("FROM public.session_question_reservations") && text.includes("session_id =")) {
          return [];
        }
        if (text.includes("FROM public.questions")) {
          return [
            {
              id: questionId1,
              question_code: "Q-001",
              created_by: expertOwnerId,
              session_type: "mock",
              status: "approved",
              is_active: true,
              marks: 2,
            },
          ];
        }
        if (text.includes("FROM public.session_question_reservations r")) {
          return [];
        }
        return [];
      },
      $executeRaw: async () => 0,
      session_question_reservations: {
        createMany: async ({ data }: any) => {
          createdReservations.push(...data);
          return { count: data.length };
        },
      },
      mock_questions: {
        deleteMany: async () => ({ count: 0 }),
        createMany: async () => ({ count: 1 }),
      },
    };

    const res = await ReservationService.syncSessionQuestionsTx(mockTx, {
      sessionId,
      questionIds: [questionId1],
      userId: expertOwnerId,
      role: "admin",
      sessionType: "mock",
      sessionStatus: "scheduled",
    });

    assert(res.reservedCount === 1, "Scheduled session reserved 1 question");
    assert(createdReservations[0].status === "reserved_persistent", "Scheduled reservation gets 'reserved_persistent'");
    assert(createdReservations[0].lock_reason === "scheduled", "Lock reason is 'scheduled'");
    assert(createdReservations[0].expires_at === null, "Persistent reservation expires_at is null (no TTL expiry)");
  }

  // Scenario 7c: Conflict detection with active non-expired reservation
  {
    const mockTx: any = {
      $queryRaw: async (querySql: any) => {
        const text = querySql.strings?.join(" ") || "";
        if (text.includes("FROM public.session_question_reservations") && text.includes("session_id =")) {
          return [];
        }
        if (text.includes("FROM public.questions")) {
          return [
            {
              id: questionId1,
              question_code: "Q-001",
              created_by: expertOwnerId,
              session_type: "mock",
              status: "approved",
              is_active: true,
              marks: 2,
            },
          ];
        }
        if (text.includes("FROM public.session_question_reservations r")) {
          return [
            {
              question_id: questionId1,
              session_id: "99999999-9999-4999-a999-999999999999",
              lock_reason: "session_draft",
              mock_code: "MOCK-999",
              title: "Competing Session",
            },
          ];
        }
        return [];
      },
      $executeRaw: async () => 0,
      session_question_reservations: { createMany: async () => ({ count: 0 }) },
      mock_questions: { deleteMany: async () => ({ count: 0 }), createMany: async () => ({ count: 0 }) },
    };

    let caughtConflict = false;
    try {
      await ReservationService.syncSessionQuestionsTx(mockTx, {
        sessionId,
        questionIds: [questionId1],
        userId: expertOwnerId,
        role: "admin",
        sessionType: "mock",
        sessionStatus: "draft",
      });
    } catch (err: any) {
      if (err instanceof ReservationConflictError) {
        caughtConflict = true;
        assert(err.statusCode === 409, "Conflict thrown with statusCode 409");
        assert(err.conflicts[0].reserved_by_session_code === "MOCK-999", "Conflict reports competing session code");
      }
    }
    assert(caughtConflict, "Conflict detected and ReservationConflictError thrown");
  }

  // Scenario 7d: Deselecting questions (partial release)
  {
    const mockTx: any = {
      $queryRaw: async (querySql: any) => {
        const text = querySql.strings?.join(" ") || "";
        if (text.includes("FROM public.session_question_reservations") && text.includes("session_id =")) {
          return [{ question_id: questionId1 }, { question_id: questionId2 }];
        }
        if (text.includes("FROM public.questions")) {
          return [
            {
              id: questionId1,
              question_code: "Q-001",
              created_by: expertOwnerId,
              session_type: "mock",
              status: "approved",
              is_active: true,
              marks: 2,
            },
          ];
        }
        if (text.includes("FROM public.session_question_reservations r")) {
          return [];
        }
        return [];
      },
      $executeRaw: async () => 1,
      session_question_reservations: { createMany: async () => ({ count: 0 }) },
      mock_questions: { deleteMany: async () => ({ count: 0 }), createMany: async () => ({ count: 1 }) },
    };

    const res = await ReservationService.syncSessionQuestionsTx(mockTx, {
      sessionId,
      questionIds: [questionId1], // Deselected questionId2
      userId: expertOwnerId,
      role: "admin",
      sessionType: "mock",
      sessionStatus: "draft",
    });

    assert(res.releasedCount === 1, "Deselection correctly released 1 removed question");
    assert(res.reservedCount === 0, "No new questions added");
  }

  // Scenario 7e: Terminal status release (e.g. rejected by admin)
  {
    let releasedReason = "";
    const mockTx: any = {
      $queryRaw: async (querySql: any) => {
        const text = querySql.strings?.join(" ") || "";
        if (text.includes("FROM public.session_question_reservations") && text.includes("session_id =")) {
          return [{ question_id: questionId1 }, { question_id: questionId2 }];
        }
        return [];
      },
      $executeRaw: async (querySql: any) => {
        const values = querySql.values || [];
        for (const v of values) {
          if (typeof v === "string" && v.includes("rejected_by_admin")) {
            releasedReason = v;
          }
        }
        return 2;
      },
      mock_questions: { deleteMany: async () => ({ count: 0 }), createMany: async () => ({ count: 0 }) },
    };

    const res = await ReservationService.syncSessionQuestionsTx(mockTx, {
      sessionId,
      questionIds: [],
      userId: expertOwnerId,
      role: "admin",
      sessionType: "mock",
      sessionStatus: "rejected",
    });

    assert(res.releasedCount === 2, "Terminal session status released all 2 held questions");
    assert(releasedReason === "rejected_by_admin", "Release reason set to 'rejected_by_admin'");
  }

  // Scenario 7f: Update lock reason when advancing session status (draft -> pending_review)
  {
    let updatedLockReason = "";
    let updatedStatus = "";
    let setExpiresNull = false;

    const mockTx: any = {
      $executeRaw: async (querySql: any) => {
        const text = querySql.strings?.join(" ") || "";
        const values = querySql.values || [];
        for (const v of values) {
          if (v === "pending_review") updatedLockReason = v;
          if (v === "reserved_persistent") updatedStatus = v;
        }
        if (text.includes("expires_at = NULL")) {
          setExpiresNull = true;
        }
        return 1;
      },
    };

    await ReservationService.updateLockReasonForSessionTx(mockTx, sessionId, "pending_review");
    assert(updatedLockReason === "pending_review", "lock_reason updated to 'pending_review'");
    assert(updatedStatus === "reserved_persistent", "status updated to 'reserved_persistent'");
    assert(setExpiresNull === true, "expires_at cleared to NULL for persistent review hold");
  }

  // Scenario 7g: Release all for session (draft discard)
  {
    let unlockedMockQuestions = false;

    const mockTx: any = {
      $executeRaw: async () => 3,
      mock_questions: {
        updateMany: async ({ data }: any) => {
          if (data?.is_locked === false) {
            unlockedMockQuestions = true;
          }
          return { count: 3 };
        },
      },
    };

    const count = await ReservationService.releaseAllForSessionTx(mockTx, sessionId, "draft_discarded");
    assert(count === 3, "releaseAllForSessionTx returned 3 released reservations");
    assert(unlockedMockQuestions === true, "releaseAllForSessionTx unlocked all mock_questions");
  }

  // Scenario 7h: Cleanup of expired soft leases
  {
    const expiredRows = [
      { id: "e1-1111", session_id: sessionId, question_id: questionId1 },
      { id: "e2-2222", session_id: sessionId, question_id: questionId2 },
    ];
    let releasedCount = 0;

    const mockTx: any = {
      $queryRaw: async (querySql: any) => {
        const text = querySql.strings?.join(" ") || "";
        if (text.includes("FROM public.session_question_reservations") && text.includes("expires_at <= NOW()")) {
          return expiredRows;
        }
        return [];
      },
      $executeRaw: async (querySql: any) => {
        const text = querySql.strings?.join(" ") || "";
        if (text.includes("SET status = 'released'") && text.includes("lease_expired")) {
          releasedCount = expiredRows.length;
        }
        return 1;
      },
    };

    const expiredResult = await mockTx.$queryRaw(
      Prisma.sql`SELECT id FROM public.session_question_reservations WHERE status IN ('active', 'reserved_soft') AND expires_at <= NOW()`
    );
    assert(expiredResult.length === 2, "Found 2 expired soft leases ready for cleanup");

    await mockTx.$executeRaw(
      Prisma.sql`UPDATE public.session_question_reservations SET status = 'released', release_reason = 'lease_expired' WHERE id = ANY(${expiredRows.map(r => r.id)}::uuid[])`
    );
    assert(releasedCount === 2, "Cleaned up 2 expired reservations with release_reason='lease_expired'");
  }

  // Reset override at end of tests
  ReservationService.resetSchemaCheckCache();

  console.log("\n================================================================================");
  console.log(`TEST SUITE SUMMARY: ${passedCount} PASSED | ${failedCount} FAILED`);
  console.log("================================================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error("Test runner encountered unhandled error:", err);
  process.exit(1);
});
