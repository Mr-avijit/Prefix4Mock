// backend/src/tests/test-phase-1d2-1-verification.ts
import assert from "assert";
import fs from "fs";
import path from "path";
import {
  CreateSubscriptionPlanSchema,
  UpdateSubscriptionPlanSchema,
  PublishTrialPolicySchema,
  UpsertFrequencyPolicySchema,
} from "../validators/admin-subscription.schema";
import { ExpertPlanPermissionsSchema } from "../services/entitlement.service";
import { verifyAdminAuthorization } from "../middleware/admin-auth.middleware";

interface TestReportItem {
  id: number;
  category: string;
  description: string;
  passed: boolean;
  error?: string;
}

const testResults: TestReportItem[] = [];

function pass(id: number, category: string, desc: string) {
  testResults.push({ id, category, description: desc, passed: true });
  console.log(`  ✅ [PASS] Case ${id} [${category}]: ${desc}`);
}

function fail(id: number, category: string, desc: string, err: any) {
  testResults.push({
    id,
    category,
    description: desc,
    passed: false,
    error: err?.message || String(err),
  });
  console.error(`  ❌ [FAIL] Case ${id} [${category}]: ${desc} ->`, err?.message || err);
}

function createMockReqRes(userPayload: any) {
  let statusCode = 200;
  let jsonBody: any = null;
  let nextCalled = false;

  const req: any = {
    user: userPayload,
    headers: {},
  };

  const res: any = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(body: any) {
      jsonBody = body;
      return this;
    },
  };

  const next = () => {
    nextCalled = true;
  };

  return { req, res, next, getStatus: () => statusCode, getBody: () => jsonBody, wasNextCalled: () => nextCalled };
}

