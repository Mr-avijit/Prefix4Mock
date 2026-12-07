import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminFinancialOperationsWorkspace } from "../components/admin/financial-operations/AdminFinancialOperationsClient";
import {
  PAYOUT_KYC_VIEW_CAPABILITY,
  PAYOUT_READ_CAPABILITY,
  PAYOUT_RECONCILE_CAPABILITY,
} from "../lib/auth/payoutPermissions";
import {
  AdminBillingIntegrityData,
  AdminFinancialOpsApiError,
  AdminFinancialOverviewData,
  fetchAdminFinancialBillingIntegrity,
} from "../lib/services/admin-financial-operations.service";

const SAMPLE_OVERVIEW: AdminFinancialOverviewData = {
  generatedAt: "2026-12-07T06:00:00.000Z",
  readOnly: true,
  payoutExecutionActive: false,
  kycMutationsActive: false,
  partners: { total: 2, active: 2, paused: 0, suspended: 0, terminated: 0 },
  kycSummary: {
    visible: true,
    requiredCapability: "PAYOUT_KYC_VIEW",
    pendingReview: 1,
    verified: 1,
    rejected: 0,
    unverified: 0,
    bankVerified: 1,
    bankPending: 1,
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
    commissionApprovalStatus: "pending_review",
    blockingReasons: ["Commission & tax policies await sign-off."],
  },
  unavailableData: [],
};

const SAMPLE_BILLING_DATA: AdminBillingIntegrityData = {
  generatedAt: "2026-12-07T06:15:00.000Z",
  readOnly: true,
  autoRepairPerformed: false,
  taxGovernanceStatus: "BLOCKED_PENDING_POLICY",
  taxGovernanceNote:
    "GST invoice classification, seller GSTIN, and SAC rules are blocked/unavailable pending approval of POL-029, POL-030, and BDR-08.",
  summary: {
    overallStatus: "FAILED",
    invoicesChecked: 2,
    paymentsChecked: 2,
    refundsChecked: 1,
    healthyInvoices: 1,
    flaggedInvoices: 1,
    openFindingsCount: 2,
    criticalCount: 1,
    warningCount: 0,
    infoCount: 1,
    grossBilledPaise: "149900",
    totalRefundedPaise: "50000",
  },
  paymentRefundConsistency: {
    status: "FAILED",
    paidPaymentsMissingInvoice: 0,
    duplicateInvoicePaymentLinks: 0,
    duplicateInvoiceNumbers: 0,
    invoicePaymentMismatches: 1,
    refundOverflows: 0,
    refundStatusMismatches: 0,
    refundReversalGaps: 0,
  },
  auditIntegrity: {
    status: "PASSED",
    streamsChecked: 6,
    passedCount: 5,
    failedCount: 0,
    blockedCount: 1,
    notVerifiedCount: 0,
    totalAnomalies: 0,
    checks: [
      {
        stream: "platform_audit_logs",
        tableName: "audit_logs",
        status: "PASSED",
        rowCount: 12,
        latestEventAt: "2026-12-07T06:00:00.000Z",
        appendOnlyTriggerVerified: false,
        rlsEnabled: true,
        anomaliesDetected: 0,
        notes: "Platform audit records verified without sensitive leakage.",
      },
      {
        stream: "partner_kyc_audit_logs",
        tableName: "partner_kyc_audit_logs",
        status: "BLOCKED",
        rowCount: null,
        latestEventAt: null,
        appendOnlyTriggerVerified: true,
        rlsEnabled: true,
        anomaliesDetected: 0,
        notes: "Requires PAYOUT_KYC_VIEW capability; omitted under least-privilege RBAC.",
      },
    ],
    findings: [],
  },
  appliedFilters: {
    status: "all",
    integrityStatus: "all",
    findingCode: "all",
    severity: "all",
    search: "",
    page: 1,
    limit: 20,
  },
  pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
  invoices: [
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      invoiceNumber: "PRFX-2026-000101",
      planName: "Annual Mock Series",
      userRef: "usr_11111111",
      maskedEmail: "aa***@example.com",
      paymentId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      gateway: "razorpay",
      gatewayPaymentRef: "pay_101",
      paymentMethod: "upi",
      amountPaise: "99900",
      discountPaise: "0",
      gstPaise: "15239",
      finalAmountPaise: "99900",
      refundedPaise: "0",
      couponCode: null,
      invoiceStatus: "paid",
      paymentStatus: "paid",
      invoiceDate: "2026-12-01T10:00:00.000Z",
      integrityStatus: "PASSED",
      findingCodes: [],
      taxClassificationStatus: "BLOCKED",
    },
    {
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      invoiceNumber: "PRFX-2026-000102",
      planName: "Booster Pack",
      userRef: "usr_22222222",
      maskedEmail: "ro***@example.com",
      paymentId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      gateway: "mock",
      gatewayPaymentRef: "pay_102",
      paymentMethod: "card",
      amountPaise: "50000",
      discountPaise: "0",
      gstPaise: "0",
      finalAmountPaise: "50000",
      refundedPaise: "50000",
      couponCode: null,
      invoiceStatus: "paid",
      paymentStatus: "refunded",
      invoiceDate: "2026-12-02T10:00:00.000Z",
      integrityStatus: "FAILED",
      findingCodes: ["INVOICE_PAYMENT_STATUS_MISMATCH"],
      taxClassificationStatus: "BLOCKED",
    },
  ],
  findings: [
    {
      code: "INVOICE_PAYMENT_STATUS_MISMATCH",
      severity: "critical",
      entityType: "invoice",
      recordRef: "invoice:PRFX-2026-000102",
      invoiceId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      paymentId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      expectedCondition: "Compatible payment and invoice statuses",
      actualCondition: "payment.status=refunded, invoice.status=paid",
      differencePaise: "0",
      detectedAt: "2026-12-07T06:15:00.000Z",
    },
  ],
  unavailableData: [],
};

