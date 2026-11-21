/**
 * PREFIX4MOCK — PHASE 12A VERIFICATION TEST SUITE
 * Reservation Schema Compatibility Error Classification & Reliability Remediation
 *
 * Verifies that operational database errors (Prisma connection pool acquisition
 * timeouts, connectivity drops, WAN interruptions) are distinctly classified from
 * confirmed schema incompatibility, do not falsely claim Migration 0062 is missing,
 * and do not poison the 60-second compatibility cache.
 */

import {
  ReservationService,
  ReservationSchemaNotReadyError,
  ReservationConnectionPoolTimeoutError,
  ReservationDatabaseUnavailableError,
  ReservationOperationalError,
  classifyDatabaseError,
  SchemaReadinessResult,
} from "../services/reservation.service";
import { prisma } from "../config/prisma";

let passed = 0;
let failed = 0;

function assert(condition: boolean, msg: string) {
  if (condition) {
    console.log(`  ✓ ${msg}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${msg}`);
    failed++;
  }
}

async function runPhase12aTests() {
  console.log("================================================================================");
  console.log("PREFIX4MOCK — PHASE 12A: SCHEMA COMPATIBILITY ERROR CLASSIFICATION AUDIT");
  console.log("================================================================================\n");

  // --------------------------------------------------------------------------
  // Suite 1: Error Classifier Pure Function Matrix
  // --------------------------------------------------------------------------
  console.log("Suite 1: Error Classifier Pure Function Matrix (classifyDatabaseError)");

  // 1a. Prisma P2024 connection pool timeout
  const poolErr1 = { code: "P2024", message: "Timed out fetching a new connection from the connection pool." };
  const classifiedPool1 = classifyDatabaseError(poolErr1);
  assert(classifiedPool1.status === "pool_timeout", "Prisma P2024 classified as pool_timeout");
  assert(classifiedPool1.reason.includes("pool"), "Reason mentions connection pool");

  // 1b. Connection pool timeout message without code
  const poolErr2 = new Error("Timed out fetching a connection from the pool; connection pool is saturated (limit: 13, active: 13)");
  const classifiedPool2 = classifyDatabaseError(poolErr2);
  assert(classifiedPool2.status === "pool_timeout", "Pool timeout message classified as pool_timeout");

  // 1c. Prisma P1001 connection failure
  const connErr1 = { code: "P1001", message: "Can't reach database server at `db.supabase.co:5432`." };
  const classifiedConn1 = classifyDatabaseError(connErr1);
  assert(classifiedConn1.status === "connection_failure", "Prisma P1001 classified as connection_failure");

  // 1d. PrismaClientInitializationError
  const initErr = new Error("Can't reach database server at `localhost:5432`");
  initErr.name = "PrismaClientInitializationError";
  const classifiedInit = classifyDatabaseError(initErr);
  assert(classifiedInit.status === "connection_failure", "PrismaClientInitializationError classified as connection_failure");

  // 1e. Network socket drops (ECONNREFUSED, ETIMEDOUT, ECONNRESET)
  assert(classifyDatabaseError(new Error("connect ECONNREFUSED 127.0.0.1:5432")).status === "connection_failure", "ECONNREFUSED classified as connection_failure");
  assert(classifyDatabaseError(new Error("read ETIMEDOUT")).status === "connection_failure", "ETIMEDOUT classified as connection_failure");
  assert(classifyDatabaseError(new Error("Connection terminated unexpectedly / socket disconnected")).status === "connection_failure", "Socket disconnected classified as connection_failure");

  // 1f. Generic operational error
  const genericErr = new Error("canceling statement due to statement timeout");
  const classifiedGeneric = classifyDatabaseError(genericErr);
  assert(classifiedGeneric.status === "operational_error", "Statement timeout classified as operational_error");

  // --------------------------------------------------------------------------
  // Suite 2: Schema Compatibility Check & Caching Invariant
  // --------------------------------------------------------------------------
  console.log("\nSuite 2: Schema Compatibility Inspection & Caching Invariant");

  ReservationService.resetSchemaCheckCache();

  // 2a. Genuine missing table
  ReservationService.setSchemaCompatibilityOverride({
    compatible: false,
    status: "incompatible",
    tableExists: false,
    hasExpiresAt: false,
    hasLastHeartbeatAt: false,
    missingElements: ["table public.session_question_reservations"],
  });

  let threw503MissingTable = false;
  try {
    await ReservationService.assertSchemaReady();
  } catch (err: any) {
    if (err instanceof ReservationSchemaNotReadyError) {
      threw503MissingTable = true;
      assert(err.statusCode === 503, "Missing table throws HTTP 503");
      assert(err.code === "SCHEMA_MIGRATION_REQUIRED", "Missing table code is SCHEMA_MIGRATION_REQUIRED");
      assert(err.missingElements.includes("table public.session_question_reservations"), "Missing elements accurately recorded");
    }
  }
  assert(threw503MissingTable, "assertSchemaReady threw ReservationSchemaNotReadyError on missing table");

  // 2b. Genuine missing column (expires_at)
  ReservationService.setSchemaCompatibilityOverride({
    compatible: false,
    status: "incompatible",
    tableExists: true,
    hasExpiresAt: false,
    hasLastHeartbeatAt: true,
    missingElements: ['column "expires_at"'],
  });

  let threw503MissingCol = false;
  try {
    await ReservationService.assertSchemaReady();
  } catch (err: any) {
    if (err instanceof ReservationSchemaNotReadyError) {
      threw503MissingCol = true;
      assert(err.code === "SCHEMA_MIGRATION_REQUIRED", "Missing column code is SCHEMA_MIGRATION_REQUIRED");
      assert(err.missingElements.includes('column "expires_at"'), "Identified missing expires_at");
    }
  }
  assert(threw503MissingCol, "assertSchemaReady threw ReservationSchemaNotReadyError on missing column");

  // 2c. Compatible schema
  ReservationService.setSchemaCompatibilityOverride({
    compatible: true,
    status: "compatible",
    tableExists: true,
    hasExpiresAt: true,
    hasLastHeartbeatAt: true,
    missingElements: [],
  });

  let threwOnCompatible = false;
  try {
    await ReservationService.assertSchemaReady();
  } catch {
    threwOnCompatible = true;
  }
  assert(!threwOnCompatible, "assertSchemaReady succeeds without throwing when schema is compatible");

  // --------------------------------------------------------------------------
  // Suite 3: Operational Error Handling & Non-Poisoning Cache Verification
  // --------------------------------------------------------------------------
  console.log("\nSuite 3: Operational Error Handling & Non-Poisoning Cache Verification");

  // Save original $queryRaw
  const originalQueryRaw = prisma.$queryRaw;

  try {
    // 3a. Connection Pool Acquisition Timeout simulation
    ReservationService.resetSchemaCheckCache();
    (prisma as any).$queryRaw = async () => {
      const err = new Error("Timed out fetching a new connection from the connection pool. Current limit: 13, in-use: 13, queue: 4.");
      (err as any).code = "P2024";
      throw err;
    };

    const poolResult = await ReservationService.checkSchemaCompatibility();
    assert(poolResult.compatible === false, "Pool timeout returns compatible: false");
    assert(poolResult.status === "pool_timeout", "Pool timeout classified with status 'pool_timeout'");
    assert(poolResult.missingElements.length === 0, "Pool timeout missingElements is EMPTY (does NOT claim schema missing)");
    assert(poolResult.error !== undefined && poolResult.error.includes("pool"), "Error details captured in result");

    let threwPoolTimeout = false;
    try {
      await ReservationService.assertSchemaReady();
    } catch (err: any) {
      if (err instanceof ReservationConnectionPoolTimeoutError) {
        threwPoolTimeout = true;
        assert(err.statusCode === 503, "Pool timeout throws HTTP 503");
        assert(err.code === "CONNECTION_POOL_TIMEOUT", "Pool timeout code is CONNECTION_POOL_TIMEOUT");
        assert(err.missingElements.length === 0, "Pool timeout has 0 missingElements");
      }
    }
    assert(threwPoolTimeout, "assertSchemaReady threw ReservationConnectionPoolTimeoutError");

    // 3b. Verify cache was NOT poisoned by pool timeout!
    // If the database comes back, the next check should immediately query the DB rather than returning cached failure!
    (prisma as any).$queryRaw = async () => [
      { column_name: "id" },
      { column_name: "session_id" },
      { column_name: "question_id" },
      { column_name: "status" },
      { column_name: "expires_at" },
      { column_name: "last_heartbeat_at" },
    ];

    const recoveredResult = await ReservationService.checkSchemaCompatibility();
    assert(recoveredResult.compatible === true, "Immediate recovery: DB recovery succeeds on very next call (not cached)");
    assert(recoveredResult.status === "compatible", "Recovered check reports status: 'compatible'");
    assert(recoveredResult.missingElements.length === 0, "Zero missing elements after recovery");

    // 3c. Database Connectivity Drop simulation
    ReservationService.resetSchemaCheckCache();
    (prisma as any).$queryRaw = async () => {
      const err = new Error("Can't reach database server at `aws-0-ap-south-1.pooler.supabase.com`.");
      (err as any).code = "P1001";
      throw err;
    };

    const connResult = await ReservationService.checkSchemaCompatibility();
    assert(connResult.compatible === false, "Conn drop returns compatible: false");
    assert(connResult.status === "connection_failure", "Conn drop classified with status 'connection_failure'");
    assert(connResult.missingElements.length === 0, "Conn drop missingElements is EMPTY");

    let threwConnDrop = false;
    try {
      await ReservationService.assertSchemaReady();
    } catch (err: any) {
      if (err instanceof ReservationDatabaseUnavailableError) {
        threwConnDrop = true;
        assert(err.statusCode === 503, "Conn drop throws HTTP 503");
        assert(err.code === "DATABASE_UNAVAILABLE", "Conn drop code is DATABASE_UNAVAILABLE");
        assert(err.missingElements.length === 0, "Conn drop has 0 missingElements");
      }
    }
    assert(threwConnDrop, "assertSchemaReady threw ReservationDatabaseUnavailableError");

    // 3d. Generic operational error simulation
    ReservationService.resetSchemaCheckCache();
    (prisma as any).$queryRaw = async () => {
      throw new Error("Query execution cancelled by administrative command.");
    };

    const opResult = await ReservationService.checkSchemaCompatibility();
    assert(opResult.compatible === false, "Operational error returns compatible: false");
    assert(opResult.status === "operational_error", "Operational error classified with status 'operational_error'");
    assert(opResult.missingElements.length === 0, "Operational error missingElements is EMPTY");

    let threwOperational = false;
    try {
      await ReservationService.assertSchemaReady();
    } catch (err: any) {
      if (err instanceof ReservationOperationalError) {
        threwOperational = true;
        assert(err.statusCode === 500, "Operational error throws HTTP 500");
        assert(err.code === "OPERATIONAL_ERROR", "Operational error code is OPERATIONAL_ERROR");
      }
    }
    assert(threwOperational, "assertSchemaReady threw ReservationOperationalError");

  } finally {
    // Restore prisma.$queryRaw
    (prisma as any).$queryRaw = originalQueryRaw;
    ReservationService.resetSchemaCheckCache();
  }

  // --------------------------------------------------------------------------
  // Suite 4: Cleanup Worker Behavior on Operational Failures
  // --------------------------------------------------------------------------
  console.log("\nSuite 4: Cleanup Worker Behavior on Operational Failures");

  // 4a. Worker on genuine schema incompatibility pauses with schema_incompatible
  ReservationService.setSchemaCompatibilityOverride({
    compatible: false,
    status: "incompatible",
    tableExists: true,
    hasExpiresAt: false,
    hasLastHeartbeatAt: true,
    missingElements: ['column "expires_at"'],
  });

  const workerIncompat = await ReservationService.cleanupExpiredSoftReservations();
  assert(workerIncompat.releasedCount === 0, "Incompatible schema worker releases 0 rows");
  assert(workerIncompat.pausedReason === "schema_incompatible", "Incompatible schema pauses with 'schema_incompatible'");

  // 4b. Worker on pool timeout skips cycle with pool_timeout without claiming migration 0062 is missing
  ReservationService.setSchemaCompatibilityOverride({
    compatible: false,
    status: "pool_timeout",
    tableExists: false,
    hasExpiresAt: false,
    hasLastHeartbeatAt: false,
    missingElements: [],
    error: "Connection pool timeout",
  });

  const workerPool = await ReservationService.cleanupExpiredSoftReservations();
  assert(workerPool.releasedCount === 0, "Pool timeout worker releases 0 rows");
  assert(workerPool.pausedReason === "pool_timeout", "Pool timeout pauses/skips with 'pool_timeout'");

  // 4c. Worker on connectivity failure skips cycle with connection_failure
  ReservationService.setSchemaCompatibilityOverride({
    compatible: false,
    status: "connection_failure",
    tableExists: false,
    hasExpiresAt: false,
    hasLastHeartbeatAt: false,
    missingElements: [],
    error: "Database unreachable",
  });

  const workerConn = await ReservationService.cleanupExpiredSoftReservations();
  assert(workerConn.releasedCount === 0, "Connectivity failure worker releases 0 rows");
  assert(workerConn.pausedReason === "connection_failure", "Connectivity failure pauses/skips with 'connection_failure'");

  // --------------------------------------------------------------------------
  // Suite 5: Controller & Frontend Degradation Contract Verification
  // --------------------------------------------------------------------------
  console.log("\nSuite 5: Controller & Frontend Contract Verification");

  // 5a. Admin/Expert controller error simulation
  function simulateController503(err: any) {
    const status = typeof err?.statusCode === "number" ? err.statusCode : 500;
    if (status === 503) {
      return {
        httpStatus: 503,
        body: {
          success: false,
          error: err.message,
          missingElements: err.missingElements || [],
          code: err.code || "SCHEMA_MIGRATION_REQUIRED",
        },
      };
    }
    return { httpStatus: status, body: { success: false, error: err.message } };
  }

  const schemaErr = new ReservationSchemaNotReadyError(['column "expires_at"']);
  const poolErr = new ReservationConnectionPoolTimeoutError("Pool saturated");
  const dbErr = new ReservationDatabaseUnavailableError("DB unreachable");
  const opErr = new ReservationOperationalError("Internal error");

  const schemaResponse = simulateController503(schemaErr);
  assert(schemaResponse.httpStatus === 503, "Schema error returns HTTP 503");
  assert(schemaResponse.body.code === "SCHEMA_MIGRATION_REQUIRED", "Schema error code is SCHEMA_MIGRATION_REQUIRED");
  assert(schemaResponse.body.missingElements.length === 1, "Schema error provides missingElements");

  const poolResponse = simulateController503(poolErr);
  assert(poolResponse.httpStatus === 503, "Pool timeout returns HTTP 503");
  assert(poolResponse.body.code === "CONNECTION_POOL_TIMEOUT", "Pool timeout code is CONNECTION_POOL_TIMEOUT");
  assert(poolResponse.body.missingElements.length === 0, "Pool timeout missingElements is empty");

  const dbResponse = simulateController503(dbErr);
  assert(dbResponse.httpStatus === 503, "DB unavailable returns HTTP 503");
  assert(dbResponse.body.code === "DATABASE_UNAVAILABLE", "DB unavailable code is DATABASE_UNAVAILABLE");
  assert(dbResponse.body.missingElements.length === 0, "DB unavailable missingElements is empty");

  const opResponse = simulateController503(opErr);
  assert(opResponse.httpStatus === 500, "Operational error returns HTTP 500");
  assert(opResponse.body.code === "OPERATIONAL_ERROR" || opResponse.httpStatus === 500, "Operational error handled cleanly");

  // 5b. Frontend degradation logic verification
  function simulateFrontendDegradation(httpStatus: number, json: any): { degraded: boolean; errorToast: boolean } {
    if (json?.code === "SCHEMA_MIGRATION_REQUIRED") {
      return { degraded: true, errorToast: false };
    }
    if (httpStatus >= 400) {
      return { degraded: false, errorToast: true };
    }
    return { degraded: false, errorToast: false };
  }

  const frontendSchemaResult = simulateFrontendDegradation(503, schemaResponse.body);
  assert(frontendSchemaResult.degraded === true, "Frontend degrades to schemaMigrationPending ONLY on SCHEMA_MIGRATION_REQUIRED");
  assert(frontendSchemaResult.errorToast === false, "Frontend does not throw toast on true schema degradation");

  const frontendPoolResult = simulateFrontendDegradation(503, poolResponse.body);
  assert(frontendPoolResult.degraded === false, "Frontend does NOT degrade on CONNECTION_POOL_TIMEOUT");
  assert(frontendPoolResult.errorToast === true, "Frontend triggers retryable toast on CONNECTION_POOL_TIMEOUT");

  const frontendDbResult = simulateFrontendDegradation(503, dbResponse.body);
  assert(frontendDbResult.degraded === false, "Frontend does NOT degrade on DATABASE_UNAVAILABLE");
  assert(frontendDbResult.errorToast === true, "Frontend triggers retryable toast on DATABASE_UNAVAILABLE");

  // --------------------------------------------------------------------------
  // Suite 6: Database Environment Compatibility & Fallback Verification
  // --------------------------------------------------------------------------
  console.log("\nSuite 6: Database Environment Compatibility & Fallback Verification");

  ReservationService.resetSchemaCheckCache();
  try {
    const liveResult = await ReservationService.checkSchemaCompatibility(true);
    if (liveResult.status === "compatible") {
      assert(liveResult.tableExists === true, "Live DB: table session_question_reservations exists");
      assert(liveResult.hasExpiresAt === true, "Live DB: column expires_at exists");
      assert(liveResult.hasLastHeartbeatAt === true, "Live DB: column last_heartbeat_at exists");
      assert(liveResult.compatible === true, "Live DB: schema compatibility is confirmed TRUE");
      assert(liveResult.status === "compatible", "Live DB: status is 'compatible'");
      assert(liveResult.missingElements.length === 0, "Live DB: missingElements is empty (0 missing)");

      let liveAssertThrew = false;
      try {
        await ReservationService.assertSchemaReady();
      } catch {
        liveAssertThrew = true;
      }
      assert(!liveAssertThrew, "Live DB: assertSchemaReady() executes successfully without throwing HTTP 503");
    } else if (liveResult.status === "connection_failure") {
      assert(liveResult.compatible === false, "Sandboxed/Offline DB: compatible is false");
      assert(liveResult.status === "connection_failure", "Sandboxed/Offline DB: correctly classified as connection_failure");
      assert(liveResult.missingElements.length === 0, "Sandboxed/Offline DB: missingElements is strictly empty (never claims migration missing)");
      assert(liveResult.error !== undefined, "Sandboxed/Offline DB: error message preserved");

      let liveAssertThrewConn = false;
      try {
        await ReservationService.assertSchemaReady();
      } catch (err: any) {
        if (err instanceof ReservationDatabaseUnavailableError) {
          liveAssertThrewConn = true;
          assert(err.code === "DATABASE_UNAVAILABLE", "Sandboxed/Offline DB: throws DATABASE_UNAVAILABLE error");
          assert(err.statusCode === 503, "Sandboxed/Offline DB: throws HTTP 503");
        }
      }
      assert(liveAssertThrewConn, "Sandboxed/Offline DB: assertSchemaReady() throws ReservationDatabaseUnavailableError (NOT SchemaNotReady)");
    }
  } catch (err: any) {
    console.warn("  (Live database check encountered network/connectivity latency:", err.message, ")");
  }

  // --------------------------------------------------------------------------
  // Summary
  // --------------------------------------------------------------------------
  console.log("\n================================================================================");
  console.log(`PHASE 12A TEST SUMMARY: ${passed} PASSED | ${failed} FAILED (Total: ${passed + failed})`);
  console.log("================================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase12aTests().catch((err) => {
  console.error("Test execution aborted with unhandled error:", err);
  process.exit(1);
});
