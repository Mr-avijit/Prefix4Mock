import { prisma } from "../config/prisma";

async function checkLiveDatabaseState() {
  console.log("================================================================================");
  console.log("PREFIX4MOCK — PHASE 6: READ-ONLY LIVE RESERVATION ENGINE AUDIT");
  console.log("================================================================================\n");

  try {
    const rows = await prisma.$queryRaw<Array<{
      id: string;
      session_id: string;
      question_id: string;
      status: string;
      lock_reason: string;
      expires_at: Date | null;
      last_heartbeat_at: Date | null;
      now: Date;
      mins_remaining: number | null;
    }>>`
      SELECT id, session_id, question_id, status, lock_reason,
             expires_at, last_heartbeat_at,
             NOW() as now,
             ROUND(EXTRACT(EPOCH FROM (expires_at - NOW())) / 60, 2) as mins_remaining
      FROM public.session_question_reservations;
    `;

    console.log(`Live Rows Count: ${rows.length}`);
    for (const r of rows) {
      console.log(`- ID: ${r.id}`);
      console.log(`  Session ID: ${r.session_id}`);
      console.log(`  Question ID: ${r.question_id}`);
      console.log(`  Status: ${r.status}`);
      console.log(`  Lock Reason: ${r.lock_reason}`);
      console.log(`  Expires At: ${r.expires_at?.toISOString()}`);
      console.log(`  Last Heartbeat At: ${r.last_heartbeat_at?.toISOString()}`);
      console.log(`  DB Time (NOW): ${r.now?.toISOString()}`);
      console.log(`  Minutes Remaining: ${r.mins_remaining} min`);
    }

    const duplicates = await prisma.$queryRaw<Array<{ question_id: string; cnt: bigint }>>`
      SELECT question_id, COUNT(*) as cnt
      FROM public.session_question_reservations
      WHERE status IN ('active', 'reserved_soft', 'reserved_persistent')
      GROUP BY question_id
      HAVING COUNT(*) > 1;
    `;
    console.log(`\nActive/Protected Status Collisions: ${duplicates.length}`);
  } catch (err) {
    console.error("Read-only check error:", err);
  } finally {
    await prisma.$disconnect();
  }
}

checkLiveDatabaseState();
