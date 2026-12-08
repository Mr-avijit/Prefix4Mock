import assert from "node:assert";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PartnerReferralsTab from "../components/partner/dashboard/PartnerReferralsTab";
import ReferralManagementPage from "../components/partner/referrals/ReferralManagementPage";
import {
  ReferralPageSkeleton,
  ReferralHeaderSkeleton,
  ReferralLinkSkeleton,
  IndependentTrackingSkeleton,
  ReferralMetricsSkeleton,
  ReferralActivitySkeleton,
  CouponToolkitSkeleton,
} from "../components/partner/referrals/skeletons";
import type { PartnerProfileData, PartnerCouponData } from "../components/partner/dashboard/types";
import type {
  ReferralIdentityResponse,
  ReferralPartnerMetricsResponse,
} from "../lib/services/referral.service";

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

const ACTIVE_IDENTITY: ReferralIdentityResponse = {
  hasReferralCode: true,
  referralCode: {
    id: "rc-1",
    code: "REF-PTRRAHULKARMAKA178",
    status: "active",
    click_count: 0,
    signup_count: 0,
    created_at: "2026-08-01T00:00:00.000Z",
  },
  referralLink: "http://localhost:3000/join?ref=REF-PTRRAHULKARMAKA178",
};

const EMPTY_METRICS: ReferralPartnerMetricsResponse = {
  summary: {
    referralCode: "REF-PTRRAHULKARMAKA178",
    totalClicks: 0,
    totalSignups: 0,
    conversionRatePercent: 0,
  },
  attributions: [],
  total: 0,
  page: 1,
  limit: 15,
};

const IDLE_SECTIONS = {
  profile: false,
  coupons: false,
  performance: false,
  referralIdentity: false,
  referralMetrics: false,
};

