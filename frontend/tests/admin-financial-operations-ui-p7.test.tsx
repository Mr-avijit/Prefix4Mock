import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { resolveSidebarNavigationSections } from "../components/dashboard/sidebar/SidebarNavigation";
import {
  hasAnyFinancialOpsPermission,
  hasPayoutKycViewPermission,
  hasPayoutReconcilePermission,
  PAYOUT_KYC_VIEW_CAPABILITY,
  PAYOUT_READ_CAPABILITY,
  PAYOUT_RECONCILE_CAPABILITY,
} from "../lib/auth/payoutPermissions";
import { AdminFinancialOperationsWorkspace } from "../components/admin/financial-operations/AdminFinancialOperationsClient";
import {
  AdminFinancialAuditHistoryData,
  AdminFinancialOpsApiError,
  AdminFinancialOverviewData,
  AdminFinancialPoliciesData,
  AdminFinancialReconData,
  AdminKycWorkflowReadinessData,
  fetchAdminFinancialOverview,
} from "../lib/services/admin-financial-operations.service";

const SAMPLE_OVERVIEW_FULL: AdminFinancialOverviewData = {
  generatedAt: "2026-12-07T05:00:00.000Z",
  readOnly: true,
  payoutExecutionActive: false,
  kycMutationsActive: false,
  partners: { total: 4, active: 3, paused: 1, suspended: 0, terminated: 0 },
  kycSummary: {
    visible: true,
    requiredCapability: "PAYOUT_KYC_VIEW",
    pendingReview: 2,
    verified: 1,
    rejected: 1,
    unverified: 0,
    bankVerified: 1,
    bankPending: 2,
  },
  recordedLedger: {
    available: true,
    totalEntries: 0,
    totalEarnedPaise: null,
    statusBreakdown: null,
  },
  reconciliationSummary: {
    available: true,
    openDiscrepanciesCount: 1,
    criticalAlertsCount: 1,
    lastRunAt: "2026-12-07T04:00:00.000Z",
    lastRunStatus: "completed_with_discrepancies",
  },
  policyReadiness: {
    totalPolicies: 30,
    approvedPolicies: 0,
    pendingReviewPolicies: 30,
    allPoliciesLocked: true,
    commissionApprovalStatus: "unapproved",
    blockingReasons: [
      "30 of 30 canonical financial policies (POL-001..POL-030) await business/legal sign-off.",
    ],
  },
  unavailableData: [],
};

const SAMPLE_POLICIES: AdminFinancialPoliciesData = {
  readOnly: true,
  total: 2,
  approvedCount: 0,
  items: [
    {
      id: "POL-021",
      policyKey: "POL_KYC_VERIFICATION_GATE",
      title: "KYC Verification Gate",
      category: "kyc_tax_compliance",
      categoryLabel: "KYC & Tax",
      description: "Mandatory KYC verification",
      status: "pending_review",
      risk: "critical",
      currentConfiguredValue: "Verified PAN & Bank before payout",
      recommendedValue: "Verified PAN & Bank before payout",
      requiredReviewerRoles: ["legal_reviewer", "compliance_officer"],
      requiredApprovalCount: 2,
      requiresExternalValidation: true,
      externalValidationType: "legal_counsel",
      parentPolicyIds: [],
      childPolicyIds: ["POL-022"],
      dependentFeatures: ["Partner KYC Verify / Reject Mutation Endpoints"],
      blockingReason: "Governance status is 'pending_review'.",
      approvalActionsEnabled: false,
    },
  ],
};

const SAMPLE_RECON: AdminFinancialReconData = {
  checkedAt: "2026-12-07T05:00:00.000Z",
  readOnly: true,
  autoRepairPerformed: false,
  partnerOptions: [
    {
      id: "20000000-0000-4000-8000-000000000011",
      partnerCode: "PARTNER_A",
      displayName: "Alpha Partner",
      status: "active",
    },
  ],
  selectedPartnerId: "20000000-0000-4000-8000-000000000011",
  appliedFilters: { code: "all", severity: "all", from: null, to: null },
  report: {
    partnerId: "20000000-0000-4000-8000-000000000011",
    partnerSafeRef: "PARTNER_A",
    operational: true,
    readOnly: true,
    autoRepairPerformed: false,
    checkedAt: "2026-12-07T05:00:00.000Z",
    missingElements: [],
    countsChecked: {
      earnings: 1,
      events: 1,
      payouts: 1,
      reversals: 0,
      clawbackAllocations: 0,
    },
    discrepanciesCount: 1,
    criticalCount: 1,
    warningCount: 0,
    infoCount: 0,
    isClean: false,
    outstandingClawbackPaise: "0",
    discrepancies: [
      {
        code: "PARTNER_OWNERSHIP_MISMATCH",
        severity: "critical",
        entityType: "earning",
        recordRef: "earn:60000000",
        expectedCondition: "Earning and payout share identical partner_id",
        actualCondition: "Cross-partner payout ownership detected",
        detectedAt: "2026-12-07T05:00:00.000Z",
      },
    ],
  },
  filteredDiscrepancies: [
    {
      code: "PARTNER_OWNERSHIP_MISMATCH",
      severity: "critical",
      entityType: "earning",
      recordRef: "earn:60000000",
      expectedCondition: "Earning and payout share identical partner_id",
      actualCondition: "Cross-partner payout ownership detected",
      detectedAt: "2026-12-07T05:00:00.000Z",
    },
  ],
  recentPersistedRuns: [],
  unavailableData: [],
};

