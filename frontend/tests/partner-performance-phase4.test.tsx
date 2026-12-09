import assert from "node:assert";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PartnerPerformanceTab from "../components/partner/dashboard/PartnerPerformanceTab";
import {
  PerformancePageSkeleton,
  PerformanceHeaderSkeleton,
  PerformanceMetricsSkeleton,
  ReferralChartSkeleton,
  ConversionFunnelSkeleton,
  SignupTrendsSkeleton,
  CouponPerformanceSkeleton,
  AttributionInsightsSkeleton,
} from "../components/partner/performance/skeletons";
import {
  aggregateSignupTrendsBars,
  buildAttributionInsights,
} from "../components/partner/performance/performanceUtils";
import type {
  PartnerPerformanceSummaryData,
  PartnerProfileData,
} from "../components/partner/dashboard/types";

const SAMPLE_PARTNER: PartnerProfileData = {
  id: "p-rkck-1",
  partnerCode: "PTR_RAHULKARMAKA_178",
  displayName: "RKCK",
  contactEmail: "rkck@prefix4mock.com",
  contactPhone: null,
  sharePercentage: 20,
  status: "active",
  createdAt: "2026-08-01T00:00:00.000Z",
};

const POPULATED_SUMMARY: PartnerPerformanceSummaryData = {
  partnerId: "p-rkck-1",
  assignedCouponsCount: 2,
  totalAttributedOrders: 4,
  lifetimeEarnedPaise: null,
  pendingEarningsPaise: null,
  paidEarningsPaise: null,
  attributionOperational: true,
  earningsOperational: false,
  dateRange: {
    preset: "30d",
    startAt: "2026-11-08T00:00:00.000Z",
    endAt: "2026-12-08T00:00:00.000Z",
    timezone: "UTC",
    groupBy: "day",
  },
  readiness: {
    referralTrackingReady: true,
    couponUsageReady: true,
    paymentAttributionReady: true,
    commissionPolicyApproved: false,
    qualifiedConversionRuleApproved: false,
    missingElements: [],
    policyBlockers: ["POL-001", "POL-006", "POL-007", "POL-008", "POL-009"],
    statusReason:
      "Referral tracking, coupon utilization, and factual payment telemetry are operational.",
  },
  referralFunnel: {
    totalClicks: 120,
    uniqueVisitors: 92,
    duplicateClicks: 28,
    attributedSignups: 18,
    pendingAttributions: 2,
    invalidOrRevokedAttributions: 0,
    clickToSignupRatePercent: 15,
    uniqueVisitorToSignupRatePercent: 19.57,
    conversionRateFormula: {
      numerator: "attributedSignups",
      denominator: "totalClicks",
    },
    qualifiedConversions: null,
    qualifiedConversionsUnavailableReason: null,
  },
  couponPerformance: {
    assignedCount: 2,
    activeCount: 1,
    expiredCount: 1,
    pausedOrInactiveCount: 0,
    totalTimesRedeemedLifetime: 22,
    periodUsageCount: 9,
    periodConfirmedPaidUsageCount: 4,
    periodRefundedOrCancelledCount: 1,
    items: [
      {
        couponId: "c-1",
        couponCode: "RKCK20",
        displayTitle: "NEET Sprint",
        campaignName: "NEET26",
        status: "active",
        discountType: "percentage",
        discountValue: 20,
        startsAt: "2026-10-01T00:00:00.000Z",
        endsAt: "2026-12-31T00:00:00.000Z",
        usageLimit: 100,
        timesRedeemedLifetime: 18,
        utilizationPercent: 18,
        periodRedemptions: 7,
        periodConfirmedPaidRedemptions: 4,
        periodRefundedOrCancelledRedemptions: 0,
      },
    ],
  },
  orderActivity: {
    recordedAttributedPayments: 4,
    paidOrders: 3,
    refundedOrCancelledOrders: 1,
    pendingOrFailedOrders: 0,
    bySource: {
      partnerCoupon: 3,
      referralAttribution: 1,
      directAssignment: 0,
    },
  },
  trends: [
    {
      bucket: "2026-11-12",
      clicks: 30,
      uniqueVisitors: 24,
      attributedSignups: 4,
      couponRedemptions: 2,
      paidAttributedOrders: 1,
      refundedOrCancelledOrders: 0,
    },
    {
      bucket: "2026-11-20",
      clicks: 42,
      uniqueVisitors: 32,
      attributedSignups: 6,
      couponRedemptions: 3,
      paidAttributedOrders: 1,
      refundedOrCancelledOrders: 0,
    },
    {
      bucket: "2026-12-03",
      clicks: 48,
      uniqueVisitors: 36,
      attributedSignups: 8,
      couponRedemptions: 4,
      paidAttributedOrders: 1,
      refundedOrCancelledOrders: 1,
    },
  ],
};

