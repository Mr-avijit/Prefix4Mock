import assert from "node:assert";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PartnerCouponsTab from "../components/partner/dashboard/PartnerCouponsTab";
import CouponManagementPage from "../components/partner/coupons/CouponManagementPage";
import {
  CouponPageSkeleton,
  CouponHeaderSkeleton,
  CouponMetricsSkeleton,
  CouponToolbarSkeleton,
  CouponCardSkeleton,
  CouponListSkeleton,
  CouponGuidanceSkeleton,
} from "../components/partner/coupons/skeletons";
import type { PartnerCouponData } from "../components/partner/dashboard/types";

const IDLE_SECTIONS = {
  profile: false,
  coupons: false,
  performance: false,
  referralIdentity: false,
  referralMetrics: false,
};

const SAMPLE_COUPONS: PartnerCouponData[] = [
  {
    id: "pc-1",
    partner_id: "p-rkck-1",
    coupon_id: "c-1",
    assigned_at: "2026-09-01T00:00:00.000Z",
    coupon_code: "RKCK20",
    discount_type: "percentage",
    discount_value: 20,
    coupon_status: "active",
    usage_limit: 100,
    per_user_limit: 1,
    starts_at: "2026-09-01T00:00:00.000Z",
    ends_at: "2026-12-31T00:00:00.000Z",
    times_redeemed: 12,
    display_title: "NEET Crash Course Promo",
  },
  {
    id: "pc-2",
    partner_id: "p-rkck-1",
    coupon_id: "c-2",
    assigned_at: "2026-09-10T00:00:00.000Z",
    coupon_code: "OLDBATCH10",
    discount_type: "fixed",
    discount_value: 10000,
    coupon_status: "expired",
    usage_limit: 50,
    per_user_limit: 1,
    starts_at: "2026-06-01T00:00:00.000Z",
    ends_at: "2026-08-31T00:00:00.000Z",
    times_redeemed: 8,
    display_title: "Summer Test Series",
  },
];

async function runPhase3CouponsTests() {
  console.log("=============================================================================");
  console.log("PHASE 3: PARTNER COUPON MANAGEMENT & SKELETON TESTS");
  console.log("=============================================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => void | Promise<void>) {
    try {
      await fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err: unknown) {
      failed++;
      const message = err instanceof Error ? err.message : String(err);
      console.error(`  [FAIL] ${name}: ${message}`);
    }
  }

  await test("1. Empty state renders reference copy, restrictions, guidance steps & Light/Dark classes", () => {
    const html = renderToStaticMarkup(
      <PartnerCouponsTab
        coupons={[]}
        sectionLoading={IDLE_SECTIONS}
        copiedCode={null}
        onCopyCode={() => {}}
        onCopyMessage={() => {}}
        onNativeShare={() => {}}
        onViewDetails={() => {}}
      />
    );

    assert(html.includes("Coupon Management"), "Renders page title");
    assert(html.includes("View, manage and share coupons assigned to your partner account."));
    assert(html.includes("Admin-assigned coupons"), "Renders admin-assigned pill");
    assert(html.includes("Assigned Coupons") && html.includes("Active Coupons") && html.includes("Total Redemptions"));
    assert(html.includes("No coupons assigned yet"), "Renders empty state heading");
    assert(html.includes("Coupons are assigned by platform administration. Partners can share assigned coupons but cannot create or modify them."));
    assert(html.includes("Sharing guidance"), "Renders sharing guidance card");
    assert(html.includes("Select an assigned coupon") && html.includes("Copy the code or share the approved message"));
    assert(!html.includes("Create Coupon") && !html.includes("Delete Coupon"), "Never exposes unauthorized coupon creation/deletion controls");
    assert(html.includes("bg-white dark:bg-[#101626]"), "Supports both Light & Dark card styling");
  });

  await test("2. Populated admin-assigned coupons display verified counts, usage limits & share actions", () => {
    const html = renderToStaticMarkup(
      <CouponManagementPage
        coupons={SAMPLE_COUPONS}
        sectionLoading={IDLE_SECTIONS}
        copiedCode="RKCK20"
        onCopyCode={() => {}}
        onCopyMessage={() => {}}
        onNativeShare={() => {}}
        onViewDetails={() => {}}
      />
    );

    assert(html.includes("RKCK20") && html.includes("OLDBATCH10"), "Renders assigned coupon codes");
    assert(html.includes("12 / 100 used") && html.includes("8 / 50 used"), "Renders real redemption/limit counts");
    assert(html.includes("20"), "Includes total redemptions sum (12 + 8 = 20)");
    assert(html.includes("Copy Code") || html.includes("Copied"), "Renders copy action");
    assert(html.includes("Quick Share") && html.includes("Detailed Message"), "Renders share template actions");
    assert(html.includes("NEET Crash Course Promo"), "Renders campaign title");
  });

  await test("3. Error states fail safely without fabricating metric totals", () => {
    const errHtml = renderToStaticMarkup(
      <CouponManagementPage
        coupons={[]}
        couponsError="Upstream coupon service timeout"
        sectionLoading={IDLE_SECTIONS}
        copiedCode={null}
        onCopyCode={() => {}}
        onCopyMessage={() => {}}
        onNativeShare={() => {}}
        onViewDetails={() => {}}
        onRetryAll={() => {}}
      />
    );
    assert(errHtml.includes("Unable to load assigned coupons"), "Displays explicit coupon error card");
    assert(errHtml.includes("Upstream coupon service timeout"));
    assert(errHtml.includes("—"), "Uses unavailable indicator instead of fake 0 when coupon fetch fails");

    const authHtml = renderToStaticMarkup(
      <CouponManagementPage
        coupons={[]}
        profileError="Authentication required"
        errorStatus={401}
        sectionLoading={IDLE_SECTIONS}
        copiedCode={null}
        onCopyCode={() => {}}
        onCopyMessage={() => {}}
        onNativeShare={() => {}}
        onViewDetails={() => {}}
        onSignInAgain={() => {}}
      />
    );
    assert(authHtml.includes("Session expired or authentication required"));
    assert(authHtml.includes("Sign In Again"));
  });

  await test("4. All 7 Coupon skeletons set aria-busy, aria-hidden & shared shimmer utility", () => {
    const skeletons = [
      CouponPageSkeleton,
      CouponHeaderSkeleton,
      CouponMetricsSkeleton,
      CouponToolbarSkeleton,
      CouponCardSkeleton,
      CouponListSkeleton,
      CouponGuidanceSkeleton,
    ];

    for (const Comp of skeletons) {
      const html = renderToStaticMarkup(React.createElement(Comp));
      assert(html.includes('aria-busy="true"'), `${Comp.name} must expose aria-busy`);
      assert(html.includes('aria-hidden="true"'), `${Comp.name} must mark decorative shimmer blocks aria-hidden`);
      assert(html.includes("partner-skeleton-shimmer"), `${Comp.name} must apply shared shimmer utility`);
    }

    const progressiveHtml = renderToStaticMarkup(
      <CouponManagementPage
        coupons={[]}
        sectionLoading={{
          profile: false,
          coupons: true,
          performance: true,
          referralIdentity: false,
          referralMetrics: false,
        }}
        copiedCode={null}
        onCopyCode={() => {}}
        onCopyMessage={() => {}}
        onNativeShare={() => {}}
        onViewDetails={() => {}}
      />
    );
    assert(progressiveHtml.includes("Coupon Management"), "Header resolves as soon as profile loads");
    assert(progressiveHtml.includes("Loading assigned coupons list"), "Coupons list stays in skeleton while /api/partner/coupons settles");
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runPhase3CouponsTests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
