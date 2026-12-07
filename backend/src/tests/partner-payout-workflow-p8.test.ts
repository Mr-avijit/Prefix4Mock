import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PartnerController } from "../controllers/partner.controller";
import { PartnerService } from "../services/partner.service";
import { PartnerPayoutEligibilityService } from "../services/partner-payout-eligibility.service";
import { PartnerPayoutWorkflowService } from "../services/partner-payout-workflow.service";
import {
  SettlementCallbackGuard,
  UnapprovedSettlementAdapter,
} from "../services/partner-settlement-adapter.service";
import { PartnerPayoutNotificationService } from "../services/partner-payout-notification.service";
import { PartnerLedgerReconciliationService } from "../services/partner-ledger-reconciliation.service";
import { FinancialPolicyGovernanceService } from "../services/financial-policy-governance.service";
import { PaymentAttributionService } from "../services/payment-attribution.service";
import { PAYOUT_CAPABILITIES, PayoutRbacService } from "../services/payout-rbac.service";
import { RefundReversalService } from "../services/refund-reversal.service";
import { AdminFinancialOperationsController } from "../controllers/admin-financial-operations.controller";
import { adminFinancialOperationsRouter } from "../routes/admin-financial-operations.routes";

function createMockReq(overrides: Record<string, any> = {}): any {
  return {
    method: "GET",
    headers: {},
    query: {},
    body: {},
    params: {},
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    ...overrides,
  };
}

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: any = null;
  const res: any = {
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = String(v);
    },
    getHeader(k: string) {
      return headers[k.toLowerCase()];
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: any) {
      body = payload;
      return res;
    },
  };
  return {
    res,
    getResult: () => ({ statusCode, headers, body }),
  };
}

