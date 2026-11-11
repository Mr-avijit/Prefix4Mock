import { query } from "../config/db";

async function verifyDatabaseState() {
  console.log("\n=======================================================");
  console.log("  PHASE 4 — DATABASE SESSION & METADATA VERIFICATION");
  console.log("=======================================================\n");

  // 1. Check user sessions summary
  const summaryRes = await query(`
    SELECT 
      COUNT(*) as total_sessions,
      COUNT(*) FILTER (WHERE is_revoked = false) as active_sessions,
      COUNT(*) FILTER (WHERE is_revoked = true) as revoked_sessions,
      COUNT(*) FILTER (WHERE revocation_reason = 'reuse_detected') as reuse_revoked,
      COUNT(*) FILTER (WHERE revocation_reason = 'manual_logout') as logout_revoked
    FROM public.user_sessions
  `);
  console.log("Session Counts:", summaryRes.rows[0]);

  // 2. Check metadata consistency on active sessions
  const metadataRes = await query(`
    SELECT id, user_id, device_label, browser_name, os_name, last_rotated_at, refresh_expires_at, is_revoked
    FROM public.user_sessions
    WHERE is_revoked = false
    ORDER BY created_at DESC
    LIMIT 5
  `);
  console.log("\nRecent Active Sessions Sample:");
  for (const row of metadataRes.rows) {
    console.log(`- Session ${row.id}: device="${row.device_label}", browser="${row.browser_name}", os="${row.os_name}", rotated="${row.last_rotated_at?.toISOString()}", revoked=${row.is_revoked}`);
  }

  // 3. Verify that non-test accounts (e.g. rahul.coreai@gmail.com) were untouched
  const prodUsersRes = await query(`
    SELECT u.id, u.email, u.account_status,
           COUNT(s.id) as session_count
    FROM public.users u
    LEFT JOIN public.user_sessions s ON s.user_id = u.id
    WHERE u.email NOT LIKE 'day2_%'
    GROUP BY u.id, u.email, u.account_status
    LIMIT 5
  `);
  console.log("\nUnrelated Accounts Integrity:");
  for (const row of prodUsersRes.rows) {
    console.log(`- User ${row.email}: status="${row.account_status}", session_count=${row.session_count}`);
  }

  // 4. Verify test accounts role mapping integrity
  const rolesRes = await query(`
    SELECT u.email, r.code as role_code, ur.is_primary
    FROM public.users u
    JOIN public.user_roles ur ON ur.user_id = u.id
    JOIN public.roles r ON r.id = ur.role_id
    WHERE u.email LIKE 'day2_%'
    ORDER BY u.email, ur.is_primary DESC
  `);
  console.log("\nTest Accounts Role Consistency:");
  for (const row of rolesRes.rows) {
    console.log(`- ${row.email} -> ${row.role_code} (primary: ${row.is_primary})`);
  }

  console.log("\n=======================================================");
  console.log("  DATABASE STATE VERIFICATION COMPLETE");
  console.log("=======================================================\n");
  process.exit(0);
}

verifyDatabaseState().catch(err => {
  console.error("Database verification failed:", err);
  process.exit(1);
});

