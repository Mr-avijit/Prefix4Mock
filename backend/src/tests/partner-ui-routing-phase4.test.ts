// backend/src/tests/partner-ui-routing-phase4.test.ts
import assert from "node:assert";
import { PartnerService, PartnerStatus } from "../services/partner.service";
import { AdminPartnerController } from "../controllers/admin-partner.controller";
import { resolveAccountAccess } from "../../../frontend/lib/auth/accessDecision";

// Helpers to simulate Express Request & Response
function createMockReq(overrides: Partial<any> = {}): any {
  return {
    user: { id: "00000000-0000-4000-8000-000000000001", email: "admin@prefix4mock.com" },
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

async function runPhase4Tests() {
  console.log("================================================================================");
  console.log("PHASE 4 VERIFICATION: ADMIN PARTNER UI, EXPERT WORKSPACE & ROUTING UX");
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

  // Set up mock store for test isolation
  PartnerService.setMockStoreOverride(true);
  PartnerService.setSchemaCompatibilityOverride({
    compatible: true,
    status: "compatible",
    tablesExist: true,
    missingElements: [],
  });

  const adminId = "00000000-0000-4000-8000-000000000001";
  const expertUserId = "11111111-1111-4111-8111-111111111111";
  const studentUserId = "22222222-2222-4222-8222-222222222222";
  const partnerOnlyUserId = "33333333-3333-4333-8333-333333333333";

  // ---------------------------------------------------------------------------
  // SUITE 1: SCHEMA STATUS & GRACEFUL SAFETY MODE
  // ---------------------------------------------------------------------------
  console.log("\n--- Suite 1: Schema Readiness & Safe-Mode Governance ---");

  await test("AdminPartnerController.getSchemaStatus returns compatibility status", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq();
    await AdminPartnerController.getSchemaStatus(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.compatible, true);
  });

  await test("Incompatible schema returns 503 SCHEMA_MIGRATION_REQUIRED safely", async () => {
    PartnerService.setSchemaCompatibilityOverride({
      compatible: false,
      status: "incompatible",
      tablesExist: false,
      missingElements: ["public.partners"],
    });
    // Turn off mock store briefly to test fail-closed schema guard
    PartnerService.setMockStoreOverride(false);

    const { res, getResult } = createMockRes();
    const req = createMockReq({
      body: {
        userId: "99999999-9999-4999-8999-999999999999",
        partnerCode: "TEST_UNMIGRATED",
        displayName: "Test",
        contactEmail: "test@domain.com",
        sharePercentage: 10,
      },
    });

    await AdminPartnerController.createPartner(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 503);
    assert.strictEqual(body.code, "SCHEMA_MIGRATION_REQUIRED");

    // Restore test mocks
    PartnerService.setMockStoreOverride(true);
    PartnerService.setSchemaCompatibilityOverride({
      compatible: true,
      status: "compatible",
      tablesExist: true,
      missingElements: [],
    });
  });

  // ---------------------------------------------------------------------------
  // SUITE 2: PARTNER DESIGNATION & VALIDATION
  // ---------------------------------------------------------------------------
  console.log("\n--- Suite 2: Partner Creation & Validation ---");

  let createdPartnerId = "";

  await test("Admin can designate an existing user as Partner with share %", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      body: {
        userId: expertUserId,
        partnerCode: "PRT_EXPERT_EDU",
        displayName: "Expert Education Network",
        contactEmail: "expert.partner@prefix4mock.com",
        contactPhone: "+91 9876543210",
        sharePercentage: 15.5,
        notes: "Onboarded via Phase 4 Admin UI",
      },
    });

    await AdminPartnerController.createPartner(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 201);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.partner_code, "PRT_EXPERT_EDU");
    assert.strictEqual(Number(body.data.share_percentage), 15.5);
    assert.strictEqual(body.data.status, "active");
    createdPartnerId = body.data.id;
  });

  await test("Validation prevents designation with missing required fields", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      body: {
        userId: studentUserId,
        // partnerCode missing
        displayName: "Incomplete Partner",
      },
    });

    await AdminPartnerController.createPartner(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 400);
    assert.strictEqual(body.success, false);
  });

  await test("Validation prevents duplicate partner designation for same user", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      body: {
        userId: expertUserId, // Already designated in test above
        partnerCode: "PRT_DUPLICATE_CODE",
        displayName: "Duplicate Attempt",
        contactEmail: "expert.duplicate@prefix4mock.com",
        sharePercentage: 10,
      },
    });

    await AdminPartnerController.createPartner(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 409); // Conflict
    assert.strictEqual(body.success, false);
  });

  await test("Validation prevents duplicate partner code", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      body: {
        userId: studentUserId,
        partnerCode: "PRT_EXPERT_EDU", // Duplicate of existing partner code
        displayName: "Different User Same Code",
        contactEmail: "student.partner@prefix4mock.com",
        sharePercentage: 12,
      },
    });

    await AdminPartnerController.createPartner(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 409); // Conflict
    assert.strictEqual(body.success, false);
  });

  // ---------------------------------------------------------------------------
  // SUITE 3: LIST, SEARCH & PAGINATION
  // ---------------------------------------------------------------------------
  console.log("\n--- Suite 3: Partner List, Search & Pagination ---");

  await test("Admin can list partners with pagination metadata", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      query: { page: "1", limit: "10" },
    });

    await AdminPartnerController.listPartners(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.success, true);
    assert(Array.isArray(body.data.items));
    assert(body.data.items.length >= 1);
    assert.strictEqual(body.data.page, 1);
    assert.strictEqual(body.data.limit, 10);
  });

  await test("Admin search filters by partner code or display name", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      query: { search: "EXPERT_EDU" },
    });

    await AdminPartnerController.listPartners(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.data.items.length, 1);
    assert.strictEqual(body.data.items[0].partner_code, "PRT_EXPERT_EDU");
  });

  await test("Search returns empty list when no matches found", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      query: { search: "NONEXISTENT_PARTNER_9999" },
    });

    await AdminPartnerController.listPartners(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.data.items.length, 0);
    assert.strictEqual(body.data.total, 0);
  });

  // ---------------------------------------------------------------------------
  // SUITE 4: PARTNER DETAILS & PROFILE MANAGEMENT
  // ---------------------------------------------------------------------------
  console.log("\n--- Suite 4: Partner Details & Profile Management ---");

  await test("Admin can retrieve complete partner details by ID", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      params: { id: createdPartnerId },
    });

    await AdminPartnerController.getPartner(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.id, createdPartnerId);
    assert.strictEqual(body.data.partner_code, "PRT_EXPERT_EDU");
    assert(body.data.financialSummary !== undefined);
  });

  await test("Admin can update partner profile details", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      params: { id: createdPartnerId },
      body: {
        displayName: "Expert Global EdTech Partner",
        contactEmail: "edtech.global@prefix4mock.com",
        contactPhone: "+91 9999999999",
        notes: "Updated contact info in Phase 4",
      },
    });

    await AdminPartnerController.updatePartnerProfile(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.data.display_name, "Expert Global EdTech Partner");
    assert.strictEqual(body.data.contact_email, "edtech.global@prefix4mock.com");
  });

  await test("Admin can configure share percentage", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      params: { id: createdPartnerId },
      body: {
        sharePercentage: 22.5,
        reason: "Performance tier increase",
      },
    });

    await AdminPartnerController.updatePartnerSharePercentage(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(Number(body.data.share_percentage), 22.5);
  });

  // ---------------------------------------------------------------------------
  // SUITE 5: LIFECYCLE STATE MACHINE
  // ---------------------------------------------------------------------------
  console.log("\n--- Suite 5: Partner Lifecycle State Machine ---");

  await test("Admin can pause an active partner", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      params: { id: createdPartnerId },
      body: { status: "paused", reason: "Temporary maintenance" },
    });

    await AdminPartnerController.updatePartnerStatus(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.data.status, "paused");
  });

  await test("Admin can reactivate a paused partner", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      params: { id: createdPartnerId },
      body: { status: "active", reason: "Resumed active operations" },
    });

    await AdminPartnerController.updatePartnerStatus(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.data.status, "active");
  });

  await test("Admin can suspend an active partner", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      params: { id: createdPartnerId },
      body: { status: "suspended", reason: "Compliance review" },
    });

    await AdminPartnerController.updatePartnerStatus(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.data.status, "suspended");
  });

  await test("Admin can terminate a suspended partner (terminal state)", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      params: { id: createdPartnerId },
      body: { status: "terminated", reason: "Permanent contract conclusion" },
    });

    await AdminPartnerController.updatePartnerStatus(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.data.status, "terminated");
  });

  await test("Terminated partner cannot be transitioned to active or any other state", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      params: { id: createdPartnerId },
      body: { status: "active", reason: "Attempted reactivation" },
    });

    await AdminPartnerController.updatePartnerStatus(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 400); // Invalid lifecycle transition
    assert.strictEqual(body.success, false);
  });

  // ---------------------------------------------------------------------------
  // SUITE 6: COUPON ASSIGNMENT & CONFLICT HANDLING
  // ---------------------------------------------------------------------------
  console.log("\n--- Suite 6: Coupon Assignment & Unassignment ---");

  // Create a fresh active partner for coupon testing
  let couponPartnerId = "";
  const validCouponId1 = "c0000000-0000-4000-8000-000000000001";
  const { res: setupRes, getResult: setupResult } = createMockRes();
  await AdminPartnerController.createPartner(
    createMockReq({
      body: {
        userId: studentUserId,
        partnerCode: "PRT_STUDENT_PROMO",
        displayName: "Student Campus Ambassador",
        contactEmail: "student.ambassador@prefix4mock.com",
        sharePercentage: 10,
      },
    }),
    setupRes
  );
  couponPartnerId = setupResult().body.data.id;

  await test("Admin can assign an available coupon to a Partner", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      params: { id: couponPartnerId },
      body: { couponId: validCouponId1, adminNotes: "Assigned for campus campaign" },
    });

    await AdminPartnerController.assignCoupon(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 201);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.partner_id, couponPartnerId);
    assert.strictEqual(body.data.coupon_id, validCouponId1);
  });

  await test("Assigning the same coupon to another Partner is rejected with 409 Conflict", async () => {
    // Create another partner
    const { res: p2Res, getResult: p2Result } = createMockRes();
    await AdminPartnerController.createPartner(
      createMockReq({
        body: {
          userId: partnerOnlyUserId,
          partnerCode: "PRT_CAMPUS_SECOND",
          displayName: "Second Campus Partner",
          contactEmail: "second@prefix4mock.com",
          sharePercentage: 8,
        },
      }),
      p2Res
    );
    const partner2Id = p2Result().body.data.id;

    // Try assigning the already assigned validCouponId1
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      params: { id: partner2Id },
      body: { couponId: validCouponId1 },
    });

    await AdminPartnerController.assignCoupon(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 409); // Conflict
    assert.strictEqual(body.success, false);
  });

  await test("Admin can unassign a coupon from a Partner", async () => {
    const { res, getResult } = createMockRes();
    const req = createMockReq({
      params: { id: couponPartnerId, couponId: validCouponId1 },
      body: { reason: "Campaign concluded" },
    });

    await AdminPartnerController.unassignCoupon(req, res);
    const { statusCode, body } = getResult();
    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.success, true);
  });

  // ---------------------------------------------------------------------------
  // SUITE 7: EXPERT + PARTNER COEXISTENCE & ZERO-TRACE RULES
  // ---------------------------------------------------------------------------
  console.log("\n--- Suite 7: Role Coexistence & Zero-Trace Verification ---");

  await test("Rule B: Non-Partner Expert receives zero partner traces and defaults to expert", () => {
    // Non-partner visiting /expert/dashboard is ALLOWED
    const accessExpert = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "expert",
      pathname: "/expert/dashboard",
      isPartner: false,
      defaultDashboard: "expert",
    });
    assert.strictEqual(accessExpert.action, "ALLOW");

    // Non-partner visiting /partner is REDIRECTED to /expert/dashboard (Zero-Trace security boundary)
    const accessPartner = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "expert",
      pathname: "/partner",
      isPartner: false,
      defaultDashboard: "expert",
    });
    assert.strictEqual(accessPartner.action, "REDIRECT");
    assert.strictEqual((accessPartner as any).destination, "/expert/dashboard");
  });

  await test("Rule D: Active Expert + Partner retains Expert as default dashboard and can access /partner", () => {
    // Expert + Partner at /expert/dashboard is ALLOWED
    const accessExpert = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "expert",
      pathname: "/expert/dashboard",
      isPartner: true,
      defaultDashboard: "expert", // Default remains expert!
    });
    assert.strictEqual(accessExpert.action, "ALLOW");

    // Expert + Partner visiting /partner is ALLOWED
    const accessPartner = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "expert",
      pathname: "/partner",
      isPartner: true,
      defaultDashboard: "expert",
    });
    assert.strictEqual(accessPartner.action, "ALLOW");
  });

  await test("Rule C: Active Partner without Expert role can access /partner and is redirected from other dashboards", () => {
    // Student Partner accessing /partner is ALLOWED
    const accessPartner = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "student",
      pathname: "/partner",
      isPartner: true,
      defaultDashboard: "partner",
    });
    assert.strictEqual(accessPartner.action, "ALLOW");

    // Student Partner attempting to access /expert is REDIRECTED to /student/dashboard
    const accessExpert = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "student",
      pathname: "/expert/dashboard",
      isPartner: true,
      defaultDashboard: "partner",
    });
    assert.strictEqual(accessExpert.action, "REDIRECT");
    assert.strictEqual((accessExpert as any).destination, "/student/dashboard");
  });

  await test("Rule E: Paused / Suspended / Terminated Partner is redirected away from /partner", () => {
    // Inactive partner attempting to access /partner is redirected
    const accessPartner = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "expert",
      pathname: "/partner",
      isPartner: false, // Paused/suspended/terminated partners have isPartner/eligible = false
      defaultDashboard: "expert",
    });
    assert.strictEqual(accessPartner.action, "REDIRECT");
    assert.strictEqual((accessPartner as any).destination, "/expert/dashboard");
  });

  console.log("\n================================================================================");
  console.log(`TOTAL RESULT: ${passed} PASSED | ${failed} FAILED`);
  console.log("================================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase4Tests().catch((err) => {
  console.error("FATAL TEST RUN ERROR:", err);
  process.exit(1);
});
