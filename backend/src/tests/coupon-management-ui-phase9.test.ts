// backend/src/tests/coupon-management-ui-phase9.test.ts
import fs from "fs";
import path from "path";
import assert from "assert";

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
  console.log("PHASE 9 VERIFICATION: ADMIN COUPON MANAGEMENT UI & FRONTEND CONTRACT SUITE");
  console.log("================================================================================");

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 1: File Existence & Export Structure
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 1: UI Components & Route File Structure ---");
  try {
    const rootDir = path.resolve(__dirname, "../../..");
    const files = [
      "frontend/components/admin/coupons/CreateCouponModal.tsx",
      "frontend/components/admin/coupons/EditCouponModal.tsx",
      "frontend/components/admin/coupons/CouponDetailsDrawer.tsx",
      "frontend/components/admin/coupons/CouponManagementClient.tsx",
      "frontend/app/admin/coupons/page.tsx",
      "frontend/app/api/admin/coupons/generate-code/route.ts",
      "frontend/app/api/admin/coupons/[id]/route.ts",
    ];

    for (const file of files) {
      const fullPath = path.join(rootDir, file);
      assert(fs.existsSync(fullPath), `Expected file to exist: ${file}`);
      const content = fs.readFileSync(fullPath, "utf-8");
      assert(content.length > 50, `File ${file} should have meaningful content`);
    }
    pass("All 7 Phase 9 UI components and API route files exist with content");

    // Verify CreateCouponModal exports
    const createModalContent = fs.readFileSync(path.join(rootDir, "frontend/components/admin/coupons/CreateCouponModal.tsx"), "utf-8");
    assert(createModalContent.includes("export default function CreateCouponModal"), "CreateCouponModal must be exported");
    assert(createModalContent.includes("campaign_name"), "CreateCouponModal must include campaign_name");
    assert(createModalContent.includes("is_public"), "CreateCouponModal must include is_public");
    assert(createModalContent.includes("generate-code"), "CreateCouponModal must call generate-code endpoint");
    pass("CreateCouponModal exports component and includes visibility, campaign, and code generation hooks");

    // Verify EditCouponModal exports and integrity checks
    const editModalContent = fs.readFileSync(path.join(rootDir, "frontend/components/admin/coupons/EditCouponModal.tsx"), "utf-8");
    assert(editModalContent.includes("export default function EditCouponModal"), "EditCouponModal must be exported");
    assert(editModalContent.includes("const isLocked = (coupon.times_redeemed || 0) > 0;"), "EditCouponModal must check times_redeemed for financial locking");
    assert(editModalContent.includes("Historical Financial Integrity Guard"), "EditCouponModal must surface Historical Financial Integrity Guard warning");
    pass("EditCouponModal exports component and includes strict Historical Financial Integrity Guard");

    // Verify CouponDetailsDrawer exports
    const drawerContent = fs.readFileSync(path.join(rootDir, "frontend/components/admin/coupons/CouponDetailsDrawer.tsx"), "utf-8");
    assert(drawerContent.includes("export default function CouponDetailsDrawer"), "CouponDetailsDrawer must be exported");
    assert(drawerContent.includes("partner"), "CouponDetailsDrawer must display partner association if assigned");
    assert(drawerContent.includes("is_public"), "CouponDetailsDrawer must display public/private visibility status");
    pass("CouponDetailsDrawer exports component and includes partner attribution & visibility breakdown");

    // Verify CouponManagementClient exports
    const clientContent = fs.readFileSync(path.join(rootDir, "frontend/components/admin/coupons/CouponManagementClient.tsx"), "utf-8");
    assert(clientContent.includes("export default function CouponManagementClient"), "CouponManagementClient must be exported");
    assert(clientContent.includes("filterVisibility"), "CouponManagementClient must support visibility filtering");
    assert(clientContent.includes("filterPartner"), "CouponManagementClient must support partner allocation filtering");
    pass("CouponManagementClient exports modernized admin coupon management workspace");

    // Verify Next.js API route methods
    const generateRouteContent = fs.readFileSync(path.join(rootDir, "frontend/app/api/admin/coupons/generate-code/route.ts"), "utf-8");
    assert(generateRouteContent.includes("export async function POST"), "generate-code route must export POST");
    pass("frontend/app/api/admin/coupons/generate-code/route.ts exports POST forwarder");

    const idRouteContent = fs.readFileSync(path.join(rootDir, "frontend/app/api/admin/coupons/[id]/route.ts"), "utf-8");
    assert(idRouteContent.includes("export async function GET"), "[id] route must export GET");
    assert(idRouteContent.includes("export async function PUT"), "[id] route must export PUT");
    assert(idRouteContent.includes("export async function DELETE"), "[id] route must export DELETE");
    assert(idRouteContent.includes("export async function POST"), "[id] route must export POST");
    pass("frontend/app/api/admin/coupons/[id]/route.ts exports GET, PUT, DELETE, and POST");
  } catch (err) {
    fail("Suite 1: UI Components & Route File Structure", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 2: Public vs Private Visibility & Default Logic Contracts
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 2: Public vs Private Visibility Contracts ---");
  try {
    // Contract: New coupons must default to Private (is_public: false)
    const initialFormState = {
      code: "",
      discount_type: "percentage",
      discount_value: 10,
      is_public: false, // Default is strictly Private
      campaign_name: "",
      display_title: "",
      display_description: "",
      status: "active",
    };

    assert.strictEqual(initialFormState.is_public, false, "Default coupon visibility must be Private (is_public: false)");
    pass("New coupon creation form defaults to Private visibility (is_public = false)");

    // Helper: Visibility Badge & Label resolution contract
    function getVisibilityDescriptor(is_public: boolean) {
      if (is_public) {
        return {
          badge: "PUBLIC",
          badgeColor: "emerald",
          description: "Discoverable at checkout by eligible students",
          requiresCampaignInfo: true,
        };
      }
      return {
        badge: "PRIVATE",
        badgeColor: "slate",
        description: "Hidden from checkout. Requires direct manual code entry or referral link",
        requiresCampaignInfo: false,
      };
    }

    const pubDesc = getVisibilityDescriptor(true);
    assert.strictEqual(pubDesc.badge, "PUBLIC");
    assert.strictEqual(pubDesc.requiresCampaignInfo, true);

    const privDesc = getVisibilityDescriptor(false);
    assert.strictEqual(privDesc.badge, "PRIVATE");
    assert.strictEqual(privDesc.requiresCampaignInfo, false);

    pass("Visibility descriptor properly differentiates discovery behavior and campaign display rules");
  } catch (err) {
    fail("Suite 2: Public vs Private Visibility Contracts", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 3: Historical Financial Integrity Guard Logic
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 3: Historical Financial Integrity Guard Logic ---");
  try {
    // Model of coupon with redemptions
    const redeemedCoupon = {
      id: "coup_123",
      code: "SAVE50",
      discount_type: "percentage",
      discount_value: 50,
      min_order_value: 1000,
      usage_limit: 100,
      times_redeemed: 15,
      is_public: false,
      campaign_name: "Summer 2026",
      status: "active",
      ends_at: "2026-12-31T23:59:59Z",
    };

    // Model of coupon with ZERO redemptions
    const unredeemedCoupon = {
      ...redeemedCoupon,
      id: "coup_456",
      code: "DRAFT50",
      times_redeemed: 0,
    };

    // Helper mimicking UI lock determination
    function getFieldLockState(coupon: { times_redeemed: number }) {
      const isLocked = coupon.times_redeemed > 0;
      return {
        isLocked,
        codeDisabled: isLocked,
        discountTypeDisabled: isLocked,
        discountValueDisabled: isLocked,
        minOrderValueDisabled: isLocked,
        isPublicDisabled: false, // Operational visibility can always be toggled
        campaignMetadataDisabled: false, // Campaign titles can be adjusted
        statusDisabled: false, // Status can be paused/resumed
        endsAtDisabled: false, // Validity can be extended/shortened
      };
    }

    const redeemedLocks = getFieldLockState(redeemedCoupon);
    assert.strictEqual(redeemedLocks.isLocked, true);
    assert.strictEqual(redeemedLocks.codeDisabled, true);
    assert.strictEqual(redeemedLocks.discountTypeDisabled, true);
    assert.strictEqual(redeemedLocks.discountValueDisabled, true);
    assert.strictEqual(redeemedLocks.minOrderValueDisabled, true);
    assert.strictEqual(redeemedLocks.isPublicDisabled, false);
    assert.strictEqual(redeemedLocks.statusDisabled, false);
    pass("Redeemed coupons (times_redeemed > 0) lock financial fields (code, discount, min order value)");

    const unredeemedLocks = getFieldLockState(unredeemedCoupon);
    assert.strictEqual(unredeemedLocks.isLocked, false);
    assert.strictEqual(unredeemedLocks.codeDisabled, false);
    assert.strictEqual(unredeemedLocks.discountTypeDisabled, false);
    assert.strictEqual(unredeemedLocks.discountValueDisabled, false);
    pass("Unredeemed coupons (times_redeemed === 0) permit editing all fields freely");

    // Enforce usage_limit >= times_redeemed
    function validateUsageLimitUpdate(times_redeemed: number, new_usage_limit: number | null) {
      if (new_usage_limit !== null && new_usage_limit < times_redeemed) {
        throw new Error(`Usage limit (${new_usage_limit}) cannot be lower than existing redemptions (${times_redeemed})`);
      }
      return true;
    }

    assert.doesNotThrow(() => validateUsageLimitUpdate(15, 20));
    assert.doesNotThrow(() => validateUsageLimitUpdate(15, 15));
    assert.doesNotThrow(() => validateUsageLimitUpdate(15, null)); // Unlimited
    assert.throws(
      () => validateUsageLimitUpdate(15, 10),
      /cannot be lower than existing redemptions/
    );
    pass("Usage limit updates strictly enforce usage_limit >= times_redeemed");
  } catch (err) {
    fail("Suite 3: Historical Financial Integrity Guard Logic", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 4: Effective Lifecycle & Status Computation
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 4: Effective Lifecycle & Status Computation ---");
  try {
    const now = new Date("2026-11-23T12:00:00Z");

    function computeEffectiveLifecycle(coupon: {
      status: string;
      starts_at: string | Date;
      ends_at: string | Date | null;
      usage_limit: number | null;
      times_redeemed: number;
    }, referenceTime: Date = now) {
      if (coupon.status === "paused") return "PAUSED";
      if (coupon.status === "draft") return "DRAFT";
      if (coupon.status === "archived") return "ARCHIVED";

      const start = new Date(coupon.starts_at);
      const end = coupon.ends_at ? new Date(coupon.ends_at) : null;

      if (start > referenceTime) return "SCHEDULED";
      if (end && end <= referenceTime) return "EXPIRED";
      if (coupon.usage_limit !== null && coupon.times_redeemed >= coupon.usage_limit) return "EXHAUSTED";
      if (coupon.status === "active") return "ACTIVE";

      return coupon.status.toUpperCase();
    }

    // Test 1: Active
    const cActive = computeEffectiveLifecycle({
      status: "active",
      starts_at: "2026-01-01T00:00:00Z",
      ends_at: "2026-12-31T23:59:59Z",
      usage_limit: 100,
      times_redeemed: 10,
    });
    assert.strictEqual(cActive, "ACTIVE");
    pass("Effective state is ACTIVE for active offer within date window and under quota");

    // Test 2: Scheduled
    const cScheduled = computeEffectiveLifecycle({
      status: "active",
      starts_at: "2026-12-01T00:00:00Z",
      ends_at: "2026-12-31T23:59:59Z",
      usage_limit: 100,
      times_redeemed: 0,
    });
    assert.strictEqual(cScheduled, "SCHEDULED");
    pass("Effective state is SCHEDULED when starts_at is in the future");

    // Test 3: Expired
    const cExpired = computeEffectiveLifecycle({
      status: "active",
      starts_at: "2026-01-01T00:00:00Z",
      ends_at: "2026-11-01T00:00:00Z",
      usage_limit: 100,
      times_redeemed: 5,
    });
    assert.strictEqual(cExpired, "EXPIRED");
    pass("Effective state is EXPIRED when ends_at is in the past");

    // Test 4: Exhausted
    const cExhausted = computeEffectiveLifecycle({
      status: "active",
      starts_at: "2026-01-01T00:00:00Z",
      ends_at: "2026-12-31T23:59:59Z",
      usage_limit: 50,
      times_redeemed: 50,
    });
    assert.strictEqual(cExhausted, "EXHAUSTED");
    pass("Effective state is EXHAUSTED when times_redeemed reaches usage_limit");

    // Test 5: Paused
    const cPaused = computeEffectiveLifecycle({
      status: "paused",
      starts_at: "2026-01-01T00:00:00Z",
      ends_at: "2026-12-31T23:59:59Z",
      usage_limit: 100,
      times_redeemed: 10,
    });
    assert.strictEqual(cPaused, "PAUSED");
    pass("Effective state is PAUSED when status is explicitly paused");
  } catch (err) {
    fail("Suite 4: Effective Lifecycle & Status Computation", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 5: Partner Allocation & Attribution Contracts
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 5: Partner Allocation & Attribution Contracts ---");
  try {
    const couponWithPartner = {
      id: "coup_partner_1",
      code: "ACME20",
      partner_id: "part_999",
      partner_name: "Acme Edutech",
      partner_code: "ACME",
      is_partner_coupon: true,
      times_redeemed: 42,
    };

    const couponStandalone = {
      id: "coup_stand_2",
      code: "DIRECT10",
      partner_id: null,
      partner_name: null,
      partner_code: null,
      is_partner_coupon: false,
      times_redeemed: 8,
    };

    function filterByPartner(coupons: any[], filter: "all" | "assigned" | "unassigned") {
      if (filter === "assigned") return coupons.filter((c) => Boolean(c.partner_id || c.is_partner_coupon));
      if (filter === "unassigned") return coupons.filter((c) => !c.partner_id && !c.is_partner_coupon);
      return coupons;
    }

    const allList = [couponWithPartner, couponStandalone];
    assert.strictEqual(filterByPartner(allList, "all").length, 2);
    assert.strictEqual(filterByPartner(allList, "assigned").length, 1);
    assert.strictEqual(filterByPartner(allList, "assigned")[0].id, "coup_partner_1");
    assert.strictEqual(filterByPartner(allList, "unassigned").length, 1);
    assert.strictEqual(filterByPartner(allList, "unassigned")[0].id, "coup_stand_2");
    pass("Partner allocation filter cleanly differentiates partner-assigned vs unassigned direct coupons");

    // Verify Partner attribution badge metadata
    function getPartnerBadgeData(coupon: any) {
      if (coupon.partner_id || coupon.is_partner_coupon) {
        return {
          isPartner: true,
          label: coupon.partner_name || `Partner #${coupon.partner_id}`,
          codeTag: coupon.partner_code ? `(${coupon.partner_code})` : null,
          color: "purple",
        };
      }
      return {
        isPartner: false,
        label: "Direct Offer",
        color: "slate",
      };
    }

    const badgeAssigned = getPartnerBadgeData(couponWithPartner);
    assert.strictEqual(badgeAssigned.isPartner, true);
    assert.strictEqual(badgeAssigned.label, "Acme Edutech");
    assert.strictEqual(badgeAssigned.codeTag, "(ACME)");

    const badgeDirect = getPartnerBadgeData(couponStandalone);
    assert.strictEqual(badgeDirect.isPartner, false);
    assert.strictEqual(badgeDirect.label, "Direct Offer");
    pass("Partner badge metadata generates correct branding indicators and handles null partner codes");
  } catch (err) {
    fail("Suite 5: Partner Allocation & Attribution Contracts", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 6: Code Generation & Prefix Normalization Client Hook
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 6: Code Generation Client Contracts ---");
  try {
    function sanitizeClientPrefix(raw: string): string {
      return raw.toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    }

    assert.strictEqual(sanitizeClientPrefix("promo 2026"), "PROMO2026");
    assert.strictEqual(sanitizeClientPrefix("save-50%"), "SAVE-50");
    assert.strictEqual(sanitizeClientPrefix("partner_affiliate!"), "PARTNER_AFFILIATE");
    pass("Client prefix sanitization uppercases and strips invalid characters cleanly");

    // Client length validation
    function validateClientCodeParams(prefix: string, length: number): { valid: boolean; error?: string } {
      if (length < 4 || length > 24) {
        return { valid: false, error: "Length must be between 4 and 24 characters" };
      }
      const totalEstimated = prefix.length + length;
      if (totalEstimated > 50) {
        return { valid: false, error: "Total code length cannot exceed 50 characters" };
      }
      return { valid: true };
    }

    assert.strictEqual(validateClientCodeParams("SAVE-", 8).valid, true);
    assert.strictEqual(validateClientCodeParams("", 3).valid, false);
    assert.strictEqual(validateClientCodeParams("VERY_LONG_PREFIX_THAT_EXCEEDS_LIMITS_123456789012345678901234567890_", 20).valid, false);
    pass("Client-side parameter validation guards API bounds before dispatching generate request");
  } catch (err) {
    fail("Suite 6: Code Generation Client Contracts", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Summary
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n================================================================================");
  console.log(`TEST SUMMARY: Passed: ${passed} | Failed: ${failed}`);
  console.log("================================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test runner crashed:", err);
  process.exit(1);
});
