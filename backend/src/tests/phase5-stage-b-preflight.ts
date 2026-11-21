import crypto from "crypto";
import fs from "fs";
import path from "path";
import { prisma } from "../config/prisma";

async function runStageBPreflight() {
  console.log("================================================================================");
  console.log("PREFIX4MOCK — PHASE 5 STAGE B: PRE-EXECUTION READ-ONLY VERIFICATION CHECK");
  console.log("================================================================================\n");

  try {
    // -------------------------------------------------------------------------
    // 1. Connectivity & Database Identity
    // -------------------------------------------------------------------------
    console.log("--- 1. DATABASE CONNECTIVITY & IDENTITY ---");
    const ping = await prisma.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`;
    const isConnected = ping.length > 0 && ping[0].ok === 1;
    console.log(`Connection Reachable: ${isConnected ? "YES (SUCCESS)" : "FAILED"}`);

    const dbMeta = await prisma.$queryRaw<Array<{
      current_database: string;
      current_user: string;
      current_schema: string;
      version: string;
    }>>`
      SELECT current_database(), current_user, current_schema(), version()
    `;
    const meta = dbMeta[0];
    console.log(`Database Name: ${meta?.current_database}`);
    console.log(`Current Connection User: ${meta?.current_user}`);
    console.log(`Default Schema: ${meta?.current_schema}`);
    console.log(`PostgreSQL Engine Version: ${meta?.version?.split(" ")[0]} ${meta?.version?.split(" ")[1]}`);

    const dbUrl = process.env.DATABASE_URL || "";
    let sanitizedHost = "unknown";
    try {
      if (dbUrl) {
        const u = new URL(dbUrl);
        sanitizedHost = `${u.hostname}:${u.port || '5432'}`;
      }
    } catch {
      sanitizedHost = "configured via environment variable";
    }
    console.log(`Database Host (Sanitized): ${sanitizedHost}`);

    // -------------------------------------------------------------------------
    // 2. Migration Identity & Checksum
    // -------------------------------------------------------------------------
    console.log("\n--- 2. MIGRATION IDENTITY & CHECKSUM ---");
    const migrationRelativePath = "supabase/migrations/0062_session_question_reservations_and_locking.sql";
    const migrationFullPath = path.resolve(__dirname, "../../../", migrationRelativePath);
    const fileExists = fs.existsSync(migrationFullPath);
    console.log(`Migration File: ${migrationRelativePath}`);
    console.log(`File Exists on Disk: ${fileExists}`);

    if (fileExists) {
      const sqlContent = fs.readFileSync(migrationFullPath, "utf8");
      const sha256 = crypto.createHash("sha256").update(sqlContent).digest("hex");
      console.log(`SHA-256 Checksum: ${sha256}`);
      console.log(`File Size: ${sqlContent.length} bytes (${sqlContent.split("\n").length} lines)`);
      console.log(`Contains Transaction Wrappers: BEGIN (${sqlContent.includes("BEGIN;")}), COMMIT (${sqlContent.includes("COMMIT;")})`);
    }

    // -------------------------------------------------------------------------
    // 3. Schema Preconditions
    // -------------------------------------------------------------------------
    console.log("\n--- 3. SCHEMA PRECONDITIONS ---");
    const columns = await prisma.$queryRaw<Array<{ column_name: string; data_type: string; is_nullable: string }>>`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'session_question_reservations'
      ORDER BY ordinal_position ASC
    `;
    const colMap = new Set(columns.map(c => c.column_name.toLowerCase()));
    console.log(`Table public.session_question_reservations exists: ${columns.length > 0} (${columns.length} columns)`);
    console.log(`  - expires_at present: ${colMap.has('expires_at')}`);
    console.log(`  - last_heartbeat_at present: ${colMap.has('last_heartbeat_at')}`);

    const statusCheck = await prisma.$queryRaw<Array<{ conname: string; condef: string }>>`
      SELECT conname, pg_get_constraintdef(c.oid) AS condef
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      WHERE t.relname = 'session_question_reservations'
        AND c.conname = 'chk_sqr_status'
    `;
    console.log(`Current Status Check Constraint:`);
    console.log(`  - ${statusCheck[0]?.conname || 'NONE'}: ${statusCheck[0]?.condef || 'MISSING'}`);

    const activeIndex = await prisma.$queryRaw<Array<{ indexname: string; indexdef: string }>>`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'session_question_reservations'
        AND indexname = 'uq_session_question_reservations_active_question'
    `;
    console.log(`Current Active Question Unique Index:`);
    console.log(`  - ${activeIndex[0]?.indexname || 'NONE'}: ${activeIndex[0]?.indexdef || 'MISSING'}`);

    // -------------------------------------------------------------------------
    // 4. Data Preconditions & Referential Integrity
    // -------------------------------------------------------------------------
    console.log("\n--- 4. DATA PRECONDITIONS & REFERENTIAL INTEGRITY ---");
    const totalCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count FROM public.session_question_reservations
    `;
    console.log(`Total Existing Reservation Records: ${totalCount[0]?.count.toString()}`);

    const statusCounts = await prisma.$queryRaw<Array<{ status: string; count: bigint }>>`
      SELECT status, COUNT(*)::bigint AS count
      FROM public.session_question_reservations
      GROUP BY status
      ORDER BY status ASC
    `;
    console.log(`Status Breakdown:`);
    for (const sc of statusCounts) {
      console.log(`  - '${sc.status}': ${sc.count.toString()}`);
    }

    const duplicates = await prisma.$queryRaw<Array<{ question_id: string; active_count: bigint }>>`
      SELECT question_id::text, COUNT(*)::bigint AS active_count
      FROM public.session_question_reservations
      WHERE status IN ('active', 'reserved_soft', 'reserved_persistent')
      GROUP BY question_id
      HAVING COUNT(*) > 1
    `;
    console.log(`Duplicate Active Question Collisions: ${duplicates.length} (Safe: ${duplicates.length === 0})`);

    const orphanedQ = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count
      FROM public.session_question_reservations r
      LEFT JOIN public.questions q ON q.id = r.question_id
      WHERE q.id IS NULL
    `;
    console.log(`Orphaned Question References: ${orphanedQ[0]?.count.toString()} (Safe: ${Number(orphanedQ[0]?.count) === 0})`);

    const orphanedS = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count
      FROM public.session_question_reservations r
      LEFT JOIN public.mocks m ON m.id = r.session_id
      WHERE m.id IS NULL
    `;
    console.log(`Orphaned Session References: ${orphanedS[0]?.count.toString()} (Safe: ${Number(orphanedS[0]?.count) === 0})`);

    const rows = await prisma.$queryRaw<Array<any>>`
      SELECT 
        r.id::text AS id,
        r.question_id::text AS question_id,
        r.session_id::text AS session_id,
        r.status,
        r.lock_reason,
        r.reserved_at,
        m.mock_code,
        m.status::text AS mock_status,
        q.question_code
      FROM public.session_question_reservations r
      LEFT JOIN public.mocks m ON m.id = r.session_id
      LEFT JOIN public.questions q ON q.id = r.question_id
    `;
    console.log(`Existing Rows Detail:`);
    for (const r of rows) {
      console.log(`  - Row ID: ${r.id} | Question: ${r.question_code} | Session: #${r.mock_code} (${r.mock_status}) | Status: '${r.status}' | Reason: '${r.lock_reason}'`);
    }

    // -------------------------------------------------------------------------
    // 5. RLS Architecture & Helper Functions
    // -------------------------------------------------------------------------
    console.log("\n--- 5. RLS ARCHITECTURE & CONNECTION PRIVILEGES ---");
    const rlsFunctions = await prisma.$queryRaw<Array<{ proname: string }>>`
      SELECT proname
      FROM pg_proc p
      JOIN pg_namespace n ON p.pronamespace = n.oid
      WHERE n.nspname = 'public'
        AND proname IN ('is_admin', 'is_expert')
    `;
    const funcSet = new Set(rlsFunctions.map(f => f.proname));
    console.log(`RLS Helper Functions in public schema:`);
    console.log(`  - public.is_admin(): ${funcSet.has('is_admin') ? 'EXISTS (OK)' : 'MISSING (FAIL)'}`);
    console.log(`  - public.is_expert(): ${funcSet.has('is_expert') ? 'EXISTS (OK)' : 'MISSING (FAIL)'}`);

    const roleInfo = await prisma.$queryRaw<Array<{ rolname: string; rolsuper: boolean; rolbypassrls: boolean }>>`
      SELECT rolname, rolsuper, rolbypassrls
      FROM pg_roles
      WHERE rolname = current_user
    `;
    console.log(`Connection User Privileges:`);
    console.log(`  - User: ${roleInfo[0]?.rolname}`);
    console.log(`  - Superuser: ${roleInfo[0]?.rolsuper}`);
    console.log(`  - Bypasses RLS (Direct Backend Connection): ${roleInfo[0]?.rolbypassrls}`);

    const existingPolicies = await prisma.$queryRaw<Array<{ policyname: string }>>`
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'session_question_reservations'
    `;
    console.log(`Existing Policies on session_question_reservations: ${existingPolicies.length}`);

    // -------------------------------------------------------------------------
    // 6. Transaction Runner Inspection
    // -------------------------------------------------------------------------
    console.log("\n--- 6. TRANSACTION RUNNER AUDIT ---");
    const runnerPath = path.resolve(__dirname, "../scripts/apply-reservation-migration.ts");
    const runnerExists = fs.existsSync(runnerPath);
    console.log(`Runner File: backend/src/scripts/apply-reservation-migration.ts (Exists: ${runnerExists})`);
    if (runnerExists) {
      const runnerContent = fs.readFileSync(runnerPath, "utf8");
      const targets0062 = runnerContent.includes("0062_session_question_reservations_and_locking.sql");
      const usesSingleConnection = runnerContent.includes("await query(sql)");
      console.log(`  - Targets exclusively Migration 0062: ${targets0062}`);
      console.log(`  - Executes SQL in atomic call: ${usesSingleConnection}`);
      console.log(`  - Error propagation on failure: ${runnerContent.includes("process.exitCode = 1")}`);
    }

    console.log("\n================================================================================");
    console.log("STAGE B PRE-EXECUTION READ-ONLY VERIFICATION COMPLETE");
    console.log("================================================================================\n");

  } catch (err: any) {
    console.error("Stage B preflight check error:", err.message || err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runStageBPreflight();
