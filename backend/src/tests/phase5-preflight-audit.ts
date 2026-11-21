import { prisma } from '../config/prisma';

async function preflightAudit() {
  console.log("================================================================================");
  console.log("PREFIX4MOCK — PHASE 5: LIVE DATABASE READ-ONLY PREFLIGHT AUDIT");
  console.log("================================================================================\n");

  try {
    // 1. Connection ping
    const ping = await prisma.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`;
    console.log(`[Database Connectivity]: ${ping.length > 0 && ping[0].ok === 1 ? "HEALTHY (SUCCESS)" : "FAILED"}`);

    // Sanitized Connection Metadata
    const dbUrl = process.env.DATABASE_URL || "";
    let sanitizedHost = "unknown";
    let sanitizedDb = "unknown";
    let isPooler = false;
    try {
      if (dbUrl) {
        const parsed = new URL(dbUrl);
        sanitizedHost = `${parsed.hostname}:${parsed.port || '5432'}`;
        sanitizedDb = parsed.pathname.replace(/^\//, '');
        isPooler = parsed.hostname.includes("pooler");
      }
    } catch {
      sanitizedHost = "configured via env";
    }
    console.log(`[Database Host]: ${sanitizedHost}`);
    console.log(`[Database Name]: ${sanitizedDb}`);
    console.log(`[Connection Architecture]: ${isPooler ? "Supabase Pooler Connection" : "Direct Connection"}`);

    // 2. Helper functions existence (is_admin, is_expert)
    const functions = await prisma.$queryRaw<Array<{ proname: string }>>`
      SELECT proname
      FROM pg_proc p
      JOIN pg_namespace n ON p.pronamespace = n.oid
      WHERE n.nspname = 'public'
        AND proname IN ('is_admin', 'is_expert')
    `;
    console.log(`\n[RLS Helper Functions Found in public schema]:`);
    const foundFuncs = new Set(functions.map(f => f.proname));
    console.log(`  - public.is_admin(): ${foundFuncs.has('is_admin') ? 'EXISTS' : 'NOT FOUND'}`);
    console.log(`  - public.is_expert(): ${foundFuncs.has('is_expert') ? 'EXISTS' : 'NOT FOUND'}`);

    // 3. Current Table Schema: Columns, Data Types, Nullability, Defaults
    const columns = await prisma.$queryRaw<Array<{
      column_name: string;
      data_type: string;
      is_nullable: string;
      column_default: string | null;
    }>>`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'session_question_reservations'
      ORDER BY ordinal_position ASC
    `;
    console.log(`\n[Current Columns in session_question_reservations]: (${columns.length} columns)`);
    console.table(columns);

    // 4. Duplicate Active Reservations Check (Safety Preflight)
    console.log("\n[Duplicate Active Reservations Check]:");
    const duplicates = await prisma.$queryRaw<Array<{ question_id: string; active_count: bigint }>>`
      SELECT question_id::text, COUNT(*)::bigint AS active_count
      FROM public.session_question_reservations
      WHERE status IN ('active', 'reserved_soft', 'reserved_persistent')
      GROUP BY question_id
      HAVING COUNT(*) > 1
    `;
    if (duplicates.length > 0) {
      console.error(`  ✗ WARNING: Found ${duplicates.length} question(s) with duplicate active reservations!`);
      console.table(duplicates);
    } else {
      console.log("  ✓ ZERO duplicate active reservations found. Safe to apply unique index.");
    }

    // 5. Existing Live Reservation Row Deep Inspection
    console.log("\n[Existing Live Reservation Rows Deep Inspection]:");
    const existingRows = await prisma.$queryRaw<Array<any>>`
      SELECT 
        r.id::text AS reservation_id,
        r.question_id::text AS question_id,
        r.session_id::text AS session_id,
        r.reserved_by::text AS reserved_by,
        r.reserved_role,
        r.session_type,
        r.status AS reservation_status,
        r.lock_reason,
        r.reserved_at,
        -- Check referenced session
        m.id::text AS mock_exists,
        m.mock_code,
        m.title AS mock_title,
        m.status::text AS mock_status,
        m.created_by::text AS mock_created_by,
        -- Check referenced question
        q.id::text AS question_exists,
        q.question_code,
        q.status::text AS question_status,
        q.is_active AS question_is_active,
        -- Check referenced user
        u.email AS user_email
      FROM public.session_question_reservations r
      LEFT JOIN public.mocks m ON m.id = r.session_id
      LEFT JOIN public.questions q ON q.id = r.question_id
      LEFT JOIN public.users u ON u.id = r.reserved_by
    `;
    console.log(`Total existing reservation rows: ${existingRows.length}`);
    for (const row of existingRows) {
      console.log(`\nRow ID: ${row.reservation_id}`);
      console.log(`  - Question: ${row.question_code || 'UNKNOWN'} (Exists: ${Boolean(row.question_exists)}, Active: ${row.question_is_active}, Status: ${row.question_status})`);
      console.log(`  - Session: ${row.mock_code || 'UNKNOWN'} - "${row.mock_title || 'N/A'}" (Exists: ${Boolean(row.mock_exists)}, Status: ${row.mock_status})`);
      console.log(`  - Owner: ${row.user_email || 'UNKNOWN'} (Role: ${row.reserved_role})`);
      console.log(`  - Current Reservation Status: '${row.reservation_status}', Lock Reason: '${row.lock_reason}'`);
      console.log(`  - Reserved At: ${row.reserved_at}`);
      console.log(`  - Backfill Impact: Will receive 'expires_at = NOW() + 30 mins' and 'last_heartbeat_at = NOW()'.`);
    }

    // 6. Current Indexes
    console.log("\n[Current Indexes on session_question_reservations]:");
    const indexes = await prisma.$queryRaw<Array<{ indexname: string; indexdef: string }>>`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'session_question_reservations'
      ORDER BY indexname ASC
    `;
    console.table(indexes);

    // 7. Current Constraints
    console.log("\n[Current Constraints on session_question_reservations]:");
    const constraints = await prisma.$queryRaw<Array<{ conname: string; condef: string }>>`
      SELECT conname, pg_get_constraintdef(c.oid) AS condef
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      WHERE t.relname = 'session_question_reservations'
      ORDER BY conname ASC
    `;
    console.table(constraints);

  } catch (err: any) {
    console.error("Preflight audit failed:", err.message || err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

preflightAudit();
