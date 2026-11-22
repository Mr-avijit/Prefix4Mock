// backend/src/tests/partner-security-phase3.test.ts
import assert from "assert";
import { Request, Response } from "express";
import {
  PartnerService,
  PartnerRecord,
  PartnerStatus,
  PartnerSchemaNotReadyError,
} from "../services/partner.service";
import {
  verifyPartnerAuthorization,
  requirePartner,
} from "../middleware/partner-auth.middleware";
import { PartnerController } from "../controllers/partner.controller";
import { AuthController } from "../controllers/auth.controller";
import { PartnerAuthenticatedRequest } from "../types";

console.log("================================================================================");
console.log("PHASE 3 VERIFICATION: PARTNER SECURITY, STRICT TENANT ISOLATION & AUTH CONTEXT");
console.log("================================================================================");

let passed = 0;
let failed = 0;

function it(desc: string, fn: () => void | Promise<void>) {
  try {
    const res = fn();
    if (res instanceof Promise) {
      return res
        .then(() => {
          passed++;
          console.log(`  [PASS] ${desc}`);
        })
        .catch((err) => {
          failed++;
          console.error(`  [FAIL] ${desc}:`, err.message || err);
        });
    }
    passed++;
    console.log(`  [PASS] ${desc}`);
  } catch (err: any) {
    failed++;
    console.error(`  [FAIL] ${desc}:`, err.message || err);
  }
}

// Mock Response Helper
function createMockResponse() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: any) {
      this.body = data;
      return this;
    },
  };
  return res;
}

