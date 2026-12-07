import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { PartnerService, PartnerValidationError } from "../services/partner.service";
import { PartnerController } from "../controllers/partner.controller";
import { PartnerLedgerReconciliationService } from "../services/partner-ledger-reconciliation.service";
import { PartnerEarningsReadService } from "../services/partner-earnings-read.service";
import { PaymentAttributionService } from "../services/payment-attribution.service";
import { PayoutRbacService, PAYOUT_CAPABILITIES } from "../services/payout-rbac.service";
import { getDbPool } from "../config/db";

function createMockReq(overrides: Partial<any> = {}): any {
  return {
    user: { id: "11111111-1111-4111-8111-111111111111", role: "student" },
    query: {},
    params: {},
    body: {},
    headers: {},
    ...overrides,
  };
}

function createMockRes() {
  let statusCode = 200;
  let body: any = null;
  const headers: Record<string, string> = {};
  const res: any = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    setHeader(name: string, val: string) {
      headers[name.toLowerCase()] = String(val);
      return res;
    },
    json(payload: any) {
      body = payload;
      return res;
    },
  };
  return { res, getResult: () => ({ statusCode, body, headers }) };
}

async function runP6Tests() {
  console.log("=============================================================================");
  console.log("PHASE P6: PARTNER EARNINGS LEDGER, RECONCILIATION & READINESS TESTS (MOCKED)");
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

  const origPool = PartnerService.resolveDbPool();

  try {
    // 1. Policy-Blocked Empty State & No Auto Repair / Read-Only SQL Invariant
    await test("1. Policy-blocked Partner earnings endpoint returns policyBlocked=true, balances=null & executes strictly read-only SQL", async () => {
      PaymentAttributionService.resetPolicyConfig();
      const sqlStatements: string[] = [];

      PartnerService.setDbPoolOverride({
        query: async (sql: string, values: any[] = []) => {
          sqlStatements.push(sql);
          if (sql.includes("FROM information_schema.tables")) {
            return { rows: (values[0] || []).map((t: string) => ({ table_name: t })) };
          }
          if (sql.includes("FROM public.partners")) {
            return { rows: [{ id: values[0], partner_code: "PTR_POLICY" }] };
          }
          if (sql.includes("total_all_rows")) {
            return {
              rows: [
                {
                  total_all_rows: 0,
                  recorded_total_paise: "0",
                  pending_maturity_paise: "0",
                  available_recorded_paise: "0",
                  reserved_paise: "0",
                  paid_paise: "0",
                  reversed_paise: "0",
                  disputed_paise: "0",
                },
              ],
            };
          }
          if (sql.includes("filtered_total")) {
            return { rows: [{ filtered_total: 0 }] };
          }
          return { rows: [] };
        },
      });

      const res = await PartnerEarningsReadService.getPartnerEarningsLedger(
        "11111111-1111-4111-8111-111111111111"
      );
      assert.strictEqual(res.policyBlocked, true);
      assert.strictEqual(res.ledgerOperational, false);
      assert.strictEqual(res.withdrawableBalanceAvailable, false);
      assert.strictEqual(res.hasRecordedEntries, false);
      assert.strictEqual(res.balances, null, "Must NOT fabricate zero balance cards when policy blocked & empty");
      assert.strictEqual(res.reconciliation.readOnly, true);
      assert.strictEqual(res.reconciliation.autoRepairPerformed, false);
      assert(
        sqlStatements.every(
          (s) => !/\b(INSERT|UPDATE|DELETE|ALTER|DROP|TRUNCATE)\b/i.test(s)
        ),
        "Every ledger/reconciliation SQL query must be strictly read-only"
      );
    });

    // 2. Reconciliation Detects All Discrepancy Classes Without Mutating State
    await test("2. PartnerLedgerReconciliationService detects duplicate payments, missing events, amount mismatch, reservation drift, orphan/over reversals, duplicate/unresolved clawbacks & cross-partner mismatch", async () => {
      PaymentAttributionService.setPolicyConfig({ approvalStatus: "approved" });
      const partnerA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const partnerB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
      const issuedSql: string[] = [];

      PartnerService.setDbPoolOverride({
        query: async (sql: string, values: any[] = []) => {
          issuedSql.push(sql);
          if (sql.includes("FROM information_schema.tables")) {
            return { rows: (values[0] || []).map((t: string) => ({ table_name: t })) };
          }
          if (sql.includes("FROM public.partners")) {
            return { rows: [{ id: partnerA, partner_code: "PTR_RECON" }] };
          }
          if (sql.includes("FROM public.partner_earnings pe")) {
            return {
              rows: [
                // e1: missing attribution + missing events + invalid status available without matured + reserved/available check
                {
                  id: "e-1",
                  partner_id: partnerA,
                  payment_id: "pay-dup",
                  user_id: "u1",
                  order_amount_paise: "10000",
                  discount_amount_paise: "0",
                  net_revenue_paise: "8474",
                  earned_amount_paise: "1000",
                  platform_retained_paise: "7474",
                  status: "available",
                  payout_id: null,
                  attribution_id: null, // missing attribution!
                  attr_partner_id: null,
                  attr_policy_status: null,
                },
                // e2: duplicate payment_id + ownership mismatch on payout + reserved without active payout + net split mismatch
                {
                  id: "e-2",
                  partner_id: partnerA,
                  payment_id: "pay-dup", // duplicate payment!
                  user_id: "u2",
                  order_amount_paise: "10000",
                  discount_amount_paise: "0",
                  net_revenue_paise: "8474",
                  earned_amount_paise: "2000",
                  platform_retained_paise: "5000", // 2000 + 5000 != 8474!
                  status: "reserved",
                  payout_id: "po-done",
                  attribution_id: "attr-2",
                  attr_partner_id: partnerA,
                  attr_policy_status: "approved",
                  payout_partner_id: partnerB, // cross-partner payout!
                  payout_status: "completed", // non-active!
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_earning_events pee")) {
            return {
              rows: [
                // e-2 accrued event amount mismatch (1500 != 2000)
                {
                  id: "ev-2",
                  earning_id: "e-2",
                  partner_id: partnerA,
                  event_type: "accrued",
                  amount_paise: "1500",
                  balance_bucket: "pending",
                  balance_after_paise: "1500",
                  idempotency_key: "acc_2",
                  created_at: new Date(),
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_payouts pp")) {
            return {
              rows: [
                {
                  id: "po-done",
                  partner_id: partnerA,
                  status: "completed",
                  reserved_earnings_paise: "2000",
                  clawback_offset_paise: "0",
                  gross_amount_paise: "2000",
                  tds_paise: "0",
                  net_payable_paise: "2000",
                  amount_paise: "2000",
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_commission_reversals pcr")) {
            return {
              rows: [
                // Orphan reversal (missing earning)
                {
                  id: "rev-orphan",
                  earning_id: "e-missing",
                  payment_id: "pay-missing",
                  partner_id: partnerA,
                  reversal_type: "full_refund",
                  reversed_commission_paise: "500",
                  status: "hold_reversed",
                },
                // Active clawback liability (3000 > e-2 2000 -> over-reversed + unresolved clawback!)
                {
                  id: "rev-cb",
                  earning_id: "e-2",
                  payment_id: "pay-dup",
                  partner_id: partnerA,
                  reversal_type: "chargeback",
                  reversed_commission_paise: "3000",
                  status: "clawback_liability_created",
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_payout_clawback_allocations pca")) {
            return {
              rows: [
                {
                  id: "alloc-1",
                  payout_id: "po-done",
                  reversal_id: "rev-cb",
                  earning_id: "e-2",
                  partner_id: partnerA,
                  allocated_amount_paise: "1000",
                  status: "reserved",
                  payout_partner_id: partnerA,
                  earning_partner_id: partnerA,
                  reversal_partner_id: partnerA,
                },
                {
                  id: "alloc-2",
                  payout_id: "po-done",
                  reversal_id: "rev-cb",
                  earning_id: "e-2",
                  partner_id: partnerA,
                  allocated_amount_paise: "1000",
                  status: "reserved",
                  payout_partner_id: partnerA,
                  earning_partner_id: partnerA,
                  reversal_partner_id: partnerA,
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      const report = await PartnerLedgerReconciliationService.reconcilePartnerLedger(partnerA);
      const codes = new Set(report.discrepancies.map((d) => d.code));

      assert.strictEqual(report.operational, true);
      assert.strictEqual(report.readOnly, true);
      assert.strictEqual(report.autoRepairPerformed, false);
      assert.strictEqual(report.isClean, false);
      assert(codes.has("EARNING_WITHOUT_VALID_ATTRIBUTION"), "Detects missing attribution");
      assert(codes.has("DUPLICATE_PAYMENT_EARNING"), "Detects duplicate earning payment_id");
      assert(codes.has("MISSING_EARNING_EVENTS"), "Detects zero earning events");
      assert(codes.has("EVENT_EARNING_AMOUNT_MISMATCH"), "Detects event vs snapshot amount mismatch");
      assert(codes.has("RESERVED_EARNING_WITHOUT_ACTIVE_PAYOUT"), "Detects reserved without active payout");
      assert(codes.has("COMPLETED_PAYOUT_INCONSISTENT_RESERVATION"), "Detects completed payout with non-paid earning");
      assert(codes.has("ORPHAN_OR_INVALID_REVERSAL"), "Detects orphan/over-reversed reversals");
      assert(codes.has("DUPLICATE_CLAWBACK_ALLOCATION"), "Detects duplicate reserved clawback allocations");
      assert(codes.has("UNRESOLVED_CLAWBACK_LIABILITY"), "Detects unresolved clawback liability");
      assert(codes.has("PARTNER_OWNERSHIP_MISMATCH"), "Detects cross-partner payout mismatch");
      assert(codes.has("INVALID_PAISE_AMOUNT_OR_EQUATION"), "Detects net revenue conservation violation");
      assert.strictEqual(report.outstandingClawbackPaise, "3000");

      // PII check: serialized JSON must contain ZERO sensitive KYC strings
      const jsonStr = JSON.stringify(report);
      assert(!jsonStr.includes("pan_encrypted"));
      assert(!jsonStr.includes("account_number"));
      assert(!jsonStr.includes("upi_id"));
      assert(issuedSql.every((s) => !/\b(INSERT|UPDATE|DELETE)\b/i.test(s)));
    });

    // 3. BigInt Precision, Pagination, Event Stream, Tenant Isolation & Masked PII on GET /api/partner/earnings
    await test("3. PartnerEarningsReadService & PartnerController.getEarnings preserve BigInt strings, mask payment refs, scope partnerId & paginate safely", async () => {
      PaymentAttributionService.setPolicyConfig({ approvalStatus: "approved" });
      const partnerOwner = "11111111-1111-4111-8111-111111111111";
      const seenPartners: string[] = [];

      PartnerService.setDbPoolOverride({
        query: async (sql: string, values: any[] = []) => {
          if (sql.includes("FROM information_schema.tables")) {
            return { rows: (values[0] || []).map((t: string) => ({ table_name: t })) };
          }
          const pid = values[0];
          seenPartners.push(pid);

          if (sql.includes("FROM public.partners")) {
            return { rows: [{ id: pid, partner_code: "PTR_BIGINT" }] };
          }
          if (sql.includes("total_all_rows")) {
            return {
              rows: [
                {
                  total_all_rows: 1,
                  recorded_total_paise: "9007199254740993",
                  pending_maturity_paise: "0",
                  available_recorded_paise: "9007199254740993",
                  reserved_paise: "0",
                  paid_paise: "0",
                  reversed_paise: "0",
                  disputed_paise: "0",
                },
              ],
            };
          }
          if (sql.includes("filtered_total")) {
            return { rows: [{ filtered_total: 1 }] };
          }
          if (sql.includes("FROM public.partner_earnings pe") && sql.includes("LIMIT $5 OFFSET $6")) {
            return {
              rows: [
                {
                  id: "earn-bigint-1",
                  payment_id: "pay-uuid-12345678",
                  gateway_payment_id: "pay_RzpSecret9876",
                  order_amount_paise: "9007199254741993",
                  discount_amount_paise: "0",
                  net_revenue_paise: "9007199254741993",
                  partner_share_percentage: "100.00",
                  earned_amount_paise: "9007199254740993",
                  currency: "INR",
                  attribution_source: "coupon",
                  status: "available",
                  available_at: "2026-06-01T00:00:00.000Z",
                  payout_id: null,
                  created_at: "2026-05-15T00:00:00.000Z",
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_earning_events") && sql.includes("earning_id = ANY($2)")) {
            return {
              rows: [
                {
                  id: "ev-1",
                  earning_id: "earn-bigint-1",
                  event_type: "accrued",
                  amount_paise: "9007199254740993",
                  balance_bucket: "pending",
                  balance_after_paise: "9007199254740993",
                  reason: "Accrued commission",
                  created_at: "2026-05-15T00:00:00.000Z",
                },
                {
                  id: "ev-2",
                  earning_id: "earn-bigint-1",
                  event_type: "matured",
                  amount_paise: "9007199254740993",
                  balance_bucket: "available",
                  balance_after_paise: "9007199254740993",
                  reason: "Matured after 14d hold",
                  created_at: "2026-06-01T00:00:00.000Z",
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      const req = createMockReq({
        partner: { id: partnerOwner },
        query: {
          partnerId: "foreign-victim-partner",
          range: "90d",
          status: "available",
          page: "1",
          limit: "15",
        },
      });
      const resMock = createMockRes();
      await PartnerController.getEarnings(req, resMock.res);
      const out = resMock.getResult();

      assert.strictEqual(out.statusCode, 200);
      assert.strictEqual(out.headers["cache-control"], "no-store, private");
      assert.strictEqual(out.headers["pragma"], "no-cache");
      assert(seenPartners.every((p) => p === partnerOwner), "Must strictly scope to req.partner.id");

      const data = out.body.data;
      assert.strictEqual(data.balances.availableRecordedPaise, "9007199254740993");
      assert.strictEqual(data.withdrawableBalanceAvailable, false);
      assert.strictEqual(data.items[0].earnedAmountPaise, "9007199254740993");
      assert.strictEqual(data.items[0].maskedPaymentRef, "***9876");
      assert.strictEqual(data.items[0].events.length, 2);

      // Must never leak raw gateway_payment_id or payout profile table secrets
      const serialized = JSON.stringify(out.body);
      assert(!serialized.includes("pay_RzpSecret9876"), "Raw gateway_payment_id must be masked");
      assert(!serialized.includes("pay-uuid-12345678"), "Internal payment UUID must not leak");

      // Invalid status/limit/missing req.partner checks
      const badLimitRes = createMockRes();
      await PartnerController.getEarnings(
        createMockReq({ partner: { id: partnerOwner }, query: { limit: "200" } }),
        badLimitRes.res
      );
      assert.strictEqual(badLimitRes.getResult().statusCode, 400);

      const badStatusRes = createMockRes();
      await PartnerController.getEarnings(
        createMockReq({ partner: { id: partnerOwner }, query: { status: "hacked" } }),
        badStatusRes.res
      );
      assert.strictEqual(badStatusRes.getResult().statusCode, 400);

      const noPartnerRes = createMockRes();
      await PartnerController.getEarnings(createMockReq(), noPartnerRes.res);
      assert.strictEqual(noPartnerRes.getResult().statusCode, 403);
    });

    // 4. Financial RBAC Isolation & Payout Security Boundaries Unchanged
    await test("4. Partner earnings routes isolate from Admin Payout/KYC RBAC and never join payout KYC tables", () => {
      const earningsServiceSource = fs.readFileSync(
        path.resolve(__dirname, "../services/partner-earnings-read.service.ts"),
        "utf8"
      );
      assert(!earningsServiceSource.includes("partner_payout_profiles"), "Must NOT touch encrypted KYC profiles");
      assert(!earningsServiceSource.includes("user_wallets"), "Must NOT reference user_wallets");

      const partnerRoutesSource = fs.readFileSync(
        path.resolve(__dirname, "../routes/partner.routes.ts"),
        "utf8"
      );
      assert(partnerRoutesSource.includes('"/earnings"'));
      assert(partnerRoutesSource.includes("partnerEarningsReadLimiter"));

      assert.strictEqual(
        PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW,
        "PAYOUT_KYC_VIEW"
      );
      assert.strictEqual(
        typeof PayoutRbacService.assertReviewerNotSameAsApprover,
        "function"
      );
      assert.strictEqual(
        typeof PayoutRbacService.authorizeTwoActorVerification,
        "function"
      );
    });
  } finally {
    PaymentAttributionService.resetPolicyConfig();
    PartnerService.setDbPoolOverride(origPool === getDbPool() ? null : origPool);
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runP6Tests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