async function runPhase4PerformanceTests() {
  console.log("=============================================================================");
  console.log("PHASE 4: PARTNER PERFORMANCE ANALYTICS & SKELETON TESTS");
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

  await test("1. Renders populated Phase 4 sections honestly without fabricated deltas or INR payouts", () => {
    const html = renderToStaticMarkup(
      <PartnerPerformanceTab
        partner={SAMPLE_PARTNER}
        coupons={[]}
        performanceSummary={POPULATED_SUMMARY}
        range="30d"
        groupBy="day"
        onRangeChange={() => {}}
        onCustomRangeApply={() => {}}
        onGroupByChange={() => {}}
        onRetry={() => {}}
        onNavigateCoupons={() => {}}
      />
    );

    assert(html.includes("Performance Analytics"), "Renders title");
    assert(html.includes("Custom range"), "Exposes custom UTC range selector supported by backend");
    assert(html.includes("120") && html.includes("18") && html.includes("15%"), "Renders real KPI totals");
    assert(html.includes("attributedSignups ÷ totalClicks"), "Displays verified conversion formula");
    assert(!html.includes("vs previous period"), "Must NOT fabricate unbacked previous-period delta percentages");
    assert(html.includes("Link Clicks") && html.includes("Unique Visitors (Sessions)") && html.includes("Registrations"));
    assert(!html.includes("Landing Visits"), "Must NOT infer un-tracked Landing Visits stage");
    assert(html.includes("View All Coupons"), "Includes Coupons navigation CTA");
    assert(html.includes("RKCK20") && html.includes("18 / 100 (18%)"), "Renders coupon performance row");
    assert(html.includes("Top payment attribution channel"), "Renders verified payment attribution insight");
    assert(html.includes("Highest signup bucket (UTC)"), "Renders peak UTC signup bucket insight");
    assert(html.includes("Repeat-session click share"), "Renders repeat-session click share insight");
    assert(html.includes("bg-white dark:bg-[#101626]"), "Includes Light & Dark surface classes");
  });

  await test("2. Funnel collapses cleanly to 2 stages when uniqueVisitors is null & zero trends shows empty state", () => {
    const emptySummary: PartnerPerformanceSummaryData = {
      ...POPULATED_SUMMARY,
      referralFunnel: {
        ...POPULATED_SUMMARY.referralFunnel!,
        totalClicks: 0,
        uniqueVisitors: null,
        duplicateClicks: null,
        attributedSignups: 0,
        clickToSignupRatePercent: 0,
      },
      orderActivity: {
        recordedAttributedPayments: 0,
        paidOrders: 0,
        refundedOrCancelledOrders: 0,
        pendingOrFailedOrders: 0,
        bySource: { partnerCoupon: 0, referralAttribution: 0, directAssignment: 0 },
      },
      couponPerformance: {
        ...POPULATED_SUMMARY.couponPerformance!,
        items: [],
      },
      trends: [],
    };

    const html = renderToStaticMarkup(
      <PartnerPerformanceTab
        partner={SAMPLE_PARTNER}
        coupons={[]}
        performanceSummary={emptySummary}
        range="30d"
        groupBy="day"
        onRangeChange={() => {}}
        onGroupByChange={() => {}}
        onRetry={() => {}}
      />
    );

    assert(!html.includes("Unique Visitors (Sessions)"), "Omits unique visitors funnel stage when null");
    assert(html.includes("No activity recorded in this UTC window"));
    assert(html.includes("No signup trends recorded in this UTC window"));
    assert(html.includes("No coupons assigned to your Partner account."));
    assert(html.includes("No attribution insights available yet"));
  });

  await test("3. Weekly bar aggregation & insights helpers never synthesize missing data", () => {
    assert.strictEqual(aggregateSignupTrendsBars([], "day").length, 0);
    const bars = aggregateSignupTrendsBars(POPULATED_SUMMARY.trends!, "day");
    assert.strictEqual(bars.length, 3, "Groups distinct UTC weeks without creating empty filler weeks");
    assert.strictEqual(bars[2].signups, 8);

    assert.strictEqual(buildAttributionInsights(null).length, 0);
    const insights = buildAttributionInsights(POPULATED_SUMMARY);
    assert.strictEqual(insights.length, 3);
  });

  await test("4. All 8 Performance skeletons implement aria-busy, aria-hidden & shimmer classes", () => {
    const skeletons = [
      PerformancePageSkeleton,
      PerformanceHeaderSkeleton,
      PerformanceMetricsSkeleton,
      ReferralChartSkeleton,
      ConversionFunnelSkeleton,
      SignupTrendsSkeleton,
      CouponPerformanceSkeleton,
      AttributionInsightsSkeleton,
    ];

    for (const Comp of skeletons) {
      const html = renderToStaticMarkup(React.createElement(Comp));
      assert(html.includes('aria-busy="true"'), `${Comp.name} must expose aria-busy`);
      assert(html.includes('aria-hidden="true"'), `${Comp.name} must mark decorative blocks aria-hidden`);
      assert(html.includes("partner-skeleton-shimmer"), `${Comp.name} must apply shared shimmer utility`);
    }
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runPhase4PerformanceTests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
