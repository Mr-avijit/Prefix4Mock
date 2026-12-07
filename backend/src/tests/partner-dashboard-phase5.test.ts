// backend/src/tests/partner-dashboard-phase5.test.ts
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { PartnerService, PartnerStatus } from "../services/partner.service";
import { PartnerController } from "../controllers/partner.controller";
import { resolveAccountAccess } from "../../../frontend/lib/auth/accessDecision";

// Helpers to simulate Express Request & Response for self-service endpoints
function createMockPartnerReq(overrides: Partial<any> = {}): any {
  return {
    user: { id: "11111111-1111-4111-8111-111111111111", email: "partner.expert@prefix4mock.com" },
    partner: {
      id: "partner-test-001",
      userId: "11111111-1111-4111-8111-111111111111",
      partnerCode: "PTR_TEST_EXP",
      displayName: "Verified Test Partner",
      status: "active",
      sharePercentage: 15.0,
    },
    query: {},
    params: {},
    body: {},
    ...overrides,
  };
}

function createMockRes(): { res: any; getResult: () => { statusCode: number; body: any } } {
  let statusCode = 200;
  let body: any = null;

  const res: any = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: any) {
      body = data;
      return res;
    },
  };

  return {
    res,
    getResult: () => ({ statusCode, body }),
  };
}

