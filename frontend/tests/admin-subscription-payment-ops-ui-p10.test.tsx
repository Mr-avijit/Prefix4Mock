import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminFinancialOperationsWorkspace } from "../components/admin/financial-operations/AdminFinancialOperationsClient";
import {
  PAYOUT_READ_CAPABILITY,
  PAYOUT_RECONCILE_CAPABILITY,
} from "../lib/auth/payoutPermissions";
import {
  AdminFinancialOpsApiError,
  AdminFinancialOverviewData,
  AdminSubscriptionOpsData,
  fetchAdminFinancialSubscriptionOps,
} from "../lib/services/admin-financial-operations.service";

const SAMPLE_OVERVIEW: AdminFinancialOverviewData = {
  generatedAt: "2026-12-07T06:30:00.000Z",
  readOnly: true,
  payoutExecutionActive: false,
  kycMutationsActive: false,
  partners: { total: 2, active: 2, paused: 0, suspended: 0, terminated: 0 },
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
    commissionApprovalStatus: "pending_review",
    blockingReasons: ["All policies remain pending_review."],
  },
  unavailableData: [],
};

const SAMPLE_SUB_OPS: AdminSubscriptionOpsData = {
  generatedAt: "2026-12-07T06:35:00.000Z",
  readOnly: true,
  autoRepairPerformed: false,
  manualMutationsBlocked: true,
  summary: {
    overallStatus: "FAILED",
    automatedRecoveryStatus: "BLOCKED",
    paymentsChecked: 3,
    subscriptionsChecked: 3,
    webhooksChecked: 2,
    transitionsChecked: 4,
    refundsChecked: 1,
    stuckPendingCount: 1,
    missingWebhookCount: 1,
    failedPaymentsCount: 1,
    uncertainPaymentsCount: 1,
    duplicateActiveSubsCount: 0,
    openAlertsCount: 2,
    criticalCount: 1,
    warningCount: 1,
  },
  appliedFilters: {
    status: "all",
    severity: "all",
    code: "all",
    from: null,
    to: null,
    search: "",
    page: 1,
    limit: 20,
  },
  pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
  alerts: [
    {
      code: "STUCK_PENDING_PAYMENT",
      severity: "warning",
      entityType: "payment",
      recordRef: "payment:11111111",
      userRef: "usr_aaaaaaaa",
      expectedCondition: "Settled within 15m",
      actualCondition: "Remained pending for 45 minute(s)",
      differencePaise: "99900",
      detectedAt: "2026-12-07T06:00:00.000Z",
    },
    {
      code: "PAYMENT_SUCCESS_WITHOUT_ACTIVATION",
      severity: "critical",
      entityType: "subscription",
      recordRef: "sub:22222222",
      userRef: "usr_bbbbbbbb",
      expectedCondition: "Active subscription",
      actualCondition: "Payment paid while subscription still pending",
      differencePaise: "49900",
      detectedAt: "2026-12-07T06:10:00.000Z",
    },
  ],
  paymentLifecycles: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      orderRef: "ord_stuck_01",
      gatewayPaymentRef: null,
      gateway: "razorpay",
      userRef: "usr_aaaaaaaa",
      maskedEmail: "aa***@example.com",
      subscriptionId: "sub-1",
      subscriptionStatus: "pending",
      amountPaise: "99900",
      currency: "INR",
      paymentStatus: "pending",
      latestTransitionState: "AUTHORIZED",
      transitionCount: 2,
      refundStatus: null,
      recoveryStatus: "FAILED",
      alertCodes: ["STUCK_PENDING_PAYMENT"],
      createdAt: "2026-12-07T05:30:00.000Z",
      paidAt: null,
    },
    {
      id: "33333333-3333-4333-8333-333333333333",
      orderRef: "mock_ord_ok",
      gatewayPaymentRef: "pay_mock_ok",
      gateway: "mock",
      userRef: "usr_cccccccc",
      maskedEmail: "cc***@example.com",
      subscriptionId: "sub-3",
      subscriptionStatus: "refunded",
      amountPaise: "79900",
      currency: "INR",
      paymentStatus: "refunded",
      latestTransitionState: "REFUNDED",
      transitionCount: 3,
      refundStatus: "processed",
      recoveryStatus: "PASSED",
      alertCodes: [],
      createdAt: "2026-12-06T10:00:00.000Z",
      paidAt: "2026-12-06T10:00:05.000Z",
    },
  ],
  webhookTimeline: [
    {
      eventId: "evt_rzp_001",
      eventType: "payment.captured",
      signatureValid: true,
      processed: true,
      jobStatus: "completed",
      attemptCount: 1,
      hasError: false,
      receivedAt: "2026-12-06T10:00:04.000Z",
      processedAt: "2026-12-06T10:00:05.000Z",
    },
  ],
  unavailableData: [],
};