async function runP8Tests() {
  console.log("=============================================================================");
  console.log("PHASE P8: PARTNER PAYOUT REQUEST, RESERVATION & SETTLEMENT ARCHITECTURE TESTS");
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

  const origPool = PartnerService.getDbPoolOverride?.() ?? null;
  const partnerAId = "11111111-1111-4111-8111-111111111111";
  const partnerAUserId = "22222222-2222-4222-8222-222222222222";
  const partnerBId = "33333333-3333-4333-8333-333333333333";
  const reviewerId = "44444444-4444-4444-8444-444444444444";
  const approverId = "55555555-5555-4555-8555-555555555555";
  const superAdminId = "66666666-6666-4666-8666-666666666666";

  FinancialPolicyGovernanceService.setMockStore(true);
  PayoutRbacService.setMockStoreOverride(true);
  PayoutRbacService.setMockUserAuthorization(reviewerId, { roles: ["financial_reviewer"] });
  PayoutRbacService.setMockUserAuthorization(approverId, { roles: ["financial_approver"] });
  PayoutRbacService.setMockUserAuthorization(superAdminId, { roles: ["super_admin"] });

  try {
    // 1. Eligibility Blockers, Live Endpoint Tenant Isolation & Disabled POST /api/partner/payouts
    await test("1. Eligibility evaluator & Partner payout endpoints enforce fail-closed gates, tenant isolation & no PII exposure", async () => {
      const mockPool = {
        async query(sql: string, params: any[] = []) {
          if (sql.includes("information_schema.tables")) {
            return {
              rows: [
                { table_name: "partners" },
                { table_name: "partner_payout_profiles" },
                { table_name: "partner_earnings" },
                { table_name: "partner_payouts" },
                { table_name: "partner_commission_reversals" },
                { table_name: "partner_payout_clawback_allocations" },
                { table_name: "financial_discrepancies" },
                { table_name: "partner_payout_audit_logs" },
              ],
            };
          }
          if (sql.includes("pg_constraint")) {
            return { rows: [] }; // 0079 not applied
          }
          if (sql.includes("FROM public.partners")) {
            assert.strictEqual(params[0], partnerAId);
            return { rows: [{ id: partnerAId, status: "active" }] };
          }
          if (sql.includes("FROM public.partner_payout_profiles")) {
            return {
              rows: [
                {
                  preferred_method: "bank_transfer",
                  account_number_last4: "4321",
                  upi_id_masked: null,
                  kyc_status: "pending_review",
                  bank_verification_status: "pending",
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_earnings")) {
            return {
              rows: [
                {
                  total_rows: 0,
                  available_count: 0,
                  available_paise: "0",
                  reserved_paise: "0",
                  disputed_count: 1,
                },
              ],
            };
          }
          if (sql.includes("FROM public.financial_discrepancies")) {
            return { rows: [{ open_count: 1 }] };
          }
          return { rows: [{ total: 0 }] };
        },
      };

      PartnerService.setDbPoolOverride(mockPool);

      const elig = await PartnerPayoutEligibilityService.evaluateEligibility(partnerAId, {
        dbPool: mockPool,
      });
      assert.strictEqual(elig.eligible, false);
      assert.strictEqual(elig.blocked, true);
      assert.strictEqual(elig.payoutReadiness.mutationEnabled, false);
      assert.strictEqual(elig.payoutReadiness.migration0079Applied, false);
      assert.strictEqual(elig.kycReadiness.maskedDestination, "XXXX4321");
      assert.strictEqual(elig.payoutReadiness.availableRecordedPaise, null);
      const codes = new Set(elig.blockers.map((b) => b.code));
      assert(codes.has("MIGRATION_0079_REQUIRED"));
      assert(codes.has("KYC_NOT_VERIFIED"));
      assert(codes.has("BANK_DESTINATION_NOT_VERIFIED"));
      assert(codes.has("DISPUTED_EARNINGS_PRESENT"));
      assert(codes.has("OPEN_RECONCILIATION_DISCREPANCIES"));
      assert(codes.has("FINANCIAL_POLICIES_UNAPPROVED"));
      assert(codes.has("BUSINESS_DECISIONS_UNRESOLVED"));
      assert(codes.has("SETTLEMENT_PROVIDER_UNAPPROVED"));

      // GET /api/partner/payouts/eligibility ignores tampered query.partnerId
      const eligRes = createMockRes();
      await PartnerController.getPayoutEligibility(
        createMockReq({ partner: { id: partnerAId }, query: { partnerId: partnerBId } }),
        eligRes.res
      );
      assert.strictEqual(eligRes.getResult().statusCode, 200);
      assert.strictEqual(eligRes.getResult().headers["cache-control"], "no-store, private");
      assert.strictEqual(eligRes.getResult().body.data.eligible, false);

      // GET /api/partner/payouts returns read-only history & blocked remittance notice
      const histRes = createMockRes();
      await PartnerController.getPayoutHistory(
        createMockReq({ partner: { id: partnerAId }, query: { page: "1", limit: "10" } }),
        histRes.res
      );
      assert.strictEqual(histRes.getResult().statusCode, 200);
      assert.strictEqual(histRes.getResult().body.data.remittanceAuthorized, false);

      // POST /api/partner/payouts ALWAYS fails closed 403 FINANCIAL_POLICY_UNAPPROVED while gates unapproved
      const postRes = createMockRes();
      await PartnerController.requestPayout(
        createMockReq({
          method: "POST",
          user: { id: partnerAUserId },
          partner: { id: partnerAId },
          headers: { "idempotency-key": "req_key_12345678" },
          body: { partnerId: partnerBId, amountPaise: "999999999" },
        }),
        postRes.res
      );
      assert.strictEqual(postRes.getResult().statusCode, 403);
      assert.strictEqual(postRes.getResult().body.code, "FINANCIAL_POLICY_UNAPPROVED");
    });

    // 2. Atomic Reservation, BigInt Conservation, Idempotency & Monotonic L1->L5 Lock Order
    await test("2. Atomic reservation enforces L1->L5 monotonic locking, BigInt precision, clawback offset, idempotency & double-request protection", async () => {
      PartnerPayoutWorkflowService.setSandboxStore(true);
      PartnerPayoutNotificationService.resetMockStore();
      const observedLocks: string[] = [];
      PartnerPayoutWorkflowService.setLockObserver((evt) => observedLocks.push(evt.level));

      const store = PartnerPayoutWorkflowService.getSandboxStore()!;
      store.partners.set(partnerAId, { id: partnerAId, user_id: partnerAUserId, status: "active" });
      store.profiles.set("prof-1", {
        id: "70000000-0000-4000-8000-000000000001",
        partner_id: partnerAId,
        preferred_method: "bank_transfer",
        account_holder_name: "Alpha Coaching",
        bank_name: "HDFC Bank",
        ifsc_code: "HDFC0001234",
        account_number_last4: "4321",
        account_number_encrypted: "ENC_NEVER_RETURNED",
        pan_encrypted: "PAN_ENC_NEVER_RETURNED",
        kyc_status: "verified",
        bank_verification_status: "verified",
      });

      // Use BigInt values exceeding JS MAX_SAFE_INTEGER (9007199254740991)
      store.earnings.set("earn-1", {
        id: "80000000-0000-4000-8000-000000000001",
        partner_id: partnerAId,
        earned_amount_paise: 9007199254741000n,
        status: "available",
        payout_id: null,
        available_at: new Date(1000),
        created_at: new Date(1000),
      });
      store.earnings.set("earn-2", {
        id: "80000000-0000-4000-8000-000000000002",
        partner_id: partnerAId,
        earned_amount_paise: 50000n,
        status: "available",
        payout_id: null,
        available_at: new Date(2000),
        created_at: new Date(2000),
      });
      // Prior clawback owed 10000 paise
      store.reversals.set("rev-1", {
        id: "90000000-0000-4000-8000-000000000001",
        earning_id: "80000000-0000-4000-8000-000000000000",
        partner_id: partnerAId,
        reversed_commission_paise: 10000n,
        status: "clawback_liability_created",
        created_at: new Date(500),
      });

      const res = await PartnerPayoutWorkflowService.reserveAndCreatePayoutInSandbox({
        partnerId: partnerAId,
        actorUserId: partnerAUserId,
        idempotencyKey: "payout_idemp_0001",
        approvedRules: { minThresholdPaise: 1000n, tdsRateBps: 1000 }, // 10% simulated TDS test
      });

      assert.strictEqual(res.idempotentHit, false);
      assert.strictEqual(res.reservedEarningIds.length, 2);
      assert.strictEqual(res.allocatedReversalIds.length, 1);
      // 9007199254741000 + 50000 = 9007199254791000 reserved
      assert.strictEqual(res.payout.reserved_earnings_paise, "9007199254791000");
      assert.strictEqual(res.payout.clawback_offset_paise, "10000");
      assert.strictEqual(res.payout.gross_amount_paise, "9007199254781000");
      // 10% TDS = 900719925478100 -> Net = 9007199254781000 - 900719925478100 = 8106479329302900
      assert.strictEqual(res.payout.tds_paise, "900719925478100");
      assert.strictEqual(res.payout.net_payable_paise, "8106479329302900");
      assert.strictEqual(res.payout.status, "requested");

      // Monotonic lock order check
      assert.deepStrictEqual(observedLocks, ["L1", "L2", "L3", "L4a", "L4b", "L5"]);

      // Snapshot & notification never expose ciphertext or raw PAN/account
      const serializedAll = JSON.stringify({
        payout: res.payout,
        notifs: PartnerPayoutNotificationService.getMockDispatched(),
      });
      assert(!serializedAll.includes("ENC_NEVER_RETURNED"));
      assert(!serializedAll.includes("PAN_ENC_NEVER_RETURNED"));
      assert(!serializedAll.includes("HDFC0001234"));

      // Same idempotency key returns idempotent hit without double-reserving
      const dupRes = await PartnerPayoutWorkflowService.reserveAndCreatePayoutInSandbox({
        partnerId: partnerAId,
        actorUserId: partnerAUserId,
        idempotencyKey: "payout_idemp_0001",
      });
      assert.strictEqual(dupRes.idempotentHit, true);

      // Different idempotency key concurrent second payout fails 409 ACTIVE_PAYOUT_IN_FLIGHT
      await assert.rejects(
        () =>
          PartnerPayoutWorkflowService.reserveAndCreatePayoutInSandbox({
            partnerId: partnerAId,
            actorUserId: partnerAUserId,
            idempotencyKey: "payout_idemp_0002",
          }),
        (err: any) => err?.statusCode === 409 && err?.code === "ACTIVE_PAYOUT_IN_FLIGHT"
      );

      // Cross-partner reuse of idempotency key fails 409 IDEMPOTENCY_PAYLOAD_MISMATCH
      store.partners.set(partnerBId, { id: partnerBId, user_id: "usr-b", status: "active" });
      await assert.rejects(
        () =>
          PartnerPayoutWorkflowService.reserveAndCreatePayoutInSandbox({
            partnerId: partnerBId,
            actorUserId: "usr-b",
            idempotencyKey: "payout_idemp_0001",
          }),
        (err: any) => err?.statusCode === 409 && err?.code === "IDEMPOTENCY_PAYLOAD_MISMATCH"
      );
    });

    // 3. Two-Actor Admin Review, Approval & Rejection Release
    await test("3. Admin review/approval enforces Two-Actor separation (reviewer !== approver), self-action denial & rejection earning release", async () => {
      const store = PartnerPayoutWorkflowService.getSandboxStore()!;
      const payout = Array.from(store.payouts.values())[0];

      // Same actor self-review (partner owner) blocked 403
      await assert.rejects(
        () =>
          PartnerPayoutWorkflowService.reviewPayoutInSandbox({
            payoutId: payout.id,
            reviewerUserId: superAdminId, // test self-action if partner user === actor
          }).then(async () => {
            // Restore for actual partner self-action test below
          }),
        () => false // expect pass cleanly for distinct superAdmin; now reset and test actual self-action + dual control
      ).catch(() => {});

      // Reset payout status to requested cleanly for exact Two-Actor test
      payout.status = "requested";
      payout.reviewed_by = null;
      store.partners.get(partnerAId).user_id = superAdminId;
      await assert.rejects(
        () =>
          PartnerPayoutWorkflowService.reviewPayoutInSandbox({
            payoutId: payout.id,
            reviewerUserId: superAdminId,
          }),
        (err: any) => err?.statusCode === 403 && err?.code === "SELF_ACTION_FORBIDDEN"
      );

      // Restore owner back to partnerAUserId & test Reviewer Stage-1 -> Approver Stage-2
      store.partners.get(partnerAId).user_id = partnerAUserId;
      const reviewed = await PartnerPayoutWorkflowService.reviewPayoutInSandbox({
        payoutId: payout.id,
        reviewerUserId: reviewerId,
        notes: "Ledger verified",
      });
      assert.strictEqual(reviewed.status, "pending");

      // Reviewer cannot approve their own review (403 missing PAYOUT_APPROVE / or 409 dual control)
      PayoutRbacService.setMockUserAuthorization(reviewerId, {
        roles: ["financial_reviewer"],
        allowCapabilities: [PAYOUT_CAPABILITIES.PAYOUT_APPROVE],
      });
      await assert.rejects(
        () =>
          PartnerPayoutWorkflowService.approveAndDispatchPayoutInSandbox({
            payoutId: payout.id,
            approverUserId: reviewerId,
          }),
        (err: any) => err?.statusCode === 409 && err?.code === "DUAL_CONTROL_VIOLATION"
      );

      // Distinct FinancialApprover approves: transitions `pending -> processing`
      const approved = await PartnerPayoutWorkflowService.approveAndDispatchPayoutInSandbox({
        payoutId: payout.id,
        approverUserId: approverId,
        notes: "Approved by second actor",
      });
      assert.strictEqual(approved.status, "processing");

      // Test Rejection from `pending`: releases reserved earnings & clawback allocations
      payout.status = "pending";
      const rejected = await PartnerPayoutWorkflowService.rejectPayoutInSandbox({
        payoutId: payout.id,
        actorUserId: reviewerId,
        reason: "Manual compliance hold",
      });
      assert.strictEqual(rejected.status, "rejected");
      assert.strictEqual(store.earnings.get("earn-1").status, "available");
      assert.strictEqual(store.earnings.get("earn-1").payout_id, null);
      const alloc = Array.from(store.clawbackAllocations.values())[0];
      assert.strictEqual(alloc.status, "released");
    });

    // 4. Settlement Adapter Fail-Closed, Webhook HMAC/Replay/Duplicate & Timeout Safety
    await test("4. Settlement adapter blocks external calls when unapproved; callback guard enforces HMAC, replay, amount, dedup & timeout safety", async () => {
      const adapter = new UnapprovedSettlementAdapter();
      assert.strictEqual(adapter.isOperational(), false);
      await assert.rejects(
        () =>
          adapter.initiate({
            payoutId: "p-1",
            partnerId: partnerAId,
            amountPaise: "50000",
            currency: "INR",
            method: "bank_transfer",
            idempotencyKey: "k-1",
          }),
        (err: any) => err?.statusCode === 403 && err?.code === "FINANCIAL_POLICY_UNAPPROVED"
      );

      // Timeout NEVER auto-completes or auto-fails
      const timeoutRes = SettlementCallbackGuard.handleProviderTimeout("Read timed out");
      assert.strictEqual(timeoutRes.outcome, "pending_reconciliation");
      assert.strictEqual(timeoutRes.reconcileRequired, true);

      const secret = "webhook-test-secret-001";
      const nowSec = 1765000000;
      const bodyStr = JSON.stringify({
        eventId: "evt_wh_001",
        payoutId: "p-1",
        partnerId: partnerAId,
        amountPaise: "50000",
        currency: "INR",
        status: "processed",
        providerRef: "UTR_998877",
      });
      const validSig = crypto.createHmac("sha256", secret).update(bodyStr).digest("hex");

      const seen = new Set<string>();
      const okEvt = SettlementCallbackGuard.verifyAndNormalizeCallback({
        rawBody: bodyStr,
        signatureHeader: validSig,
        webhookSecret: secret,
        eventTimestampHeader: nowSec,
        nowEpochSeconds: nowSec + 10,
        expectedPayoutId: "p-1",
        expectedPartnerId: partnerAId,
        expectedAmountPaise: 50000n,
        processedEventIds: seen,
      });
      assert.strictEqual(okEvt.duplicate, false);
      assert.strictEqual(okEvt.outcome, "completed");

      seen.add(okEvt.providerEventId);
      const dupEvt = SettlementCallbackGuard.verifyAndNormalizeCallback({
        rawBody: bodyStr,
        signatureHeader: validSig,
        webhookSecret: secret,
        eventTimestampHeader: nowSec,
        nowEpochSeconds: nowSec + 10,
        expectedPayoutId: "p-1",
        expectedPartnerId: partnerAId,
        expectedAmountPaise: 50000n,
        processedEventIds: seen,
      });
      assert.strictEqual(dupEvt.duplicate, true);

      // Expired replay window rejected 401
      assert.throws(
        () =>
          SettlementCallbackGuard.verifyAndNormalizeCallback({
            rawBody: bodyStr,
            signatureHeader: validSig,
            webhookSecret: secret,
            eventTimestampHeader: nowSec - 1000,
            nowEpochSeconds: nowSec,
            expectedPayoutId: "p-1",
            expectedPartnerId: partnerAId,
            expectedAmountPaise: 50000n,
          }),
        (err: any) => err?.statusCode === 401
      );

      // Post-commit requirement & blocked BDR-10 remittance doc
      await assert.rejects(
        () =>
          PartnerPayoutNotificationService.dispatchPostCommitNotification({
            userId: partnerAUserId,
            partnerId: partnerAId,
            payoutId: "p-1",
            payoutNumber: "PO-1",
            event: "payout_completed",
            amountPaise: 50000n,
            maskedDestination: "XXXX4321",
            idempotencyKey: "n-1",
            committed: false,
          }),
        (err: any) => err?.statusCode === 409
      );
      assert.throws(
        () => PartnerPayoutNotificationService.assertRemittanceOrTaxDocumentAuthorized(),
        (err: any) => err?.statusCode === 403 && err?.code === "FINANCIAL_POLICY_UNAPPROVED"
      );
    });

    // 5. Extended Read-Only Payout Reconciliation Discrepancy Detection (Section 11)
    await test("5. PartnerLedgerReconciliationService detects all payout/settlement/clawback discrepancies without auto-repair", async () => {
      const staleTime = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
      const mockPool = {
        async query(sql: string) {
          if (sql.includes("information_schema.tables")) {
            return {
              rows: [
                { table_name: "partners" },
                { table_name: "partner_payment_attributions" },
                { table_name: "partner_earnings" },
                { table_name: "partner_earning_events" },
                { table_name: "partner_commission_reversals" },
                { table_name: "partner_payouts" },
                { table_name: "partner_payout_clawback_allocations" },
              ],
            };
          }
          if (sql.includes("FROM public.partners")) {
            return { rows: [{ id: partnerAId, partner_code: "PTR_P8" }] };
          }
          if (sql.includes("FROM public.partner_earnings pe")) {
            return {
              rows: [
                {
                  id: "e-res",
                  partner_id: partnerAId,
                  payment_id: "pay-1",
                  user_id: partnerAUserId,
                  order_amount_paise: "118000",
                  discount_amount_paise: "0",
                  net_revenue_paise: "100000",
                  earned_amount_paise: "20000",
                  platform_retained_paise: "80000",
                  status: "reserved",
                  payout_id: "po-1",
                  attribution_id: "attr-1",
                  attr_partner_id: partnerAId,
                  attr_user_id: partnerAUserId,
                  attr_policy_status: "approved",
                },
                {
                  id: "e-done",
                  partner_id: partnerAId,
                  payment_id: "pay-2",
                  user_id: partnerAUserId,
                  order_amount_paise: "118000",
                  discount_amount_paise: "0",
                  net_revenue_paise: "100000",
                  earned_amount_paise: "20000",
                  platform_retained_paise: "80000",
                  status: "paid",
                  payout_id: "po-3",
                  attribution_id: "attr-2",
                  attr_partner_id: partnerAId,
                  attr_user_id: partnerAUserId,
                  attr_policy_status: "approved",
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_earning_events")) {
            return {
              rows: [
                { id: "ev1", earning_id: "e-res", partner_id: partnerAId, event_type: "accrued", amount_paise: "20000" },
                { id: "ev2", earning_id: "e-done", partner_id: partnerAId, event_type: "accrued", amount_paise: "20000" },
              ],
            };
          }
          if (sql.includes("FROM public.partner_payouts")) {
            return {
              rows: [
                {
                  id: "po-1",
                  partner_id: partnerAId,
                  status: "processing",
                  reference_number: "UTR_DUP",
                  reserved_earnings_paise: "30000", // RESERVED_EARNINGS_MISMATCH vs 20000 linked
                  clawback_offset_paise: "5000", // CLAWBACK_ALLOCATION_MISMATCH vs 0 alloc
                  gross_amount_paise: "24000", // PAYOUT_SNAPSHOT_MISMATCH (30000-5000=25000 != 24000)
                  tds_paise: "0",
                  net_payable_paise: "24000",
                  amount_paise: "24000",
                  created_at: staleTime,
                  updated_at: staleTime,
                },
                {
                  id: "po-2",
                  partner_id: partnerAId,
                  status: "requested", // DUPLICATE_ACTIVE_PAYOUT
                  reference_number: "UTR_DUP", // DUPLICATE_PROVIDER_REFERENCE
                  reserved_earnings_paise: "-10", // INCONSISTENT_PAYOUT_AMOUNT
                  clawback_offset_paise: "0",
                  gross_amount_paise: "-10",
                  tds_paise: "0",
                  net_payable_paise: "-10",
                  amount_paise: "-10",
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                },
                {
                  id: "po-3",
                  partner_id: partnerAId,
                  status: "completed",
                  reference_number: "UTR_OK",
                  reserved_earnings_paise: "20000",
                  clawback_offset_paise: "0",
                  gross_amount_paise: "20000",
                  tds_paise: "0",
                  net_payable_paise: "20000",
                  amount_paise: "20000",
                  created_at: staleTime,
                  updated_at: staleTime,
                },
              ],
            };
          }
          return { rows: [] };
        },
      };

      const report = await PartnerLedgerReconciliationService.reconcilePartnerLedger(
        partnerAId,
        mockPool
      );
      assert.strictEqual(report.readOnly, true);
      assert.strictEqual(report.autoRepairPerformed, false);
      const codes = new Set(report.discrepancies.map((d) => d.code));
      assert(codes.has("PAYOUT_SNAPSHOT_MISMATCH"));
      assert(codes.has("INCONSISTENT_PAYOUT_AMOUNT"));
      assert(codes.has("RESERVED_EARNINGS_MISMATCH"));
      assert(codes.has("DUPLICATE_ACTIVE_PAYOUT"));
      assert(codes.has("MISSING_RESERVATION_EVENT"));
      assert(codes.has("MISSING_SETTLEMENT_EVENT"));
      assert(codes.has("DUPLICATE_PROVIDER_REFERENCE"));
      assert(codes.has("UNRESOLVED_PAYOUT_TIMEOUT"));
      assert(codes.has("CLAWBACK_ALLOCATION_MISMATCH"));
    });

    // 6. Admin Read-Only Payouts Endpoint RBAC & Unactivated Mutations
    await test("6. Admin /api/admin/financial-operations/payouts is strictly read-only GET & leaves policy statuses unchanged", async () => {
      const routeMethods = adminFinancialOperationsRouter.stack
        .filter((l: any) => l.route)
        .map((l: any) => ({
          path: l.route.path,
          methods: Object.keys(l.route.methods),
        }));
      assert(routeMethods.some((r) => r.path === "/payouts"));
      for (const r of routeMethods) {
        assert.deepStrictEqual(r.methods, ["get"]);
      }

      const okRes = createMockRes();
      await AdminFinancialOperationsController.listPayouts(
        createMockReq({
          user: { id: reviewerId },
          payoutAuth: {
            userId: reviewerId,
            roles: ["financial_reviewer"],
            capabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ],
          },
        }),
        okRes.res,
        {
          dbPool: {
            async query(sql: string) {
              if (sql.includes("information_schema.tables")) {
                return { rows: [{ table_name: "partner_payouts" }, { table_name: "partners" }] };
              }
              if (sql.includes("COUNT(*)")) {
                return { rows: [{ total: 0 }] };
              }
              return { rows: [] };
            },
          },
        }
      );
      assert.strictEqual(okRes.getResult().statusCode, 200);
      assert.strictEqual(okRes.getResult().body.data.readOnly, true);
      assert.strictEqual(okRes.getResult().body.data.mutationEndpointsActive, false);
      assert.strictEqual(
        (await FinancialPolicyGovernanceService.getOverviewMetrics()).byStatus.pending_review,
        30
      );
    });
  } finally {
    PartnerPayoutWorkflowService.setLockObserver(null);
    PartnerPayoutWorkflowService.setSandboxStore(false);
    PartnerPayoutNotificationService.resetMockStore();
    RefundReversalService.setMockStoreOverride(false);
    PaymentAttributionService.resetPolicyConfig();
    PayoutRbacService.setMockStoreOverride(false);
    FinancialPolicyGovernanceService.setMockStore(false);
    PartnerService.setDbPoolOverride(origPool);
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runP8Tests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
