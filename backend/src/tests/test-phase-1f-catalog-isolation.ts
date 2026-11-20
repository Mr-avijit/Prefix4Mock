import assert from "node:assert";
import { SubscriptionController } from "../controllers/subscription.controller";
import { prisma } from "../config/prisma";

// Mock Express Response
function createMockResponse() {
  const res: any = {
    statusCode: 200,
    headers: {},
    body: null,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(data: any) {
      res.body = data;
      return res;
    },
    setHeader(name: string, val: string) {
      res.headers[name] = val;
    },
  };
  return res;
}

async function runTests() {
  console.log("=== RUNNING PHASE 1F: ROLE-BASED CATALOG ISOLATION TESTS ===");

  // 1. Unauthenticated Public Catalog Query (default/all)
  {
    const req: any = { query: {}, user: undefined };
    const res = createMockResponse();
    await SubscriptionController.getPlanCatalog(req, res);
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    const plans = res.body.data.plans;
    console.log(`Public catalog returned ${plans.length} plans.`);
    // Verify NO plan is expert
    for (const p of plans) {
      assert.notStrictEqual(p.visibilityType, "expert", "Expert plan must NOT appear in public catalog");
    }
    // Verify comparison matrix does NOT contain expert column
    const matrix = res.body.data.comparisonMatrix;
    for (const row of matrix) {
      assert.strictEqual(row.expert, undefined, "Comparison matrix must NOT expose expert tier");
    }
    console.log("✓ Test 1 Passed: Public catalog strictly excludes Expert plans and Expert matrix.");
  }

  // 2. Unauthenticated caller attempting to query ?role=expert
  {
    const req: any = { query: { role: "expert" }, user: undefined };
    const res = createMockResponse();
    await SubscriptionController.getPlanCatalog(req, res);
    assert.strictEqual(res.statusCode, 401, "Unauthenticated expert catalog request must return 401");
    assert.strictEqual(res.body.success, false);
    console.log("✓ Test 2 Passed: Unauthenticated request for expert plans rejected with 401.");
  }

  // 3. Authenticated Student attempting to query ?role=expert
  {
    const req: any = {
      query: { role: "expert" },
      user: { id: "11111111-1111-1111-1111-111111111111", email: "student@test.com", role: "student" },
    };
    const res = createMockResponse();
    await SubscriptionController.getPlanCatalog(req, res);
    assert.strictEqual(res.statusCode, 403, "Student accessing expert plans must return 403");
    assert.strictEqual(res.body.success, false);
    console.log("✓ Test 3 Passed: Authenticated student attempting to query expert plans rejected with 403.");
  }

  // 4. Authenticated Expert attempting to query ?role=student or candidate plans
  {
    const req: any = {
      query: { role: "student" },
      user: { id: "22222222-2222-2222-2222-222222222222", email: "expert@test.com", role: "expert" },
    };
    const res = createMockResponse();
    await SubscriptionController.getPlanCatalog(req, res);
    assert.strictEqual(res.statusCode, 403, "Expert accessing student plans must return 403");
    assert.strictEqual(res.body.success, false);
    console.log("✓ Test 4 Passed: Authenticated expert attempting to query candidate plans rejected with 403.");
  }

  // 5. Authenticated Expert querying catalog (returns expert plans only)
  {
    const req: any = {
      query: {},
      user: { id: "22222222-2222-2222-2222-222222222222", email: "expert@test.com", role: "expert" },
    };
    const res = createMockResponse();
    await SubscriptionController.getPlanCatalog(req, res);
    assert.strictEqual(res.statusCode, 200);
    const plans = res.body.data.plans;
    for (const p of plans) {
      assert.strictEqual(p.visibilityType, "expert", "Expert user must only receive expert plans");
    }
    console.log(`✓ Test 5 Passed: Authenticated expert receives strictly expert plans (returned ${plans.length} plans).`);
  }

  console.log("=== ALL ROLE-BASED CATALOG ISOLATION TESTS PASSED ===");
}

runTests()
  .catch((err) => {
    console.error("Test failure:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