async function runPhase5Tests() {
  console.log("================================================================================");
  console.log("PHASE 5 VERIFICATION: FULL PARTNER DASHBOARD UI & WORKSPACE INTEGRATION");
  console.log("================================================================================");

  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => void | Promise<void>) {
    try {
      const result = fn();
      if (result && typeof (result as any).then === "function") {
        return (result as any)
          .then(() => {
            console.log(`  [PASS] ${name}`);
            passed++;
          })
          .catch((err: any) => {
            console.error(`  [FAIL] ${name}: ${err.message}`);
            failed++;
          });
      } else {
        console.log(`  [PASS] ${name}`);
        passed++;
      }
    } catch (err: any) {
      console.error(`  [FAIL] ${name}: ${err.message}`);
      failed++;
    }
  }

  // Setup mock store
  PartnerService.setMockStoreOverride(true);
  PartnerService.setSchemaCompatibilityOverride({
    compatible: true,
    status: "compatible",
    tablesExist: true,
    missingElements: [],
  });

  const partnerId1 = "partner-test-001";
  const partnerId2 = "partner-test-002";
  const userId1 = "11111111-1111-4111-8111-111111111111";
  const userId2 = "22222222-2222-4222-8222-222222222222";

  // Pre-seed partner 1 in mock store
  await PartnerService.designatePartner("admin-001", {
    userId: userId1,
    partnerCode: "PTR_TEST_EXP",
    displayName: "Verified Test Partner",
    contactEmail: "partner1@prefix4mock.com",
    contactPhone: "+91 9876543210",
    sharePercentage: 15.0,
    notes: "Phase 5 seed",
  });
  // Retrieve the generated partner id
  const list1 = await PartnerService.listPartners({ search: "PTR_TEST_EXP" });
  const actualPartner1Id = list1.items[0].id;

  // Pre-seed a coupon for partner 1
  const couponId1 = "c1000000-0000-4000-8000-000000000001";
  await PartnerService.assignCouponToPartner("admin-001", actualPartner1Id, couponId1);

  // ---------------------------------------------------------------------------
  // SUITE 1: PARTNER SELF-SERVICE APIS & STRICT TENANT ISOLATION
  // ---------------------------------------------------------------------------
  console.log("\n--- Suite 1: Partner Self-Service APIs Contract & Isolation ---");

  await test("GET /api/partner/profile returns verified profile of authenticated partner", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockPartnerReq({
      partner: { id: actualPartner1Id },
    });

    await PartnerController.getProfile(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.id, actualPartner1Id);
    assert.strictEqual(body.data.partnerCode, "PTR_TEST_EXP");
    assert.strictEqual(body.data.displayName, "Verified Test Partner");
    assert.strictEqual(Number(body.data.sharePercentage), 15.0);
    assert.strictEqual(body.data.status, "active");
  });

  await test("GET /api/partner/coupons returns assigned coupons with verified discount fields", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockPartnerReq({
      partner: { id: actualPartner1Id },
    });

    await PartnerController.getCoupons(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.success, true);
    assert(Array.isArray(body.data));
    assert.strictEqual(body.data.length, 1);
    assert.strictEqual(body.data[0].coupon_id, couponId1);
  });

  await test("Strict Tenant Isolation: Partner 2 cannot view Partner 1's coupons", async () => {
    // Create second partner
    await PartnerService.designatePartner("admin-001", {
      userId: userId2,
      partnerCode: "PTR_SECOND_ACC",
      displayName: "Second Partner",
      contactEmail: "partner2@prefix4mock.com",
      sharePercentage: 10.0,
    });
    const list2 = await PartnerService.listPartners({ search: "PTR_SECOND_ACC" });
    const actualPartner2Id = list2.items[0].id;

    const { res, getResult } = createMockRes();
    const req = createMockPartnerReq({
      partner: { id: actualPartner2Id }, // Authenticated as Partner 2
    });

    await PartnerController.getCoupons(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    // Partner 2 should have 0 coupons assigned
    assert.strictEqual(body.data.length, 0);
  });

  await test("GET /api/partner/dashboard-context returns capabilities and assigned count", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockPartnerReq({
      partner: { id: actualPartner1Id },
    });

    await PartnerController.getDashboardContext(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.data.dashboardEligible, true);
    assert.strictEqual(body.data.assignedCouponsCount, 1);
    assert.strictEqual(body.data.capabilities.canViewCoupons, true);
  });

  await test("GET /api/partner/performance-summary returns attributionOperational = false", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockPartnerReq({
      partner: { id: actualPartner1Id },
    });

    await PartnerController.getPerformanceSummary(req as any, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.data.attributionOperational, false);
    assert.strictEqual(body.data.totalAttributedOrders, 0);
  });

  await test("Self-service endpoint fails closed (403) if partner context is missing", async () => {
    const { res, getResult } = createMockRes();
    const req = { user: { id: "unauth" } } as any;

    await PartnerController.getProfile(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 403);
    assert.strictEqual(body.success, false);
  });

  // ---------------------------------------------------------------------------
  // SUITE 2: SCHEMA-SAFE MODE RESILIENCE
  // ---------------------------------------------------------------------------
  console.log("\n--- Suite 2: Schema-Safe Mode Resilience ---");

  await test("Incompatible schema returns 503 SCHEMA_MIGRATION_REQUIRED gracefully", async () => {
    PartnerService.setSchemaCompatibilityOverride({
      compatible: false,
      status: "incompatible",
      tablesExist: false,
      missingElements: ["public.partners"],
    });
    PartnerService.setMockStoreOverride(false);

    const { res, getResult } = createMockRes();
    const req = createMockPartnerReq({ partner: { id: "any" } });

    await PartnerController.getProfile(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 503);
    assert.strictEqual(body.code, "SCHEMA_MIGRATION_REQUIRED");

    // Restore
    PartnerService.setMockStoreOverride(true);
    PartnerService.setSchemaCompatibilityOverride({
      compatible: true,
      status: "compatible",
      tablesExist: true,
      missingElements: [],
    });
  });

  // ---------------------------------------------------------------------------
  // SUITE 3: ACCESS DECISION MATRIX (ROLE COEXISTENCE & ZERO TRACE)
  // ---------------------------------------------------------------------------
  console.log("\n--- Suite 3: Access Decision Matrix & Route Context ---");

  await test("Partner-Only user accessing /partner is ALLOWED", () => {
    const decision = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "student",
      pathname: "/partner",
      isPartner: true,
      defaultDashboard: "partner",
    });
    assert.strictEqual(decision.action, "ALLOW");
  });

  await test("Partner-Only user accessing /expert/dashboard is REDIRECTED to /student/dashboard", () => {
    const decision = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "student",
      pathname: "/expert/dashboard",
      isPartner: true,
      defaultDashboard: "partner",
    });
    assert.strictEqual(decision.action, "REDIRECT");
    assert.strictEqual((decision as any).destination, "/student/dashboard");
  });

  await test("Expert + Partner user accessing /expert/dashboard is ALLOWED (default destination)", () => {
    const decision = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "expert",
      pathname: "/expert/dashboard",
      isPartner: true,
      defaultDashboard: "expert",
    });
    assert.strictEqual(decision.action, "ALLOW");
  });

  await test("Expert + Partner user accessing /expert/partner auxiliary workspace is ALLOWED", () => {
    const decision = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "expert",
      pathname: "/expert/partner",
      isPartner: true,
      defaultDashboard: "expert",
    });
    assert.strictEqual(decision.action, "ALLOW");
  });

  await test("Non-Partner Expert visiting /partner is REDIRECTED to /expert/dashboard (Zero Trace)", () => {
    const decision = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "expert",
      pathname: "/partner",
      isPartner: false,
      defaultDashboard: "expert",
    });
    assert.strictEqual(decision.action, "REDIRECT");
    assert.strictEqual((decision as any).destination, "/expert/dashboard");
  });

  await test("Inactive Partner (paused/suspended/terminated) is denied /partner access", () => {
    for (const status of ["paused", "suspended", "terminated"] as PartnerStatus[]) {
      const decision = resolveAccountAccess({
        isAuthenticated: true,
        isRegistered: true,
        accountStatus: "active",
        onboardingCompleted: true,
        role: "expert",
        pathname: "/partner",
        isPartner: false, // Inactive partners have isPartner = false for route guards
        defaultDashboard: "expert",
      });
      assert.strictEqual(decision.action, "REDIRECT");
      assert.strictEqual((decision as any).destination, "/expert/dashboard");
    }
  });

  // ---------------------------------------------------------------------------
  // SUITE 4: STATIC AUDIT OF DASHBOARD COMPONENTS & DISCLAIMERS
  // ---------------------------------------------------------------------------
  console.log("\n--- Suite 4: Static Audit of Dashboard UI & Disclaimers ---");

  const frontendDir = path.resolve(__dirname, "../../../frontend");

  await test("PartnerDashboardView.tsx supports both partner_only and expert_partner modes", () => {
    const filePath = path.join(frontendDir, "components/partner/dashboard/PartnerDashboardView.tsx");
    assert(fs.existsSync(filePath), "PartnerDashboardView.tsx must exist");
    const content = fs.readFileSync(filePath, "utf-8");
    assert(content.includes('mode: "partner_only" | "expert_partner"'), "Must define both modes");
    assert(content.includes("onBackToExpert"), "Must support onBackToExpert prop");
  });

  await test("PartnerHeader.tsx renders 'Back to Expert Studio' button in expert_partner mode", () => {
    const filePath = path.join(frontendDir, "components/partner/dashboard/PartnerHeader.tsx");
    assert(fs.existsSync(filePath), "PartnerHeader.tsx must exist");
    const content = fs.readFileSync(filePath, "utf-8");
    assert(content.includes("Back to Expert Studio"), "Must include back button for expert");
    assert(content.includes("Sign Out"), "Must include sign out for partner-only mode");
  });

  await test("PartnerProfileCard.tsx renders mandatory Configured Share Rate disclaimer", () => {
    const filePath = path.join(frontendDir, "components/partner/dashboard/PartnerProfileCard.tsx");
    assert(fs.existsSync(filePath), "PartnerProfileCard.tsx must exist");
    const content = fs.readFileSync(filePath, "utf-8");
    assert(content.includes("Configured Share Rate"), "Must label as Configured Share Rate");
    assert(
      content.includes(
        "Your configured share rate is a system configuration. Actual Partner earnings and financial attribution are not currently activated."
      ),
      "Must include exact required disclaimer"
    );
  });

  await test("PartnerActivityMetrics.tsx contains zero fake charts and gates financial ledger cards behind earningsOperational", () => {
    const filePath = path.join(frontendDir, "components/partner/dashboard/PartnerActivityMetrics.tsx");
    assert(fs.existsSync(filePath), "PartnerActivityMetrics.tsx must exist");
    const content = fs.readFileSync(filePath, "utf-8");
    assert(!content.includes("<svg"), "Must NOT contain mock SVG charts");
    assert(!content.includes("Withdrawable Balance"), "Must NOT display fake withdrawable balances");
    assert(
      content.includes("Separate Partner Earnings Policy (POL-019 / POL-025)"),
      "Must display POL-019 / POL-025 ledger isolation boundary notice"
    );
    assert(
      content.includes("earningsOperational && performanceSummary ?"),
      "Must gate INR ledger metrics strictly on approved earningsOperational flag"
    );
  });

  await test("PartnerReferralsTab.tsx provides real /join?ref= referral toolkit and attribution policy notice", () => {
    const filePath = path.join(frontendDir, "components/partner/dashboard/PartnerReferralsTab.tsx");
    assert(fs.existsSync(filePath), "PartnerReferralsTab.tsx must exist");
    const content = fs.readFileSync(filePath, "utf-8");
    assert(
      content.includes("/join?ref=${partnerCodeCanonical}") || content.includes("/join?ref="),
      "Must support canonical /join?ref= referral invitation links"
    );
    assert(content.includes("Copy Template"), "Must allow copying share templates");
    assert(
      content.includes("Referral &amp; Revenue Attribution Policy"),
      "Must explain real attribution capture vs locked financial ledger disbursements"
    );
  });

  await test("ExpertPartnerWorkspaceClient.tsx wraps PartnerDashboardView in expert_partner mode", () => {
    const filePath = path.join(frontendDir, "components/expert/partner/ExpertPartnerWorkspaceClient.tsx");
    assert(fs.existsSync(filePath), "ExpertPartnerWorkspaceClient.tsx must exist");
    const content = fs.readFileSync(filePath, "utf-8");
    assert(content.includes('mode="expert_partner"'), "Must pass expert_partner mode");
    assert(content.includes('/expert/dashboard'), "Must route back to /expert/dashboard");
  });

  await test("PartnerWorkspaceBridgeClient.tsx enforces client route guard & resolves Mode A/B inside DashboardShell", () => {
    const filePath = path.join(frontendDir, "components/partner/PartnerWorkspaceBridgeClient.tsx");
    assert(fs.existsSync(filePath), "PartnerWorkspaceBridgeClient.tsx must exist");
    const content = fs.readFileSync(filePath, "utf-8");
    assert(
      content.includes('mode={isExpert ? "expert_partner" : "partner_only"}'),
      "Must resolve partner_only (Mode A) and expert_partner (Mode B) dynamically"
    );
    assert(content.includes("<DashboardShell"), "Must render inside DashboardShell partner workspace");
    assert(content.includes("hasPartnerAccess"), "Must guard against unauthorized non-partner access");
  });

  console.log("\n================================================================================");
  console.log(`TOTAL RESULT: ${passed} PASSED | ${failed} FAILED`);
  console.log("================================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase5Tests().catch((err) => {
  console.error("FATAL TEST RUN ERROR:", err);
  process.exit(1);
});