async function runPhase1D21Verification() {
  console.log("===============================================================================");
  console.log("🚀 PHASE 1D.2.1: SUBSCRIPTION MANAGEMENT CORRECTION & RUNTIME STABILIZATION");
  console.log("===============================================================================\n");

  const rootDir = path.resolve(__dirname, "../../..");
  const frontendDir = path.join(rootDir, "frontend");
  const backendDir = path.join(rootDir, "backend");

  // ---------------------------------------------------------------------------
  // GROUP 1: NAVIGATION ARCHITECTURE (OBJECTIVE A)
  // ---------------------------------------------------------------------------
  console.log("--- GROUP 1: Navigation Architecture & Embedded Workspace ---");

  // Case 1: Global sidebar has NO Subscription Management
  try {
    const navPath = path.join(frontendDir, "components/dashboard/navigationConfig.ts");
    const content = fs.readFileSync(navPath, "utf-8");
    assert.strictEqual(
      content.includes('"Subscription Management"'),
      false,
      "Subscription Management must NOT exist in dashboardNavigation"
    );
    pass(1, "Navigation", "Global sidebar strictly excludes 'Subscription Management'");
  } catch (err) {
    fail(1, "Navigation", "Global sidebar check failed", err);
  }

  // Case 2: Admin More embeds workspace with 'Back to More'
  try {
    const moreClientPath = path.join(frontendDir, "components/admin/more/AdminMoreClient.tsx");
    const content = fs.readFileSync(moreClientPath, "utf-8");
    assert.match(content, /AdminSubscriptionDashboard/, "Must render AdminSubscriptionDashboard");
    assert.match(content, /Back to More Modules/, "Must have 'Back to More Modules' button");
    assert.match(content, /tab=subscriptions/, "Card must route with tab=subscriptions");
    pass(2, "Navigation", "Admin More page embeds workspace with 'Back to More Modules' return action");
  } catch (err) {
    fail(2, "Navigation", "Admin More workspace check failed", err);
  }

  // Case 3: Direct /admin/subscriptions page provides return navigation
  try {
    const subPagePath = path.join(frontendDir, "app/admin/subscriptions/page.tsx");
    const content = fs.readFileSync(subPagePath, "utf-8");
    assert.match(content, /\/admin\/more/, "Must provide link back to /admin/more");
    assert.match(content, /AdminSubscriptionDashboard/, "Must render AdminSubscriptionDashboard");
    pass(3, "Navigation", "/admin/subscriptions resolves with 'Back to More Modules' link");
  } catch (err) {
    fail(3, "Navigation", "Subscriptions page check failed", err);
  }

  // ---------------------------------------------------------------------------
  // GROUP 2: WORKSPACE MODULARIZATION (OBJECTIVE B)
  // ---------------------------------------------------------------------------
  console.log("\n--- GROUP 2: 8 Modular Dashboard Sections ---");

  // Case 4: All 8 required sections exist
  try {
    const sections = [
      "OverviewSection.tsx",
      "TrialPolicySection.tsx",
      "FrequencyLimitsSection.tsx",
      "StudentPlansSection.tsx",
      "AspirantPlansSection.tsx",
      "ExpertPlansSection.tsx",
      "PolicyHistorySection.tsx",
      "AuditLogsSection.tsx",
    ];
    for (const sec of sections) {
      const secPath = path.join(frontendDir, "components/admin/subscriptions/sections", sec);
      assert.ok(fs.existsSync(secPath), `Section ${sec} must exist`);
    }
    pass(4, "Modularization", "All 8 distinct workspace modules exist in sections directory");
  } catch (err) {
    fail(4, "Modularization", "Sections verification failed", err);
  }

  // Case 5: Dashboard registers and switches between all 8 modules
  try {
    const dashboardPath = path.join(frontendDir, "components/admin/subscriptions/AdminSubscriptionDashboard.tsx");
    const content = fs.readFileSync(dashboardPath, "utf-8");
    const tabKeys = [
      "overview",
      "trial-policies",
      "frequency-limits",
      "student-plans",
      "aspirant-plans",
      "expert-plans",
      "policy-history",
      "audit-logs",
    ];
    for (const key of tabKeys) {
      assert.match(content, new RegExp(key), `Dashboard must register tab '${key}'`);
    }
    pass(5, "Modularization", "AdminSubscriptionDashboard registers and renders all 8 modular tabs");
  } catch (err) {
    fail(5, "Modularization", "Dashboard tabs verification failed", err);
  }

  // ---------------------------------------------------------------------------
  // GROUP 3: BACKEND ROUTE MOUNTING & AUTH RESILIENCE (OBJECTIVE C)
  // ---------------------------------------------------------------------------
  console.log("\n--- GROUP 3: Backend Routing & Authorization Resilience ---");

  // Case 6: Express route precedence order
  try {
    const indexPath = path.join(backendDir, "src/routes/index.ts");
    const indexContent = fs.readFileSync(indexPath, "utf-8");
    const subIdx = indexContent.indexOf('apiRouter.use("/admin/subscriptions", adminSubscriptionRouter);');
    const adminIdx = indexContent.indexOf('apiRouter.use("/admin", adminRouter);');
    assert.ok(subIdx !== -1, "adminSubscriptionRouter must be mounted in index.ts");
    assert.ok(adminIdx !== -1, "adminRouter must be mounted in index.ts");
    assert.ok(subIdx < adminIdx, "/admin/subscriptions MUST be mounted before /admin to prevent route shadowing");
    pass(6, "Backend Routing", "Route precedence verified: /admin/subscriptions mounted before /admin");
  } catch (err) {
    fail(6, "Backend Routing", "Route precedence check failed", err);
  }

  // Case 7: Admin router fallback mounting
  try {
    const adminRoutesPath = path.join(backendDir, "src/routes/admin.routes.ts");
    const content = fs.readFileSync(adminRoutesPath, "utf-8");
    assert.match(content, /adminRouter\.use\("\/subscriptions", adminSubscriptionRouter\);/, "Must mount subrouter fallback");
    pass(7, "Backend Routing", "Dual-route resilience verified: adminRouter mounts /subscriptions subrouter");
  } catch (err) {
    fail(7, "Backend Routing", "Admin router fallback check failed", err);
  }

  // Case 8: Authorization guard resilience
  try {
    // Unauthenticated -> 401
    const { req: r1, res: res1, next: n1, getStatus: s1 } = createMockReqRes(null);
    await verifyAdminAuthorization(r1, res1, n1);
    assert.strictEqual(s1(), 401);

    // Non-admin role -> 403
    const { req: r2, res: res2, next: n2, getStatus: s2 } = createMockReqRes({ id: "student-1", role: "student" });
    await verifyAdminAuthorization(r2, res2, n2);
    assert.strictEqual(s2(), 403);

    // Verified admin session -> passes safely
    const { req: r3, res: res3, next: n3, wasNextCalled: nextCalled3 } = createMockReqRes({ id: "admin-1", role: "admin" });
    await verifyAdminAuthorization(r3, res3, n3);
    assert.strictEqual(nextCalled3(), true);

    pass(8, "Authorization", "verifyAdminAuthorization enforces strict 401/403 and never crashes with 500");
  } catch (err) {
    fail(8, "Authorization", "Authorization guard check failed", err);
  }

  // ---------------------------------------------------------------------------
  // GROUP 4: DEDICATED EXPERT PLAN MANAGEMENT (OBJECTIVE D)
  // ---------------------------------------------------------------------------
  console.log("\n--- GROUP 4: Dedicated Expert Plans & Permissions Schema ---");

  // Case 9: Valid Expert permissions payload conforms to schema
  try {
    const validExpertPerms = {
      max_mocks_per_month: -1, // Unlimited
      max_questions_per_mock: 100,
      can_author_solutions: true,
      can_access_control_room: true,
      can_export_analytics: true,
      allowed_mock_types: ["full", "mini", "subject", "sectional", "previous_year"],
    };
    const parsed = ExpertPlanPermissionsSchema.safeParse(validExpertPerms);
    assert.strictEqual(parsed.success, true);
    assert.strictEqual(parsed.data?.max_mocks_per_month, -1);
    pass(9, "Expert Governance", "Valid Expert permissions payload conforms to ExpertPlanPermissionsSchema");
  } catch (err) {
    fail(9, "Expert Governance", "Expert permissions validation failed", err);
  }

  // Case 10: Invalid Expert permissions rejected
  try {
    // Invalid: questions < 1, empty allowed_mock_types
    const invalidPerms = {
      max_mocks_per_month: 10,
      max_questions_per_mock: 0,
      can_author_solutions: true,
      can_access_control_room: true,
      can_export_analytics: true,
      allowed_mock_types: [],
    };
    const parsed = ExpertPlanPermissionsSchema.safeParse(invalidPerms);
    assert.strictEqual(parsed.success, false);
    pass(10, "Expert Governance", "Invalid Expert permissions strictly rejected by schema");
  } catch (err) {
    fail(10, "Expert Governance", "Invalid permissions rejection check failed", err);
  }

  // ---------------------------------------------------------------------------
  // GROUP 5: ADVANCED PLAN BUILDER WIZARD (OBJECTIVE E)
  // ---------------------------------------------------------------------------
  console.log("\n--- GROUP 5: Advanced Multi-Step Subscription Plan Wizard ---");

  // Case 11: Wizard component existence & multi-step architecture
  try {
    const wizardPath = path.join(frontendDir, "components/admin/subscriptions/wizard/SubscriptionPlanWizard.tsx");
    assert.ok(fs.existsSync(wizardPath), "SubscriptionPlanWizard.tsx must exist");
    const wizardContent = fs.readFileSync(wizardPath, "utf-8");

    assert.match(wizardContent, /Audience & Identity|Target Audience/, "Wizard must include Step 1: Audience & Identity");
    assert.match(wizardContent, /Durations & Pricing|Plan Duration/, "Wizard must include Step 2: Durations & Pricing");
    assert.match(wizardContent, /Features & Capabilities|Plan Capabilities/, "Wizard must include Step 3: Features & Capabilities");
    assert.match(wizardContent, /Storefront & Badging|Storefront Ribbon/, "Wizard must include Step 4: Storefront & Badges");
    assert.match(wizardContent, /Expert Entitlements|Faculty Privileges/, "Wizard must include Step 5: Expert Entitlements");
    assert.match(wizardContent, /Live Storefront Preview|Preview & Review/, "Wizard must include Step 6: Live Card Preview");

    pass(11, "Plan Wizard", "SubscriptionPlanWizard provides 6-step architecture with live storefront preview");
  } catch (err) {
    fail(11, "Plan Wizard", "SubscriptionPlanWizard check failed", err);
  }

  // Case 12: Wizard payload passes CreateSubscriptionPlanSchema
  try {
    const wizardPlanPayload = {
      name: "Madhyamik Prep 2026",
      code: "STU_MADHYAMIK_PREP_365D",
      description: "Full mock syllabus coverage and AI analytics",
      price: 499,
      currency: "INR",
      duration_days: 365,
      visibility_type: "student",
      visibility: "public",
      accent_color: "#8b5cf6",
      is_popular: true,
      is_recommended: true,
      tier_rank: 1,
      status: "active",
      permissions: {
        category: "madhyamik",
        features: ["Mock Tests", "PYQs", "AI Analytics"],
        cta_text: "Start Learning",
      },
    };
    const parsed = CreateSubscriptionPlanSchema.safeParse(wizardPlanPayload);
    assert.strictEqual(parsed.success, true);
    pass(12, "Plan Wizard", "Wizard form payload successfully parses CreateSubscriptionPlanSchema");
  } catch (err) {
    fail(12, "Plan Wizard", "Wizard payload schema validation failed", err);
  }

  // ---------------------------------------------------------------------------
  // SUMMARY
  // ---------------------------------------------------------------------------
  console.log("\n===============================================================================");
  const passedCount = testResults.filter((t) => t.passed).length;
  const failedCount = testResults.filter((t) => !t.passed).length;
  console.log(`TOTAL TESTS: ${testResults.length} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
  console.log("===============================================================================\n");

  if (failedCount > 0) {
    console.error(`❌ Verification failed: ${failedCount} test(s) failed.`);
    process.exit(1);
  } else {
    console.log("🎉 ALL 12/12 PHASE 1D.2.1 VERIFICATION TESTS PASSED WITH 100% SUCCESS RATE.");
    process.exit(0);
  }
}

runPhase1D21Verification().catch((err) => {
  console.error("Unhandled verification suite failure:", err);
  process.exit(1);
});

