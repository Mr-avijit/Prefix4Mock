import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { resolveSidebarNavigationSections } from "../components/dashboard/sidebar/SidebarNavigation";
import { AdminFinancialOperationsWorkspace } from "../components/admin/financial-operations/AdminFinancialOperationsClient";
import { AdminPartnerKycConsole } from "../components/admin/partners/kyc/AdminPartnerKycClient";
import {
  PAYOUT_KYC_VIEW_CAPABILITY,
  PAYOUT_READ_CAPABILITY,
  PAYOUT_RECONCILE_CAPABILITY,
} from "../lib/auth/payoutPermissions";
import {
  AdminKycApiError,
  fetchAdminKycQueue,
} from "../lib/services/admin-partner-kyc.service";
import { AdminFinancialOpsApiError } from "../lib/services/admin-financial-operations.service";

async function runP13FrontendTests() {
  console.log("=============================================================================");
  console.log("PHASE P13: ADMIN SIDEBAR CLEANUP & 503/ROUTE PROTECTION UI TESTS");
  console.log("=============================================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}: ${err?.message || err}`);
      failed++;
    }
  }

  // 1. Both Desktop & Mobile Admin sidebars exclude Financial Ops & Partner KYC for ALL capability sets
  await test("1. Desktop & Mobile Admin sidebars omit Financial Ops and Partner KYC across all roles", () => {
    const capSets: Array<readonly string[] | undefined> = [
      undefined,
      [],
      [PAYOUT_READ_CAPABILITY, "PAYOUT_SETTLE"],
      [PAYOUT_READ_CAPABILITY, PAYOUT_RECONCILE_CAPABILITY, PAYOUT_KYC_VIEW_CAPABILITY],
      ["PAYOUT_READ", "PAYOUT_KYC_VIEW", "PAYOUT_APPROVE", "PAYOUT_SETTLE", "PAYOUT_REVERSE"],
    ];

    for (const role of ["admin", "expert", "partner", "student", "aspirant"]) {
      for (const payoutCapabilities of capSets) {
        const nav = resolveSidebarNavigationSections({
          role,
          payoutCapabilities,
          isPartner: true,
          isExpert: true,
          partnerStatus: "active",
          partnerDashboardEligible: true,
          availableDashboards: ["admin", "expert", "partner"],
        });
        const allItems = [...nav.mainItems, ...nav.secondaryItems];
        assert.strictEqual(
          allItems.some((i) => i.href === "/admin/financial-operations" || i.label === "Financial Ops"),
          false,
          `Financial Ops leaked into ${role} sidebar`
        );
        assert.strictEqual(
          allItems.some((i) => i.href === "/admin/partners/kyc" || i.label === "Partner KYC"),
          false,
          `Partner KYC leaked into ${role} sidebar`
        );
      }
    }

    // Confirm DashboardShell reuses resolveSidebarNavigationSections for mobile drawer cleanly with intact Admin items
    const shellSource = fs.readFileSync(
      path.resolve(__dirname, "../components/dashboard/layout/DashboardShell.tsx"),
      "utf8"
    );
    assert.ok(shellSource.includes("resolveSidebarNavigationSections("));

    const adminNav = resolveSidebarNavigationSections({ role: "admin", payoutCapabilities: [] });
    assert.ok(adminNav.mainItems.some((i) => i.href === "/admin/dashboard"));
    assert.ok(adminNav.secondaryItems.some((i) => i.href === "/admin/system"));
  });

  // 2. Direct /admin/financial-operations route stays protected & renders real 200 overview cleanly
  await test("2. /admin/financial-operations remains protected (403) & renders live authorized overview (200)", () => {
    const restrictedHtml = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [],
        initialError: new AdminFinancialOpsApiError("Forbidden: Insufficient payout permissions", 403),
      })
    );
    assert.ok(restrictedHtml.includes("Admin Financial Operations Access Restricted"));

    const okHtml = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [PAYOUT_READ_CAPABILITY],
        initialOverview: {
          generatedAt: "2026-12-07T12:30:00.000Z",
          readOnly: true,
          payoutExecutionActive: false,
          kycMutationsActive: false,
          partners: { total: 0, active: 0, paused: 0, suspended: 0, terminated: 0 },
          kycSummary: {
            visible: false,
            requiredCapability: "PAYOUT_KYC_VIEW",
            pendingReview: null,
            verified: null,
            rejected: null,
            unverified: null,
            bankVerified: null,
            bankPending: null,
          },
          recordedLedger: {
            available: true,
            totalEntries: 0,
            totalEarnedPaise: "0",
            statusBreakdown: {
              pending: { count: 0, paise: "0" },
              available: { count: 0, paise: "0" },
              reserved: { count: 0, paise: "0" },
              paid: { count: 0, paise: "0" },
              reversed: { count: 0, paise: "0" },
              disputed: { count: 0, paise: "0" },
            },
          },
          reconciliationSummary: {
            available: true,
            openDiscrepanciesCount: 0,
            criticalAlertsCount: 0,
            lastRunAt: null,
            lastRunStatus: null,
          },
          policyReadiness: {
            totalPolicies: 30,
            approvedPolicies: 0,
            pendingReviewPolicies: 30,
            allPoliciesLocked: true,
            commissionApprovalStatus: "unapproved",
            blockingReasons: ["Policies remain unapproved"],
          },
          unavailableData: [],
        },
      })
    );
    assert.ok(okHtml.includes("Financial Operations"));
    assert.ok(!okHtml.includes("Rate limiter service temporarily unavailable"));
  });

  // 3. Direct /admin/partners/kyc preserves 403/503 distinctions & renders clean empty/authorized states
  await test("3. /admin/partners/kyc distinguishes 503 rate-limit errors, enforces 403, & renders 200 queue", async () => {
    await assert.rejects(
      () =>
        fetchAdminKycQueue(
          { page: 1, limit: 20 },
          {
            fetcher: async () =>
              new Response(
                JSON.stringify({
                  success: false,
                  error: "Rate limiter database connection unavailable.",
                  code: "RATE_LIMIT_EXCEEDED",
                }),
                { status: 503, headers: { "content-type": "application/json" } }
              ),
          }
        ),
      (err: any) => err instanceof AdminKycApiError && err.status === 503 && err.message.includes("Rate limiter")
    );

    const kycDeniedHtml = renderToStaticMarkup(
      React.createElement(AdminPartnerKycConsole, {
        payoutCapabilities: [PAYOUT_READ_CAPABILITY],
        initialError: new AdminKycApiError("Forbidden", 403),
      })
    );
    assert.ok(kycDeniedHtml.includes("PAYOUT_KYC_VIEW") || kycDeniedHtml.includes("Restricted") || kycDeniedHtml.includes("Access"));

    const kycOkHtml = renderToStaticMarkup(
      React.createElement(AdminPartnerKycConsole, {
        payoutCapabilities: [PAYOUT_KYC_VIEW_CAPABILITY],
        initialQueueData: {
          items: [],
          pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
          filters: { kycStatus: null, bankVerificationStatus: null, preferredMethod: null },
        },
      })
    );
    assert.ok(kycOkHtml.includes("No Partner KYC Profiles Found"));
    assert.ok(!kycOkHtml.includes("Service Temporarily Unavailable"));
  });

  console.log(`\nPhase P13 Frontend Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runP13FrontendTests().catch((e) => {
  console.error(e);
  process.exit(1);
});
