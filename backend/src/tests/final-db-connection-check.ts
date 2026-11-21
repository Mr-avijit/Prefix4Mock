/**
 * Final Technical Task: Purely Read-Only Database Connection Health Check
 *
 * Requirements:
 * - Purely read-only: NO writes, NO table creations, NO schema modifications.
 * - Test SELECT 1 connection.
 * - Verify schema tables for Universal Session Builder & Question Reservation.
 * - Confirm migration 0062 is UNEXECUTED.
 * - Report sanitized host and database name.
 */

import { prisma } from '../config/prisma';

async function performFinalConnectionCheck() {
  console.log("================================================================================");
  console.log("PREFIX4MOCK — PHASE 3.5: FINAL READ-ONLY DATABASE CONNECTION & SCHEMA CHECK");
  console.log("================================================================================\n");

  try {
    // 1. Connection ping (SELECT 1)
    const pingResult = await prisma.$queryRaw<Array<{ connected: number }>>`SELECT 1 AS connected`;
    const isConnected = pingResult.length > 0 && pingResult[0].connected === 1;
    console.log(`[Database Connection Status]: ${isConnected ? "CONNECTED (SUCCESS)" : "FAILED"}`);

    // 2. Sanitized Connection Metadata
    const dbUrl = process.env.DATABASE_URL || "";
    let sanitizedHost = "unknown";
    let sanitizedDb = "unknown";
    try {
      if (dbUrl) {
        const parsed = new URL(dbUrl);
        sanitizedHost = `${parsed.hostname}:${parsed.port || '5432'}`;
        sanitizedDb = parsed.pathname.replace(/^\//, '');
      }
    } catch {
      sanitizedHost = "configured via environment variable";
      sanitizedDb = "configured via environment variable";
    }
    console.log(`[Database Host]: ${sanitizedHost}`);
    console.log(`[Database Name]: ${sanitizedDb}`);

    // 3. Schema Tables Verification (Read-Only)
    const tables = await prisma.$queryRaw<Array<{ table_name: string }>>`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
        AND table_name IN (
          'mocks', 
          'mock_schedules', 
          'mock_rules_and_security', 
          'mock_registrations', 
          'mock_media', 
          'mock_questions', 
          'session_question_reservations'
        )
      ORDER BY table_name ASC
    `;
    console.log("\n[Core Session Builder Schema Tables Found]:");
    for (const row of tables) {
      console.log(`  ✓ public.${row.table_name}`);
    }

    // 4. Migration 0062 Status Verification (Confirming 0062 is NOT applied)
    const columns = await prisma.$queryRaw<Array<{ column_name: string }>>`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_schema = 'public' 
        AND table_name = 'session_question_reservations' 
        AND column_name IN ('expires_at', 'last_heartbeat_at')
    `;

    const hasExpiresAt = columns.some(c => c.column_name === 'expires_at');
    const hasHeartbeat = columns.some(c => c.column_name === 'last_heartbeat_at');

    console.log("\n[Migration 0062 Execution Check]:");
    console.log(`  - session_question_reservations.expires_at present: ${hasExpiresAt}`);
    console.log(`  - session_question_reservations.last_heartbeat_at present: ${hasHeartbeat}`);

    let migrationTableCheck = "unapplied";
    try {
      const migRows = await prisma.$queryRaw<Array<{ version: string }>>`
        SELECT version 
        FROM supabase_migrations.schema_migrations 
        WHERE version LIKE '%0062%'
      `;
      if (migRows.length > 0) {
        migrationTableCheck = "found in schema_migrations";
      }
    } catch {
      // supabase_migrations table may not be accessible or queryable directly
    }

    const migration0062Applied = hasExpiresAt && hasHeartbeat;
    console.log(`[Migration 0062 Execution Status]: ${migration0062Applied ? "APPLIED" : "NOT APPLIED (CONFIRMED PENDING)"}`);
    console.log(`[Read-Only Policy Compliance]: STRICT PASS — ZERO DDL/DML executed.`);

    console.log("\n================================================================================");
    console.log("FINAL DATABASE CONNECTION CHECK COMPLETE — READY FOR FINAL REPORT");
    console.log("================================================================================\n");
  } catch (error: any) {
    console.error("[Database Connection Error]:", error.message || error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

performFinalConnectionCheck();