async function runPhase2ReferralsTests() {
  console.log("=============================================================================");
  console.log("PHASE 2: PARTNER REFERRAL MANAGEMENT & SKELETON TESTS");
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

  await test("1. Reference empty-state renders all Phase 2 sections, official link, share buttons & Light/Dark classes", () => {
    const html = renderToStaticMarkup(
      <PartnerReferralsTab
        partner={SAMPLE_PARTNER}
        coupons={[]}
        referralIdentity={ACTIVE_IDENTITY}
        partnerReferrals={EMPTY_METRICS}
        sectionLoading={IDLE_SECTIONS}
        copiedCode={null}
        onCopyCode={() => {}}
        onCopyMessage={() => {}}
        onNativeShare={() => {}}
        onRetryReferrals={() => {}}
      />
    );

    assert(html.includes("Referral Management"), "Renders page title");
    assert(html.includes("Share your partner link and track attributed registrations."), "Renders page subtitle");
    assert(html.includes("TRACKING ACTIVE"), "Renders TRACKING ACTIVE when confirmed by backend");
    assert(html.includes("Your Partner Referral Link"), "Renders referral link card heading");
    assert(html.includes("http://localhost:3000/join?ref=REF-PTRRAHULKARMAKA178"), "Renders official URL");
    assert(html.includes("WhatsApp") && html.includes("Telegram"), "Renders social share buttons");
    assert(html.includes("Copy Link"), "Renders Copy Link CTA");
    assert(html.includes("Independent Tracking:"), "Renders Independent Tracking explainer");
    assert(html.includes("Referral Performance Summary"), "Renders KPI summary heading");
    assert(html.includes("Total Link Clicks") && html.includes("Attributed Signups") && html.includes("Signup Conversion Rate"));
    assert(html.includes("Referral Conversion &amp; Attribution Activity"), "Renders attribution activity heading");
    assert(html.includes("Refresh Activity"), "Renders Refresh Activity button");
    assert(html.includes("No attributed signups recorded yet"), "Renders attribution empty state");
    assert(html.includes("Coupon Promotional Sharing Toolkit"), "Renders coupon toolkit heading");
    assert(html.includes("No coupons available for sharing"), "Renders coupon empty state");
    assert(html.includes("bg-white dark:bg-[#101626]"), "Supports both Light & Dark card surfaces");
    assert(html.includes("text-slate-900 dark:text-[#F4F5FA]"), "Supports Light & Dark text contrast");
  });

  await test("2. Never fabricates TRACKING ACTIVE for paused/missing/errored codes & disables link actions safely", () => {
    const inactiveHtml = renderToStaticMarkup(
      <ReferralManagementPage
        partner={{ ...SAMPLE_PARTNER, status: "paused" }}
        coupons={[]}
        referralIdentity={{
          hasReferralCode: false,
          referralCode: {
            id: "rc-2",
            code: "REF-PAUSED",
            status: "revoked",
            click_count: 0,
            signup_count: 0,
            created_at: "2026-08-01T00:00:00.000Z",
          },
        }}
        partnerReferrals={EMPTY_METRICS}
        sectionLoading={IDLE_SECTIONS}
        copiedCode={null}
        onCopyCode={() => {}}
        onCopyMessage={() => {}}
        onNativeShare={() => {}}
      />
    );

    assert(!inactiveHtml.includes("TRACKING ACTIVE"), "Must NOT show TRACKING ACTIVE when code/partner inactive");
    assert(inactiveHtml.includes("TRACKING INACTIVE"), "Shows TRACKING INACTIVE when code is disabled");
    assert(inactiveHtml.includes("disabled"), "Disables WhatsApp/Telegram share when URL unavailable");
  });

  await test("3. Populated attributions, backend-supported status filters & assigned coupons render without PII leaks", () => {
    const coupon: PartnerCouponData = {
      id: "c-assign-1",
      partner_id: "p-rkck-1",
      coupon_id: "cpn-1",
      assigned_at: "2026-09-01T00:00:00.000Z",
      coupon_code: "RKCK20",
      discount_type: "percentage",
      discount_value: 20,
      coupon_status: "active",
      times_redeemed: 4,
    };

    const populatedHtml = renderToStaticMarkup(
      <ReferralManagementPage
        partner={SAMPLE_PARTNER}
        coupons={[coupon]}
        referralIdentity={ACTIVE_IDENTITY}
        partnerReferrals={{
          summary: {
            referralCode: "REF-PTRRAHULKARMAKA178",
            totalClicks: 42,
            totalSignups: 6,
            conversionRatePercent: 14.29,
          },
          attributions: [
            {
              id: "att-1",
              referralCode: "REF-PTRRAHULKARMAKA178",
              status: "attributed",
              capturedAt: "2026-10-01T10:00:00.000Z",
              attributedAt: "2026-10-01T10:05:00.000Z",
              maskedUser: "an***@gmail.com",
            },
          ],
          total: 1,
          page: 1,
          limit: 15,
        }}
        sectionLoading={IDLE_SECTIONS}
        copiedCode={null}
        onCopyCode={() => {}}
        onCopyMessage={() => {}}
        onNativeShare={() => {}}
      />
    );

    assert(populatedHtml.includes("42"), "Renders actual click count");
    assert(populatedHtml.includes("14.29%"), "Renders actual conversion rate");
    assert(populatedHtml.includes("an***@gmail.com"), "Renders privacy-masked student identity");
    assert(populatedHtml.includes("Pending Verification"), "Exposes backend status filter options");
    assert(populatedHtml.includes("RKCK20"), "Renders assigned coupon code");
    assert(populatedHtml.includes("Quick Share (Chat / Social)"), "Renders quick share coupon template");
    assert(!populatedHtml.includes("Generate Coupon"), "Must never allow partner coupon creation");
  });

  await test("4. All 7 Referral skeletons expose aria-busy, aria-hidden & shimmer classes and support progressive loading", () => {
    const skeletons = [
      ReferralPageSkeleton,
      ReferralHeaderSkeleton,
      ReferralLinkSkeleton,
      IndependentTrackingSkeleton,
      ReferralMetricsSkeleton,
      ReferralActivitySkeleton,
      CouponToolkitSkeleton,
    ];

    for (const Comp of skeletons) {
      const html = renderToStaticMarkup(React.createElement(Comp));
      assert(html.includes('aria-busy="true"'), `${Comp.name} must set aria-busy`);
      assert(html.includes('aria-hidden="true"'), `${Comp.name} must mark shimmer placeholders aria-hidden`);
      assert(html.includes("partner-skeleton-shimmer"), `${Comp.name} must apply shared shimmer utility`);
    }

    const partialHtml = renderToStaticMarkup(
      <ReferralManagementPage
        partner={SAMPLE_PARTNER}
        coupons={[]}
        referralIdentity={ACTIVE_IDENTITY}
        partnerReferrals={null}
        sectionLoading={{
          profile: false,
          referralIdentity: false,
          referralMetrics: true,
          performance: true,
          coupons: true,
        }}
        copiedCode={null}
        onCopyCode={() => {}}
        onCopyMessage={() => {}}
        onNativeShare={() => {}}
      />
    );
    assert(partialHtml.includes("Your Partner Referral Link"), "Resolved link card displays immediately");
    assert(partialHtml.includes("Loading referral performance summary"), "Metrics section stays in skeleton");
    assert(partialHtml.includes("Loading referral conversion and attribution activity"), "Activity section stays in skeleton");
    assert(partialHtml.includes("Loading coupon promotional sharing toolkit"), "Coupon toolkit stays in skeleton");
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runPhase2ReferralsTests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
