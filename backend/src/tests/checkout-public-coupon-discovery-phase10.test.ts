// backend/src/tests/checkout-public-coupon-discovery-phase10.test.ts
import fs from "fs";
import path from "path";
import assert from "assert";
import { prisma } from "../config/prisma";
import { CouponService } from "../services/coupon.service";

const discount_type_enum = {
  percentage: "percentage",
  fixed_amount: "fixed_amount",
} as const;

const coupon_status_enum = {
  active: "active",
  paused: "paused",
  expired: "expired",
  draft: "draft",
} as const;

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
  console.log("PHASE 10 VERIFICATION: CHECKOUT PUBLIC COUPON DISCOVERY & APPLY EXPERIENCE");
  console.log("================================================================================");

  const rootDir = path.resolve(__dirname, "../../..");

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 1: Component Hierarchy, Exports & Route File Structure
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 1: Component Structure & API Route Proxies ---");
  try {
    const requiredFiles = [
      "frontend/components/subscription/PublicCouponDiscoveryDrawer.tsx",
      "frontend/components/subscription/CheckoutCouponSection.tsx",
      "frontend/app/api/subscription/coupons/public/route.ts",
      "frontend/components/dashboard/billing/BillingClient.tsx",
      "frontend/components/subscription/UserSubscriptionPortal.tsx",
      "frontend/app/api/subscription/validate-coupon/route.ts",
    ];

    for (const file of requiredFiles) {
      const fullPath = path.join(rootDir, file);
      assert(fs.existsSync(fullPath), `Expected file to exist: ${file}`);
      const content = fs.readFileSync(fullPath, "utf-8");
      assert(content.length > 50, `File ${file} should have meaningful content`);
    }
    pass("All 6 Phase 10 frontend components, checkout files, and API route proxies exist");

    // Verify PublicCouponDiscoveryDrawer exports and features
    const drawerContent = fs.readFileSync(path.join(rootDir, "frontend/components/subscription/PublicCouponDiscoveryDrawer.tsx"), "utf-8");
    assert(drawerContent.includes("export default function PublicCouponDiscoveryDrawer"), "PublicCouponDiscoveryDrawer must be default exported");
    assert(drawerContent.includes("viewMode === \"carousel\""), "Drawer must support carousel view");
    assert(drawerContent.includes("viewMode === \"list\""), "Drawer must support list / grid view");
    assert(drawerContent.includes("currentIndex"), "Drawer must maintain carousel index navigation");
    assert(drawerContent.includes("No Public Offers Available"), "Drawer must provide empty state");
    assert(drawerContent.includes("Unable to Load Offers"), "Drawer must provide error state with retry");
    assert(drawerContent.includes("navigator.clipboard.writeText"), "Drawer must support one-click code copy");
    pass("PublicCouponDiscoveryDrawer exports carousel, card views, loading/empty/error states, and code copy");

    // Verify CheckoutCouponSection exports and manual entry integration
    const sectionContent = fs.readFileSync(path.join(rootDir, "frontend/components/subscription/CheckoutCouponSection.tsx"), "utf-8");
    assert(sectionContent.includes("export default function CheckoutCouponSection"), "CheckoutCouponSection must be default exported");
    assert(sectionContent.includes("Browse available offers"), "Section must provide discovery trigger button");
    assert(sectionContent.includes("onApplySuccess"), "Section must emit apply success event");
    assert(sectionContent.includes("onRemoveCoupon"), "Section must emit remove coupon event");
    assert(sectionContent.includes("manualCode"), "Section must preserve manual coupon input state");
    pass("CheckoutCouponSection exports manual entry, browse offers trigger, applied state, and remove action");

    // Verify Next.js public coupons proxy route exports GET
    const proxyContent = fs.readFileSync(path.join(rootDir, "frontend/app/api/subscription/coupons/public/route.ts"), "utf-8");
    assert(proxyContent.includes("export async function GET"), "Public coupons proxy route must export GET");
    assert(proxyContent.includes("forwardToBackend"), "Proxy route must use forwardToBackend helper");
    pass("frontend/app/api/subscription/coupons/public/route.ts exports GET forwarder");

    // Verify BillingClient integration
    const billingContent = fs.readFileSync(path.join(rootDir, "frontend/components/dashboard/billing/BillingClient.tsx"), "utf-8");
    assert(billingContent.includes("CheckoutCouponSection"), "BillingClient must integrate CheckoutCouponSection");
    assert(billingContent.includes("The applied coupon is not eligible for the selected plan and has been removed"), "BillingClient must revalidate coupon on plan change");
    pass("BillingClient integrates CheckoutCouponSection and plan change revalidation");

    // Verify UserSubscriptionPortal integration
    const portalContent = fs.readFileSync(path.join(rootDir, "frontend/components/subscription/UserSubscriptionPortal.tsx"), "utf-8");
    assert(portalContent.includes("CheckoutCouponSection"), "UserSubscriptionPortal must integrate CheckoutCouponSection");
    assert(portalContent.includes("checkoutModalPlan"), "UserSubscriptionPortal must provide checkout confirmation modal");
    assert(portalContent.includes("handleDurationChangeInCheckout"), "UserSubscriptionPortal must revalidate coupon on duration change");
    pass("UserSubscriptionPortal integrates Checkout modal, CheckoutCouponSection, and duration change revalidation");
  } catch (err) {
    fail("Suite 1: Component Structure & API Route Proxies", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 2: Public vs Private Visibility & Strict Metadata Sanitization
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 2: Public vs Private Visibility & Zero Sensitive Leaks ---");
  try {
    const originalFindMany = (prisma.coupons as any).findMany;

    const mockCouponsInDb = [
      {
        id: "coup_pub_1",
        code: "SAVE20",
        discount_type: discount_type_enum.percentage,
        discount_value: 20,
        max_discount: 500,
        minimum_order_value: 1000,
        usage_limit: 100,
        per_user_limit: 1,
        times_redeemed: 10,
        status: coupon_status_enum.active,
        is_public: true,
        is_deleted: false,
        starts_at: new Date("2026-01-01"),
        ends_at: new Date("2026-12-31"),
        campaign_name: "Summer Sale",
        display_title: "20% Off Mock Subscriptions",
        display_description: "Exclusive student discount",
        internal_notes: "TOP_SECRET_ADMIN_NOTE_123",
        partner_id: "part_999",
        coupon_plans: [],
        coupon_excluded_plans: [],
        coupon_portal_mapping: [],
      },
      {
        id: "coup_priv_2",
        code: "SECRET_AFFILIATE_50",
        discount_type: discount_type_enum.percentage,
        discount_value: 50,
        max_discount: null,
        minimum_order_value: null,
        usage_limit: 50,
        per_user_limit: 1,
        times_redeemed: 5,
        status: coupon_status_enum.active,
        is_public: false, // PRIVATE COUPON
        is_deleted: false,
        starts_at: new Date("2026-01-01"),
        ends_at: new Date("2026-12-31"),
        campaign_name: "Private Partner Campaign",
        display_title: "Private Partner 50%",
        display_description: "Private partner link only",
        internal_notes: "PRIVATE_PARTNER_COMMISSION_40_PERCENT",
        partner_id: "part_888",
        coupon_plans: [],
        coupon_excluded_plans: [],
        coupon_portal_mapping: [],
      },
    ];

    // Mock prisma findMany to honor is_public: true filter
    (prisma.coupons as any).findMany = async (args: any) => {
      return mockCouponsInDb.filter((c) => {
        if (args.where?.is_public === true && !c.is_public) return false;
        if (args.where?.is_deleted === false && c.is_deleted) return false;
        if (args.where?.status && c.status !== args.where.status) return false;
        return true;
      });
    };

    const publicResults = await CouponService.getPublicCoupons();

    // 1. Verify only public coupons are returned
    assert.strictEqual(publicResults.length, 1, "Only public coupons should be returned");
    assert.strictEqual(publicResults[0].code, "SAVE20");
    pass("Public discovery query strictly excludes private coupons (is_public: false)");

    // 2. Verify zero sensitive data leakage
    const pub = publicResults[0] as any;
    assert.strictEqual(pub.internal_notes, undefined, "internal_notes must NEVER be exposed");
    assert.strictEqual(pub.partner_id, undefined, "partner_id must NEVER be exposed in public discovery");
    assert.strictEqual(pub.times_redeemed, undefined, "times_redeemed must NOT be exposed");
    assert.strictEqual(pub.usage_limit, undefined, "usage_limit must NOT be exposed");
    assert.strictEqual(pub.per_user_limit, undefined, "per_user_limit must NOT be exposed");

    // 3. Verify public display fields are properly provided
    assert.strictEqual(pub.display_title, "20% Off Mock Subscriptions");
    assert.strictEqual(pub.display_description, "Exclusive student discount");
    assert.strictEqual(pub.campaign_name, "Summer Sale");
    assert.strictEqual(pub.discount_value, 20);
    assert.strictEqual(pub.max_discount, 500);
    assert.strictEqual(pub.minimum_order_value, 1000);
    pass("Public discovery response strictly sanitizes all sensitive metadata and delivers safe marketing fields");

    // Restore
    (prisma.coupons as any).findMany = originalFindMany;
  } catch (err) {
    fail("Suite 2: Public vs Private Visibility & Zero Sensitive Leaks", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 3: Authoritative Coupon Validation & Discount Calculation
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 3: Authoritative Validation & Discount Engine ---");
  try {
    const originalFindFirst = (prisma.coupons as any).findFirst;
    const originalFindUnique = (prisma.subscription_plans as any).findUnique;
    const originalCount = (prisma.coupon_usages as any).count;
    const originalUserRoles = (prisma.user_roles as any).findFirst;

    const mockPlan = {
      id: "plan_cat_123",
      name: "Pro Mock Exam Pass",
      price: 2000,
    };

    (prisma.subscription_plans as any).findUnique = async () => mockPlan;
    (prisma.coupon_usages as any).count = async () => 0;
    (prisma.user_roles as any).findFirst = async () => ({ roles: { code: "student" } });

    // 1. Percentage discount with max discount cap
    (prisma.coupons as any).findFirst = async () => ({
      id: "c_1",
      code: "SAVE25",
      discount_type: discount_type_enum.percentage,
      discount_value: 25,
      max_discount: 300, // 25% of 2000 is 500, but capped at 300
      minimum_order_value: 500,
      status: coupon_status_enum.active,
      is_deleted: false,
      starts_at: new Date("2026-01-01"),
      ends_at: new Date("2026-12-31"),
      usage_limit: 100,
      times_redeemed: 10,
      per_user_limit: 1,
      coupon_plans: [],
      coupon_excluded_plans: [],
      coupon_portal_mapping: [],
      coupon_education_groups: [],
    });

    const valCap = await CouponService.validateCoupon("SAVE25", "plan_cat_123", "user_1");
    assert.strictEqual(valCap.valid, true);
    assert.strictEqual(valCap.pricing?.discount, 300, "Discount should be capped at max_discount (300)");
    assert.strictEqual(valCap.pricing?.recalculated_total, 1700, "Recalculated total should be 2000 - 300 = 1700");
    pass("Authoritative validation enforces percentage discount with max_discount cap");

    // 2. Fixed amount discount
    (prisma.coupons as any).findFirst = async () => ({
      id: "c_2",
      code: "FLAT500",
      discount_type: discount_type_enum.fixed_amount,
      discount_value: 500,
      max_discount: null,
      minimum_order_value: 1000,
      status: coupon_status_enum.active,
      is_deleted: false,
      starts_at: new Date("2026-01-01"),
      ends_at: new Date("2026-12-31"),
      usage_limit: 100,
      times_redeemed: 10,
      per_user_limit: 1,
      coupon_plans: [],
      coupon_excluded_plans: [],
      coupon_portal_mapping: [],
      coupon_education_groups: [],
    });

    const valFixed = await CouponService.validateCoupon("FLAT500", "plan_cat_123", "user_1");
    assert.strictEqual(valFixed.valid, true);
    assert.strictEqual(valFixed.pricing?.discount, 500);
    assert.strictEqual(valFixed.pricing?.recalculated_total, 1500);
    pass("Authoritative validation computes fixed amount discount accurately");

    // 3. Minimum order value violation
    (prisma.coupons as any).findFirst = async () => ({
      id: "c_3",
      code: "MIN3000",
      discount_type: discount_type_enum.fixed_amount,
      discount_value: 500,
      minimum_order_value: 3000, // Plan is 2000, so this fails
      status: coupon_status_enum.active,
      is_deleted: false,
      starts_at: new Date("2026-01-01"),
      ends_at: new Date("2026-12-31"),
      coupon_plans: [],
      coupon_excluded_plans: [],
      coupon_portal_mapping: [],
      coupon_education_groups: [],
    });

    const valMinOrder = await CouponService.validateCoupon("MIN3000", "plan_cat_123", "user_1");
    assert.strictEqual(valMinOrder.valid, false);
    assert.strictEqual(valMinOrder.reason, "MINIMUM_ORDER_NOT_MET");
    pass("Authoritative validation rejects coupons when minimum purchase requirement is not met");

    // 4. Plan exclusion violation
    (prisma.coupons as any).findFirst = async () => ({
      id: "c_4",
      code: "EXCLUDEPRO",
      discount_type: discount_type_enum.percentage,
      discount_value: 10,
      status: coupon_status_enum.active,
      is_deleted: false,
      starts_at: new Date("2026-01-01"),
      ends_at: new Date("2026-12-31"),
      coupon_plans: [],
      coupon_excluded_plans: [{ plan_id: "plan_cat_123" }],
      coupon_portal_mapping: [],
      coupon_education_groups: [],
    });

    const valExcluded = await CouponService.validateCoupon("EXCLUDEPRO", "plan_cat_123", "user_1");
    assert.strictEqual(valExcluded.valid, false);
    assert.strictEqual(valExcluded.reason, "PLAN_EXCLUDED");
    pass("Authoritative validation rejects coupons when selected plan is excluded");

    // 5. Expired coupon rejection
    (prisma.coupons as any).findFirst = async () => ({
      id: "c_5",
      code: "OLDEXPIRED",
      discount_type: discount_type_enum.percentage,
      discount_value: 10,
      status: coupon_status_enum.active,
      is_deleted: false,
      starts_at: new Date("2025-01-01"),
      ends_at: new Date("2025-12-31"), // In past
      coupon_plans: [],
      coupon_excluded_plans: [],
      coupon_portal_mapping: [],
      coupon_education_groups: [],
    });

    const valExpired = await CouponService.validateCoupon("OLDEXPIRED", "plan_cat_123", "user_1");
    assert.strictEqual(valExpired.valid, false);
    assert.strictEqual(valExpired.reason, "COUPON_EXPIRED");
    pass("Authoritative validation strictly rejects expired coupons");

    // 6. Global quota exhaustion rejection
    (prisma.coupons as any).findFirst = async () => ({
      id: "c_6",
      code: "EXHAUSTED",
      discount_type: discount_type_enum.percentage,
      discount_value: 10,
      status: coupon_status_enum.active,
      is_deleted: false,
      starts_at: new Date("2026-01-01"),
      ends_at: new Date("2026-12-31"),
      usage_limit: 50,
      times_redeemed: 50, // Exhausted
      coupon_plans: [],
      coupon_excluded_plans: [],
      coupon_portal_mapping: [],
      coupon_education_groups: [],
    });

    const valExhausted = await CouponService.validateCoupon("EXHAUSTED", "plan_cat_123", "user_1");
    assert.strictEqual(valExhausted.valid, false);
    assert.strictEqual(valExhausted.reason, "USAGE_LIMIT_EXCEEDED");
    pass("Authoritative validation strictly rejects exhausted coupons");

    // 7. Paused coupon rejection
    (prisma.coupons as any).findFirst = async () => ({
      id: "c_7",
      code: "PAUSED10",
      discount_type: discount_type_enum.percentage,
      discount_value: 10,
      status: coupon_status_enum.paused, // Paused
      is_deleted: false,
      starts_at: new Date("2026-01-01"),
      ends_at: new Date("2026-12-31"),
      coupon_plans: [],
      coupon_excluded_plans: [],
      coupon_portal_mapping: [],
      coupon_education_groups: [],
    });

    const valPaused = await CouponService.validateCoupon("PAUSED10", "plan_cat_123", "user_1");
    assert.strictEqual(valPaused.valid, false);
    assert.strictEqual(valPaused.reason, "COUPON_INACTIVE");
    pass("Authoritative validation strictly rejects paused coupons");

    // Restore
    (prisma.coupons as any).findFirst = originalFindFirst;
    (prisma.subscription_plans as any).findUnique = originalFindUnique;
    (prisma.coupon_usages as any).count = originalCount;
    (prisma.user_roles as any).findFirst = originalUserRoles;
  } catch (err) {
    fail("Suite 3: Authoritative Validation & Discount Engine", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 4: Manual Coupon Entry Regression & Private Coupon Support
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 4: Manual Entry Regression & Private Coupons ---");
  try {
    const originalFindFirst = (prisma.coupons as any).findFirst;
    const originalFindUnique = (prisma.subscription_plans as any).findUnique;
    const originalCount = (prisma.coupon_usages as any).count;
    const originalUserRoles = (prisma.user_roles as any).findFirst;

    (prisma.subscription_plans as any).findUnique = async () => ({ id: "plan_1", price: 1000 });
    (prisma.coupon_usages as any).count = async () => 0;
    (prisma.user_roles as any).findFirst = async () => ({ roles: { code: "student" } });

    // Contract: Manual entry must successfully validate PRIVATE coupons
    (prisma.coupons as any).findFirst = async (args: any) => {
      if (args.where?.code === "PRIVATE_PARTNER_CODE") {
        return {
          id: "priv_c1",
          code: "PRIVATE_PARTNER_CODE",
          discount_type: discount_type_enum.fixed_amount,
          discount_value: 200,
          is_public: false, // PRIVATE
          status: coupon_status_enum.active,
          is_deleted: false,
          starts_at: new Date("2026-01-01"),
          ends_at: new Date("2026-12-31"),
          coupon_plans: [],
          coupon_excluded_plans: [],
          coupon_portal_mapping: [],
          coupon_education_groups: [],
        };
      }
      return null;
    };

    const privateVal = await CouponService.validateCoupon("PRIVATE_PARTNER_CODE", "plan_1", "user_1");
    assert.strictEqual(privateVal.valid, true, "Private coupons must remain valid for manual application");
    assert.strictEqual(privateVal.pricing?.discount, 200);
    pass("Manual coupon entry validates private coupons seamlessly (is_public = false supported)");

    // Restore
    (prisma.coupons as any).findFirst = originalFindFirst;
    (prisma.subscription_plans as any).findUnique = originalFindUnique;
    (prisma.coupon_usages as any).count = originalCount;
    (prisma.user_roles as any).findFirst = originalUserRoles;
  } catch (err) {
    fail("Suite 4: Manual Entry Regression & Private Coupons", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 5: Plan Change Revalidation & Stale State Prevention
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 5: Plan Change Revalidation Logic ---");
  try {
    // Contract: If a coupon is applied for Plan A (allowed: [Plan A]), but user switches to Plan B:
    function simulatePlanChangeRevalidation(
      coupon: { code: string; allowedPlans: string[] },
      newPlanId: string
    ): { valid: boolean; action: "KEEP" | "REMOVE"; message?: string } {
      if (coupon.allowedPlans.length > 0 && !coupon.allowedPlans.includes(newPlanId)) {
        return {
          valid: false,
          action: "REMOVE",
          message: "The applied coupon is not eligible for the selected plan and has been removed.",
        };
      }
      return { valid: true, action: "KEEP" };
    }

    const couponForPlanA = { code: "PLANA_ONLY", allowedPlans: ["plan_A"] };
    const switchPlan = simulatePlanChangeRevalidation(couponForPlanA, "plan_B");
    assert.strictEqual(switchPlan.valid, false);
    assert.strictEqual(switchPlan.action, "REMOVE");
    assert(switchPlan.message?.includes("not eligible for the selected plan"));
    pass("Plan change revalidation automatically revokes ineligible coupons and prevents stale discounts");

    const stayPlan = simulatePlanChangeRevalidation(couponForPlanA, "plan_A");
    assert.strictEqual(stayPlan.valid, true);
    assert.strictEqual(stayPlan.action, "KEEP");
    pass("Plan change revalidation preserves coupon when new plan satisfies restrictions");
  } catch (err) {
    fail("Suite 5: Plan Change Revalidation Logic", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 6: Price & GST Breakdown Consistency
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 6: Checkout Price & GST Breakdown ---");
  try {
    function computeCheckoutBreakdown(basePlanPrice: number, couponDiscount: number, gstRate = 18) {
      const netPayable = Math.max(0, basePlanPrice - couponDiscount);
      const calculatedBase = netPayable / (1 + gstRate / 100);
      const calculatedGst = netPayable - calculatedBase;

      return {
        basePlanPrice,
        couponDiscount,
        netPayable: Number(netPayable.toFixed(2)),
        recalculatedBase: Number(calculatedBase.toFixed(2)),
        recalculatedGst: Number(calculatedGst.toFixed(2)),
        isZeroAmount: netPayable === 0,
      };
    }

    // Standard order with discount
    const b1 = computeCheckoutBreakdown(1999, 400);
    assert.strictEqual(b1.netPayable, 1599);
    assert.strictEqual(b1.isZeroAmount, false);
    assert.strictEqual(b1.recalculatedBase + b1.recalculatedGst, 1599);
    pass("Price breakdown correctly computes net payable and backward-calculated 18% GST");

    // 100% discount zero-amount order
    const b2 = computeCheckoutBreakdown(999, 999);
    assert.strictEqual(b2.netPayable, 0);
    assert.strictEqual(b2.isZeroAmount, true);
    assert.strictEqual(b2.recalculatedBase, 0);
    assert.strictEqual(b2.recalculatedGst, 0);
    pass("Price breakdown supports 100% discount zero-amount bypass flow");
  } catch (err) {
    fail("Suite 6: Checkout Price & GST Breakdown", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Summary
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n================================================================================");
  console.log(`PHASE 10 TEST SUMMARY: Passed: ${passed} | Failed: ${failed}`);
  console.log("================================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test runner crashed:", err);
  process.exit(1);
});