async function runP10UiTests() {
  console.log("=============================================================================");
  console.log("PHASE P10: SUBSCRIPTION, WEBHOOK & PAYMENT OPS UI CONTRACT TESTS");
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

  await test("1. Payment & Sub Ops tab integrates cleanly with PASSED/FAILED/BLOCKED states, timeline, masked PII & mobile responsive grid", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [PAYOUT_READ_CAPABILITY, PAYOUT_RECONCILE_CAPABILITY],
        initialTab: "lifecycle",
        initialOverview: SAMPLE_OVERVIEW,
        initialSubscriptionOps: SAMPLE_SUB_OPS,
      })
    );

    assert(html.includes("Payment &amp; Sub Ops"));
    assert(html.includes("ord_stuck_01"));
    assert(html.includes("aa***@example.com"));
    assert(html.includes("evt_rzp_001"));
    assert(html.includes("STUCK_PENDING_PAYMENT"));
    assert(html.includes("PAYMENT_SUCCESS_WITHOUT_ACTIVATION"));
    assert(html.includes("PASSED"));
    assert(html.includes("FAILED"));
    assert(html.includes("BLOCKED"));
    assert(html.includes("grid-cols-1"));
    assert(html.includes("overflow-x-auto"));
    assert(!/<button[^>]*>[^<]*(Auto-Repair|Retry Capture|Manual Activate|Force Refund)/i.test(html));
  });

  await test("2. Generic Admin lacking PAYOUT_READ is fail-closed denied from Payment & Sub Ops", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminFinancialOperationsWorkspace, {
        payoutCapabilities: [],
        initialTab: "lifecycle",
        initialError: new AdminFinancialOpsApiError("Forbidden", 403),
      })
    );
    assert(html.includes("Admin Financial Operations Access Restricted"));
    assert(!html.includes("ord_stuck_01"));
  });

  await test("3. fetchAdminFinancialSubscriptionOps enforces no-store credentials & Admin Subscription Management wires read-only operational banner", async () => {
    const adminSubSrc = fs.readFileSync(
      path.resolve(__dirname, "../components/admin/subscriptions/SubscriptionManagementClient.tsx"),
      "utf8"
    );
    assert(adminSubSrc.includes("/api/admin/subscriptions/operational-health"));
    assert(adminSubSrc.includes("/admin/financial-operations?tab=lifecycle"));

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
          json: async () => ({ success: true, data: SAMPLE_SUB_OPS }),
        };
      };

      const res = await fetchAdminFinancialSubscriptionOps({
        status: "pending",
        code: "STUCK_PENDING_PAYMENT",
        from: "2026-12-01",
        to: "2026-12-07",
        page: 1,
        limit: 10,
      });

      assert.strictEqual(res.readOnly, true);
      assert.strictEqual(
        capturedUrl,
        "/api/admin/financial-operations/subscription-lifecycle?status=pending&code=STUCK_PENDING_PAYMENT&from=2026-12-01&to=2026-12-07&page=1&limit=10"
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

runP10UiTests().catch((err) => {
  console.error("Fatal error running P10 UI tests:", err);
  process.exit(1);
});
