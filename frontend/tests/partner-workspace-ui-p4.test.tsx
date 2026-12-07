import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  isDashboardNavItemActive,
  getNavigationConfig,
} from "../components/dashboard/navigationConfig";
import { resolveSidebarNavigationSections } from "../components/dashboard/sidebar/SidebarNavigation";
import PartnerActivityMetrics from "../components/partner/dashboard/PartnerActivityMetrics";
import PartnerHeader from "../components/partner/dashboard/PartnerHeader";
import PartnerReferralsTab from "../components/partner/dashboard/PartnerReferralsTab";
import PartnerCouponsTab from "../components/partner/dashboard/PartnerCouponsTab";
import CouponDetailsDialog from "../components/partner/dashboard/CouponDetailsDialog";
import {
  fetchPartnerWorkspaceSnapshot,
  fetchPartnerReferralsPage,
  PartnerWorkspaceApiError,
} from "../lib/services/partner-workspace.service";

async function runUiTests() {
  console.log("=============================================================================");
  console.log("PHASE P4: PARTNER WORKSPACE & SHELL NAVIGATION UI TESTS");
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

  await test("1. Partner sidebar navigation isolates Partner-Only vs Expert+Partner & query active match", () => {
    const modeANav = resolveSidebarNavigationSections({
      role: "partner",
      isPartner: true,
      partnerStatus: "active",
      partnerDashboardEligible: true,
      availableDashboards: ["partner"],
      isExpert: false,
    });
    const modeAMainLabels = modeANav.mainItems.map((i) => i.label);
    const modeASecondaryLabels = modeANav.secondaryItems.map((i) => i.label);
    assert(modeAMainLabels.includes("Overview"));
    assert(modeAMainLabels.includes("Referrals"));
    assert(modeAMainLabels.includes("Coupons"));
    assert(modeAMainLabels.includes("Performance"));
    assert(modeAMainLabels.includes("Earnings Ledger"));
    assert(modeASecondaryLabels.includes("Profile & Security"));
    assert.strictEqual(
      modeASecondaryLabels.includes("Expert Studio"),
      false,
      "Mode A Partner-Only must NOT see Expert Studio switcher"
    );

    const modeBNav = resolveSidebarNavigationSections({
      role: "partner",
      isPartner: true,
      partnerStatus: "active",
      partnerDashboardEligible: true,
      availableDashboards: ["expert", "partner"],
      isExpert: true,
    });
    assert.strictEqual(
      modeBNav.secondaryItems.some(
        (i) => i.label === "Expert Studio" && i.href === "/expert/dashboard"
      ),
      true,
      "Mode B Expert+Partner must see Expert Studio link"
    );

    // Query active matching
    assert.strictEqual(getNavigationConfig("partner").length, 6);
    assert.strictEqual(isDashboardNavItemActive("/partner", "", "/partner"), true);
    assert.strictEqual(isDashboardNavItemActive("/partner", "tab=referrals", "/partner"), false);
    assert.strictEqual(
      isDashboardNavItemActive("/partner", "tab=referrals", "/partner?tab=referrals"),
      true
    );
    assert.strictEqual(
      isDashboardNavItemActive("/partner", "tab=coupons", "/partner?tab=referrals"),
      false
    );
  });

  await test("2. Navigation preserves UserRole contract & HeaderActions hides wallet widget on Partner role", () => {
    const navConfigSource = fs.readFileSync(
      path.resolve(__dirname, "../components/dashboard/navigationConfig.ts"),
      "utf8"
    );
    assert(
      navConfigSource.includes('export type UserRole = "student" | "aspirant" | "expert" | "admin";'),
      "UserRole union must remain unchanged"
    );

    const headerActionsSource = fs.readFileSync(
      path.resolve(__dirname, "../components/dashboard/header/HeaderActions.tsx"),
      "utf8"
    );
    assert(
      headerActionsSource.includes('const isPartnerShell = role.toLowerCase() === "partner";') &&
        headerActionsSource.includes("{!isPartnerShell && ("),
      "Partner header must exclude user wallet widget per POL-019/POL-025"
    );

    const shellSource = fs.readFileSync(
      path.resolve(__dirname, "../components/dashboard/layout/DashboardShell.tsx"),
      "utf8"
    );
    assert(
      shellSource.includes("resolveSidebarNavigationSections("),
      "Mobile drawer must reuse resolveSidebarNavigationSections for desktop/mobile parity"
    );
    assert(
      shellSource.includes("<Suspense fallback={null}>"),
      "Shared shell searchParams reader must be wrapped in Suspense"
    );
  });

  await test("3. PartnerActivityMetrics renders honest metrics without fake ₹0.00 wallet balances or custom SVG", () => {
    const html = renderToStaticMarkup(
      React.createElement(PartnerActivityMetrics, {
        partner: {
          id: "p-1",
          partnerCode: "PTR_REAL",
          displayName: "Dr. Kavita",
          contactEmail: "kavita@prefix4mock.com",
          contactPhone: null,
          sharePercentage: 15,
          status: "active",
          createdAt: "2026-06-01T00:00:00.000Z",
        },
        coupons: [
          {
            id: "assign-1",
            partner_id: "p-1",
            coupon_id: "c-1",
            assigned_at: "2026-06-01T00:00:00.000Z",
            coupon_code: "KAVITA15",
            discount_type: "percentage",
            discount_value: 15,
            coupon_status: "active",
            times_redeemed: 9,
          },
        ],
        referralMetrics: {
          summary: {
            referralCode: "REF-PTRREAL",
            totalClicks: 120,
            totalSignups: 18,
            conversionRatePercent: 15,
          },
          attributions: [],
          total: 18,
          page: 1,
          limit: 15,
        },
        performanceSummary: {
          partnerId: "p-1",
          assignedCouponsCount: 1,
          totalAttributedOrders: 0,
          lifetimeEarnedPaise: "0",
          pendingEarningsPaise: "0",
          paidEarningsPaise: "0",
          attributionOperational: false,
        },
      })
    );

    assert(html.includes("120"), "Renders total clicks");
    assert(html.includes("Attributed Signups"), "Renders attributed signups label");
    assert(html.includes("18"), "Renders attributed signups count");
    assert(html.includes("15.00% click-to-signup rate"), "Renders conversion rate");
    assert(html.includes("9 redemptions recorded"), "Renders coupon redemptions");
    assert(
      html.includes("Separate Partner Earnings Policy (POL-019 / POL-025)"),
      "Displays POL-019/POL-025 policy notice"
    );
    assert(
      html.includes("Earnings Ledger Not Activated"),
      "Displays honest inactive ledger status pill"
    );
    assert(!html.includes("₹0.00"), "Must not display misleading ₹0.00 wallet balances");
    assert(!html.includes("Withdrawable Balance"), "Must not show fake withdrawable balance");
  });

  await test("4. PartnerHeader, PartnerReferralsTab, PartnerCouponsTab & CouponDetailsDialog render P4 real data", () => {
    const headerHtml = renderToStaticMarkup(
      React.createElement(PartnerHeader, {
        partner: {
          id: "p-1",
          partnerCode: "PTR_EXPERT",
          displayName: "Prof. Nair",
          contactEmail: "nair@prefix4mock.com",
          contactPhone: null,
          sharePercentage: 12,
          status: "active",
          createdAt: "2026-06-01T00:00:00.000Z",
        },
        mode: "expert_partner",
        onBackToExpert: () => {},
        onRefresh: () => {},
      })
    );
    assert(headerHtml.includes("Refresh"));
    assert(headerHtml.includes("Back to Expert Studio"));

    const referralsHtml = renderToStaticMarkup(
      React.createElement(PartnerReferralsTab, {
        partner: {
          id: "p-1",
          partnerCode: "PTR_EXPERT",
          displayName: "Prof. Nair",
          contactEmail: "nair@prefix4mock.com",
          contactPhone: null,
          sharePercentage: 12,
          status: "active",
          createdAt: "2026-06-01T00:00:00.000Z",
        },
        coupons: [],
        onCopyCode: () => {},
        onCopyMessage: () => {},
        onNativeShare: () => {},
        copiedCode: null,
        referralIdentity: {
          hasReferralCode: true,
          referralCode: {
            id: "rc-1",
            code: "REF-PTREXPERT",
            status: "active",
            click_count: 50,
            signup_count: 5,
            created_at: "2026-06-01T00:00:00.000Z",
          },
          referralLink: "https://prefix4mock.com/join?ref=REF-PTREXPERT",
        },
        partnerReferrals: {
          summary: {
            referralCode: "REF-PTREXPERT",
            totalClicks: 50,
            totalSignups: 5,
            conversionRatePercent: 10,
          },
          attributions: [
            {
              id: "att-1",
              referralCode: "REF-PTREXPERT",
              status: "attributed",
              capturedAt: "2026-06-05T10:00:00.000Z",
              attributedAt: "2026-06-05T10:05:00.000Z",
              maskedUser: "ra***@gmail.com",
            },
          ],
          total: 1,
          page: 1,
          limit: 15,
        },
      })
    );
    assert(referralsHtml.includes("ra***@gmail.com"), "Renders privacy-masked attributed student");
    assert(referralsHtml.includes("REF-PTREXPERT"), "Renders canonical referral code");
    assert(referralsHtml.includes("10%"), "Renders conversion rate");

    const sampleCoupon = {
      id: "a-1",
      partner_id: "p-1",
      coupon_id: "c-1",
      assigned_at: "2026-06-01T00:00:00.000Z",
      coupon_code: "NAIR20",
      discount_type: "percentage",
      discount_value: 20,
      coupon_status: "active",
      usage_limit: 100,
      per_user_limit: 1,
      starts_at: "2026-06-01T00:00:00.000Z",
      ends_at: "2026-12-31T00:00:00.000Z",
      times_redeemed: 12,
      display_title: "NEET Crash Batch Promo",
    };

    const couponsHtml = renderToStaticMarkup(
      React.createElement(PartnerCouponsTab, {
        coupons: [sampleCoupon],
        onCopyCode: () => {},
        onCopyMessage: () => {},
        onNativeShare: () => {},
        onViewDetails: () => {},
        copiedCode: null,
      })
    );
    assert(couponsHtml.includes("NAIR20"));
    assert(couponsHtml.includes("12 / 100 used"));
    assert(couponsHtml.includes("NEET Crash Batch Promo"));

    const dialogHtml = renderToStaticMarkup(
      React.createElement(CouponDetailsDialog, {
        coupon: sampleCoupon,
        isOpen: true,
        onClose: () => {},
        onCopyCode: () => {},
        onCopyMessage: () => {},
        copiedCode: null,
      })
    );
    assert(dialogHtml.includes("12 used / 100 max"));
    assert(dialogHtml.includes("Validity Window"));
  });

  await test("5. partner-workspace.service sends no-store credentials & handles 401/403/503 fail-closed", async () => {
    const calledUrls: Array<{ url: string; cache: any; credentials: any }> = [];
    const mockFetchOk = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calledUrls.push({ url, cache: init?.cache, credentials: init?.credentials });

      if (url.includes("/api/partner/profile")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: "p1",
              partnerCode: "PTR1",
              displayName: "Partner One",
              contactEmail: "p1@prefix4mock.com",
              contactPhone: null,
              sharePercentage: 10,
              status: "active",
              createdAt: "2026-06-01T00:00:00.000Z",
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/partner/coupons")) {
        return new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
      }
      if (url.includes("/api/partner/performance-summary")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { partnerId: "p1", attributionOperational: false },
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/referrals/me")) {
        return new Response(JSON.stringify({ success: true, data: { hasReferralCode: false } }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({ success: false, error: "Temporary attribution failure" }),
        { status: 500 }
      );
    }) as typeof fetch;

    const snap = await fetchPartnerWorkspaceSnapshot({ fetcher: mockFetchOk });
    assert.strictEqual(calledUrls.length, 5);
    assert(
      calledUrls.every((c) => c.cache === "no-store" && c.credentials === "include"),
      "All workspace GETs must use cache: no-store & credentials: include"
    );
    assert.strictEqual(snap.profile?.partnerCode, "PTR1");
    assert.strictEqual(snap.referralsError, "Temporary attribution failure");

    const snapPaused = await fetchPartnerWorkspaceSnapshot({
      fetcher: (async (input: RequestInfo | URL) => {
        if (String(input).includes("/api/partner/profile")) {
          return new Response(
            JSON.stringify({ success: false, error: "Partner access is paused." }),
            { status: 403 }
          );
        }
        return new Response(JSON.stringify({ success: false }), { status: 403 });
      }) as typeof fetch,
    });
    assert.strictEqual(snapPaused.restrictedStatus, "paused");

    let threw401 = false;
    try {
      await fetchPartnerWorkspaceSnapshot({
        fetcher: (async () =>
          new Response(JSON.stringify({ success: false, error: "Unauthorized" }), {
            status: 401,
          })) as typeof fetch,
      });
    } catch (err) {
      threw401 = err instanceof PartnerWorkspaceApiError && err.status === 401;
    }
    assert.strictEqual(threw401, true, "401 must throw PartnerWorkspaceApiError");

    let threwPageErr = false;
    try {
      await fetchPartnerReferralsPage(2, 15, {
        fetcher: (async () =>
          new Response(JSON.stringify({ success: false, error: "Forbidden" }), {
            status: 403,
          })) as typeof fetch,
      });
    } catch (err) {
      threwPageErr = err instanceof PartnerWorkspaceApiError && err.status === 403;
    }
    assert.strictEqual(threwPageErr, true);
  });

  await test("6. Route guard, Suspense & Mode A/B source invariants hold across P4 components", () => {
    const bridgeSource = fs.readFileSync(
      path.resolve(__dirname, "../components/partner/PartnerWorkspaceBridgeClient.tsx"),
      "utf8"
    );
    assert(bridgeSource.includes("<DashboardShell"), "Bridge wraps PartnerDashboardView in DashboardShell");
    assert(bridgeSource.includes('router.replace("/login?redirect=/partner")'));
    assert(bridgeSource.includes('mode={isExpert ? "expert_partner" : "partner_only"}'));

    const pageSource = fs.readFileSync(
      path.resolve(__dirname, "../app/partner/page.tsx"),
      "utf8"
    );
    assert(pageSource.includes("<Suspense"), "/partner page wraps client workspace in Suspense");

    const viewSource = fs.readFileSync(
      path.resolve(__dirname, "../components/partner/dashboard/PartnerDashboardView.tsx"),
      "utf8"
    );
    const perfTabSource = fs.readFileSync(
      path.resolve(__dirname, "../components/partner/dashboard/PartnerPerformanceTab.tsx"),
      "utf8"
    );
    assert(viewSource.includes("AbortController"), "Uses AbortController to prevent stale overwrites");
    assert(
      viewSource.includes("<PartnerPerformanceTab") && perfTabSource.includes("POL-019 / POL-025"),
      "States wallet/ledger isolation boundary"
    );
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runUiTests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
