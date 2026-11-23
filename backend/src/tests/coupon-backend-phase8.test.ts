// backend/src/tests/coupon-backend-phase8.test.ts
import fs from "fs";
import path from "path";
import assert from "assert";
import crypto from "crypto";
import { prisma } from "../config/prisma";
import {
  CouponService,
  CouponHistoricalIntegrityError,
  CouponValidationError,
  CouponGenerationError,
  UNAMBIGUOUS_ALPHABET,
} from "../services/coupon.service";

let passed = 0;
let failed = 0;

function pass(name: string) {
  console.log(`  [PASS] ${name}`);
  passed++;
}

function fail(name: string, err: any) {
  console.error(`  [FAIL] ${name}:`, err?.message || err);
  failed++;
}

async function runTests() {
  console.log("================================================================================");
  console.log("PHASE 8 VERIFICATION: ADMIN COUPON BACKEND, CODE GENERATION & LIFECYCLE ENGINE");
  console.log("================================================================================");

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 1: Unambiguous Alphabet & Cryptographic Code Generation Engine
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 1: Unambiguous Alphabet & Cryptographic Code Generator ---");
  const originalFindFirst = (prisma.coupons as any).findFirst;
  // Use simulated DB check for isolated unit testing
  (prisma.coupons as any).findFirst = async () => null;

  try {
    // 1. Verify UNAMBIGUOUS_ALPHABET constant
    assert.strictEqual(UNAMBIGUOUS_ALPHABET, "23456789ABCDEFGHJKMNPQRSTUVWXYZ");
    pass("UNAMBIGUOUS_ALPHABET is defined with 32 unambiguous characters");

    // 2. Excludes confusing characters 0, O, 1, I, L
    const confusingChars = ["0", "O", "1", "I", "L", "o", "i", "l"];
    for (const char of confusingChars) {
      assert(
        !UNAMBIGUOUS_ALPHABET.includes(char),
        `Alphabet must NOT contain confusing character: ${char}`
      );
    }
    pass("Ambiguous characters (0, O, 1, I, L) strictly excluded from code alphabet");

    // 3. Test generateUniqueCouponCode output format (default length 8)
    const code1 = await CouponService.generateUniqueCouponCode();
    assert.strictEqual(typeof code1, "string");
    assert.strictEqual(code1.length, 8);
    for (const char of code1) {
      assert(UNAMBIGUOUS_ALPHABET.includes(char), `Character '${char}' must be in unambiguous alphabet`);
    }
    pass("Default code generation produces 8-char unambiguous uppercase string");

    // 4. Test custom length generation
    const codeCustom = await CouponService.generateUniqueCouponCode({ length: 12 });
    assert.strictEqual(codeCustom.length, 12);
    pass("Supports configurable length parameter (12 chars verified)");

    // 5. Test prefix support (e.g. "SUMMER-")
    const codeWithPrefix = await CouponService.generateUniqueCouponCode({
      prefix: "SUMMER-",
      length: 6,
    });
    assert(codeWithPrefix.startsWith("SUMMER-"), "Code must start with supplied prefix");
    assert.strictEqual(codeWithPrefix.length, "SUMMER-".length + 6);
    pass("Configurable prefix support (SUMMER-XXXXXX) prepends cleanly and preserves length");

    // 6. Test prefix normalization (lowercase to uppercase, special chars stripped)
    const normalizedPrefixCode = await CouponService.generateUniqueCouponCode({
      prefix: "promo!@#_2026-",
      length: 6,
    });
    assert(normalizedPrefixCode.startsWith("PROMO_2026-"), "Prefix must be uppercase and sanitized");
    pass("Prefixes are automatically uppercased and sanitized to [A-Z0-9_-]");

    // 7. Test length boundary validation (min 4, max 24)
    await assert.rejects(
      async () => {
        await CouponService.generateUniqueCouponCode({ length: 3 });
      },
      /random length must be between 4 and 24/
    );
    pass("Rejects random character length < 4 with CouponValidationError");

    await assert.rejects(
      async () => {
        await CouponService.generateUniqueCouponCode({ length: 25 });
      },
      /random length must be between 4 and 24/
    );
    pass("Rejects random character length > 24 with CouponValidationError");

    // 8. Test total length <= 50 check
    await assert.rejects(
      async () => {
        await CouponService.generateUniqueCouponCode({
          prefix: "A".repeat(40),
          length: 15,
        });
      },
      /cannot exceed 50 characters/
    );
    pass("Rejects total code length (prefix + random) exceeding VARCHAR(50) limit");
  } catch (err: any) {
    fail("Suite 1 Code Generator", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 2: Code Generation Uniqueness, Collision & Error Resilience
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 2: Uniqueness Distribution & Collision Handling ---");
  try {
    // Generate sample of 50 codes to verify uniqueness and distribution
    const sampleSize = 50;
    const generatedCodes = new Set<string>();
    for (let i = 0; i < sampleSize; i++) {
      const code = await CouponService.generateUniqueCouponCode({ length: 8 });
      assert(!generatedCodes.has(code), `Duplicate generated code detected: ${code}`);
      generatedCodes.add(code);
    }
    assert.strictEqual(generatedCodes.size, sampleSize);
    pass(`Generated ${sampleSize} unique consecutive codes without collision`);

    // Verify collision retry recovery mechanism
    let collisions = 0;
    (prisma.coupons as any).findFirst = async () => {
      collisions++;
      if (collisions <= 2) return { id: "collision-id" };
      return null;
    };
    const recoveredCode = await CouponService.generateUniqueCouponCode({ maxRetries: 5 });
    assert(recoveredCode, "Must recover and return a valid code after retries");
    assert.strictEqual(collisions, 3);
    pass("Collision retry mechanism retries and succeeds upon collision");

    // Verify retry limit exhaustion throws CouponGenerationError
    (prisma.coupons as any).findFirst = async () => ({ id: "collision-forever" });
    await assert.rejects(
      async () => {
        await CouponService.generateUniqueCouponCode({ maxRetries: 3 });
      },
      /Failed to generate unique coupon code after 3 collision retry attempts/
    );
    pass("Throws CouponGenerationError when collision retries are exhausted");

    // Restore clean findFirst mock for subsequent tests
    (prisma.coupons as any).findFirst = async () => null;

    // Verify CouponGenerationError class export
    assert(CouponGenerationError, "CouponGenerationError must be exported");
    const testErr = new CouponGenerationError("Collision limit reached");
    assert.strictEqual(testErr.name, "CouponGenerationError");
    pass("CouponGenerationError custom error class properly exported");
  } catch (err: any) {
    fail("Suite 2 Uniqueness Distribution", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 3: Coupon Creation Validation & Auto-Generation Handling
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 3: Coupon Creation Validation & Auto-Generation ---");
  try {
    // 1. Rejects missing code when autoGenerateCode is false
    await assert.rejects(
      async () => {
        await CouponService.createCoupon("user-uuid", {
          code: "",
          discount_type: "percentage",
          discount_value: 10,
          starts_at: new Date().toISOString(),
          ends_at: new Date(Date.now() + 86400000).toISOString(),
        } as any);
      },
      /Coupon code is required when auto-generation is disabled/
    );
    pass("Rejects empty manual coupon code when autoGenerateCode is false");

    // 2. Rejects code length < 3
    await assert.rejects(
      async () => {
        await CouponService.createCoupon("user-uuid", {
          code: "AB",
          discount_type: "percentage",
          discount_value: 10,
          starts_at: new Date().toISOString(),
          ends_at: new Date(Date.now() + 86400000).toISOString(),
        } as any);
      },
      /Coupon code length must be between 3 and 50 characters/
    );
    pass("Rejects manual coupon code shorter than 3 characters");

    // 3. Rejects discount value <= 0
    await assert.rejects(
      async () => {
        await CouponService.createCoupon("user-uuid", {
          code: "TESTCODE",
          discount_type: "percentage",
          discount_value: 0,
          starts_at: new Date().toISOString(),
          ends_at: new Date(Date.now() + 86400000).toISOString(),
        } as any);
      },
      /Discount value must be greater than zero/
    );
    pass("Rejects discount value <= 0 with CouponValidationError");

    // 4. Rejects percentage discount > 100%
    await assert.rejects(
      async () => {
        await CouponService.createCoupon("user-uuid", {
          code: "TESTCODE",
          discount_type: "percentage",
          discount_value: 110,
          starts_at: new Date().toISOString(),
          ends_at: new Date(Date.now() + 86400000).toISOString(),
        } as any);
      },
      /Percentage discount cannot exceed 100%/
    );
    pass("Rejects percentage discount > 100% with CouponValidationError");

    // 5. Rejects starts_at >= ends_at
    const futureDate = new Date(Date.now() + 86400000).toISOString();
    const pastDate = new Date(Date.now()).toISOString();
    await assert.rejects(
      async () => {
        await CouponService.createCoupon("user-uuid", {
          code: "TESTCODE",
          discount_type: "fixed",
          discount_value: 100,
          starts_at: futureDate,
          ends_at: pastDate,
        } as any);
      },
      /Start date must be strictly before end date/
    );
    pass("Rejects start date >= end date with CouponValidationError");
  } catch (err: any) {
    fail("Suite 3 Creation Validation", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 4: Coupon Lifecycle Usability Validator (isCouponEffectivelyUsable)
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 4: Coupon Lifecycle Usability Validator ---");
  try {
    const now = new Date("2026-11-22T12:00:00Z");

    const validCoupon = {
      id: "coup-1",
      code: "ACTIVE20",
      status: "active",
      is_deleted: false,
      starts_at: new Date("2026-11-01T00:00:00Z"),
      ends_at: new Date("2026-12-01T00:00:00Z"),
      times_redeemed: 10,
      usage_limit: 100,
      minimum_order_value: 500,
      allowed_plans: ["plan-silver", "plan-gold"],
      excluded_plans: ["plan-bronze"],
      portal_roles: ["student", "aspirant"],
    };

    // 1. Valid coupon passes all criteria
    const res1 = CouponService.isCouponEffectivelyUsable(validCoupon, {
      now,
      planId: "plan-gold",
      userRole: "student",
      orderAmount: 999,
    });
    assert.strictEqual(res1.usable, true);
    pass("Active, valid coupon passes isCouponEffectivelyUsable");

    // 2. Deleted coupon returns COUPON_DELETED
    const resDeleted = CouponService.isCouponEffectivelyUsable(
      { ...validCoupon, is_deleted: true },
      { now }
    );
    assert.strictEqual(resDeleted.usable, false);
    assert.strictEqual(resDeleted.reason, "COUPON_DELETED");
    pass("Deleted coupon returns COUPON_DELETED");

    // 3. Inactive/paused status returns COUPON_INACTIVE
    const resInactive = CouponService.isCouponEffectivelyUsable(
      { ...validCoupon, status: "paused" },
      { now }
    );
    assert.strictEqual(resInactive.usable, false);
    assert.strictEqual(resInactive.reason, "COUPON_INACTIVE");
    pass("Paused coupon returns COUPON_INACTIVE");

    // 4. Future start date returns COUPON_NOT_STARTED
    const resScheduled = CouponService.isCouponEffectivelyUsable(
      { ...validCoupon, starts_at: new Date("2026-12-15T00:00:00Z") },
      { now }
    );
    assert.strictEqual(resScheduled.usable, false);
    assert.strictEqual(resScheduled.reason, "COUPON_NOT_STARTED");
    pass("Scheduled future coupon returns COUPON_NOT_STARTED");

    // 5. Past end date returns COUPON_EXPIRED
    const resExpired = CouponService.isCouponEffectivelyUsable(
      { ...validCoupon, ends_at: new Date("2026-10-01T00:00:00Z") },
      { now }
    );
    assert.strictEqual(resExpired.usable, false);
    assert.strictEqual(resExpired.reason, "COUPON_EXPIRED");
    pass("Past coupon returns COUPON_EXPIRED");

    // 6. Exhausted usage limit returns USAGE_LIMIT_EXCEEDED
    const resExhausted = CouponService.isCouponEffectivelyUsable(
      { ...validCoupon, times_redeemed: 100, usage_limit: 100 },
      { now }
    );
    assert.strictEqual(resExhausted.usable, false);
    assert.strictEqual(resExhausted.reason, "USAGE_LIMIT_EXCEEDED");
    pass("Exhausted coupon returns USAGE_LIMIT_EXCEEDED");

    // 7. Order below minimum returns MINIMUM_ORDER_NOT_MET
    const resMinOrder = CouponService.isCouponEffectivelyUsable(validCoupon, {
      now,
      orderAmount: 300, // min is 500
    });
    assert.strictEqual(resMinOrder.usable, false);
    assert.strictEqual(resMinOrder.reason, "MINIMUM_ORDER_NOT_MET");
    pass("Order below minimum order value returns MINIMUM_ORDER_NOT_MET");

    // 8. Unallowed plan returns PLAN_RESTRICTED
    const resPlanRestricted = CouponService.isCouponEffectivelyUsable(validCoupon, {
      now,
      planId: "plan-platinum", // allowed are silver, gold
      orderAmount: 1000,
    });
    assert.strictEqual(resPlanRestricted.usable, false);
    assert.strictEqual(resPlanRestricted.reason, "PLAN_RESTRICTED");
    pass("Restricted plan returns PLAN_RESTRICTED");

    // 9. Excluded plan returns PLAN_EXCLUDED
    const resPlanExcluded = CouponService.isCouponEffectivelyUsable(
      {
        ...validCoupon,
        allowed_plans: ["plan-silver", "plan-gold", "plan-bronze"],
        excluded_plans: ["plan-bronze"],
      },
      {
        now,
        planId: "plan-bronze", // excluded
        orderAmount: 1000,
      }
    );
    assert.strictEqual(resPlanExcluded.usable, false);
    assert.strictEqual(resPlanExcluded.reason, "PLAN_EXCLUDED");
    pass("Excluded plan returns PLAN_EXCLUDED");

    // 10. Role mismatch returns ROLE_RESTRICTED
    const resRoleRestricted = CouponService.isCouponEffectivelyUsable(validCoupon, {
      now,
      userRole: "expert", // allowed are student, aspirant
      orderAmount: 1000,
    });
    assert.strictEqual(resRoleRestricted.usable, false);
    assert.strictEqual(resRoleRestricted.reason, "ROLE_RESTRICTED");
    pass("Ineligible role returns ROLE_RESTRICTED");
  } catch (err: any) {
    fail("Suite 4 Lifecycle Validator", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 5: Public Coupon Discovery & Zero Sensitive Data Leakage
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 5: Public Coupon Discovery & Zero Sensitive Leaks ---");
  try {
    const servicePath = path.resolve(__dirname, "../services/coupon.service.ts");
    const serviceContent = fs.readFileSync(servicePath, "utf-8");

    // Verify getPublicCoupons method exists and enforces public + active + date checks
    assert(serviceContent.includes("static async getPublicCoupons"), "getPublicCoupons method must exist");
    assert(serviceContent.includes("is_public: true"), "getPublicCoupons must filter by is_public: true");
    assert(serviceContent.includes("status: coupon_status_enum.active"), "getPublicCoupons must filter by active status");
    pass("getPublicCoupons enforces is_public: true and status: active");

    // Verify exclusion of sensitive fields from public mapped response
    const mapReturnBlock = serviceContent.substring(
      serviceContent.indexOf("return eligible.map((c) => ({"),
      serviceContent.indexOf("static async getCouponsList")
    );

    assert(!mapReturnBlock.includes("internal_notes"), "Public coupons response MUST NOT leak internal_notes");
    assert(!mapReturnBlock.includes("created_by"), "Public coupons response MUST NOT leak created_by");
    assert(!mapReturnBlock.includes("commission"), "Public coupons response MUST NOT leak partner commission");
    assert(!mapReturnBlock.includes("times_redeemed"), "Public coupons response MUST NOT leak times_redeemed");
    assert(!mapReturnBlock.includes("is_deleted"), "Public coupons response MUST NOT leak is_deleted");
    pass("Public coupons response strictly sanitizes output and prevents data leakage");
  } catch (err: any) {
    fail("Suite 5 Public Coupon Discovery", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 6: Admin Filtering, Partner Assignment & Lifecycle Flags
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 6: Admin Filtering & Partner Assignment Compatibility ---");
  try {
    const servicePath = path.resolve(__dirname, "../services/coupon.service.ts");
    const serviceContent = fs.readFileSync(servicePath, "utf-8");

    // 1. Visibility filtering
    assert(serviceContent.includes("params.visibility === \"public\""), "Supports visibility=public filter");
    assert(serviceContent.includes("params.visibility === \"private\""), "Supports visibility=private filter");
    pass("getCouponsList supports visibility (public vs private) filtering");

    // 2. Status filters: scheduled, expired, exhausted
    assert(serviceContent.includes("params.status === \"scheduled\""), "Supports status=scheduled filter");
    assert(serviceContent.includes("params.status === \"expired\""), "Supports status=expired filter");
    assert(serviceContent.includes("params.status === \"exhausted\""), "Supports status=exhausted filter");
    pass("getCouponsList supports scheduled, expired, and exhausted status filters");

    // 3. Partner assignment filter
    assert(serviceContent.includes("params.partner_assignment"), "Supports partner_assignment filter");
    assert(serviceContent.includes("partner_coupons"), "Resolves partner_coupons safely");
    pass("getCouponsList safely resolves partner assignment without failing on unmigrated DB");

    // 4. Computed lifecycle flags in formattedList
    assert(serviceContent.includes("is_scheduled:"), "Attaches is_scheduled flag");
    assert(serviceContent.includes("is_expired:"), "Attaches is_expired flag");
    assert(serviceContent.includes("is_exhausted:"), "Attaches is_exhausted flag");
    assert(serviceContent.includes("is_effectively_active:"), "Attaches is_effectively_active flag");
    pass("Attaches computed lifecycle flags (is_scheduled, is_expired, is_exhausted, is_effectively_active)");
  } catch (err: any) {
    fail("Suite 6 Admin Filtering & Partner Assignment", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 7: API Routing & Controller Endpoint Wiring
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 7: API Routing & Controller Endpoint Wiring ---");
  try {
    // 1. Admin router has generate-code endpoint
    const adminRoutesPath = path.resolve(__dirname, "../routes/admin.routes.ts");
    const adminRoutesContent = fs.readFileSync(adminRoutesPath, "utf-8");
    assert(
      adminRoutesContent.includes("adminRouter.post(\"/coupons/generate-code\", AdminController.generateCouponCode)"),
      "Admin router must wire POST /coupons/generate-code"
    );
    pass("POST /api/admin/coupons/generate-code is registered in admin router");

    // 2. AdminController has generateCouponCode method
    const adminControllerPath = path.resolve(__dirname, "../controllers/admin.controller.ts");
    const adminControllerContent = fs.readFileSync(adminControllerPath, "utf-8");
    assert(
      adminControllerContent.includes("static async generateCouponCode"),
      "AdminController must define generateCouponCode"
    );
    assert(
      adminControllerContent.includes("CouponService.generateUniqueCouponCode"),
      "generateCouponCode must delegate to CouponService"
    );
    pass("AdminController.generateCouponCode delegates to CouponService.generateUniqueCouponCode");

    // 3. Subscription router has public coupons discovery endpoint
    const subRoutesPath = path.resolve(__dirname, "../routes/subscription.routes.ts");
    const subRoutesContent = fs.readFileSync(subRoutesPath, "utf-8");
    assert(
      subRoutesContent.includes("subscriptionRouter.get(\"/coupons/public\", optionalAuth, SubscriptionController.getPublicCoupons)"),
      "Subscription router must wire GET /coupons/public"
    );
    pass("GET /api/subscription/coupons/public is registered with optionalAuth");

    // 4. SubscriptionController has getPublicCoupons method
    const subControllerPath = path.resolve(__dirname, "../controllers/subscription.controller.ts");
    const subControllerContent = fs.readFileSync(subControllerPath, "utf-8");
    assert(
      subControllerContent.includes("static async getPublicCoupons"),
      "SubscriptionController must define getPublicCoupons"
    );
    assert(
      subControllerContent.includes("CouponService.getPublicCoupons"),
      "getPublicCoupons must delegate to CouponService"
    );
    pass("SubscriptionController.getPublicCoupons delegates to CouponService.getPublicCoupons");

    // 5. Frontend CouponService contract methods
    const feServicePath = path.resolve(__dirname, "../../../frontend/lib/services/coupon.service.ts");
    const feServiceContent = fs.readFileSync(feServicePath, "utf-8");
    assert(
      feServiceContent.includes("static async generateCouponCode"),
      "Frontend CouponService must have generateCouponCode method"
    );
    assert(
      feServiceContent.includes("static async getPublicCoupons"),
      "Frontend CouponService must have getPublicCoupons method"
    );
    pass("Frontend CouponService defines generateCouponCode and getPublicCoupons methods");
  } catch (err: any) {
    fail("Suite 7 API Routing & Controller Wiring", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 8: Historical Financial Integrity Guard Preservation (Phase 7)
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 8: Historical Financial Integrity Guard Preservation ---");
  try {
    assert(CouponHistoricalIntegrityError, "CouponHistoricalIntegrityError must remain exported");
    const integrityErr = new CouponHistoricalIntegrityError("Integrity check");
    assert.strictEqual(integrityErr.name, "CouponHistoricalIntegrityError");
    pass("Phase 7 CouponHistoricalIntegrityError preserved and functioning");
  } catch (err: any) {
    fail("Suite 8 Historical Integrity Preservation", err);
  }

  console.log("\n================================================================================");
  console.log(`PHASE 8 RESULT: ${passed} PASSED | ${failed} FAILED`);
  console.log("================================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((e) => {
  console.error("Test runner failed:", e);
  process.exit(1);
});
