import assert from "node:assert";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { AdminFinancialOperationsController } from "../controllers/admin-financial-operations.controller";
import { AdminFinancialOperationsService } from "../services/admin-financial-operations.service";
import { requirePayoutCapability } from "../middleware/payout-auth.middleware";
import {
  PAYOUT_CAPABILITIES,
  PayoutRbacService,
} from "../services/payout-rbac.service";
import { FinancialPolicyGovernanceService } from "../services/financial-policy-governance.service";
import { PartnerLedgerReconciliationService } from "../services/partner-ledger-reconciliation.service";
import { PaymentAttributionService } from "../services/payment-attribution.service";
import { RefundReversalService } from "../services/refund-reversal.service";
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

async function runMiddlewareChain(middlewares: any[], req: any, res: any): Promise<boolean> {
  let idx = 0;
  let reachedHandler = false;

  const dispatch = async (): Promise<void> => {
    if (idx >= middlewares.length) {
      reachedHandler = true;
      return;
    }
    const fn = middlewares[idx++];
    let nextCalled = false;
    await fn(req, res, async () => {
      nextCalled = true;
      await dispatch();
    });
    if (!nextCalled) {
      return;
    }
  };

  await dispatch();
  return reachedHandler;
}

async function runP7Tests() {
  console.log("=============================================================================");
  console.log("PHASE P7: ADMIN FINANCIAL OPS, TWO-ACTOR RBAC & CONCURRENCY HARDENING TESTS");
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

  const genericAdminId = "10000000-0000-4000-8000-000000000001";
  const settlementOpId = "10000000-0000-4000-8000-000000000002";
  const finReviewerId = "10000000-0000-4000-8000-000000000003";
  const finApproverId = "10000000-0000-4000-8000-000000000004";
  const superAdminId = "10000000-0000-4000-8000-000000000005";
  const partnerUserId = "10000000-0000-4000-8000-000000000006";
  const partnerId = "20000000-0000-4000-8000-000000000011";
  const otherPartnerId = "20000000-0000-4000-8000-000000000099";

  FinancialPolicyGovernanceService.setMockStore(true);
  PayoutRbacService.setMockStoreOverride(true);
  PayoutRbacService.setMockUserAuthorization(genericAdminId, { roles: [] });
  PayoutRbacService.setMockUserAuthorization(settlementOpId, { roles: ["settlement_operator"] });
  PayoutRbacService.setMockUserAuthorization(finReviewerId, { roles: ["financial_reviewer"] });
  PayoutRbacService.setMockUserAuthorization(finApproverId, { roles: ["financial_approver"] });
  PayoutRbacService.setMockUserAuthorization(superAdminId, { roles: ["super_admin"] });
  PayoutRbacService.setMockUserAuthorization(partnerUserId, { roles: [] });

  try {
    // 1. Permission Gating: Generic Admin, Partner & SettlementOperator Isolation
    await test("1. Generic Admin & Partner denied on all Admin Financial Ops; SettlementOperator denied KYC, Reconciliation & KYC Audit", async () => {
      const getPipeline = (routePath: string) => {
        const layer: any = (adminFinancialOperationsRouter.stack || []).find(
          (l: any) => l.route && l.route.path === routePath
        );
        assert.ok(layer, `Route '${routePath}' missing on adminFinancialOperationsRouter`);
        return layer.route.stack.map((s: any) => s.handle);
      };

      const overviewStack = getPipeline("/overview");
      const reconStack = getPipeline("/reconciliation");
      const kycReadyStack = getPipeline("/kyc-readiness");

      // Unauthenticated fails full middleware chain with 401
      {
        const req = createMockReq();
        const res = createMockRes();
        const reached = await runMiddlewareChain(overviewStack.slice(0, 3), req, res.res);
        assert.strictEqual(reached, false);
        assert.strictEqual(res.getResult().statusCode, 401);
      }

      // Authenticated Partner rejected 403 by verifyAdminAuthorization + capability guard
      {
        const req = createMockReq({ user: { id: partnerUserId, role: "partner" } });
        const mockRes = createMockRes();
        const reached = await runMiddlewareChain(overviewStack.slice(1, 3), req, mockRes.res);
        assert.strictEqual(reached, false);
        assert.strictEqual(mockRes.getResult().statusCode, 403);
      }

      // Generic Admin (no financial roles) denied 403 on READ, RECONCILE, KYC_VIEW
      for (const stack of [overviewStack, reconStack, kycReadyStack]) {
        const req = createMockReq({ user: { id: genericAdminId, role: "admin" } });
        const mockRes = createMockRes();
        const reached = await runMiddlewareChain(stack.slice(1, 3), req, mockRes.res);
        assert.strictEqual(reached, false);
        assert.strictEqual(mockRes.getResult().statusCode, 403);
      }

      // SettlementOperator allowed PAYOUT_READ, denied PAYOUT_RECONCILE and PAYOUT_KYC_VIEW
      {
        const reqRead = createMockReq({ user: { id: settlementOpId, role: "admin" } });
        const resRead = createMockRes();
        assert.strictEqual(
          await runMiddlewareChain(overviewStack.slice(1, 3), reqRead, resRead.res),
          true
        );

        const reqRecon = createMockReq({ user: { id: settlementOpId, role: "admin" } });
        const resRecon = createMockRes();
        assert.strictEqual(
          await runMiddlewareChain(reconStack.slice(1, 3), reqRecon, resRecon.res),
          false
        );
        assert.strictEqual(resRecon.getResult().statusCode, 403);

        const reqKyc = createMockReq({ user: { id: settlementOpId, role: "admin" } });
        const resKyc = createMockRes();
        assert.strictEqual(
          await runMiddlewareChain(kycReadyStack.slice(1, 3), reqKyc, resKyc.res),
          false
        );
        assert.strictEqual(resKyc.getResult().statusCode, 403);
      }
    });

    // 2. Two-Actor Verification & Self-Action Hardening
    await test("2. Two-Actor RBAC enforces reviewer !== approver (even for super_admin) and blocks self-action & client actor spoofing", async () => {
      // Self-action blocked even if user holds super_admin + distinct persisted reviewer
      await assert.rejects(
        () =>
          PayoutRbacService.authorizeTwoActorVerification({
            authUserId: superAdminId,
            requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
            persistedRecord: { reviewed_by: finReviewerId },
            persistedPartner: { user_id: superAdminId },
            entityDescription: "Partner KYC verification",
          }),
        (err: any) => err?.statusCode === 403 && err?.code === "SELF_ACTION_FORBIDDEN"
      );

      // Same reviewer === approver blocked 409 even for super_admin
      await assert.rejects(
        () =>
          PayoutRbacService.authorizeTwoActorVerification({
            authUserId: superAdminId,
            requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
            persistedRecord: { reviewed_by: superAdminId },
            persistedPartner: { user_id: partnerUserId },
            entityDescription: "Partner KYC verification",
          }),
        (err: any) => err?.statusCode === 409 && err?.code === "DUAL_CONTROL_VIOLATION"
      );

      // Missing persisted Stage-1 reviewer blocked 409
      await assert.rejects(
        () =>
          PayoutRbacService.authorizeTwoActorVerification({
            authUserId: finApproverId,
            requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
            persistedRecord: { reviewed_by: null },
            persistedPartner: { user_id: partnerUserId },
            entityDescription: "Partner KYC verification",
          }),
        (err: any) => err?.statusCode === 409 && err?.code === "DUAL_CONTROL_VIOLATION"
      );

      // Distinct trusted FinancialApprover allowed
      const ctx = await PayoutRbacService.authorizeTwoActorVerification({
        authUserId: finApproverId,
        requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
        persistedRecord: { reviewed_by: finReviewerId },
        persistedPartner: { user_id: partnerUserId },
        entityDescription: "Partner KYC verification",
      });
      assert.strictEqual(ctx.userId, finApproverId);

      // Controller ignores forged body/query actor & rejects query spoofing (.strict())
      const forgedReq = createMockReq({
        user: { id: settlementOpId, role: "admin" },
        payoutAuth: {
          userId: settlementOpId,
          roles: ["settlement_operator"],
          capabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ],
        },
        query: { actorId: finApproverId },
      });
      const forgedRes = createMockRes();
      await AdminFinancialOperationsController.getAuditHistory(forgedReq, forgedRes.res);
      assert.strictEqual(forgedRes.getResult().statusCode, 400);
    });

    // 3. Overview, KYC Omission for SettlementOperator & Read-Only Reconciliation SQL
    await test("3. Admin Financial Ops overview omits KYC metrics for SettlementOperator & runs strictly read-only SQL without auto-repair", async () => {
      const executedSql: string[] = [];
      const mockPool = {
        async query(sql: string, params: any[] = []) {
          executedSql.push(sql);
          const trimmed = sql.trim().toUpperCase();
          assert(trimmed.startsWith("SELECT"), `Non-SELECT SQL detected: ${trimmed.slice(0, 40)}`);
          assert(!trimmed.includes("PARTNER_PAYOUT_PROFILES") || !trimmed.includes("PAN_ENCRYPTED"));

          if (sql.includes("information_schema.tables")) {
            return {
              rows: [
                { table_name: "partners" },
                { table_name: "partner_earnings" },
                { table_name: "partner_earning_events" },
                { table_name: "partner_payouts" },
                { table_name: "partner_commission_reversals" },
                { table_name: "partner_payout_clawback_allocations" },
                { table_name: "partner_payout_profiles" },
                { table_name: "financial_discrepancies" },
                { table_name: "financial_reconciliation_runs" },
                { table_name: "partner_kyc_audit_logs" },
                { table_name: "financial_policy_governance_events" },
                { table_name: "partner_payout_audit_logs" },
              ],
            };
          }
          if (sql.includes("FROM public.partners") && sql.includes("FILTER")) {
            return {
              rows: [{ total: 4, active: 3, paused: 1, suspended: 0, terminated: 0 }],
            };
          }
          if (sql.includes("FROM public.partners") && sql.includes("WHERE id = $1")) {
            return {
              rows: [{ id: partnerId }],
            };
          }
          if (sql.includes("FROM public.partners") && sql.includes("partner_code")) {
            return {
              rows: [
                { id: partnerId, partner_code: "PARTNER_A", display_name: "Partner Alpha", status: "active" },
              ],
            };
          }
          if (sql.includes("FROM public.partner_payout_profiles")) {
            return {
              rows: [
                {
                  pending_review: 2,
                  verified: 1,
                  rejected: 0,
                  unverified: 1,
                  bank_verified: 1,
                  bank_pending: 2,
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_earnings") && sql.includes("total_entries")) {
            return {
              rows: [{ total_entries: 0, total_earned_paise: "0" }],
            };
          }
          if (sql.includes("FROM public.financial_discrepancies")) {
            return { rows: [{ open_count: 1, critical_count: 1 }] };
          }
          if (sql.includes("FROM public.financial_reconciliation_runs")) {
            return { rows: [] };
          }
          return { rows: [] };
        },
      };

      // SettlementOperator gets overview WITHOUT KYC metrics
      const opOverview = await AdminFinancialOperationsService.getOverview(
        { capabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ, PAYOUT_CAPABILITIES.PAYOUT_SETTLE] },
        { dbPool: mockPool }
      );
      assert.strictEqual(opOverview.readOnly, true);
      assert.strictEqual(opOverview.payoutExecutionActive, false);
      assert.strictEqual(opOverview.kycMutationsActive, false);
      assert.strictEqual(opOverview.kycSummary.visible, false);
      assert.strictEqual(opOverview.kycSummary.pendingReview, null);
      // With 0 recorded earnings rows, never fabricates "₹0.00" balance breakdown
      assert.strictEqual(opOverview.recordedLedger.totalEntries, 0);
      assert.strictEqual(opOverview.recordedLedger.totalEarnedPaise, null);
      assert.strictEqual(opOverview.recordedLedger.statusBreakdown, null);
      assert.strictEqual(opOverview.policyReadiness.totalPolicies, 30);
      assert.strictEqual(opOverview.policyReadiness.approvedPolicies, 0);
      assert.strictEqual(opOverview.policyReadiness.allPoliciesLocked, true);

      // FinancialReviewer gets overview WITH KYC metrics
      const revOverview = await AdminFinancialOperationsService.getOverview(
        { capabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ, PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] },
        { dbPool: mockPool }
      );
      assert.strictEqual(revOverview.kycSummary.visible, true);
      assert.strictEqual(revOverview.kycSummary.pendingReview, 2);

      // Read-only reconciliation reports no auto-repair
      const reconRes = await AdminFinancialOperationsService.getPartnerReconciliation(
        { partnerId, code: "all", severity: "all" },
        { dbPool: mockPool }
      );
      assert.strictEqual(reconRes.readOnly, true);
      assert.strictEqual(reconRes.autoRepairPerformed, false);
      assert.strictEqual(reconRes.report?.readOnly, true);
      assert.strictEqual(reconRes.report?.autoRepairPerformed, false);
      assert(executedSql.length > 0);
    });

    // 4. Safe Audit History DTOs, PII Redaction & KYC Audit Permission Boundary
    await test("4. Audit history enforces PAYOUT_KYC_VIEW on KYC logs, scrubs PII/diagnostics, and preserves deterministic pagination", async () => {
      const mockPool = {
        async query(sql: string, params: any[] = []) {
          if (sql.includes("information_schema.tables")) {
            return {
              rows: [
                { table_name: "partner_kyc_audit_logs" },
                { table_name: "financial_reconciliation_runs" },
                { table_name: "financial_policy_governance_events" },
                { table_name: "partner_payout_audit_logs" },
                { table_name: "partners" },
              ],
            };
          }
          if (sql.includes("FROM public.partner_kyc_audit_logs")) {
            assert.strictEqual(params[0], partnerId);
            return {
              rows: [
                {
                  id: "kyc-evt-1",
                  partner_id: partnerId,
                  partner_code: "PARTNER_A",
                  payout_profile_id: "30000000-0000-4000-8000-000000000001",
                  action: "submitted_for_review",
                  scope: "kyc",
                  from_kyc_status: "unverified",
                  to_kyc_status: "pending_review",
                  from_bank_status: "unverified",
                  to_bank_status: "pending",
                  actor_role: "partner",
                  reason: "postgres://secret@db failed SQLSTATE 42P01",
                  request_id: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.forged",
                  created_at: new Date("2026-12-07T04:00:00.000Z"),
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_payout_audit_logs")) {
            return {
              rows: [
                {
                  id: "pay-evt-1",
                  payout_id: "40000000-0000-4000-8000-000000000001",
                  partner_id: partnerId,
                  partner_code: "PARTNER_A",
                  actor_role: "financial_reviewer",
                  action: "payout_reviewed",
                  from_status: "requested",
                  to_status: "pending",
                  reason: "Verified ledger totals",
                  created_at: new Date("2026-12-07T03:00:00.000Z"),
                },
              ],
            };
          }
          return { rows: [] };
        },
      };

      // SettlementOperator denied category=kyc (403)
      await assert.rejects(
        () =>
          AdminFinancialOperationsService.getAuditHistory(
            { category: "kyc", page: 1, limit: 20 },
            { capabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ, PAYOUT_CAPABILITIES.PAYOUT_SETTLE] },
            { dbPool: mockPool }
          ),
        (err: any) => err?.statusCode === 403 && err?.code === "INSUFFICIENT_PAYOUT_PERMISSION"
      );

      // SettlementOperator asking for "all" omits kyc events cleanly
      const opAudit = await AdminFinancialOperationsService.getAuditHistory(
        { category: "all", partnerId, page: 1, limit: 20 },
        { capabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ] },
        { dbPool: mockPool }
      );
      assert.strictEqual(opAudit.kycAuditIncluded, false);
      assert(opAudit.items.every((i) => i.category !== "kyc"));

      // FinancialReviewer receives KYC audit with scrubbed DB traces & stripped JWT requestId
      const revAudit = await AdminFinancialOperationsService.getAuditHistory(
        { category: "all", partnerId, page: 1, limit: 20 },
        { capabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ, PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] },
        { dbPool: mockPool }
      );
      assert.strictEqual(revAudit.kycAuditIncluded, true);
      const kycEvt = revAudit.items.find((i) => i.category === "kyc")!;
      assert.strictEqual(kycEvt.reasonOrNotes, "Note scrubbed by financial safety policy.");
      assert.strictEqual(kycEvt.requestId, null);
      const serialized = JSON.stringify(revAudit);
      assert(!serialized.includes("postgres://"));
      assert(!serialized.includes("eyJhbGci"));
    });

    // 5. Financial Policy Readiness & Immutability + Policy-Blocked KYC Readiness
    await test("5. Policies list preserves pending_review across all 30 POL-xxx decisions and keeps KYC mutations blocked", async () => {
      const policiesRes = await AdminFinancialOperationsService.listPoliciesReadiness({});
      assert.strictEqual(policiesRes.readOnly, true);
      assert.strictEqual(policiesRes.total, 30);
      assert.strictEqual(policiesRes.approvedCount, 0);
      assert(policiesRes.items.every((p) => p.status === "pending_review"));
      assert(policiesRes.items.every((p) => p.approvalActionsEnabled === false));
      const overviewMetrics = await FinancialPolicyGovernanceService.getOverviewMetrics();
      assert.strictEqual(overviewMetrics.byStatus.pending_review, 30);

      const kycReady = await AdminFinancialOperationsService.getKycWorkflowReadiness();
      assert.strictEqual(kycReady.readOnly, true);
      assert.strictEqual(kycReady.mutationEndpointsActive, false);
      assert.strictEqual(kycReady.twoActorVerificationEnabled, true);
      assert(kycReady.policyBlockers.some((b) => b.id === "POL-021"));
      assert(kycReady.policyBlockers.some((b) => b.id === "POL-022"));
      assert(kycReady.policyBlockers.some((b) => b.id === "BDR-07"));
    });

    // 6. Lock-Order Monotonicity, Concurrent Payout Attachment Race & Cross-Partner Ownership Rejection
    await test("6. RefundReversalService enforces strict monotonic L1->L2->L3->L4a->L4b lock order and rejects concurrent L3->L2 race & cross-partner mismatch", async () => {
      RefundReversalService.setMockStoreOverride(true);
      const observedLevels: string[] = [];
      RefundReversalService.setLockOrderObserver((evt) => {
        observedLevels.push(evt.level);
      });

      const store = RefundReversalService.getMockStore()!;
      const pId = partnerId;
      const payoutId = "50000000-0000-4000-8000-000000000001";
      const e1 = "60000000-0000-4000-8000-000000000001";
      const e2 = "60000000-0000-4000-8000-000000000002";

      store.partners.set(pId, { id: pId, status: "active" });
      store.payouts.set(payoutId, {
        id: payoutId,
        partner_id: pId,
        status: "requested",
        created_at: new Date(),
      });
      store.attributions.set("pay_mono_1", {
        payment_id: "pay_mono_1",
        partner_id: pId,
        policy_version: "v1_net_rev_14d",
        policy_approval_status: "approved",
        gross_order_paise: 118000n,
      });
      store.earnings.set(e1, {
        id: e1,
        partner_id: pId,
        payment_id: "pay_mono_1",
        earned_amount_paise: 20000n,
        status: "reserved",
        payout_id: payoutId,
        created_at: new Date(1000),
      });
      store.earnings.set(e2, {
        id: e2,
        partner_id: pId,
        payment_id: "pay_mono_2",
        earned_amount_paise: 30000n,
        status: "reserved",
        payout_id: payoutId,
        created_at: new Date(2000),
      });

      await RefundReversalService.processRefundReversal({
        paymentId: "pay_mono_1",
        razorpayRefundId: "rfnd_mono_1",
        refundAmountPaise: 118000n,
        isFullRefund: true,
      });

      const rank: Record<string, number> = { L1: 1, L2: 2, L3: 3, L4a: 4, L4b: 5 };
      for (let i = 1; i < observedLevels.length; i++) {
        assert(
          rank[observedLevels[i]] >= rank[observedLevels[i - 1]],
          `Non-monotonic lock transition ${observedLevels[i - 1]} -> ${observedLevels[i]} in [${observedLevels.join(",")}]`
        );
      }

      // Cross-partner ownership mismatch check (earning belongs to otherPartnerId, attribution to partnerId)
      const eMismatch = "60000000-0000-4000-8000-000000000003";
      store.attributions.set("pay_mismatch", {
        payment_id: "pay_mismatch",
        partner_id: pId,
        policy_version: "v1_net_rev_14d",
        policy_approval_status: "approved",
        gross_order_paise: 118000n,
      });
      store.earnings.set(eMismatch, {
        id: eMismatch,
        partner_id: otherPartnerId,
        payment_id: "pay_mismatch",
        earned_amount_paise: 10000n,
        status: "available",
        payout_id: null,
        created_at: new Date(),
      });

      await assert.rejects(
        () =>
          RefundReversalService.processRefundReversal({
            paymentId: "pay_mismatch",
            razorpayRefundId: "rfnd_mismatch",
            refundAmountPaise: 118000n,
            isFullRefund: true,
          }),
        (err: any) => err?.statusCode === 409 && err?.code === "PARTNER_OWNERSHIP_MISMATCH"
      );

      // Concurrent L3 -> L2 attachment race simulation: preEarning has payout_id=null, locked row flips payout_id during L2/L3 gap
      const activeRacePayoutId = "50000000-0000-4000-8000-000000000002";
      store.payouts.set(activeRacePayoutId, {
        id: activeRacePayoutId,
        partner_id: pId,
        status: "pending",
        created_at: new Date(),
      });
      const eRace = "60000000-0000-4000-8000-000000000004";
      store.attributions.set("pay_race", {
        payment_id: "pay_race",
        partner_id: pId,
        policy_version: "v1_net_rev_14d",
        policy_approval_status: "approved",
        gross_order_paise: 118000n,
      });
      store.earnings.set(eRace, {
        id: eRace,
        partner_id: pId,
        payment_id: "pay_race",
        earned_amount_paise: 10000n,
        status: "available",
        payout_id: null,
        created_at: new Date(),
      });

      observedLevels.length = 0;
      RefundReversalService.setLockOrderObserver((evt) => {
        observedLevels.push(evt.level);
        if (evt.level === "L2") {
          // Simulate concurrent out-of-band attachment right before L3
          const row = store.earnings.get(eRace);
          if (row) {
            row.status = "reserved";
            row.payout_id = activeRacePayoutId;
          }
        }
      });

      await assert.rejects(
        () =>
          RefundReversalService.processRefundReversal({
            paymentId: "pay_race",
            razorpayRefundId: "rfnd_race",
            refundAmountPaise: 118000n,
            isFullRefund: true,
          }),
        (err: any) => err?.statusCode === 409 && err?.code === "LOCK_ORDER_STATE_CHANGED"
      );
      // Crucially, ZERO L2 lock acquired after L3 even on race failure
      assert.deepStrictEqual(observedLevels, ["L1", "L2", "L3"]);

      // Also assert PartnerLedgerReconciliationService detects PARTNER_OWNERSHIP_MISMATCH
      const mismatchPool = {
        async query(sql: string) {
          if (sql.includes("information_schema.tables")) {
            return {
              rows: [
                { table_name: "partners" },
                { table_name: "partner_payment_attributions" },
                { table_name: "partner_earnings" },
                { table_name: "partner_earning_events" },
                { table_name: "partner_payouts" },
                { table_name: "partner_commission_reversals" },
                { table_name: "partner_payout_clawback_allocations" },
              ],
            };
          }
          if (sql.includes("FROM public.partners")) {
            return { rows: [{ id: partnerId, partner_code: "PARTNER_A" }] };
          }
          if (sql.includes("FROM public.partner_earnings pe")) {
            return {
              rows: [
                {
                  id: "60000000-0000-4000-8000-000000000088",
                  partner_id: partnerId,
                  payment_id: "pay-88",
                  user_id: "usr-88",
                  order_amount_paise: "118000",
                  discount_amount_paise: "0",
                  net_revenue_paise: "100000",
                  earned_amount_paise: "20000",
                  platform_retained_paise: "80000",
                  status: "reserved",
                  payout_id: "99999999-0000-4000-8000-000000000099",
                  payout_partner_id: otherPartnerId,
                  attribution_id: "attr-88",
                  attr_partner_id: partnerId,
                  attr_user_id: "usr-88",
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_payouts")) {
            return {
              rows: [
                {
                  id: "99999999-0000-4000-8000-000000000099",
                  partner_id: otherPartnerId,
                  status: "requested",
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_earning_events")) {
            return {
              rows: [
                {
                  id: "evt-88",
                  earning_id: "60000000-0000-4000-8000-000000000088",
                  partner_id: partnerId,
                  event_type: "accrued",
                  amount_paise: "20000",
                },
              ],
            };
          }
          return { rows: [] };
        },
      };
      const rec = await PartnerLedgerReconciliationService.reconcilePartnerLedger(
        partnerId,
        mismatchPool
      );
      assert(rec.discrepancies.some((d) => d.code === "PARTNER_OWNERSHIP_MISMATCH"));
    });

    // 7. Route Registration & No Mutation Endpoints Exist
    await test("7. /admin/financial-operations mounts solely GET endpoints and leaves existing KYC / Policy state untouched", () => {
      const routeMethods = adminFinancialOperationsRouter.stack
        .filter((l: any) => l.route)
        .map((l: any) => ({
          path: l.route.path,
          methods: Object.keys(l.route.methods),
        }));
      assert(routeMethods.length === 9);
      for (const r of routeMethods) {
        assert.deepStrictEqual(r.methods, ["get"], `Non-GET method registered on ${r.path}`);
      }

      const routesIndexSource = fs.readFileSync(
        path.resolve(__dirname, "../routes/index.ts"),
        "utf8"
      );
      assert(routesIndexSource.includes('"/admin/financial-operations"'));
    });
  } finally {
    RefundReversalService.setLockOrderObserver(null);
    RefundReversalService.setMockStoreOverride(false);
    PaymentAttributionService.resetPolicyConfig();
    PayoutRbacService.setMockStoreOverride(false);
    FinancialPolicyGovernanceService.setMockStore(false);
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runP7Tests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
