import { query } from "../config/db";
import { AdminController } from "../controllers/admin.controller";

async function runTests() {
  console.log("=======================================================");
  console.log("  ADMIN DASHBOARD SUMMARY & TELEMETRY TEST SUITE");
  console.log("=======================================================\n");

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, name: string) {
    total++;
    if (condition) {
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${name}`);
      throw new Error(`Test failed: ${name}`);
    }
  }

  // 1. Direct PostgreSQL Verification of Summary Metrics
  const usersRes = await query("SELECT count(*)::int as count FROM public.users");
  const expertsRes = await query(
    "SELECT count(DISTINCT ur.user_id)::int as count FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE r.code = $1",
    ["expert"]
  );
  const aspirantsRes = await query(
    "SELECT count(DISTINCT ur.user_id)::int as count FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE r.code = $1",
    ["aspirant"]
  );
  const studentsRes = await query(
    "SELECT count(DISTINCT ur.user_id)::int as count FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE r.code = $1",
    ["student"]
  );
  const adminsRes = await query(
    "SELECT count(DISTINCT ur.user_id)::int as count FROM public.user_roles ur JOIN public.roles r ON ur.role_id = r.id WHERE r.code = $1",
    ["admin"]
  );

  assert(usersRes.rows[0].count >= 0, "Users count query returns valid non-negative integer");
  assert(expertsRes.rows[0].count >= 0, "Experts count query returns valid non-negative integer");
  assert(aspirantsRes.rows[0].count >= 0, "Aspirants count query returns valid non-negative integer");
  assert(studentsRes.rows[0].count >= 0, "Students count query returns valid non-negative integer");
  assert(adminsRes.rows[0].count >= 0, "Admins count query returns valid non-negative integer");

  // 2. Controller Mock Invocations for 7d, 30d, 90d
  const windows = ["7d", "30d", "90d"] as const;
  for (const win of windows) {
    let responseData: any = null;
    let statusCode = 200;

    const req: any = {
      user: { id: "test-admin", role: "admin" },
      query: { window: win },
    };
    const res: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: any) {
        responseData = payload;
        return this;
      },
    };

    await AdminController.getDashboardSummary(req, res);

    assert(statusCode === 200, `Controller handles window=${win} with status 200`);
    assert(responseData?.success === true, `Response success is true for window=${win}`);
    assert(typeof responseData?.data?.stats?.totalUsers === "number", `totalUsers is number for window=${win}`);
    assert(typeof responseData?.data?.stats?.studentsCount === "number", `studentsCount is number for window=${win}`);
    assert(typeof responseData?.data?.stats?.adminsCount === "number", `adminsCount is number for window=${win}`);
    assert(Array.isArray(responseData?.data?.growthData), `growthData is array for window=${win}`);

    const expectedLength = win === "7d" ? 7 : win === "30d" ? 30 : 90;
    assert(
      responseData?.data?.growthData?.length === expectedLength,
      `growthData has exactly ${expectedLength} points for window=${win} (got: ${responseData?.data?.growthData?.length})`
    );
  }

  // 3. RBAC Enforcement
  let forbiddenStatusCode = 200;
  const nonAdminReq: any = {
    user: { id: "test-student", role: "student" },
    query: { window: "7d" },
  };
  const nonAdminRes: any = {
    status(code: number) {
      forbiddenStatusCode = code;
      return this;
    },
    json(_payload: any) {
      return this;
    },
  };
  await AdminController.getDashboardSummary(nonAdminReq, nonAdminRes);
  assert(forbiddenStatusCode === 403, "Non-admin caller is strictly rejected with HTTP 403");

  console.log(`\n=======================================================`);
  console.log(`  ADMIN SUMMARY TESTS: ${passed} PASSED, 0 FAILED (TOTAL: ${total})`);
  console.log(`=======================================================\n`);
}

runTests().catch((e) => {
  console.error("Test execution failed:", e);
  process.exit(1);
});