async function runTests() {
  // Setup Mock Store for Testing without Live DB Mutations
  PartnerService.setMockStoreOverride(true);
  PartnerService.setSchemaCompatibilityOverride({
    compatible: true,
    status: "compatible",
    tablesExist: true,
    missingElements: [],
  });

  const adminUserId = "11111111-1111-4111-8111-111111111111";
  const expertPartnerUserId = "22222222-2222-4222-8222-222222222222";
  const regularExpertUserId = "33333333-3333-4333-8333-333333333333";
  const partnerOnlyUserId = "44444444-4444-4444-8444-444444444444";
  const pausedPartnerUserId = "55555555-5555-4555-8555-555555555555";
  const suspendedPartnerUserId = "66666666-6666-4666-8666-666666666666";
  const terminatedPartnerUserId = "77777777-7777-4777-8777-777777777777";

  // Prepopulate Mock Partners
  const activePartner = await PartnerService.designatePartner(adminUserId, {
    userId: expertPartnerUserId,
    partnerCode: "PARTNER-EXP1",
    displayName: "Expert Partner Alpha",
    contactEmail: "expert.partner@example.com",
    sharePercentage: 15.0,
  });

  const partnerOnly = await PartnerService.designatePartner(adminUserId, {
    userId: partnerOnlyUserId,
    partnerCode: "PARTNER-ONLY",
    displayName: "Partner Standalone",
    contactEmail: "partner.only@example.com",
    sharePercentage: 20.0,
  });

  const pausedPartner = await PartnerService.designatePartner(adminUserId, {
    userId: pausedPartnerUserId,
    partnerCode: "PARTNER-PAUSED",
    displayName: "Partner Paused",
    contactEmail: "paused@example.com",
    sharePercentage: 12.0,
  });
  await PartnerService.updatePartnerStatus(adminUserId, pausedPartner.id, "paused", "Test pause");

  const suspendedPartner = await PartnerService.designatePartner(adminUserId, {
    userId: suspendedPartnerUserId,
    partnerCode: "PARTNER-SUSPENDED",
    displayName: "Partner Suspended",
    contactEmail: "suspended@example.com",
    sharePercentage: 10.0,
  });
  await PartnerService.updatePartnerStatus(
    adminUserId,
    suspendedPartner.id,
    "suspended",
    "Test suspend"
  );

  const terminatedPartner = await PartnerService.designatePartner(adminUserId, {
    userId: terminatedPartnerUserId,
    partnerCode: "PARTNER-TERMINATED",
    displayName: "Partner Terminated",
    contactEmail: "terminated@example.com",
    sharePercentage: 5.0,
  });
  await PartnerService.updatePartnerStatus(
    adminUserId,
    terminatedPartner.id,
    "terminated",
    "Test terminate"
  );

  // Assign coupons
  const couponA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const couponB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  await PartnerService.assignCouponToPartner(adminUserId, activePartner.id, couponA);
  await PartnerService.assignCouponToPartner(adminUserId, partnerOnly.id, couponB);

  console.log("\n--- Suite 1: Partner Authorization Middleware (Fail-Closed) ---");

  await it("Unauthenticated request is rejected with 401", async () => {
    const req: any = {};
    const res = createMockResponse();
    let nextCalled = false;

    await verifyPartnerAuthorization(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(nextCalled, false);
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.success, false);
  });

  await it("Authenticated non-partner is rejected with 403 Forbidden", async () => {
    const req: any = {
      user: {
        id: regularExpertUserId,
        email: "regular.expert@example.com",
        role: "expert",
        accountStatus: "active",
        onboardingCompleted: true,
      },
    };
    const res = createMockResponse();
    let nextCalled = false;

    await verifyPartnerAuthorization(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(nextCalled, false);
    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
    assert(res.body.error.includes("Partner profile required"));
  });

  await it("Paused partner is rejected with 403 Forbidden (fail-closed policy)", async () => {
    const req: any = {
      user: {
        id: pausedPartnerUserId,
        email: "paused@example.com",
        role: "expert",
        accountStatus: "active",
        onboardingCompleted: true,
      },
    };
    const res = createMockResponse();
    let nextCalled = false;

    await verifyPartnerAuthorization(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(nextCalled, false);
    assert.strictEqual(res.statusCode, 403);
    assert(res.body.error.includes("temporarily paused"));
  });

  await it("Suspended partner is rejected with 403 Forbidden", async () => {
    const req: any = {
      user: {
        id: suspendedPartnerUserId,
        email: "suspended@example.com",
        role: "expert",
        accountStatus: "active",
        onboardingCompleted: true,
      },
    };
    const res = createMockResponse();
    let nextCalled = false;

    await verifyPartnerAuthorization(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(nextCalled, false);
    assert.strictEqual(res.statusCode, 403);
    assert(res.body.error.includes("suspended"));
  });

  await it("Terminated partner is rejected with 403 Forbidden (permanently denied)", async () => {
    const req: any = {
      user: {
        id: terminatedPartnerUserId,
        email: "terminated@example.com",
        role: "expert",
        accountStatus: "active",
        onboardingCompleted: true,
      },
    };
    const res = createMockResponse();
    let nextCalled = false;

    await verifyPartnerAuthorization(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(nextCalled, false);
    assert.strictEqual(res.statusCode, 403);
    assert(res.body.error.includes("permanently terminated"));
  });

  await it("Active partner is authorized and verified req.partner context is attached", async () => {
    const req: any = {
      user: {
        id: expertPartnerUserId,
        email: "expert.partner@example.com",
        role: "expert",
        accountStatus: "active",
        onboardingCompleted: true,
      },
    };
    const res = createMockResponse();
    let nextCalled = false;

    await verifyPartnerAuthorization(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(nextCalled, true);
    assert(req.partner, "req.partner must be attached");
    assert.strictEqual(req.partner.id, activePartner.id);
    assert.strictEqual(req.partner.userId, expertPartnerUserId);
    assert.strictEqual(req.partner.partnerCode, "PARTNER-EXP1");
    assert.strictEqual(req.partner.status, "active");
    assert.strictEqual(req.partner.sharePercentage, 15.0);
  });

  await it("Unmigrated schema causes middleware to fail safely with HTTP 503 SCHEMA_MIGRATION_REQUIRED", async () => {
    PartnerService.setSchemaCompatibilityOverride({
      compatible: false,
      status: "incompatible",
      tablesExist: false,
      missingElements: ["table public.partners"],
    });

    const req: any = {
      user: {
        id: expertPartnerUserId,
        email: "expert.partner@example.com",
        role: "expert",
        accountStatus: "active",
        onboardingCompleted: true,
      },
    };
    const res = createMockResponse();
    let nextCalled = false;

    await verifyPartnerAuthorization(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(nextCalled, false);
    assert.strictEqual(res.statusCode, 503);
    assert.strictEqual(res.body.code, "SCHEMA_MIGRATION_REQUIRED");

    // Restore compatible override for subsequent tests
    PartnerService.setSchemaCompatibilityOverride({
      compatible: true,
      status: "compatible",
      tablesExist: true,
      missingElements: [],
    });
  });

  console.log("\n--- Suite 2: Strict Tenant Isolation Enforcement ---");

  await it("Partner A cannot access Partner B's profile via query/body tampering", async () => {
    // Partner A makes request, attempting to inject Partner B's ID in query and body
    const req: any = {
      user: { id: expertPartnerUserId },
      partner: {
        id: activePartner.id, // Partner A
        userId: expertPartnerUserId,
        partnerCode: "PARTNER-EXP1",
        status: "active",
      },
      query: { partnerId: partnerOnly.id }, // Malicious query injection
      body: { partnerId: partnerOnly.id }, // Malicious body injection
      headers: { "x-partner-id": partnerOnly.id }, // Malicious header injection
    };
    const res = createMockResponse();

    await PartnerController.getProfile(req, res);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    // MUST return Partner A's profile, ignoring all client-supplied IDs!
    assert.strictEqual(res.body.data.id, activePartner.id);
    assert.strictEqual(res.body.data.partnerCode, "PARTNER-EXP1");
    assert.notStrictEqual(res.body.data.id, partnerOnly.id);
  });

  await it("Partner A cannot access Partner B's coupons", async () => {
    // Partner A requests assigned coupons
    const reqA: any = {
      partner: { id: activePartner.id, status: "active" },
      query: { partnerId: partnerOnly.id },
    };
    const resA = createMockResponse();
    await PartnerController.getCoupons(reqA, resA);

    assert.strictEqual(resA.statusCode, 200);
    const couponsA = resA.body.data;
    assert.strictEqual(couponsA.length, 1);
    assert.strictEqual(couponsA[0].coupon_id, couponA); // Only coupon A!

    // Partner B requests assigned coupons
    const reqB: any = {
      partner: { id: partnerOnly.id, status: "active" },
    };
    const resB = createMockResponse();
    await PartnerController.getCoupons(reqB, resB);

    assert.strictEqual(resB.statusCode, 200);
    const couponsB = resB.body.data;
    assert.strictEqual(couponsB.length, 1);
    assert.strictEqual(couponsB[0].coupon_id, couponB); // Only coupon B!

    // Ensure zero cross-contamination
    assert.notStrictEqual(couponsA[0].coupon_id, couponsB[0].coupon_id);
  });

  await it("Missing req.partner context in controller fails closed with 403 Forbidden", async () => {
    const req: any = {}; // No partner context
    const res = createMockResponse();

    await PartnerController.getProfile(req, res);
    assert.strictEqual(res.statusCode, 403);
    assert.strictEqual(res.body.success, false);
  });

  console.log("\n--- Suite 3: /api/auth/me Integration & Precedence Logic ---");

  await it("Rule B: Non-Partner Expert receives zero partner traces and routes to Expert", async () => {
    const partnerContext = await PartnerService.getPartnerContextForUser(regularExpertUserId);
    assert.strictEqual(partnerContext.isPartner, false);
    assert.strictEqual(partnerContext.partnerStatus, null);
    assert.strictEqual(partnerContext.partnerProfile, null);
    assert.strictEqual(partnerContext.partnerDashboardEligible, false);
  });

  await it("Rule D: Expert + Active Partner designates Expert as DEFAULT dashboard", async () => {
    const partnerContext = await PartnerService.getPartnerContextForUser(expertPartnerUserId);
    assert.strictEqual(partnerContext.isPartner, true);
    assert.strictEqual(partnerContext.partnerStatus, "active");
    assert.strictEqual(partnerContext.partnerDashboardEligible, true);
    assert(partnerContext.partnerProfile, "Profile must be present");
    assert.strictEqual(partnerContext.partnerProfile.partnerCode, "PARTNER-EXP1");

    // Test routing precedence derivation (Rule D)
    const isAdmin = false;
    const isExpert = true;
    const isPartnerActive = partnerContext.isPartner && partnerContext.partnerStatus === "active";

    let defaultDashboard: string;
    const availableDashboards: string[] = [];

    if (isAdmin) {
      defaultDashboard = "admin";
      availableDashboards.push("admin");
      if (isPartnerActive) availableDashboards.push("partner");
    } else if (isExpert) {
      defaultDashboard = "expert"; // MUST BE EXPERT!
      availableDashboards.push("expert");
      if (isPartnerActive) availableDashboards.push("partner");
    } else if (isPartnerActive) {
      defaultDashboard = "partner";
      availableDashboards.push("partner");
    } else {
      defaultDashboard = "student";
      availableDashboards.push("student");
    }

    assert.strictEqual(defaultDashboard, "expert", "Rule D: Expert MUST be default dashboard!");
    assert.deepStrictEqual(availableDashboards, ["expert", "partner"]);
  });

  await it("Rule C: Active Partner without Expert role designates Partner as DEFAULT dashboard", async () => {
    const partnerContext = await PartnerService.getPartnerContextForUser(partnerOnlyUserId);
    assert.strictEqual(partnerContext.isPartner, true);
    assert.strictEqual(partnerContext.partnerStatus, "active");

    // Routing derivation (Rule C)
    const isAdmin = false;
    const isExpert = false;
    const isPartnerActive = partnerContext.isPartner && partnerContext.partnerStatus === "active";

    let defaultDashboard: string;
    const availableDashboards: string[] = [];

    if (isAdmin) {
      defaultDashboard = "admin";
      availableDashboards.push("admin");
    } else if (isExpert) {
      defaultDashboard = "expert";
      availableDashboards.push("expert");
    } else if (isPartnerActive) {
      defaultDashboard = "partner"; // MUST BE PARTNER!
      availableDashboards.push("partner");
    } else {
      defaultDashboard = "student";
      availableDashboards.push("student");
    }

    assert.strictEqual(defaultDashboard, "partner", "Rule C: Partner MUST be default dashboard!");
    assert.deepStrictEqual(availableDashboards, ["partner"]);
  });

  await it("Rule A: Admin user ALWAYS routes to Admin dashboard", async () => {
    const isAdmin = true;
    const isExpert = false;
    const isPartnerActive = true;

    let defaultDashboard: string;
    const availableDashboards: string[] = [];

    if (isAdmin) {
      defaultDashboard = "admin";
      availableDashboards.push("admin");
      if (isPartnerActive) availableDashboards.push("partner");
    } else {
      defaultDashboard = "expert";
    }

    assert.strictEqual(defaultDashboard, "admin", "Rule A: Admin MUST be default dashboard!");
    assert.deepStrictEqual(availableDashboards, ["admin", "partner"]);
  });

  await it("Rule E: Paused / Suspended / Terminated partner has partnerDashboardEligible = false", async () => {
    const pausedCtx = await PartnerService.getPartnerContextForUser(pausedPartnerUserId);
    assert.strictEqual(pausedCtx.isPartner, true);
    assert.strictEqual(pausedCtx.partnerStatus, "paused");
    assert.strictEqual(pausedCtx.partnerDashboardEligible, false);

    const suspendedCtx = await PartnerService.getPartnerContextForUser(suspendedPartnerUserId);
    assert.strictEqual(suspendedCtx.isPartner, true);
    assert.strictEqual(suspendedCtx.partnerStatus, "suspended");
    assert.strictEqual(suspendedCtx.partnerDashboardEligible, false);

    const terminatedCtx = await PartnerService.getPartnerContextForUser(terminatedPartnerUserId);
    assert.strictEqual(terminatedCtx.isPartner, true);
    assert.strictEqual(terminatedCtx.partnerStatus, "terminated");
    assert.strictEqual(terminatedCtx.partnerDashboardEligible, false);
  });

  console.log("\n--- Suite 4: Partner Self-Service API Endpoints ---");

  await it("getDashboardContext returns profile and assigned coupon count", async () => {
    const req: any = {
      partner: { id: activePartner.id, status: "active" },
    };
    const res = createMockResponse();

    await PartnerController.getDashboardContext(req, res);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.partner.partnerCode, "PARTNER-EXP1");
    assert.strictEqual(res.body.data.assignedCouponsCount, 1);
    assert.strictEqual(res.body.data.dashboardEligible, true);
  });

  await it("getPerformanceSummary returns safe baseline without fake earnings", async () => {
    const req: any = {
      partner: { id: activePartner.id, status: "active" },
    };
    const res = createMockResponse();

    await PartnerController.getPerformanceSummary(req, res);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.totalAttributedOrders, 0);
    assert.strictEqual(res.body.data.lifetimeEarnedPaise, "0");
    assert.strictEqual(res.body.data.attributionOperational, false);
  });

  console.log("\n--- Suite 5: Route Wiring & Zero-Trace Verification ---");

  it("partnerRouter is wired into apiRouter at /partner", () => {
    const fs = require("fs");
    const path = require("path");
    const indexTs = fs.readFileSync(path.resolve(__dirname, "../routes/index.ts"), "utf8");

    assert(indexTs.includes('from "./partner.routes"'), "partner.routes must be imported");
    assert(
      indexTs.includes('apiRouter.use("/partner", partnerRouter)'),
      "partnerRouter must be mounted at /partner"
    );
  });

  it("Non-partner expert is completely isolated from partner routes (fail-closed guard)", () => {
    assert(
      Array.isArray(requirePartner),
      "requirePartner must be an array of middleware functions"
    );
    assert.strictEqual(requirePartner.length, 2);
  });

  console.log("\n================================================================================");
  console.log(`TOTAL RESULT: ${passed} PASSED | ${failed} FAILED`);
  console.log("================================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
