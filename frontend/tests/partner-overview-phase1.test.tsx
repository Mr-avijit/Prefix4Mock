import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PartnerOverviewPage from "../components/partner/overview/PartnerOverviewPage";
import {
  DashboardHeaderSkeleton,
  WelcomeSectionSkeleton,
  PartnerProfileSkeleton,
  KPIGridSkeleton,
  ReferralActivitySkeleton,
  GetStartedSkeleton,
  EarningsStatusSkeleton,
  PartnerOverviewSkeleton,
  PartnerWorkspaceShellSkeleton,
} from "../components/partner/overview/skeletons";
import { fetchPartnerOverviewIncremental } from "../lib/services/partner-workspace.service";
import type {
  PartnerPerformanceSummaryData,
  PartnerProfileData,
} from "../components/partner/dashboard/types";

const SAMPLE_PARTNER: PartnerProfileData = {
  id: "partner-ov-1",
  partnerCode: "PTR_RAHULKARMAKA_178",
  displayName: "RKCK",
  contactEmail: "rkck@prefix4mock.com",
  contactPhone: null,
  sharePercentage: 20,
  status: "active",
  createdAt: "2026-08-01T00:00:00.000Z",
};

const EMPTY_PERF_SUMMARY: PartnerPerformanceSummaryData = {
  partnerId: "partner-ov-1",
  assignedCouponsCount: 0,
  totalAttributedOrders: 0,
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
  referralFunnel: {
    totalClicks: 0,
    uniqueVisitors: 0,
    duplicateClicks: 0,
    attributedSignups: 0,
    pendingAttributions: 0,
    invalidOrRevokedAttributions: 0,
    clickToSignupRatePercent: 0,
    uniqueVisitorToSignupRatePercent: 0,
    conversionRateFormula: {
      numerator: "attributedSignups",
      denominator: "totalClicks",
    },
    qualifiedConversions: null,
    qualifiedConversionsUnavailableReason: null,
  },
  couponPerformance: {
    assignedCount: 0,
    activeCount: 0,
    expiredCount: 0,
    pausedOrInactiveCount: 0,
    totalTimesRedeemedLifetime: 0,
    periodUsageCount: 0,
    periodConfirmedPaidUsageCount: 0,
    periodRefundedOrCancelledCount: 0,
    items: [],
  },
  trends: [],
};

const IDLE_LOADING = {
  profile: false,
  coupons: false,
  performance: false,
  referralIdentity: false,
  referralMetrics: false,
};

