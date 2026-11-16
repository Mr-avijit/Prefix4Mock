import "dotenv/config";
import { query } from "../config/db";
import { prisma } from "../config/prisma";

async function run() {
  console.log("=== ALL USERS IN DB ===");
  const users = await query(`
    SELECT u.id, u.email, r.code as role, up.onboarding_completed, u.created_at
    FROM public.users u
    LEFT JOIN public.user_roles ur ON ur.user_id = u.id
    LEFT JOIN public.roles r ON ur.role_id = r.id
    LEFT JOIN public.user_profiles up ON up.user_id = u.id
    ORDER BY u.created_at DESC
  `);
  console.table(users.rows);

  console.log("\n=== TEST_SESSIONS COLUMNS ===");
  const cols = await query(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_name = 'test_sessions'
    ORDER BY ordinal_position
  `);
  console.table(cols.rows);

  console.log("\n=== TEST_RESULTS COLUMNS ===");
  const trCols = await query(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_name = 'test_results'
    ORDER BY ordinal_position
  `);
  console.table(trCols.rows);

  console.log("\n=== ALL TEST SESSIONS IN DB ===");
  const sessions = await query(`
    SELECT 
      ts.id,
      ts.user_id,
      u.email,
      ts.status,
      ts.score,
      ts.accuracy,
      ts.time_spent_seconds,
      ts.submitted_at,
      ts.mock_session_type,
      m.title as mock_title,
      m.total_marks as mock_total_marks,
      m.duration_seconds
    FROM public.test_sessions ts
    LEFT JOIN public.users u ON ts.user_id = u.id
    LEFT JOIN public.mocks m ON ts.mock_id = m.id
    ORDER BY ts.created_at DESC
    LIMIT 25
  `);
  console.table(sessions.rows);
}

run().then(() => process.exit(0)).catch(err => {
  console.error(err);
  process.exit(1);
});
