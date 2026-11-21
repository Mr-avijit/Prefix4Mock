import { prisma } from "../config/prisma";
import { ReservationService } from "../services/reservation.service";

async function runPostMigrationVerification() {
  console.log("================================================================================");
  console.log("PREFIX4MOCK — PHASE 5 STAGE B: POST-MIGRATION READ-ONLY VERIFICATION CHECK");
  console.log("================================================================================\n");

  try {
    // -------------------------------------------------------------------------
    // 1. Column Verification
    // -------------------------------------------------------------------------
    console.log("--- 1. COLUMN VERIFICATION ---");
    const columns = await prisma.$queryRaw<Array<{
      column_name: string;
      data_type: string;
      udt_name: string;
      is_nullable: string;
      datetime_precision: number | null;
    }>>`
      SELECT column_name, data_type, udt_name, is_nullable, datetime_precision
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'session_question_reservations'
      ORDER BY ordinal_position;
    `;

    console.log(`Total Columns: ${columns.length}`);
    for (const col of columns) {
      console.log(`  - ${col.column_name} (${col.data_type}, ${col.udt_name}, nullable: ${col.is_nullable})`);
    }
    const expiresAtCol = columns.find((c) => c.column_name === "expires_at");
    const heartbeatCol = columns.find((c) => c.column_name === "last_heartbeat_at");

    console.log("expires_at column:", expiresAtCol ? {
      name: expiresAtCol.column_name,
      type: expiresAtCol.data_type,
      udt: expiresAtCol.udt_name,
      nullable: expiresAtCol.is_nullable,
      precision: expiresAtCol.datetime_precision,
    } : "NOT FOUND (FAIL)");

    console.log("last_heartbeat_at column:", heartbeatCol ? {
      name: heartbeatCol.column_name,
      type: heartbeatCol.data_type,
      udt: heartbeatCol.udt_name,
      nullable: heartbeatCol.is_nullable,
      precision: heartbeatCol.datetime_precision,
    } : "NOT FOUND (FAIL)");

    // -------------------------------------------------------------------------
    // 2. Constraint Verification
    // -------------------------------------------------------------------------
    console.log("\n--- 2. STATUS CONSTRAINT VERIFICATION ---");
    const constraints = await prisma.$queryRaw<Array<{
      conname: string;
      definition: string;
    }>>`
      SELECT conname, pg_get_constraintdef(oid) as definition
      FROM pg_constraint
      WHERE conrelid = 'public.session_question_reservations'::regclass
        AND contype = 'c';
    `;

    for (const c of constraints) {
      console.log(`Constraint '${c.conname}':`);
      console.log(`  Definition: ${c.definition}`);
      const supportsActive = c.definition.includes("'active'");
      const supportsSoft = c.definition.includes("'reserved_soft'");
      const supportsPersistent = c.definition.includes("'reserved_persistent'");
      const supportsReleased = c.definition.includes("'released'");
      console.log(`  Supports active: ${supportsActive}`);
      console.log(`  Supports reserved_soft: ${supportsSoft}`);
      console.log(`  Supports reserved_persistent: ${supportsPersistent}`);
      console.log(`  Supports released: ${supportsReleased}`);
    }

    // -------------------------------------------------------------------------
    // 3. Index Verification
    // -------------------------------------------------------------------------
    console.log("\n--- 3. INDEX VERIFICATION ---");
    const indexes = await prisma.$queryRaw<Array<{
      indexname: string;
      indexdef: string;
    }>>`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'session_question_reservations'
      ORDER BY indexname;
    `;

    console.log(`Total Indexes: ${indexes.length}`);
    for (const idx of indexes) {
      console.log(`  - ${idx.indexname}: ${idx.indexdef}`);
    }

    const uqIndex = indexes.find(i => i.indexname === 'uq_session_question_reservations_active_question');
    if (uqIndex) {
      console.log("\nUnique Partial Index Evaluation:");
      console.log(`  Protects active: ${uqIndex.indexdef.includes("'active'")}`);
      console.log(`  Protects reserved_soft: ${uqIndex.indexdef.includes("'reserved_soft'")}`);
      console.log(`  Protects reserved_persistent: ${uqIndex.indexdef.includes("'reserved_persistent'")}`);
    }

    // -------------------------------------------------------------------------
    // 4. Data Backfill & Integrity Verification
    // -------------------------------------------------------------------------
    console.log("\n--- 4. DATA BACKFILL & INTEGRITY VERIFICATION ---");
    const rows = await prisma.$queryRaw<Array<{
      id: string;
      session_id: string;
      question_id: string;
      reserved_by: string;
      status: string;
      lock_reason: string;
      reserved_at: Date;
      expires_at: Date | null;
      last_heartbeat_at: Date | null;
      now: Date;
      ttl_minutes_remaining: number | null;
    }>>`
      SELECT id, session_id, question_id, reserved_by, status, lock_reason,
             reserved_at, expires_at, last_heartbeat_at,
             NOW() as now,
             ROUND(EXTRACT(EPOCH FROM (expires_at - NOW())) / 60, 2) as ttl_minutes_remaining
      FROM public.session_question_reservations;
    `;

    console.log(`Total Rows in Table: ${rows.length}`);
    for (const r of rows) {
      console.log(`Row Detail:`);
      console.log(`  - ID: ${r.id}`);
      console.log(`  - Session: ${r.session_id}`);
      console.log(`  - Question: ${r.question_id}`);
      console.log(`  - Status: ${r.status}`);
      console.log(`  - Lock Reason: ${r.lock_reason}`);
      console.log(`  - Reserved At: ${r.reserved_at?.toISOString()}`);
      console.log(`  - Expires At: ${r.expires_at ? r.expires_at.toISOString() : "NULL (FAIL)"}`);
      console.log(`  - Last Heartbeat At: ${r.last_heartbeat_at ? r.last_heartbeat_at.toISOString() : "NULL (FAIL)"}`);
      console.log(`  - Current DB Time (NOW): ${r.now?.toISOString()}`);
      console.log(`  - Approx Lease Remaining: ${r.ttl_minutes_remaining} minutes`);
    }

    // Duplicate check across protected statuses
    const duplicates = await prisma.$queryRaw<Array<{ question_id: string; count: bigint }>>`
      SELECT question_id, COUNT(*) as count
      FROM public.session_question_reservations
      WHERE status IN ('active', 'reserved_soft', 'reserved_persistent')
      GROUP BY question_id
      HAVING COUNT(*) > 1;
    `;
    console.log(`Duplicate Protected Questions: ${duplicates.length} (Safe: ${duplicates.length === 0})`);

    // -------------------------------------------------------------------------
    // 5. RLS Policies Verification
    // -------------------------------------------------------------------------
    console.log("\n--- 5. RLS POLICIES VERIFICATION ---");
    const rlsStatus = await prisma.$queryRaw<Array<{
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>>`
      SELECT relrowsecurity, relforcerowsecurity
      FROM pg_class
      WHERE relname = 'session_question_reservations'
        AND relnamespace = 'public'::regnamespace;
    `;
    console.log(`Row-Level Security Enabled on Table: ${rlsStatus[0]?.relrowsecurity}`);

    const policies = await prisma.$queryRaw<Array<{
      policyname: string;
      cmd: string;
      roles: string[];
      qual: string | null;
      with_check: string | null;
    }>>`
      SELECT policyname, cmd, roles, qual, with_check
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'session_question_reservations'
      ORDER BY policyname;
    `;

    console.log(`Total Policies Installed: ${policies.length}`);
    for (const p of policies) {
      console.log(`  Policy: "${p.policyname}"`);
      console.log(`    Command: ${p.cmd}`);
      console.log(`    Roles: ${p.roles?.join(", ")}`);
      console.log(`    USING (qual): ${p.qual}`);
      console.log(`    WITH CHECK: ${p.with_check}`);
    }

    // -------------------------------------------------------------------------
    // 6. ReservationService Runtime Schema Compatibility
    // -------------------------------------------------------------------------
    console.log("\n--- 6. RESERVATION SERVICE RUNTIME COMPATIBILITY ---");
    const compatibility = await ReservationService.checkSchemaCompatibility(true);
    console.log("ReservationService.checkSchemaCompatibility(forceRefresh=true):");
    console.log(`  Compatible: ${compatibility.compatible}`);
    console.log(`  Table Exists: ${compatibility.tableExists}`);
    console.log(`  Has expires_at: ${compatibility.hasExpiresAt}`);
    console.log(`  Has last_heartbeat_at: ${compatibility.hasLastHeartbeatAt}`);
    console.log(`  Missing Elements: ${JSON.stringify(compatibility.missingElements)}`);

    let assertError: any = null;
    try {
      await ReservationService.assertSchemaReady();
      console.log("ReservationService.assertSchemaReady(): SUCCESS (No HTTP 503 thrown)");
    } catch (err: any) {
      assertError = err;
      console.error("ReservationService.assertSchemaReady(): FAILED with", err.message);
    }

    // -------------------------------------------------------------------------
    // 7. Live Worker Non-Mutating Execution Verification
    // -------------------------------------------------------------------------
    console.log("\n--- 7. LIVE WORKER NON-MUTATING EXECUTION VERIFICATION ---");
    const cleanupResult = await ReservationService.cleanupExpiredSoftReservations();
    console.log("ReservationService.cleanupExpiredSoftReservations() execution:");
    console.log(`  Paused Reason: ${cleanupResult.pausedReason || "NONE (Active)"}`);
    console.log(`  Released Count: ${cleanupResult.releasedCount}`);
    console.log(`  Expired Session IDs: ${JSON.stringify(cleanupResult.expiredSessionIds)}`);

    console.log("\n================================================================================");
    console.log("POST-MIGRATION VERIFICATION COMPLETE");
    console.log("================================================================================");
  } catch (error) {
    console.error("Verification failed with exception:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

runPostMigrationVerification();