async function runPhase1OverviewTests() {
  console.log("=============================================================================");
  console.log("PHASE 1: PARTNER DASHBOARD OVERVIEW & SKELETON TESTS");
  console.log("=============================================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => void | Promise<void>) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}: ${err?.message || err}`);
      failed++;
    }
  }

  await test("1. Overview renders reference-state empty metrics, official link, Get Started & amber governance notice", () => {
    const html = renderToStaticMarkup(
      React.createElement(PartnerOverviewPage, {
        partner: SAMPLE_PARTNER,
        coupons: [],
        referralIdentity: {
          hasReferralCode: true,
          referralLink: "http://localhost:3000/join?ref=REF-PTRRAHULKARMAKA178",
        },
        referralMetrics: null,
        performanceSummary: EMPTY_PERF_SUMMARY,
        sectionLoading: IDLE_LOADING,
        analyticsRange: "30d",
        onRangeChange: () => {},
        onRetryAnalytics: () => {},
        onRetryAll: () => {},
        onCopyText: async () => {},
        onNavigateTab: () => {},
      })
    );

    assert(html.includes("RKCK"), "Renders partner display name");
    assert(html.includes("ACTIVE PARTNER"), "Renders verified active badge");
    assert(html.includes("PTR_RAHULKARMAKA_178"), "Renders partner code");
    assert(html.includes("http://localhost:3000/join?ref=REF-PTRRAHULKARMAKA178"), "Renders referral link");
    assert(html.includes("Referral Clicks"), "Renders KPI 1");
    assert(html.includes("Attributed Signups"), "Renders KPI 2");
    assert(html.includes("Assigned Coupons"), "Renders KPI 3");
    assert(html.includes("Coupon Redemptions"), "Renders KPI 4");
    assert(html.includes("No redemptions recorded"), "Renders empty redemptions text");
    assert(html.includes("No referral activity yet"), "Renders empty chart state");
    assert(html.includes("Share your referral link"), "Renders Get Started action 1");
    assert(html.includes("Explore assigned coupons"), "Renders Get Started action 2");
    assert(html.includes("Review your performance"), "Renders Get Started action 3");
    assert(html.includes("EARNINGS NOT ACTIVATED"), "Renders governance warning badge");
    assert(html.includes("20% share rate"), "Renders configured rate as informational only");
    assert(html.includes("Partner earnings remain separate from personal Student and Expert wallets."), "Renders wallet isolation line");
    assert(!html.includes("₹"), "Must never fabricate INR balances when earnings disabled");
    assert(!html.includes("Withdraw"), "Must never imply withdrawals are available");
  });

  await test("2. Overview never hardcodes ACTIVE PARTNER for non-active/null status & renders real chart trends", () => {
    const pausedHtml = renderToStaticMarkup(
      React.createElement(PartnerOverviewPage, {
        partner: { ...SAMPLE_PARTNER, status: "paused" },
        coupons: [],
        referralIdentity: null,
        referralMetrics: null,
        performanceSummary: {
          ...EMPTY_PERF_SUMMARY,
          trends: [
            {
              bucket: "2026-12-07",
              clicks: 14,
              uniqueVisitors: 11,
              attributedSignups: 3,
              couponRedemptions: 1,
              paidAttributedOrders: 0,
              refundedOrCancelledOrders: 0,
            },
          ],
        },
        sectionLoading: IDLE_LOADING,
        analyticsRange: "30d",
        onRangeChange: () => {},
        onRetryAnalytics: () => {},
        onRetryAll: () => {},
        onCopyText: async () => {},
        onNavigateTab: () => {},
      })
    );

    assert(!pausedHtml.includes("ACTIVE PARTNER"), "Must not hardcode ACTIVE PARTNER for paused accounts");
    assert(pausedHtml.includes("PAUSED PARTNER"), "Reflects actual paused status");
    assert(!pausedHtml.includes("No referral activity yet"), "Hides empty state when real trends exist");
    assert(pausedHtml.includes("2026-12-07: 14 clicks, 3 signups"), "Renders real trend bar telemetry");
    assert(pausedHtml.includes("Referral link unavailable"), "Never invents fake referral URL when missing");
  });

  await test("3. Skeleton components implement accessible aria-busy, aria-hidden & shimmer reduced-motion rules", () => {
    const skeletons = [
      DashboardHeaderSkeleton,
      WelcomeSectionSkeleton,
      PartnerProfileSkeleton,
      KPIGridSkeleton,
      ReferralActivitySkeleton,
      GetStartedSkeleton,
      EarningsStatusSkeleton,
      PartnerOverviewSkeleton,
      PartnerWorkspaceShellSkeleton,
    ];
    for (const Comp of skeletons) {
      const html = renderToStaticMarkup(React.createElement(Comp));
      assert(html.includes('aria-busy="true"'), `${Comp.name} must expose aria-busy`);
      assert(html.includes('aria-hidden="true"'), `${Comp.name} decorative blocks must set aria-hidden`);
      assert(html.includes("partner-skeleton-shimmer"), `${Comp.name} must apply shimmer utility`);
    }

    const css = fs.readFileSync(path.resolve(__dirname, "../app/globals.css"), "utf8");
    assert(css.includes(".partner-skeleton-shimmer"), "globals.css defines shimmer class");
    assert(css.includes("#111827"), "globals.css sets #111827 skeleton base");
    assert(css.includes("prefers-reduced-motion: reduce"), "globals.css guards reduced-motion");

    // Partial loading renders resolved greeting alongside remaining section skeletons
    const partialHtml = renderToStaticMarkup(
      React.createElement(PartnerOverviewPage, {
        partner: SAMPLE_PARTNER,
        coupons: [],
        referralIdentity: null,
        referralMetrics: null,
        performanceSummary: null,
        sectionLoading: {
          profile: false,
          coupons: true,
          performance: true,
          referralIdentity: false,
          referralMetrics: true,
        },
        analyticsRange: "30d",
        onRangeChange: () => {},
        onRetryAnalytics: () => {},
        onRetryAll: () => {},
        onCopyText: async () => {},
        onNavigateTab: () => {},
      })
    );
    assert(partialHtml.includes("RKCK"), "Resolved welcome renders immediately while KPI/chart load");
    assert(partialHtml.includes("Loading performance metrics"), "KPI skeleton remains active");
    assert(partialHtml.includes("Loading referral activity chart"), "Activity skeleton remains active");
  });

  await test("4. fetchPartnerOverviewIncremental resolves sections independently with no-store credentials", async () => {
    const seenCallbacks: string[] = [];
    const seenUrls: string[] = [];

    const mockFetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      seenUrls.push(url);
      assert.strictEqual(init?.credentials, "include");
      assert.strictEqual(init?.cache, "no-store");

      if (url.includes("/api/partner/profile")) {
        return new Response(JSON.stringify({ success: true, data: SAMPLE_PARTNER }), { status: 200 });
      }
      if (url.includes("/api/partner/coupons")) {
        return new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
      }
      if (url.includes("/api/partner/performance-summary")) {
        return new Response(JSON.stringify({ success: true, data: EMPTY_PERF_SUMMARY }), { status: 200 });
      }
      if (url.includes("/api/referrals/me")) {
        return new Response(JSON.stringify({ success: true, data: { hasReferralCode: true } }), { status: 200 });
      }
      return new Response(JSON.stringify({ success: false, error: "Temporary outage" }), { status: 500 });
    }) as typeof fetch;

    await fetchPartnerOverviewIncremental(
      { fetcher: mockFetcher },
      {
        onProfileResolved: () => seenCallbacks.push("profile"),
        onCouponsResolved: () => seenCallbacks.push("coupons"),
        onPerformanceResolved: () => seenCallbacks.push("performance"),
        onReferralIdentityResolved: () => seenCallbacks.push("referralIdentity"),
        onReferralMetricsResolved: (r) => {
          seenCallbacks.push("referralMetrics");
          assert.strictEqual(r.error, "Temporary outage");
        },
      }
    );

    assert.strictEqual(seenUrls.length, 5);
    assert.strictEqual(seenCallbacks.length, 5);
  });

  await test("5. Admin-aligned Partner shell preserves SidebarNavItem cyan/navy tokens and Breadcrumb routes", () => {
    const navItemSrc = fs.readFileSync(
      path.resolve(__dirname, "../components/dashboard/sidebar/SidebarNavItem.tsx"),
      "utf8"
    );
    assert(navItemSrc.includes("dark:bg-[#112447]/70"), "Partner sidebar uses Admin navy active background");
    assert(navItemSrc.includes("dark:bg-[#38BDF8]"), "Partner sidebar uses Admin slim cyan left indicator");
    assert(!navItemSrc.includes("rgba(139,53,245"), "Must not use purple active pill in shared sidebar");

    const breadcrumbSrc = fs.readFileSync(
      path.resolve(__dirname, "../components/dashboard/header/Breadcrumb.tsx"),
      "utf8"
    );
    for (const label of ["Overview", "Referrals", "Coupons", "Performance", "Earnings Ledger", "Profile & Security"]) {
      assert(breadcrumbSrc.includes(label), `Breadcrumb supports Partner tab label ${label}`);
    }
  });

  await test("6. Light/Dark dual-theme classes and sidebar hover no-underline enforcement are present", () => {
    const welcomeHtml = renderToStaticMarkup(
      <PartnerOverviewPage
        partner={SAMPLE_PARTNER}
        coupons={[]}
        performanceSummary={EMPTY_PERF_SUMMARY}
        referralIdentity={null}
        referralMetrics={null}
        sectionLoading={IDLE_LOADING}
        analyticsRange="30d"
        onRangeChange={() => {}}
        onRetryAnalytics={() => {}}
        onRetryAll={() => {}}
        onCopyText={async () => {}}
        onNavigateTab={() => {}}
      />
    );
    assert(welcomeHtml.includes("text-slate-900 dark:text-[#F4F5FA]"), "Greeting adapts contrast in light & dark mode");
    assert(welcomeHtml.includes("bg-white dark:bg-[#101626]"), "Overview cards adapt surface in light & dark mode");
    assert(welcomeHtml.includes("bg-slate-50") && welcomeHtml.includes("dark:bg-[#090D19]"), "Inputs adapt surface in light & dark mode");

    const shellSkelHtml = renderToStaticMarkup(<PartnerWorkspaceShellSkeleton />);
    assert(shellSkelHtml.includes("bg-dashboard-bg text-text-primary"), "Shell skeleton uses theme tokens");
    assert(shellSkelHtml.includes("bg-surface"), "Shell main skeleton uses surface token");

    const sidebarFiles = [
      "../components/dashboard/sidebar/SidebarNavItem.tsx",
      "../components/dashboard/sidebar/SidebarFooter.tsx",
      "../components/dashboard/sidebar/SidebarBrand.tsx",
      "../components/dashboard/sidebar/SidebarNavigation.tsx",
      "../components/dashboard/layout/DashboardShell.tsx",
      "../components/dashboard/header/Breadcrumb.tsx",
    ];
    for (const rel of sidebarFiles) {
      const src = fs.readFileSync(path.resolve(__dirname, rel), "utf8");
      assert(src.includes("no-underline"), `${rel} enforces no-underline`);
      assert(src.includes("hover:no-underline"), `${rel} enforces hover:no-underline`);
    }
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runPhase1OverviewTests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
