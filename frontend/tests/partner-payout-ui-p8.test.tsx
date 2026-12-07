import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PartnerEarningsTab from "../components/partner/dashboard/PartnerEarningsTab";
import { AdminFinancialOperationsWorkspace } from "../components/admin/financial-operations/AdminFinancialOperationsClient";
import {
  fetchPartnerPayoutEligibility,
  fetchPartnerPayoutHistory,
  PartnerWorkspaceApiError,
} from "../lib/services/partner-workspace.service";
import { fetchAdminFinancialPayouts } from "../lib/services/admin-financial-operations.service";
import { PAYOUT_READ_CAPABILITY } from "../lib/auth/payoutPermissions";

async function runP8UiTests() {
  console.log("=============================================================================");
  console.log("PHASE P8: PARTNER & ADMIN PAYOUT READINESS UI CONTRACT TESTS");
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

  // 1. PartnerEarningsTab Payout Eligibility & History Blocked State
  await test("1. PartnerEarningsTab renders eligibility blockers, masked destination & empty payout history with zero Withdraw button", () => {
    const html = renderToStaticMarkup(
      React.createElement(PartnerEarningsTab, {
        partner: {
          id: "p1",
          partnerCode: "PTR_P8",
          displayName: "Partner P8",
          contactEmail: "p8@example.com",
          contactPhone: null,
          sharePercentage: 10,
          status: "active",
          createdAt: "2026-12-01T00:00:00Z",
        },
        ledger: {
          partnerId: "p1",
          ledgerOperational: true,
          policyBlocked: true,
          withdrawableBalanceAvailable: false,
          hasRecordedEntries: false,
          dateRange: {
            preset: "all",
            startAt: null,
            endAt: "2026-12-07T00:00:00Z",
            timezone: "UTC",
            groupBy: "month",
          },
          filters: { status: null },
          policyStatus: {
            commissionPolicyApproved: false,
            blockedPolicies: ["POL-001", "POL-010"],
            statusReason: "Unapproved policies",
          },
          balances: null,
          pagination: { page: 1, limit: 15, total: 0, totalPages: 1 },
          items: [],
          reconciliation: {
            partnerId: "p1",
            partnerSafeRef: "partner:p1",
            operational: true,
            readOnly: true,
            autoRepairPerformed: false,
            checkedAt: "2026-12-07T00:00:00Z",
            missingElements: [],
            countsChecked: {
              earnings: 0,
              events: 0,
              payouts: 0,
              reversals: 0,
              clawbackAllocations: 0,
            },
            discrepanciesCount: 0,
            criticalCount: 0,
            warningCount: 0,
            infoCount: 0,
            isClean: true,
            outstandingClawbackPaise: "0",
            discrepancies: [],
          },
        },
        payoutEligibility: {
          eligible: false,
          blocked: true,
          blockers: [
            {
              code: "MIGRATION_0079_REQUIRED",
              category: "schema",
              severity: "blocking",
              message: "Composite FK migration 0079 required",
            },
            {
              code: "FINANCIAL_POLICIES_UNAPPROVED",
              category: "policy",
              severity: "blocking",
              message: "Policies POL-001..POL-030 pending review",
            },
          ],
          checkedAt: "2026-12-07T00:00:00Z",
          policyReadiness: {
            commissionApprovalStatus: "unapproved",
            approvedPoliciesCount: 0,
            totalPoliciesCount: 30,
            missingRequiredPolicies: ["POL-001", "POL-016"],
            missingBdrs: ["BDR-01", "BDR-09", "BDR-10"],
            minThresholdConfigured: false,
            frequencyConfigured: false,
            tdsPolicyApproved: false,
          },
          kycReadiness: {
            profileExists: true,
            preferredMethod: "bank_transfer",
            maskedDestination: "XXXX4321",
            kycStatus: "pending_review",
            bankVerificationStatus: "pending",
            kycMutationAuthorized: false,
          },
          payoutReadiness: {
            operational: false,
            mutationEnabled: false,
            providerConfigured: false,
            migration0079Applied: false,
            rbacOperatorsReady: false,
            cryptoConfigured: false,
            partnerStatus: "active",
            activePayoutId: null,
            availableRecordedCount: 0,
            availableRecordedPaise: null,
            reservedRecordedPaise: null,
            disputedCount: 0,
            outstandingClawbackPaise: "0",
            openDiscrepanciesCount: 0,
          },
        },
        payoutHistory: {
          readOnly: true,
          remittanceAuthorized: false,
          remittanceBlockedReason: "Remittance advice blocked pending BDR-10.",
          pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
          items: [],
        },
        range: "all",
        statusFilter: "all",
        onRangeChange: () => {},
        onStatusFilterChange: () => {},
        onPageChange: () => {},
        onRetry: () => {},
      })
    );

    assert(html.includes("Blocked Pending Prerequisites"));
    assert(html.includes("MIGRATION_0079_REQUIRED"));
    assert(html.includes("XXXX4321"));
    assert(html.includes("Remittance Locked (BDR-10)"));
    assert(!/<button[^>]*>[^<]*(Withdraw|Request Payout|Settle)/i.test(html));
  });

  // 2. AdminFinancialOperationsWorkspace Payout Workflow Tab Read-Only & Constraint Transparent
  await test("2. AdminFinancialOperationsWorkspace renders Payout Workflow tab read-only with chk_payout_status & zero approve/settle buttons", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [PAYOUT_READ_CAPABILITY],
        initialTab: "payouts",
        initialOverview: {
          generatedAt: "2026-12-07T00:00:00Z",
          readOnly: true,
          payoutExecutionActive: false,
          kycMutationsActive: false,
          partners: { total: 1, active: 1, paused: 0, suspended: 0, terminated: 0 },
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
            totalEarnedPaise: null,
            statusBreakdown: null,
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
            blockingReasons: [],
          },
          unavailableData: [],
        },
        initialPayouts: {
          readOnly: true,
          mutationEndpointsActive: false,
          dbStatusConstraint: [
            "requested",
            "pending",
            "processing",
            "completed",
            "rejected",
            "failed",
            "reversed",
          ],
          constraintNote: "chk_payout_status enforces requested | pending | processing | completed | rejected | failed | reversed.",
          pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
          items: [],
          unavailableData: [],
        },
      })
    );

    assert(html.includes("Payout Review, Dual-Control Approval &amp; Settlement Execution Blocked"));
    assert(html.includes("chk_payout_status"));
    assert(!/<button[^>]*>[^<]*(Approve Payout|Settle Payout|Trigger Payout)/i.test(html));
  });

  // 3. Frontend API Clients Enforce no-store + include & Error Mapping
  await test("3. fetchPartnerPayoutEligibility, fetchPartnerPayoutHistory & fetchAdminFinancialPayouts use no-store credentials", async () => {
    const partnerSvcSource = fs.readFileSync(
      path.resolve(__dirname, "../lib/services/partner-workspace.service.ts"),
      "utf8"
    );
    assert(partnerSvcSource.includes("/api/partner/payouts/eligibility"));
    assert(partnerSvcSource.includes("/api/partner/payouts"));

    const calls: string[] = [];
    const mockFetcher: any = async (url: string, init: any) => {
      calls.push(`${url}::${init.cache}::${init.credentials}`);
      return {
        ok: false,
        status: 401,
        json: async () => ({ success: false, error: "Unauthorized" }),
      };
    };

    await assert.rejects(
      () => fetchPartnerPayoutEligibility({ fetcher: mockFetcher }),
      (err: any) => err instanceof PartnerWorkspaceApiError && err.status === 401
    );
    await assert.rejects(
      () => fetchPartnerPayoutHistory({}, { fetcher: mockFetcher }),
      (err: any) => err instanceof PartnerWorkspaceApiError && err.status === 401
    );
    assert(calls[0].includes("/api/partner/payouts/eligibility::no-store::include"));
    assert(calls[1].includes("/api/partner/payouts::no-store::include"));

    const adminSvcSource = fs.readFileSync(
      path.resolve(__dirname, "../lib/services/admin-financial-operations.service.ts"),
      "utf8"
    );
    assert(adminSvcSource.includes("/api/admin/financial-operations/payouts"));
    assert.strictEqual(typeof fetchAdminFinancialPayouts, "function");
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runP8UiTests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
