import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PartnerEarningsTab, {
  formatPaiseToInrString,
} from "../components/partner/dashboard/PartnerEarningsTab";
import {
  fetchPartnerEarningsLedger,
  PartnerWorkspaceApiError,
} from "../lib/services/partner-workspace.service";
import type {
  PartnerEarningsLedgerData,
  PartnerProfileData,
} from "../components/partner/dashboard/types";

const SAMPLE_PARTNER: PartnerProfileData = {
  id: "partner-p6-1",
  partnerCode: "PTR_LEDGER",
  displayName: "Dr. Vikram Rao",
  contactEmail: "vikram@prefix4mock.com",
  contactPhone: null,
  sharePercentage: 15,
  status: "active",
  createdAt: "2026-05-01T00:00:00.000Z",
};

const POLICY_BLOCKED_LEDGER: PartnerEarningsLedgerData = {
  partnerId: "partner-p6-1",
  ledgerOperational: false,
  policyBlocked: true,
  withdrawableBalanceAvailable: false,
  hasRecordedEntries: false,
  dateRange: {
    preset: "all",
    startAt: null,
    endAt: "2026-06-16T00:00:00.000Z",
    timezone: "UTC",
    groupBy: "month",
  },
  filters: { status: null },
  policyStatus: {
    commissionPolicyApproved: false,
    blockedPolicies: ["POL-001", "POL-006", "POL-019", "POL-025"],
    statusReason:
      "Commission calculation and balance accrual remain locked pending formal approval of POL-001..POL-025.",
  },
  balances: null,
  pagination: { page: 1, limit: 15, total: 0, totalPages: 0 },
  items: [],
  reconciliation: {
    partnerId: "partner-p6-1",
    partnerSafeRef: "partner:PTR_LEDGER",
    operational: true,
    readOnly: true,
    autoRepairPerformed: false,
    checkedAt: "2026-06-15T12:00:00.000Z",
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
};

const POPULATED_LEDGER: PartnerEarningsLedgerData = {
  ...POLICY_BLOCKED_LEDGER,
  ledgerOperational: true,
  policyBlocked: false,
  hasRecordedEntries: true,
  balances: {
    currency: "INR",
    recordedTotalPaise: "9007199254740993",
    pendingMaturityPaise: "50000",
    availableRecordedPaise: "150000",
    reservedPaise: "25000",
    paidPaise: "100000",
    reversedPaise: "10000",
    disputedPaise: "0",
    outstandingClawbackPaise: "20000",
  },
  pagination: { page: 1, limit: 15, total: 1, totalPages: 1 },
  items: [
    {
      id: "ern-1",
      maskedPaymentRef: "***4321",
      orderAmountPaise: "100000",
      discountAmountPaise: "0",
      netRevenuePaise: "84745",
      sharePercentage: "15.00",
      earnedAmountPaise: "12711",
      currency: "INR",
      attributionSource: "coupon",
      status: "available",
      statusDescription: "Matured recorded commission balance; settlement/payouts remain policy-gated.",
      availableAt: "2026-06-01T00:00:00.000Z",
      createdAt: "2026-05-15T00:00:00.000Z",
      hasPayoutReservation: false,
      events: [
        {
          id: "ev-1",
          eventType: "accrued",
          amountPaise: "12711",
          balanceBucket: "pending",
          balanceAfterPaise: "12711",
          reason: "Initial commission accrual",
          createdAt: "2026-05-15T00:00:00.000Z",
        },
      ],
    },
  ],
};

async function runP6UiTests() {
  console.log("=============================================================================");
  console.log("PHASE P6: PARTNER EARNINGS LEDGER UI & API CONTRACT TESTS");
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

  await test("1. formatPaiseToInrString converts > MAX_SAFE_INTEGER paise strings without float precision loss", () => {
    assert.strictEqual(formatPaiseToInrString("9007199254740993"), "₹90071992547409.93");
    assert.strictEqual(formatPaiseToInrString("12711"), "₹127.11");
    assert.strictEqual(formatPaiseToInrString("5"), "₹0.05");
    assert.strictEqual(formatPaiseToInrString(null), "—");
  });

  await test("2. PartnerEarningsTab policy-blocked state omits fake ₹0.00 balances & has zero Withdraw actions", () => {
    const html = renderToStaticMarkup(
      React.createElement(PartnerEarningsTab, {
        partner: SAMPLE_PARTNER,
        ledger: POLICY_BLOCKED_LEDGER,
        range: "all",
        statusFilter: "all",
        onRangeChange: () => {},
        onStatusFilterChange: () => {},
        onPageChange: () => {},
        onRetry: () => {},
      })
    );

    assert(html.includes("Financial Policies Pending Governance Approval"));
    assert(html.includes("Commission Ledger Inactive (Zero Recorded Balances)"));
    assert(html.includes("POL-001, POL-006, POL-019, POL-025"));
    assert(!html.includes("Withdraw Funds"), "Must NOT render Withdraw button");
    assert(!html.includes("Request Payout"), "Must NOT render Payout form");
    assert(!html.includes("₹0.00"), "Must NOT display fabricated ₹0.00 balance cards when balances=null");
  });

  await test("3. PartnerEarningsTab populated state renders all 7 ledger categories, BigInt amounts, masked refs & reconciliation status", () => {
    const html = renderToStaticMarkup(
      React.createElement(PartnerEarningsTab, {
        partner: SAMPLE_PARTNER,
        ledger: POPULATED_LEDGER,
        range: "30d",
        statusFilter: "all",
        onRangeChange: () => {},
        onStatusFilterChange: () => {},
        onPageChange: () => {},
        onRetry: () => {},
      })
    );

    assert(html.includes("₹90071992547409.93"), "Preserves BigInt INR string");
    assert(html.includes("₹500.00"), "Renders pending maturity");
    assert(html.includes("₹1500.00"), "Renders available recorded balance");
    assert(html.includes("₹250.00"), "Renders reserved payout balance");
    assert(html.includes("₹1000.00"), "Renders paid settled");
    assert(html.includes("₹100.00"), "Renders reversed/cancelled");
    assert(html.includes("₹200.00"), "Renders outstanding clawback liability");
    assert(html.includes("***4321"), "Renders masked payment ref");
    assert(html.includes("₹127.11"), "Renders entry recorded commission");
    assert(html.includes("Read-Only Ledger Reconciliation Status"));
  });

  await test("4. PartnerEarningsTab renders loading & error states cleanly", () => {
    const loadingHtml = renderToStaticMarkup(
      React.createElement(PartnerEarningsTab, {
        partner: SAMPLE_PARTNER,
        ledger: null,
        loading: true,
        range: "all",
        statusFilter: "all",
        onRangeChange: () => {},
        onStatusFilterChange: () => {},
        onPageChange: () => {},
        onRetry: () => {},
      })
    );
    assert(loadingHtml.includes("Reading Partner Earnings Ledger"));

    const errorHtml = renderToStaticMarkup(
      React.createElement(PartnerEarningsTab, {
        partner: SAMPLE_PARTNER,
        ledger: null,
        error: "Session expired",
        range: "all",
        statusFilter: "all",
        onRangeChange: () => {},
        onStatusFilterChange: () => {},
        onPageChange: () => {},
        onRetry: () => {},
      })
    );
    assert(errorHtml.includes("Unable to load Partner Earnings Ledger"));
    assert(errorHtml.includes("Retry Ledger Read"));
  });

  await test("5. fetchPartnerEarningsLedger enforces no-store credentials & maps params and 401 cleanly", async () => {
    let capturedUrl = "";
    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      assert.strictEqual(init?.cache, "no-store");
      assert.strictEqual(init?.credentials, "include");
      return new Response(JSON.stringify({ success: true, data: POLICY_BLOCKED_LEDGER }), {
        status: 200,
      });
    }) as typeof fetch;

    await fetchPartnerEarningsLedger(
      { range: "30d", status: "available", page: 2, limit: 10 },
      { fetcher: mockFetch }
    );
    assert(capturedUrl.includes("/api/partner/earnings?"));
    assert(capturedUrl.includes("range=30d"));
    assert(capturedUrl.includes("status=available"));
    assert(capturedUrl.includes("page=2"));
    assert(capturedUrl.includes("limit=10"));
    assert(capturedUrl.includes("timezone=UTC"));

    let threw401 = false;
    try {
      await fetchPartnerEarningsLedger(
        { range: "all" },
        {
          fetcher: (async () =>
            new Response(JSON.stringify({ success: false, error: "Unauthorized" }), {
              status: 401,
            })) as typeof fetch,
        }
      );
    } catch (err) {
      threw401 = err instanceof PartnerWorkspaceApiError && err.status === 401;
    }
    assert.strictEqual(threw401, true);

    const viewSource = fs.readFileSync(
      path.resolve(__dirname, "../components/partner/dashboard/PartnerDashboardView.tsx"),
      "utf8"
    );
    assert(viewSource.includes("<PartnerEarningsTab"), "PartnerDashboardView wires PartnerEarningsTab");
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runP6UiTests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
