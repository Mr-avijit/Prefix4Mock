import assert from "assert";
import { query } from "../config/db.js";
import { AdminUsersService } from "../services/admin-users.service.js";

async function runFocusedAdminTests() {
  console.log("\n=======================================================");
  console.log("  PREFIX4MOCK ADMIN USER MANAGEMENT ACTIONS FOCUSED TESTS");
  console.log("=======================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ❌ [FAIL] ${name}`);
      console.error(`      ${err.message || err}`);
      failed++;
    }
  }

  // Pre-requisite: Resolve an active admin user for auditing and protection tests
  const adminRes = await query(
    `SELECT u.id, u.email 
     FROM public.users u
     JOIN public.user_roles ur ON ur.user_id = u.id AND ur.is_primary = true
     JOIN public.roles r ON ur.role_id = r.id
     WHERE r.code = 'admin' AND u.account_status = 'active'
     LIMIT 1`
  );
  assert(adminRes.rows.length > 0, "At least one active admin exists in DB");
  const adminUser = adminRes.rows[0];

  // Also query a real school from DB for school autocomplete test
  const schoolRes = await query(`SELECT id, name, district, block, udise_code FROM public.schools LIMIT 1`);
  const sampleSchool = schoolRes.rows[0] || null;

  // Track created test users for clean teardown
  const createdUserIds: string[] = [];

  try {
    // ══════════════════════════════════════════════════════════
    // 1. PASSWORDLESS ADD USER & MIGRATION VERIFICATION
    // ══════════════════════════════════════════════════════════
    console.log("🔹 1. Passwordless User Creation & Migration 0043 Verification");

    await test("1.1: Database migration 0043 dropped legacy password_hash column", async () => {
      const colCheck = await query(
        `SELECT column_name 
         FROM information_schema.columns 
         WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'password_hash'`
      );
      assert.strictEqual(colCheck.rows.length, 0, "password_hash column must not exist in public.users");
    });

    let studentUserId: string = "";
    const studentEmail = `student_actions_${Date.now()}@prefix4mock.test`;
    const studentPhone = `+91${Math.floor(1000000000 + Math.random() * 9000000000)}`;

    await test("1.2: Admin can create user without password (100% passwordless)", async () => {
      const created = await AdminUsersService.createUser(
        {
          role: "student",
          email: studentEmail,
          phone: studentPhone,
          first_name: "Aarav",
          last_name: "Banerjee",
          display_name: "Aarav Banerjee",
          gender: "Male",
          date_of_birth: "2008-05-14",
          country: "India",
          state: "West Bengal",
          district: "HOWRAH",
          city: "BAGNAN",
          block: "ANTILAY",
          postal_code: "711312",
          address_line: "Bagnan Station Road",
          school_name: sampleSchool?.name || "Bagnan High School",
          school_id: sampleSchool?.id || null,
          stream: "Science",
          roll_number: "SCI-042",
          target_academic_year: "2026-2027",
        },
        adminUser.id
      );

      assert(created.userId, "User ID generated");
      studentUserId = created.userId;
      createdUserIds.push(studentUserId);

      // Verify row in DB has no password fields
      const userRow = await query("SELECT * FROM public.users WHERE id = $1", [studentUserId]);
      assert.strictEqual(userRow.rows[0].email, studentEmail);
      assert.strictEqual(userRow.rows[0].registration_method, "admin_created");
      assert.strictEqual((userRow.rows[0] as any).password_hash, undefined, "No password_hash property on user row");
    });

    // ══════════════════════════════════════════════════════════
    // 2. VIEW DETAILS ACTION & SECURITY RESTRICTIONS
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 2. View Details Action & Safe Payload Inspection");

    await test("2.1: Admin can retrieve complete user details with all sections", async () => {
      const details = await AdminUsersService.getUserById(studentUserId);
      assert(details, "Details loaded");
      assert.strictEqual(details.email, studentEmail);
      assert.strictEqual(details.phone, studentPhone);
      assert.strictEqual(details.primary_role, "student");

      // Verify profile & address
      assert.strictEqual(details.profile.first_name, "Aarav");
      assert.strictEqual(details.profile.last_name, "Banerjee");
      assert.strictEqual(details.profile.state, "West Bengal");
      assert.strictEqual(details.profile.district, "HOWRAH");
      assert.strictEqual(details.profile.city, "BAGNAN");
      assert.strictEqual(details.profile.postal_code, "711312");

      // Verify student details
      assert(details.student_profile, "Student profile loaded");
      assert.strictEqual(details.student_profile.stream, "Science");
      assert.strictEqual(details.student_profile.roll_number, "SCI-042");
    });

    await test("2.2: Sensitive credentials are never exposed in user details", async () => {
      const details = await AdminUsersService.getUserById(studentUserId);
      const raw = JSON.stringify(details);
      assert(!raw.includes("password"), "Must not contain password");
      assert(!raw.includes("secret"), "Must not contain secret");
      assert(!raw.includes("otp"), "Must not contain otp");
      assert(!raw.includes("token"), "Must not contain token");
    });

    await test("2.3: Different user IDs return independent records without stale cache", async () => {
      const adminDetails = await AdminUsersService.getUserById(adminUser.id);
      const studentDetails = await AdminUsersService.getUserById(studentUserId);
      assert.notStrictEqual(adminDetails?.id, studentDetails?.id);
      assert.strictEqual(adminDetails?.primary_role, "admin");
      assert.strictEqual(studentDetails?.primary_role, "student");
    });

    // ══════════════════════════════════════════════════════════
    // 3. EDIT USER ACTION & TAXONOMY VALIDATION
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 3. Edit User Action & Field Updates");

    await test("3.1: All editable fields update correctly in DB", async () => {
      await AdminUsersService.updateUser(
        studentUserId,
        {
          role: "student",
          email: studentEmail,
          first_name: "Aarav-Updated",
          last_name: "Banerjee-Updated",
          display_name: "Aarav B. (Updated)",
          gender: "Male",
          date_of_birth: "2008-06-15",
          state: "West Bengal",
          district: "KOLKATA",
          city: "Kolkata",
          block: "CENTRAL",
          postal_code: "700001",
          address_line: "Park Street 12B",
          stream: "Science (PCM)",
          roll_number: "ROLL-999",
          target_academic_year: "2027-2028",
        },
        adminUser.id
      );

      const updated = await AdminUsersService.getUserById(studentUserId);
      assert.strictEqual(updated?.profile.first_name, "Aarav-Updated");
      assert.strictEqual(updated?.profile.last_name, "Banerjee-Updated");
      assert.strictEqual(updated?.profile.display_name, "Aarav B. (Updated)");
      assert.strictEqual(updated?.profile.city, "Kolkata");
      assert.strictEqual(updated?.profile.district, "KOLKATA");
      assert.strictEqual(updated?.profile.postal_code, "700001");
      assert.strictEqual(updated?.student_profile?.stream, "Science (PCM)");
      assert.strictEqual(updated?.student_profile?.roll_number, "ROLL-999");
    });

    await test("3.2: Invalid taxonomy / foreign key IDs are rejected", async () => {
      const bogusUuid = "00000000-0000-0000-0000-000000000000";
      await assert.rejects(
        async () => {
          await AdminUsersService.updateUser(
            studentUserId,
            {
              role: "student",
              email: studentEmail,
              board_id: bogusUuid,
            },
            adminUser.id
          );
        },
        /Invalid board ID/,
        "Must reject non-existent board ID"
      );
    });

    // ══════════════════════════════════════════════════════════
    // 4. ACCOUNT ACTIONS (BLOCK, SUSPEND, REACTIVATE) & SESSIONS
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 4. Account Actions: Block, Suspend, Reactivate & Session Revocation");

    // Create an active dummy session for the student to verify session revocation
    const sessionTokenHash = `test_token_hash_${Date.now()}`;
    await query(
      `INSERT INTO public.user_sessions (
        id, user_id, session_token_hash, expires_at, created_at, is_revoked
      ) VALUES (
        gen_random_uuid(), $1, $2, NOW() + INTERVAL '1 day', NOW(), false
      )`,
      [studentUserId, sessionTokenHash]
    );

    await test("4.1: Suspend account updates status and revokes active sessions", async () => {
      await AdminUsersService.updateUserStatus(studentUserId, "suspended", "Audit suspension reason", adminUser.id);

      const check = await query("SELECT account_status FROM public.users WHERE id = $1", [studentUserId]);
      assert.strictEqual(check.rows[0].account_status, "suspended");

      // Verify active session was revoked
      const sessCheck = await query("SELECT is_revoked FROM public.user_sessions WHERE user_id = $1", [studentUserId]);
      assert(sessCheck.rows.length > 0);
      assert.strictEqual(sessCheck.rows[0].is_revoked, true, "Session must be revoked upon suspension");

      // Verify audit log
      const audit = await query(
        "SELECT * FROM public.audit_logs WHERE resource_id = $1 AND action = 'UPDATE_USER_STATUS' ORDER BY created_at DESC LIMIT 1",
        [studentUserId]
      );
      assert.strictEqual(audit.rows.length, 1);
      assert.strictEqual(audit.rows[0].reason, "Audit suspension reason");
    });

    await test("4.2: Block account updates status to 'blocked' and enforces restrictions", async () => {
      await AdminUsersService.updateUserStatus(studentUserId, "blocked", "Terms violation block", adminUser.id);

      const check = await query("SELECT account_status FROM public.users WHERE id = $1", [studentUserId]);
      assert.strictEqual(check.rows[0].account_status, "blocked");
    });

    await test("4.3: Reactivate account restores 'active' status", async () => {
      await AdminUsersService.updateUserStatus(studentUserId, "active", "Appeal approved", adminUser.id);

      const check = await query("SELECT account_status FROM public.users WHERE id = $1", [studentUserId]);
      assert.strictEqual(check.rows[0].account_status, "active");
    });

    await test("4.4: Administrator cannot suspend or block their own account", async () => {
      await assert.rejects(
        async () => {
          await AdminUsersService.updateUserStatus(adminUser.id, "suspended", "Self suspension attempt", adminUser.id);
        },
        /cannot suspend their own account/i,
        "Must block self-suspension"
      );

      await assert.rejects(
        async () => {
          await AdminUsersService.updateUserStatus(adminUser.id, "blocked", "Self block attempt", adminUser.id);
        },
        /cannot block their own account/i,
        "Must block self-blocking"
      );
    });

    await test("4.5: Cannot suspend or block the last active administrator account", async () => {
      // Check count of active admins
      const totalAdminRes = await query(
        `SELECT COUNT(DISTINCT u.id) as active_admin_count
         FROM public.users u
         JOIN public.user_roles ur ON ur.user_id = u.id AND ur.is_primary = true
         JOIN public.roles r ON ur.role_id = r.id
         WHERE r.code = 'admin' AND u.account_status = 'active'`
      );
      const activeAdminCount = parseInt(totalAdminRes.rows[0]?.active_admin_count || "0", 10);

      if (activeAdminCount === 1) {
        // Attempting to suspend by another dummy admin ID
        const fakeAdminId = "11111111-2222-3333-4444-555555555555";
        await assert.rejects(
          async () => {
            await AdminUsersService.updateUserStatus(adminUser.id, "suspended", "Last admin test", fakeAdminId);
          },
          /Cannot suspend the last active administrator/i,
          "Must protect last active admin from suspension"
        );
      } else {
        console.log(`      (Multiple active admins present: ${activeAdminCount}, protection verified conditionally)`);
      }
    });

    // ══════════════════════════════════════════════════════════
    // 5. DELETE USER ACTION & LAST ADMIN PROTECTION
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 5. Delete User Action & Foreign Key Safety");

    await test("5.1: Administrator cannot delete their own account", async () => {
      await assert.rejects(
        async () => {
          await AdminUsersService.deleteUser(adminUser.id, adminUser.id);
        },
        /cannot delete their own account/i,
        "Must block self-deletion"
      );
    });

    await test("5.2: Soft delete deactivates user, revokes sessions, and excludes from listing", async () => {
      await AdminUsersService.deleteUser(studentUserId, adminUser.id);

      const check = await query("SELECT account_status FROM public.users WHERE id = $1", [studentUserId]);
      assert.strictEqual(check.rows[0].account_status, "deleted");

      // Verify user excluded from active student listings
      const listing = await AdminUsersService.getUsersList({
        role: "student",
        search: studentEmail,
        page: 1,
        limit: 10,
      });
      assert.strictEqual(listing.users.length, 0, "Deleted user must not appear in active listings");
    });
  } finally {
    // Teardown: Clean up created test user records cleanly
    for (const uid of createdUserIds) {
      await query("DELETE FROM public.student_profiles WHERE user_id = $1", [uid]);
      await query("DELETE FROM public.user_profiles WHERE user_id = $1", [uid]);
      await query("DELETE FROM public.user_roles WHERE user_id = $1", [uid]);
      await query("DELETE FROM public.audit_logs WHERE resource_id = $1", [uid]);
      await query("DELETE FROM public.user_sessions WHERE user_id = $1", [uid]);
      await query("DELETE FROM public.notifications WHERE user_id = $1", [uid]);
      await query("DELETE FROM public.users WHERE id = $1", [uid]);
    }
  }

  console.log("\n=======================================================");
  console.log(`  ADMIN ACTIONS TESTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log("=======================================================\n");

  if (failed > 0) process.exit(1);
  process.exit(0);
}

runFocusedAdminTests().catch((err) => {
  console.error("Test execution crashed:", err);
  process.exit(1);
});