const SAMPLE_KYC_READINESS: AdminKycWorkflowReadinessData = {
  readOnly: true,
  mutationEndpointsActive: false,
  twoActorVerificationEnabled: true,
  optionModel: "OPTION_B_TWO_ACTOR_VERIFICATION",
  requiredCapabilities: {
    view: "PAYOUT_KYC_VIEW",
    verify: "PAYOUT_KYC_VERIFY",
    reveal: "PAYOUT_KYC_REVEAL",
  },
  policyBlockers: [
    { id: "POL-021", title: "KYC Verification Gate", status: "pending_review", reason: "Pending approval" },
    { id: "POL-022", title: "Bank Account Verification", status: "pending_review", reason: "Pending approval" },
    { id: "BDR-07", title: "BDR-07", status: "unresolved", reason: "Unresolved" },
  ],
  workflowStages: [],
};

const SAMPLE_AUDIT: AdminFinancialAuditHistoryData = {
  readOnly: true,
  kycAuditIncluded: false,
  appliedFilters: { category: "all", partnerId: null },
  pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
  items: [
    {
      id: "rev-1",
      category: "payout",
      sourceTable: "partner_payout_audit_logs",
      partnerId: "20000000-0000-4000-8000-000000000011",
      partnerCode: "PARTNER_A",
      entityRef: "payout:50000000",
      action: "payout_reviewed",
      actorRole: "financial_reviewer",
      transitionSummary: "requested -> pending",
      reasonOrNotes: "Read-only audit check",
      requestId: null,
      createdAt: "2026-12-07T04:00:00.000Z",
    },
  ],
  unavailableSources: [],
};