async function runP9UiTests() {
  console.log("=============================================================================");
  console.log("PHASE P9: ADMIN BILLING, INVOICE & AUDIT INTEGRITY UI TESTS");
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

  await test("1. Billing & Invoices tab integrates inside AdminFinancialOperationsWorkspace with explicit PASSED/FAILED/BLOCKED states & masked PII", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [PAYOUT_READ_CAPABILITY, PAYOUT_RECONCILE_CAPABILITY],
        initialTab: "billing",
        initialOverview: SAMPLE_OVERVIEW,
        initialBillingIntegrity: SAMPLE_BILLING_DATA,
      })
    );

    assert(html.includes("Billing &amp; Invoices"));
    assert(html.includes("Billing, Invoice &amp; Audit Integrity (Read-Only"));
    assert(html.includes("POL-029"));
    assert(html.includes("PRFX-2026-000101"));
    assert(html.includes("aa***@example.com"));
    assert(html.includes("PASSED"));
    assert(html.includes("FAILED"));
    assert(html.includes("BLOCKED"));
    assert(html.includes("INVOICE_PAYMENT_STATUS_MISMATCH"));
    assert(
      html.includes(
        "/api/admin/financial-operations/billing-integrity/invoices/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/pdf"
      )
    );
    assert(!/<button[^>]*>[^<]*(Auto-Repair|Approve Tax|Modify Policy)/i.test(html));
  });

  await test("2. Generic Admin lacking PAYOUT_READ is fail-closed blocked from Billing & Invoices UI", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [],
        initialTab: "billing",
        initialError: new AdminFinancialOpsApiError("Forbidden", 403),
      })
    );
    assert(html.includes("Admin Financial Operations Access Restricted"));
    assert(!html.includes("PRFX-2026-000101"));
  });

  await test("3. fetchAdminFinancialBillingIntegrity enforces no-store + include credentials & clean query params", async () => {
    const sectionSource = fs.readFileSync(
      path.resolve(
        __dirname,
        "../components/admin/financial-operations/AdminBillingIntegritySection.tsx"
      ),
      "utf8"
    );
    assert(!sectionSource.includes("localStorage"));
    assert(!sectionSource.includes("sessionStorage"));

    const origFetch = globalThis.fetch;
    try {
      let capturedUrl = "";
      let capturedInit: any = null;
      (globalThis as any).fetch = async (url: string, init: any) => {
        capturedUrl = url;
        capturedInit = init;
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: SAMPLE_BILLING_DATA }),
        };
      };

      const res = await fetchAdminFinancialBillingIntegrity({
        status: "paid",
        integrityStatus: "FAILED",
        page: 2,
        limit: 10,
      });

      assert.strictEqual(res.readOnly, true);
      assert.strictEqual(
        capturedUrl,
        "/api/admin/financial-operations/billing-integrity?status=paid&integrityStatus=FAILED&page=2&limit=10"
      );
      assert.strictEqual(capturedInit.cache, "no-store");
      assert.strictEqual(capturedInit.credentials, "include");
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runP9UiTests().catch((err) => {
  console.error("Fatal error running P9 UI tests:", err);
  process.exit(1);
});
