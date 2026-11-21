import fs from "fs";
import path from "path";
import { query, closeDbPool } from "../config/db";

async function run() {
  const sqlPath = path.resolve(
    __dirname,
    "../../../supabase/migrations/0062_session_question_reservations_and_locking.sql"
  );
  const sql = fs.readFileSync(sqlPath, "utf8");

  console.log("Applying additive migration:", sqlPath);
  await query(sql);

  const check = await query(`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'session_question_reservations'
    ORDER BY indexname;
  `);

  console.log("Created/verified indexes on public.session_question_reservations:");
  for (const row of check.rows) {
    console.log(` - ${row.indexname}: ${row.indexdef}`);
  }

  // Inspect existing active/non-terminal mocks & question overlap before deciding backfill
  const activeMocks = await query(`
    SELECT m.id, m.mock_code, m.title, m.status, m.session_type, m.created_by, m.owner_role,
           COUNT(mq.question_id)::int AS q_count
    FROM public.mocks m
    LEFT JOIN public.mock_questions mq ON mq.mock_id = m.id
    WHERE m.status IN ('draft', 'pending_review', 'approved', 'scheduled', 'live')
    GROUP BY m.id
    ORDER BY m.created_at DESC
    LIMIT 25;
  `);

  console.log(`Active non-terminal sessions count (sample max 25): ${activeMocks.rows.length}`);
  for (const m of activeMocks.rows) {
    console.log(`   [${m.status}] ${m.session_type} #${m.mock_code} "${m.title}" (${m.q_count} questions)`);
  }
}

run()
  .catch((err) => {
    console.error("Migration failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDbPool();
  });