async function runP7UiTests() {
  console.log("=============================================================================");
  console.log("PHASE P7: ADMIN FINANCIAL OPERATIONS UI & PERMISSION CONTRACT TESTS");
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

  // 1. Sidebar Permission Gating (Generic Admin vs SettlementOperator vs FinancialReviewer)
  await test("1. Sidebar & permission helpers deny Generic Admin financial nav & isolate PAYOUT_KYC_VIEW / PAYOUT_RECONCILE", () => {
    assert.strictEqual(hasAnyFinancialOpsPermission({ payoutCapabilities: [] }), false);
    assert.strictEqual(
      hasAnyFinancialOpsPermission({ payoutCapabilities: [PAYOUT_READ_CAPABILITY] }),
      true
    );
    assert.strictEqual(
      hasPayoutReconcilePermission({ payoutCapabilities: [PAYOUT_READ_CAPABILITY] }),
      false
    );
    assert.strictEqual(
      hasPayoutKycViewPermission({ payoutCapabilities: [PAYOUT_READ_CAPABILITY] }),
      false
    );

    const genericAdminNav = resolveSidebarNavigationSections({
      role: "admin",
      payoutCapabilities: [],
    });
    assert(!genericAdminNav.secondaryItems.some((i) => i.href === "/admin/financial-operations"));
    assert(!genericAdminNav.secondaryItems.some((i) => i.href === "/admin/partners/kyc"));

    const settlementOpNav = resolveSidebarNavigationSections({
      role: "admin",
      payoutCapabilities: [PAYOUT_READ_CAPABILITY, "PAYOUT_SETTLE"],
    });
    assert(!settlementOpNav.secondaryItems.some((i) => i.href === "/admin/financial-operations"));
    assert(!settlementOpNav.secondaryItems.some((i) => i.href === "/admin/partners/kyc"));

    const reviewerNav = resolveSidebarNavigationSections({
      role: "admin",
      payoutCapabilities: [
        PAYOUT_READ_CAPABILITY,
        PAYOUT_RECONCILE_CAPABILITY,
        PAYOUT_KYC_VIEW_CAPABILITY,
      ],
    });
    assert(!reviewerNav.secondaryItems.some((i) => i.href === "/admin/financial-operations"));
    assert(!reviewerNav.secondaryItems.some((i) => i.href === "/admin/partners/kyc"));
  });

  // 2. Denied Generic Admin Renders Access Restricted Alert Without Financial Data
  await test("2. Generic Admin lacking PAYOUT_READ renders explicit 403 fail-closed alert without overview metrics", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [],
        initialError: new AdminFinancialOpsApiError("Forbidden", 403),
      })
    );
    assert(html.includes("Admin Financial Operations Access Restricted"));
    assert(!html.includes("Partner Accounts"));
  });

  // 3. Overview Tab Honest Policy-Blocked State & Zero Fake Balances
  await test("3. Overview tab renders verified partner counts & policy blockers without fake ₹0.00 wallet balances or payout controls", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [PAYOUT_READ_CAPABILITY, PAYOUT_KYC_VIEW_CAPABILITY],
        initialTab: "overview",
        initialOverview: SAMPLE_OVERVIEW_FULL,
      })
    );
    assert(html.includes("Admin Financial Operations"));
    assert(html.includes("0 / 30"));
    assert(html.includes("No recorded partner_earnings accruals"));
    assert(html.includes("Pending KYC"));
    assert(!html.includes("Approve Policy"));
    assert(!html.includes("Auto-Repair"));
    assert(!html.includes("Trigger Payout"));
  });

  // 4. Reconciliation, Policies, KYC Readiness & Audit History Tabs
  await test("4. Reconciliation, Policy Readiness, KYC Readiness & Audit tabs integrate cleanly with read-only invariants", () => {
    const reconHtml = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [PAYOUT_READ_CAPABILITY, PAYOUT_RECONCILE_CAPABILITY],
        initialTab: "reconciliation",
        initialOverview: SAMPLE_OVERVIEW_FULL,
        initialReconciliation: SAMPLE_RECON,
      })
    );
    assert(reconHtml.includes("Read-Only • Zero Auto-Repair"));
    assert(reconHtml.includes("PARTNER_OWNERSHIP_MISMATCH"));
    assert(reconHtml.includes("earn:60000000"));
    assert(!/<button[^>]*>[^<]*(Auto-Repair|Repair Ledger)/i.test(reconHtml));

    const polHtml = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [PAYOUT_READ_CAPABILITY],
        initialTab: "policies",
        initialOverview: SAMPLE_OVERVIEW_FULL,
        initialPolicies: SAMPLE_POLICIES,
      })
    );
    assert(polHtml.includes("POL-021"));
    assert(polHtml.includes("pending_review"));
    assert(!/<button[^>]*>[^<]*Approve/i.test(polHtml));

    const kycHtml = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [PAYOUT_READ_CAPABILITY, PAYOUT_KYC_VIEW_CAPABILITY],
        initialTab: "kyc",
        initialOverview: SAMPLE_OVERVIEW_FULL,
        initialKycReadiness: SAMPLE_KYC_READINESS,
        initialLoading: false,
      })
    );
    assert(kycHtml.includes("OPTION_B_TWO_ACTOR_VERIFICATION"));
    assert(kycHtml.includes("POL-021"));
    assert(kycHtml.includes("BDR-07"));
    // Embedded KYC Console exists cleanly without fake approve/reject actions
    assert(!kycHtml.includes("Verify KYC"));
    assert(!kycHtml.includes("Reject KYC"));

    const auditHtml = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [PAYOUT_READ_CAPABILITY],
        initialTab: "audit",
        initialOverview: SAMPLE_OVERVIEW_FULL,
        initialAuditHistory: SAMPLE_AUDIT,
      })
    );
    assert(auditHtml.includes("KYC &amp; payout profile audit events are omitted"));
    assert(auditHtml.includes("payout:50000000"));
  });

  // 5. Client API Fetcher Enforces no-store Credentials & Maps 403/401 Cleanly
  await test("5. fetchAdminFinancialOverview enforces no-store + include credentials & client source omits PII/storage writes", async () => {
    const serviceSource = fs.readFileSync(
      path.resolve(__dirname, "../lib/services/admin-financial-operations.service.ts"),
      "utf8"
    );
    assert(serviceSource.includes('cache: "no-store"'));
    assert(serviceSource.includes('credentials: "include"'));
    assert(!serviceSource.includes("localStorage"));
    assert(!serviceSource.includes("sessionStorage"));

    const origFetch = globalThis.fetch;
    try {
      let capturedUrl = "";
      let capturedInit: any = null;
      (globalThis as any).fetch = async (url: string, init: any) => {
        capturedUrl = url;
        capturedInit = init;
        return {
          ok: false,
          status: 403,
          json: async () => ({
            success: false,
            error: "Forbidden: missing PAYOUT_READ",
            code: "INSUFFICIENT_PAYOUT_PERMISSION",
          }),
        };
      };

      await assert.rejects(
        () => fetchAdminFinancialOverview(),
        (err: any) =>
          err instanceof AdminFinancialOpsApiError &&
          err.status === 403 &&
          err.code === "INSUFFICIENT_PAYOUT_PERMISSION"
      );
      assert.strictEqual(capturedUrl, "/api/admin/financial-operations/overview");
      assert.strictEqual(capturedInit.cache, "no-store");
      assert.strictEqual(capturedInit.credentials, "include");
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runP7UiTests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
