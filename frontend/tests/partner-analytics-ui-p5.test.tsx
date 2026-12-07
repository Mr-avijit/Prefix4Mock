import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PartnerPerformanceTab from "../components/partner/dashboard/PartnerPerformanceTab";
import PartnerActivityMetrics from "../components/partner/dashboard/PartnerActivityMetrics";
import {
  fetchPartnerAnalytics,
  fetchPartnerWorkspaceSnapshot,
  PartnerWorkspaceApiError,
} from "../lib/services/partner-workspace.service";
import type {
  PartnerPerformanceSummaryData,
  PartnerProfileData,
} from "../components/partner/dashboard/types";

const SAMPLE_PARTNER: PartnerProfileData = {
  id: "partner-p5-1",
  partnerCode: "PTR_ANALYTICS",
  displayName: "Dr. Meera Iyer",
  contactEmail: "meera@prefix4mock.com",
  contactPhone: null,
  sharePercentage: 15,
  status: "active",
  createdAt: "2026-05-01T00:00:00.000Z",
};

const OPERATIONAL_ANALYTICS: PartnerPerformanceSummaryData = {
  partnerId: "partner-p5-1",
  assignedCouponsCount: 2,
  totalAttributedOrders: 3,
  lifetimeEarnedPaise: null,
  pendingEarningsPaise: null,
  paidEarningsPaise: null,
  attributionOperational: true,
  earningsOperational: false,
  dateRange: {
    preset: "30d",
    startAt: "2026-05-17T00:00:00.000Z",
    endAt: "2026-06-16T00:00:00.000Z",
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
      "Referral tracking, coupon utilization, and factual payment telemetry are operational; commission earnings and qualified conversion rules remain locked pending business policy approval.",
  },
  referralFunnel: {
    totalClicks: 42,
    uniqueVisitors: 29,
    duplicateClicks: 13,
    attributedSignups: 8,
    pendingAttributions: 2,
    invalidOrRevokedAttributions: 1,
    clickToSignupRatePercent: 19.05,
    uniqueVisitorToSignupRatePercent: 27.59,
    conversionRateFormula: {
      numerator: "attributedSignups",
      denominator: "totalClicks",
    },
    qualifiedConversions: null,
    qualifiedConversionsUnavailableReason:
      "Qualified paid conversions require formal approval of attribution priority, lookback window, and renewal policies (POL-006..POL-009).",
  },
  couponPerformance: {
    assignedCount: 2,
    activeCount: 1,
    expiredCount: 1,
    pausedOrInactiveCount: 0,
    totalTimesRedeemedLifetime: 14,
    periodUsageCount: 6,
    periodConfirmedPaidUsageCount: 4,
    periodRefundedOrCancelledCount: 2,
    items: [
      {
        couponId: "c-1",
        couponCode: "MEERA15",
        displayTitle: "NEET Sprint Cohort",
        campaignName: "NEET26",
        status: "active",
        discountType: "percentage",
        discountValue: 15,
        startsAt: "2026-05-01T00:00:00.000Z",
        endsAt: "2026-07-01T00:00:00.000Z",
        usageLimit: 100,
        timesRedeemedLifetime: 14,
        utilizationPercent: 14,
        periodRedemptions: 6,
        periodConfirmedPaidRedemptions: 4,
        periodRefundedOrCancelledRedemptions: 2,
      },
    ],
  },
  orderActivity: {
    recordedAttributedPayments: 6,
    paidOrders: 3,
    refundedOrCancelledOrders: 2,
    pendingOrFailedOrders: 1,
    bySource: {
      partnerCoupon: 2,
      referralAttribution: 1,
      directAssignment: 0,
    },
  },
  trends: [
    {
      bucket: "2026-06-14",
      clicks: 24,
      uniqueVisitors: 17,
      attributedSignups: 5,
      couponRedemptions: 3,
      paidAttributedOrders: 2,
      refundedOrCancelledOrders: 1,
    },
    {
      bucket: "2026-06-15",
      clicks: 18,
      uniqueVisitors: 12,
      attributedSignups: 3,
      couponRedemptions: 3,
      paidAttributedOrders: 1,
      refundedOrCancelledOrders: 1,
    },
  ],
};

