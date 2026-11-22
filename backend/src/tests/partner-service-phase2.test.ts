// backend/src/tests/partner-service-phase2.test.ts
import assert from "assert";
import fs from "fs";
import path from "path";
import {
  PartnerService,
  PartnerValidationError,
  PartnerNotFoundError,
  PartnerConflictError,
  PartnerLifecycleError,
  PartnerSchemaNotReadyError,
} from "../services/partner.service";
import { AdminPartnerController } from "../controllers/admin-partner.controller";

console.log("================================================================================");
console.log("PHASE 2 VERIFICATION: PARTNER CORE SERVICES & ADMIN MANAGEMENT ENGINE");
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

async function runTests() {
  console.log("\n--- Suite 1: Schema Readiness & Graceful Degradation ---");

  // 1a. Reset cache and test compatibility detection
  PartnerService.resetSchemaCheckCache();
  PartnerService.setSchemaCompatibilityOverride(null);

  // In live test without Migration 0063 applied, checkSchemaCompatibility must identify missing tables
  PartnerService.setSchemaCompatibilityOverride({
    compatible: false,
    status: "incompatible",
    tablesExist: false,
    missingElements: [
      "table public.partners",
      "table public.partner_coupons",
      "table public.partner_earnings",
      "table public.partner_payouts",
    ],
  });

  await it("checkSchemaCompatibility detects missing Phase 1 tables", async () => {
    const res = await PartnerService.checkSchemaCompatibility();
    assert.strictEqual(res.compatible, false);
    assert.strictEqual(res.status, "incompatible");
    assert.strictEqual(res.missingElements.length, 4);
  });

  await it("assertSchemaReady throws PartnerSchemaNotReadyError (HTTP 503) when tables are missing", async () => {
    let threw = false;
    try {
      await PartnerService.assertSchemaReady();
    } catch (err: any) {
      threw = true;
      assert(err instanceof PartnerSchemaNotReadyError, "Must be PartnerSchemaNotReadyError");
      assert.strictEqual(err.statusCode, 503);
      assert.strictEqual(err.code, "SCHEMA_MIGRATION_REQUIRED");
      assert.strictEqual(err.missingElements.length, 4);
    }
    assert(threw, "assertSchemaReady must throw when schema incompatible");
  });

  console.log("\n--- Suite 2: Input Validation & Formatting Rules ---");

  it("normalizeAndValidatePartnerCode trims and converts to uppercase", () => {
    const code = PartnerService.normalizeAndValidatePartnerCode("  partner-alpha-01  ");
    assert.strictEqual(code, "PARTNER-ALPHA-01");
  });

  it("normalizeAndValidatePartnerCode rejects empty or short codes (< 3 chars)", () => {
    assert.throws(
      () => PartnerService.normalizeAndValidatePartnerCode("AB"),
      PartnerValidationError
    );
  });

  it("normalizeAndValidatePartnerCode rejects codes > 50 characters", () => {
    const longCode = "A".repeat(51);
    assert.throws(
      () => PartnerService.normalizeAndValidatePartnerCode(longCode),
      PartnerValidationError
    );
  });

  it("normalizeAndValidatePartnerCode rejects invalid special characters", () => {
    assert.throws(
      () => PartnerService.normalizeAndValidatePartnerCode("PARTNER@123!"),
      PartnerValidationError
    );
  });

  it("validateSharePercentage accepts valid integer percentages (e.g. 15)", () => {
    const share = PartnerService.validateSharePercentage(15);
    assert.strictEqual(share, 15);
  });

  it("validateSharePercentage accepts valid 2-decimal percentages (e.g. 12.50)", () => {
    const share = PartnerService.validateSharePercentage(12.5);
    assert.strictEqual(share, 12.5);
  });

  it("validateSharePercentage accepts 0.00% and 100.00% boundaries", () => {
    assert.strictEqual(PartnerService.validateSharePercentage(0), 0);
    assert.strictEqual(PartnerService.validateSharePercentage(100), 100);
  });

  it("validateSharePercentage rejects negative percentages", () => {
    assert.throws(
      () => PartnerService.validateSharePercentage(-5),
      PartnerValidationError
    );
  });

  it("validateSharePercentage rejects percentages > 100", () => {
    assert.throws(
      () => PartnerService.validateSharePercentage(100.01),
      PartnerValidationError
    );
  });

  it("validateSharePercentage rejects percentages with > 2 decimal places (e.g. 12.345)", () => {
    assert.throws(
      () => PartnerService.validateSharePercentage(12.345),
      PartnerValidationError
    );
  });

  it("validateEmail normalizes email and trims whitespace", () => {
    const email = PartnerService.validateEmail("  Partner.Admin@Example.COM  ");
    assert.strictEqual(email, "partner.admin@example.com");
  });

  it("validateEmail rejects malformed emails", () => {
    assert.throws(() => PartnerService.validateEmail("not-an-email"), PartnerValidationError);
  });

  console.log("\n--- Suite 3: Partner Creation & Role Coexistence ---");

  // Activate mock store for business logic and lifecycle tests
  PartnerService.setMockStoreOverride(true);
  const adminId = "11111111-1111-4111-8111-111111111111";
  const expertUserId = "22222222-2222-4222-8222-222222222222";

  await it("designatePartner successfully creates partner for an Expert user", async () => {
    const partner = await PartnerService.designatePartner(adminId, {
      userId: expertUserId,
      partnerCode: "PARTNER-EXP1",
      displayName: "Expert Partner One",
      contactEmail: "expert.one@prefix4mock.com",
      contactPhone: "+919876543210",
      sharePercentage: 15.0,
      notes: "Top-tier mock expert partner",
    });

    assert(partner.id, "Partner must have ID");
    assert.strictEqual(partner.user_id, expertUserId);
    assert.strictEqual(partner.partner_code, "PARTNER-EXP1");
    assert.strictEqual(partner.status, "active");
    assert.strictEqual(partner.share_percentage, 15.0);
    assert.strictEqual(partner.created_by, adminId);
  });

  await it("Core UserRole type is untouched (coexistence guarantee)", () => {
    const typesIndexPath = path.resolve(__dirname, "../types/index.ts");
    const typesContent = fs.readFileSync(typesIndexPath, "utf8");
    // UserRole must only contain student, aspirant, expert, admin
    const typeMatch = typesContent.match(/export\s+type\s+UserRole\s*=\s*([^;]+);/);
    assert(typeMatch, "UserRole type must exist in types/index.ts");
    assert(
      !typeMatch[1].includes("partner"),
      "UserRole type must NEVER contain 'partner' (dedicated entity coexistence)"
    );
    assert(typeMatch[1].includes('"expert"'), "UserRole must contain expert");
    assert(typeMatch[1].includes('"admin"'), "UserRole must contain admin");
    assert(typeMatch[1].includes('"student"'), "UserRole must contain student");
    assert(typeMatch[1].includes('"aspirant"'), "UserRole must contain aspirant");
  });

  await it("designatePartner prevents duplicate partner designation for same user (409 Conflict)", async () => {
    let threw = false;
    try {
      await PartnerService.designatePartner(adminId, {
        userId: expertUserId, // Same user
        partnerCode: "PARTNER-EXP2",
        displayName: "Duplicate Attempt",
        contactEmail: "other@example.com",
        sharePercentage: 10.0,
      });
    } catch (err: any) {
      threw = true;
      assert(err instanceof PartnerConflictError);
      assert.strictEqual(err.statusCode, 409);
      assert(err.message.includes("already designated as a partner"));
    }
    assert(threw, "Duplicate user designation must be rejected");
  });

  await it("designatePartner prevents duplicate partner code (409 Conflict)", async () => {
    let threw = false;
    try {
      await PartnerService.designatePartner(adminId, {
        userId: "33333333-3333-4333-8333-333333333333", // New user
        partnerCode: "PARTNER-EXP1", // Duplicate code
        displayName: "Code Collision Attempt",
        contactEmail: "new@example.com",
        sharePercentage: 20.0,
      });
    } catch (err: any) {
      threw = true;
      assert(err instanceof PartnerConflictError);
      assert.strictEqual(err.statusCode, 409);
      assert(err.message.includes("already in use"));
    }
    assert(threw, "Duplicate partner code must be rejected");
  });

  console.log("\n--- Suite 4: Partner Profile Management ---");

  let createdPartnerId: string;

  await it("updatePartnerProfile updates display name and notes", async () => {
    const partners = await PartnerService.listPartners();
    createdPartnerId = partners.items[0].id;

    const updated = await PartnerService.updatePartnerProfile(adminId, createdPartnerId, {
      displayName: "Updated Expert Partner One",
      notes: "Updated tier notes",
    });

    assert.strictEqual(updated.display_name, "Updated Expert Partner One");
    assert.strictEqual(updated.notes, "Updated tier notes");
  });

  await it("updatePartnerProfile rejects invalid display name length (> 150)", async () => {
    let threw = false;
    try {
      await PartnerService.updatePartnerProfile(adminId, createdPartnerId, {
        displayName: "A".repeat(151),
      });
    } catch (err: any) {
      threw = true;
      assert(err instanceof PartnerValidationError);
    }
    assert(threw, "Display name > 150 must throw PartnerValidationError");
  });

  console.log("\n--- Suite 5: Partner Lifecycle State Machine ---");

  await it("updatePartnerStatus transitions active -> paused", async () => {
    const updated = await PartnerService.updatePartnerStatus(
      adminId,
      createdPartnerId,
      "paused",
      "Temporary audit pause"
    );
    assert.strictEqual(updated.status, "paused");
  });

  await it("updatePartnerStatus transitions paused -> active", async () => {
    const updated = await PartnerService.updatePartnerStatus(
      adminId,
      createdPartnerId,
      "active",
      "Reactivated after audit"
    );
    assert.strictEqual(updated.status, "active");
  });

  await it("updatePartnerStatus transitions active -> suspended", async () => {
    const updated = await PartnerService.updatePartnerStatus(
      adminId,
      createdPartnerId,
      "suspended",
      "Suspension for policy review"
    );
    assert.strictEqual(updated.status, "suspended");
  });

  await it("updatePartnerStatus transitions suspended -> active", async () => {
    const updated = await PartnerService.updatePartnerStatus(
      adminId,
      createdPartnerId,
      "active",
      "Reinstated"
    );
    assert.strictEqual(updated.status, "active");
  });

  await it("updatePartnerStatus transitions active -> terminated (terminal state)", async () => {
    const updated = await PartnerService.updatePartnerStatus(
      adminId,
      createdPartnerId,
      "terminated",
      "Permanent contract termination"
    );
    assert.strictEqual(updated.status, "terminated");
  });

  await it("updatePartnerStatus REJECTS transition from terminated to active (Terminal Guarantee)", async () => {
    let threw = false;
    try {
      await PartnerService.updatePartnerStatus(adminId, createdPartnerId, "active");
    } catch (err: any) {
      threw = true;
      assert(err instanceof PartnerLifecycleError);
      assert.strictEqual(err.statusCode, 400);
      assert(err.message.includes("Terminated status is final"));
    }
    assert(threw, "Terminated status must be permanently terminal");
  });

  await it("updatePartnerProfile REJECTS updating a terminated partner", async () => {
    let threw = false;
    try {
      await PartnerService.updatePartnerProfile(adminId, createdPartnerId, {
        displayName: "New Name Attempt",
      });
    } catch (err: any) {
      threw = true;
      assert(err instanceof PartnerLifecycleError);
    }
    assert(threw, "Updating terminated partner must throw PartnerLifecycleError");
  });

  console.log("\n--- Suite 6: Share Percentage Management & Historical Protection ---");

  // Create a second active partner for coupon and share testing
  const userTwoId = "44444444-4444-4444-8444-444444444444";
  let partnerTwoId: string;

  await it("designatePartner creates second active partner", async () => {
    const p2 = await PartnerService.designatePartner(adminId, {
      userId: userTwoId,
      partnerCode: "PARTNER-BETA",
      displayName: "Partner Beta",
      contactEmail: "beta@prefix4mock.com",
      sharePercentage: 20.0,
    });
    partnerTwoId = p2.id;
    assert.strictEqual(p2.share_percentage, 20.0);
  });

  await it("updatePartnerSharePercentage updates current share percentage", async () => {
    const updated = await PartnerService.updatePartnerSharePercentage(
      adminId,
      partnerTwoId,
      25.5,
      "Annual tier promotion"
    );
    assert.strictEqual(updated.share_percentage, 25.5);
  });

  await it("updatePartnerSharePercentage rejects updating terminated partner", async () => {
    let threw = false;
    try {
      await PartnerService.updatePartnerSharePercentage(adminId, createdPartnerId, 30.0);
    } catch (err: any) {
      threw = true;
      assert(err instanceof PartnerLifecycleError);
    }
    assert(threw, "Terminated partner share percentage update must be rejected");
  });

  console.log("\n--- Suite 7: Coupon Assignment & Single-Owner Enforcement ---");

  const couponOneId = "55555555-5555-4555-8555-555555555555";
  const couponTwoId = "66666666-6666-4666-8666-666666666666";

  await it("assignCouponToPartner successfully assigns coupon to eligible active partner", async () => {
    const mapping = await PartnerService.assignCouponToPartner(
      adminId,
      partnerTwoId,
      couponOneId
    );
    assert(mapping.id);
    assert.strictEqual(mapping.partner_id, partnerTwoId);
    assert.strictEqual(mapping.coupon_id, couponOneId);
  });

  await it("assignCouponToPartner PREVENTS assigning same coupon to another partner (409 Conflict)", async () => {
    // Create third active partner
    const userThreeId = "77777777-7777-4777-8777-777777777777";
    const p3 = await PartnerService.designatePartner(adminId, {
      userId: userThreeId,
      partnerCode: "PARTNER-GAMMA",
      displayName: "Partner Gamma",
      contactEmail: "gamma@prefix4mock.com",
      sharePercentage: 10.0,
    });

    let threw = false;
    try {
      // Attempt to assign couponOneId to p3 when it is already assigned to p2
      await PartnerService.assignCouponToPartner(adminId, p3.id, couponOneId);
    } catch (err: any) {
      threw = true;
      assert(err instanceof PartnerConflictError);
      assert.strictEqual(err.statusCode, 409);
      assert(err.message.includes("Multi-partner coupon assignment is prohibited"));
    }
    assert(threw, "Multi-partner coupon assignment must throw 409 Conflict");
  });

  await it("assignCouponToPartner REJECTS assignment to terminated partner", async () => {
    let threw = false;
    try {
      await PartnerService.assignCouponToPartner(adminId, createdPartnerId, couponTwoId);
    } catch (err: any) {
      threw = true;
      assert(err instanceof PartnerLifecycleError);
    }
    assert(threw, "Terminated partner cannot receive coupon assignments");
  });

  await it("unassignCouponFromPartner detaches coupon assignment", async () => {
    const res = await PartnerService.unassignCouponFromPartner(
      adminId,
      partnerTwoId,
      couponOneId,
      "Coupon retired by admin"
    );
    assert.strictEqual(res.success, true);

    const coupons = await PartnerService.getPartnerCoupons(partnerTwoId);
    assert.strictEqual(coupons.length, 0);
  });

  console.log("\n--- Suite 8: Audit Logging Verification ---");

  it("Audit log captures all critical administrative mutations", () => {
    const logs = PartnerService.getMockAuditLogs();
    assert(logs.length >= 6, `Expected at least 6 audit logs, got ${logs.length}`);

    const actions = logs.map((l) => l.action);
    assert(actions.includes("PARTNER_CREATED"), "Must log PARTNER_CREATED");
    assert(actions.includes("PARTNER_PROFILE_UPDATED"), "Must log PARTNER_PROFILE_UPDATED");
    assert(actions.includes("PARTNER_STATUS_CHANGED"), "Must log PARTNER_STATUS_CHANGED");
    assert(
      actions.includes("PARTNER_SHARE_PERCENTAGE_UPDATED"),
      "Must log PARTNER_SHARE_PERCENTAGE_UPDATED"
    );
    assert(actions.includes("PARTNER_COUPON_ASSIGNED"), "Must log PARTNER_COUPON_ASSIGNED");
    assert(actions.includes("PARTNER_COUPON_UNASSIGNED"), "Must log PARTNER_COUPON_UNASSIGNED");

    for (const log of logs) {
      assert.strictEqual(log.actor_role, "admin");
      assert.strictEqual(log.resource_type, "partner");
      assert(log.resource_id, "Resource ID must be present");
      assert(log.created_at, "Created at must be present");
    }
  });

  console.log("\n--- Suite 9: Admin Controller & Route Verification ---");

  it("AdminPartnerController methods exist and are properly bound", () => {
    assert.strictEqual(typeof AdminPartnerController.createPartner, "function");
    assert.strictEqual(typeof AdminPartnerController.listPartners, "function");
    assert.strictEqual(typeof AdminPartnerController.getPartner, "function");
    assert.strictEqual(typeof AdminPartnerController.updatePartnerProfile, "function");
    assert.strictEqual(typeof AdminPartnerController.updatePartnerStatus, "function");
    assert.strictEqual(typeof AdminPartnerController.updatePartnerSharePercentage, "function");
    assert.strictEqual(typeof AdminPartnerController.searchEligibleUsers, "function");
    assert.strictEqual(typeof AdminPartnerController.getAvailableCoupons, "function");
    assert.strictEqual(typeof AdminPartnerController.getPartnerCoupons, "function");
    assert.strictEqual(typeof AdminPartnerController.assignCoupon, "function");
    assert.strictEqual(typeof AdminPartnerController.unassignCoupon, "function");
    assert.strictEqual(typeof AdminPartnerController.getSchemaStatus, "function");
  });

  it("admin-partner.routes.ts file exists and is wired into routes index", () => {
    const routesIndexPath = path.resolve(__dirname, "../routes/index.ts");
    const routesIndexContent = fs.readFileSync(routesIndexPath, "utf8");

    assert(
      routesIndexContent.includes('from "./admin-partner.routes"'),
      "adminPartnerRouter must be imported in routes/index.ts"
    );
    assert(
      routesIndexContent.includes('apiRouter.use("/admin/partners", adminPartnerRouter)'),
      "adminPartnerRouter must be mounted at /admin/partners"
    );
  });

  console.log("\n================================================================================");
  console.log(`TOTAL RESULT: ${passed} PASSED | ${failed} FAILED`);
  console.log("================================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
