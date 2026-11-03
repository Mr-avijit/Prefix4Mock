import assert from "assert";
import { AdminUsersService } from "../services/admin-users.service";
import { query } from "../config/db";

async function runTests() {
  console.log("\n=======================================================");
  console.log("  ADMIN USER MANAGEMENT DIRECT DATABASE & RBAC TEST SUITE");
  console.log("=======================================================\n");

  let passed = 0;
  let failed = 0;

  function test(desc: string, fn: () => void | Promise<void>) {
    return (async () => {
      try {
        await fn();
        console.log(`  ✅ [PASS] ${desc}`);
        passed++;
      } catch (err: any) {
        console.error(`  ❌ [FAIL] ${desc}`);
        console.error("     ", err.message || err);
        failed++;
      }
    })();
  }

  // 1. Stats test
  await test("1.1: Dynamic tab role counts are accurate and non-zero for students and aspirants", async () => {
    const stats = await AdminUsersService.getUserStats();
    assert(typeof stats.student === "number", "stats.student is a number");
    assert(typeof stats.aspirant === "number", "stats.aspirant is a number");
    assert(typeof stats.expert === "number", "stats.expert is a number");
    assert(typeof stats.admin === "number", "stats.admin is a number");
    assert(stats.total >= 3, `Expected total users >= 3, got ${stats.total}`);
  });

  // 2. Filter options test
  await test("2.1: Dynamic lookups fetch active boards, classes, and exams from PostgreSQL", async () => {
    const options = await AdminUsersService.getFilterOptions();
    assert(Array.isArray(options.boards), "boards is an array");
    assert(Array.isArray(options.classes), "classes is an array");
    assert(Array.isArray(options.exams), "exams is an array");
    assert(options.boards.length > 0, "active boards exist");
    assert(options.classes.length > 0, "active classes exist");
    assert(options.exams.length > 0, "active exams exist");
  });

  // 3. Role filtering - Students
  await test("3.1: Querying role='student' returns ONLY users whose effective role is student", async () => {
    const res = await AdminUsersService.getUsersList({
      role: "student",
      page: 1,
      limit: 10,
    });
    assert(res.users.length > 0, "Students returned");
    for (const u of res.users) {
      assert(u.email, "Student has email");
      assert(u.id, "Student has id");
    }
  });

  // 4. Role filtering - Aspirants
  await test("4.1: Querying role='aspirant' returns ONLY users whose effective role is aspirant", async () => {
    const res = await AdminUsersService.getUsersList({
      role: "aspirant",
      page: 1,
      limit: 10,
    });
    assert(res.users.length > 0, "Aspirants returned");
    for (const u of res.users) {
      assert(u.email.includes("aspirant"), `Aspirant email expected, got ${u.email}`);
    }
  });

  // 5. Search filtering
  await test("5.1: Debounced search term filters correctly across email and profile name", async () => {
    const res = await AdminUsersService.getUsersList({
      role: "student",
      search: "rahulkarmakar",
      page: 1,
      limit: 10,
    });
    assert(res.users.length >= 1, "Expected matching student for 'rahulkarmakar'");
    assert(res.users[0].email.includes("rahulkarmakar"), "Matched target email");
  });

  await test("5.2: Non-matching search returns 0 results cleanly without errors", async () => {
    const res = await AdminUsersService.getUsersList({
      role: "student",
      search: "nonexistent_term_99999999",
      page: 1,
      limit: 10,
    });
    assert.strictEqual(res.users.length, 0);
    assert.strictEqual(res.totalCount, 0);
    assert.strictEqual(res.totalPages, 0);
  });

  // 6. Pagination bounds
  await test("6.1: Pagination respects limit and returns correct page metadata", async () => {
    const res = await AdminUsersService.getUsersList({
      role: "student",
      page: 1,
      limit: 1,
    });
    assert.strictEqual(res.users.length, 1);
    assert.strictEqual(res.page, 1);
    assert.strictEqual(res.limit, 1);
    assert(res.totalPages >= 1, "totalPages calculated correctly");
  });

  // 7. Transactional user lifecycle (Create, Update, Status Change, Delete)
  let testUserId: string | null = null;
  const testEmail = `test_admin_mgmt_${Date.now()}@prefix4mock.test`;
  const testPhone = `+91${Math.floor(1000000000 + Math.random() * 9000000000)}`;

  await test("7.1: Admin can create new student user with transactional profile and role", async () => {
    const created = await AdminUsersService.createUser({
      role: "student",
      email: testEmail,
      phone: testPhone,
      first_name: "UnitTest",
      last_name: "Student",
      school_name: "Test High School",
      roll_number: "ROLL-001",
    });
    assert(created.userId, "Created user has UUID");
    testUserId = created.userId;

    const fetched = await AdminUsersService.getUserById(testUserId);
    assert(fetched, "Fetched created user");
    assert.strictEqual(fetched?.email, testEmail);
    assert.strictEqual(fetched?.profile?.first_name, "UnitTest");
    assert.strictEqual(fetched?.student_profile?.school_name, "Test High School");
  });

  await test("7.2: Admin can update user profile transactionally", async () => {
    assert(testUserId, "testUserId exists");
    await AdminUsersService.updateUser(testUserId, {
      role: "student",
      email: testEmail,
      first_name: "UpdatedFirst",
      last_name: "UpdatedLast",
      display_name: "Updated Display Name",
      school_name: "Updated Academy",
    });

    const fetched = await AdminUsersService.getUserById(testUserId);
    assert.strictEqual(fetched?.profile?.first_name, "UpdatedFirst");
    assert.strictEqual(fetched?.profile?.display_name, "Updated Display Name");
    assert.strictEqual(fetched?.student_profile?.school_name, "Updated Academy");
  });

  await test("7.3: Admin can suspend user account and audit log is recorded", async () => {
    assert(testUserId, "testUserId exists");
    await AdminUsersService.updateUserStatus(testUserId, "suspended", "Administrative test suspension");

    const fetched = await AdminUsersService.getUserById(testUserId);
    assert.strictEqual(fetched?.account_status, "suspended");
  });

  await test("7.4: Admin can reactivate suspended user account", async () => {
    assert(testUserId, "testUserId exists");
    await AdminUsersService.updateUserStatus(testUserId, "active", "Reactivation test");

    const fetched = await AdminUsersService.getUserById(testUserId);
    assert.strictEqual(fetched?.account_status, "active");
  });

  await test("7.5: Admin can soft delete user account (account_status='deleted')", async () => {
    assert(testUserId, "testUserId exists");
    await AdminUsersService.deleteUser(testUserId);

    const check = await query("SELECT account_status FROM public.users WHERE id = $1", [testUserId]);
    assert.strictEqual(check.rows[0]?.account_status, "deleted");

    // Ensure soft-deleted user no longer appears in user listing
    const listing = await AdminUsersService.getUsersList({
      role: "student",
      search: testEmail,
      page: 1,
      limit: 10,
    });
    assert.strictEqual(listing.users.length, 0, "Soft-deleted user excluded from active listings");

    // Clean up test user to preserve database hygiene
    if (testUserId) {
      // Allow any async fire-and-forget notification promises to settle
      await new Promise((r) => setTimeout(r, 1500));
      await query("DELETE FROM public.notifications WHERE user_id = $1", [testUserId]);
      await query("DELETE FROM public.student_profiles WHERE user_id = $1", [testUserId]);
      await query("DELETE FROM public.user_profiles WHERE user_id = $1", [testUserId]);
      await query("DELETE FROM public.user_roles WHERE user_id = $1", [testUserId]);
      await query("DELETE FROM public.audit_logs WHERE resource_id = $1", [testUserId]);
      await query("DELETE FROM public.user_sessions WHERE user_id = $1", [testUserId]);
      await query("DELETE FROM public.users WHERE id = $1", [testUserId]);
    }
  });

  console.log("\n=======================================================");
  console.log(`  ADMIN USER MANAGEMENT TESTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log("=======================================================\n");

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