async function runP5UiTests() {
  console.log("=============================================================================");
  console.log("PHASE P5: PARTNER ANALYTICS UI & CLIENT SERVICE TESTS");
  console.log("=============================================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => void | Promise<void>) {
    try {
      await fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err: any) {
      failed++;
      console.error(`  [FAIL] ${name}: ${err?.message || err}`);
    }
  }

  await test("1. PartnerPerformanceTab renders funnel, coupon breakdown, UTC trends & policy locks without fake INR values", () => {
    const html = renderToStaticMarkup(
      React.createElement(PartnerPerformanceTab, {
        partner: SAMPLE_PARTNER,
        coupons: [],
        performanceSummary: OPERATIONAL_ANALYTICS,
        range: "30d",
        groupBy: "day",
        onRangeChange: () => {},
        onGroupByChange: () => {},
        onRetry: () => {},
      })
    );

    assert(html.includes("2026-05-17 to 2026-06-16 (UTC)"), "Displays UTC date window");
    assert(html.includes("42"), "Renders total clicks");
    assert(html.includes("13 repeat session clicks in window"), "Renders duplicate click context");
    assert(html.includes("29"), "Renders unique visitors");
    assert(html.includes("19.05%"), "Renders explicit click-to-signup rate");
    assert(html.includes("attributedSignups ÷ totalClicks"), "Renders explicit conversion rate formula");
    assert(html.includes("Pending: 2"), "Renders pending attributions count");
    assert(html.includes("Invalid/Revoked: 1"), "Renders invalid/revoked attributions count");
    assert(html.includes("Pending Policy"), "Shows qualifiedConversions locked behind policy approval");
    assert(html.includes("MEERA15"), "Renders coupon utilization table row");
    assert(html.includes("14 / 100 (14%)"), "Renders coupon lifetime limit & utilization percentage");
    assert(html.includes("2026-06-14"), "Renders daily trend bucket");
    assert(!html.includes("<svg class=\"recharts"), "Must not inject unapproved SVG charts");
    assert(!html.includes("Withdrawable"), "Must not display withdrawable balance");
    assert(!html.includes("₹0.00"), "Must not display fabricated ₹0.00 totals");
  });

  await test("2. PartnerPerformanceTab handles loading, empty, unmigrated & error states cleanly", () => {
    const loadingHtml = renderToStaticMarkup(
      React.createElement(PartnerPerformanceTab, {
        partner: SAMPLE_PARTNER,
        coupons: [],
        performanceSummary: null,
        loading: true,
        range: "30d",
        groupBy: "day",
        onRangeChange: () => {},
        onGroupByChange: () => {},
        onRetry: () => {},
      })
    );
    assert(loadingHtml.includes("Aggregating partner funnel, coupon, and payment telemetry"));

    const errorHtml = renderToStaticMarkup(
      React.createElement(PartnerPerformanceTab, {
        partner: SAMPLE_PARTNER,
        coupons: [],
        performanceSummary: null,
        error: "Rate limit exceeded",
        range: "30d",
        groupBy: "day",
        onRangeChange: () => {},
        onGroupByChange: () => {},
        onRetry: () => {},
      })
    );
    assert(errorHtml.includes("Unable to load partner performance analytics"));
    assert(errorHtml.includes("Rate limit exceeded"));
    assert(errorHtml.includes("Retry Analytics Request"));

    const emptyHtml = renderToStaticMarkup(
      React.createElement(PartnerPerformanceTab, {
        partner: SAMPLE_PARTNER,
        coupons: [],
        performanceSummary: {
          ...OPERATIONAL_ANALYTICS,
          trends: [],
          couponPerformance: {
            ...OPERATIONAL_ANALYTICS.couponPerformance!,
            items: [],
          },
        },
        range: "7d",
        groupBy: "day",
        onRangeChange: () => {},
        onGroupByChange: () => {},
        onRetry: () => {},
      })
    );
    assert(emptyHtml.includes("No activity recorded in this UTC window"));
    assert(emptyHtml.includes("No coupons assigned to your Partner account."));

    const unmigratedHtml = renderToStaticMarkup(
      React.createElement(PartnerPerformanceTab, {
        partner: SAMPLE_PARTNER,
        coupons: [],
        performanceSummary: {
          ...OPERATIONAL_ANALYTICS,
          attributionOperational: false,
        },
        range: "30d",
        groupBy: "day",
        onRangeChange: () => {},
        onGroupByChange: () => {},
        onRetry: () => {},
      })
    );
    assert(unmigratedHtml.includes("Attribution Pipeline Not Operational"));
  });

  await test("3. PartnerActivityMetrics does NOT render INR ledger cards when attributionOperational=true but earningsOperational=false", () => {
    const html = renderToStaticMarkup(
      React.createElement(PartnerActivityMetrics, {
        partner: SAMPLE_PARTNER,
        coupons: [],
        performanceSummary: OPERATIONAL_ANALYTICS,
      })
    );

    assert(html.includes("Analytics Telemetry Active"), "Shows telemetry active badge");
    assert(html.includes("Earnings Ledger Not Activated"), "Shows earnings ledger inactive badge");
    assert(html.includes("Separate Partner Earnings Policy (POL-019 / POL-025)"));
    assert(!html.includes("Lifetime Earned"), "Must NOT show Lifetime Earned INR card when earningsOperational=false");
    assert(!html.includes("Pending Hold"), "Must NOT show Pending Hold INR card when earningsOperational=false");
  });

  await test("4. fetchPartnerAnalytics & fetchPartnerWorkspaceSnapshot pass range/groupBy/timezone=UTC with no-store", async () => {
    const seenUrls: string[] = [];
    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      seenUrls.push(url);
      assert.strictEqual(init?.cache, "no-store");
      assert.strictEqual(init?.credentials, "include");

      if (url.includes("/api/partner/performance-summary")) {
        return new Response(
          JSON.stringify({ success: true, data: OPERATIONAL_ANALYTICS }),
          { status: 200 }
        );
      }
      if (url.includes("/api/partner/profile")) {
        return new Response(JSON.stringify({ success: true, data: SAMPLE_PARTNER }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
    }) as typeof fetch;

    await fetchPartnerWorkspaceSnapshot({
      range: "90d",
      groupBy: "month",
      fetcher: mockFetch,
    });
    assert(
      seenUrls.some(
        (u) =>
          u.includes("/api/partner/performance-summary") &&
          u.includes("range=90d") &&
          u.includes("groupBy=month") &&
          u.includes("timezone=UTC")
      ),
      "Snapshot fetch passes range, groupBy & timezone=UTC"
    );

    const direct = await fetchPartnerAnalytics(
      { range: "7d", groupBy: "day" },
      { fetcher: mockFetch }
    );
    assert.strictEqual(direct.attributionOperational, true);

    let threw400 = false;
    try {
      await fetchPartnerAnalytics(
        { range: "7d" },
        {
          fetcher: (async () =>
            new Response(JSON.stringify({ success: false, error: "Invalid range" }), {
              status: 400,
            })) as typeof fetch,
        }
      );
    } catch (err) {
      threw400 = err instanceof PartnerWorkspaceApiError && err.status === 400;
    }
    assert.strictEqual(threw400, true);
  });

  await test("5. PartnerDashboardView connects PartnerPerformanceTab with separate analyticsAbortRef", () => {
    const viewSource = fs.readFileSync(
      path.resolve(__dirname, "../components/partner/dashboard/PartnerDashboardView.tsx"),
      "utf8"
    );
    assert(viewSource.includes("<PartnerPerformanceTab"), "Renders PartnerPerformanceTab");
    assert(viewSource.includes("analyticsAbortRef"), "Uses dedicated AbortController for filter switches");
    assert(viewSource.includes("handleAnalyticsRangeChange"), "Wires range filter callback");
    assert(viewSource.includes("handleAnalyticsGroupByChange"), "Wires granularity callback");
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runP5UiTests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
