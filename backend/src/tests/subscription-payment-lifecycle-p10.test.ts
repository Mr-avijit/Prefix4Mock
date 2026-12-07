import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  CANONICAL_SUBSCRIPTION_STATUSES,
  SubscriptionLifecycleError,
  SubscriptionLifecycleStateMachine,
  WebhookSecurityError,
} from "../services/subscription-lifecycle-state-machine.service";
import { SubscriptionPaymentRecoveryService } from "../services/subscription-payment-recovery.service";
import { SubscriptionService } from "../services/subscription.service";
import { WebhookController } from "../controllers/webhook.controller";
import { AdminFinancialOperationsController } from "../controllers/admin-financial-operations.controller";
import { AdminSubscriptionController } from "../controllers/admin-subscription.controller";
import { adminFinancialOperationsRouter } from "../routes/admin-financial-operations.routes";
import { MockPaymentProvider } from "../services/mock-payment-provider.service";
import { PaymentIdempotencyService } from "../services/payment-idempotency.service";
import { PaymentLifecycleService } from "../services/payment-lifecycle.service";
import { PaymentReconciliationService } from "../services/payment-reconciliation.service";
import { FinancialPolicyGovernanceService } from "../services/financial-policy-governance.service";
import { PAYOUT_CAPABILITIES, PayoutRbacService } from "../services/payout-rbac.service";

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
    if (!nextCalled) return;
  };
  await dispatch();
  return reachedHandler;
}

async function runP10Tests() {
  console.log("=============================================================================");
  console.log("PHASE P10: SUBSCRIPTION LIFECYCLE, WEBHOOK & BILLING RECOVERY TESTS");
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
  const reviewerId = "44444444-4444-4444-8444-444444444444";

  FinancialPolicyGovernanceService.setMockStore(true);
  PayoutRbacService.setMockStoreOverride(true);
  PayoutRbacService.setMockUserAuthorization(genericAdminId, { roles: [] });
  PayoutRbacService.setMockUserAuthorization(reviewerId, { roles: ["financial_reviewer"] });
  PaymentIdempotencyService.resetStore();
  PaymentLifecycleService.resetStore();
  PaymentReconciliationService.resetStore();
  MockPaymentProvider.resetStore();

  const origRzpWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const origRzpKeySecret = process.env.RAZORPAY_KEY_SECRET;

  try {
    // 1. State Machine Transition Matrix & Stale Callback / Expiry Guards
    await test("1. Subscription lifecycle state machine enforces valid transitions, rejects stale reactivation & verifies entitlement windows", () => {
      assert.strictEqual(CANONICAL_SUBSCRIPTION_STATUSES.length, 9);

      // Valid forward transitions
      assert.strictEqual(
        SubscriptionLifecycleStateMachine.validateTransition({
          currentStatus: "pending",
          targetStatus: "active",
          trigger: "payment_verified",
        }).allowed,
        true
      );
      assert.strictEqual(
        SubscriptionLifecycleStateMachine.validateTransition({
          currentStatus: "active",
          targetStatus: "grace_period",
          trigger: "payment_failed_grace",
        }).allowed,
        true
      );
      assert.strictEqual(
        SubscriptionLifecycleStateMachine.validateTransition({
          currentStatus: "grace_period",
          targetStatus: "active",
          trigger: "payment_verified",
        }).allowed,
        true
      );
      assert.strictEqual(
        SubscriptionLifecycleStateMachine.validateTransition({
          currentStatus: "active",
          targetStatus: "cancel_at_period_end",
          trigger: "user_cancel_at_period_end",
        }).allowed,
        true
      );
      assert.strictEqual(
        SubscriptionLifecycleStateMachine.validateTransition({
          currentStatus: "cancel_at_period_end",
          targetStatus: "cancelled",
          trigger: "cron_cancel_at_period_end",
        }).allowed,
        true
      );

      // Invalid & terminal reactivation rejections
      const staleExpired = SubscriptionLifecycleStateMachine.validateTransition({
        currentStatus: "expired",
        targetStatus: "active",
        trigger: "webhook_payment_captured",
      });
      assert.strictEqual(staleExpired.allowed, false);
      assert.strictEqual(staleExpired.code, "STALE_CALLBACK_REJECTED");

      const staleCancelled = SubscriptionLifecycleStateMachine.validateTransition({
        currentStatus: "cancelled",
        targetStatus: "active",
        trigger: "webhook_subscription_activated",
      });
      assert.strictEqual(staleCancelled.allowed, false);
      assert.strictEqual(staleCancelled.code, "STALE_CALLBACK_REJECTED");

      const badPendingToRenewal = SubscriptionLifecycleStateMachine.validateTransition({
        currentStatus: "pending",
        targetStatus: "renewal_pending",
        trigger: "checkout_created",
      });
      assert.strictEqual(badPendingToRenewal.allowed, false);

      // Cancelled / expired dates terminate immediate entitlement
      const now = new Date("2026-12-07T12:00:00.000Z");
      assert.strictEqual(
        SubscriptionLifecycleStateMachine.isEntitlementActive(
          {
            status: "active",
            starts_at: "2026-12-01T00:00:00.000Z",
            ends_at: "2026-12-30T00:00:00.000Z",
          },
          now
        ),
        true
      );
      assert.strictEqual(
        SubscriptionLifecycleStateMachine.isEntitlementActive(
          {
            status: "expired",
            starts_at: "2026-12-01T00:00:00.000Z",
            ends_at: "2026-12-30T00:00:00.000Z",
          },
          now
        ),
        false
      );
      assert.strictEqual(
        SubscriptionLifecycleStateMachine.isEntitlementActive(
          {
            status: "grace_period",
            grace_period_end: "2026-12-07T11:59:59.000Z", // Expired 1 sec ago
          },
          now
        ),
        false
      );
    });

    // 2. Cryptographic Signature Verification, Raw Body Middleware & Gateway Paise Validation
    await test("2. Webhook security enforces raw body middleware on /api/webhooks, timing-safe HMAC & fail-closed secrets", async () => {
      const appSrc = fs.readFileSync(path.resolve(__dirname, "../app.ts"), "utf8");
      assert(appSrc.includes('app.use("/api/webhooks", express.raw({ type: "application/json" }))'));

      // Timing-safe HMAC fails closed on empty secret or malformed signature
      assert.strictEqual(
        SubscriptionLifecycleStateMachine.verifyHmacSha256TimingSafe('{"a":1}', "bad", ""),
        false
      );
      assert.strictEqual(
        SubscriptionLifecycleStateMachine.verifyHmacSha256TimingSafe('{"a":1}', "not-hex", "sec_123"),
        false
      );

      // Unconfigured RAZORPAY_WEBHOOK_SECRET fails closed with WebhookSecurityError -> 503/401
      delete process.env.RAZORPAY_WEBHOOK_SECRET;
      await assert.rejects(
        () => SubscriptionService.persistWebhookEvent('{"event":"payment.captured"}', "a".repeat(64), "evt_1"),
        (err: any) => err instanceof WebhookSecurityError && err.code === "WEBHOOK_SECRET_UNCONFIGURED"
      );

      // Invalid Razorpay webhook signature returns 401 (never 500!) on WebhookController.handleRazorpay
      process.env.RAZORPAY_WEBHOOK_SECRET = "test_rzp_wh_secret_2026";
      const badReq = createMockReq({
        headers: {
          "x-razorpay-signature": "b".repeat(64),
          "x-razorpay-event-id": "evt_bad_sig",
        },
        body: Buffer.from(JSON.stringify({ event: "payment.captured" }), "utf8"),
      });
      const badRes = createMockRes();
      await WebhookController.handleRazorpay(badReq, badRes.res);
      assert.strictEqual(badRes.getResult().statusCode, 401);

      // Non-buffer non-string pre-parsed object on handleRazorpay fails closed with 400
      const parsedReq = createMockReq({
        headers: {
          "x-razorpay-signature": "b".repeat(64),
          "x-razorpay-event-id": "evt_parsed_obj",
        },
        body: { event: "payment.captured" },
      });
      const parsedRes = createMockRes();
      await WebhookController.handleRazorpay(parsedReq, parsedRes.res);
      assert.strictEqual(parsedRes.getResult().statusCode, 400);

      // BigInt Gateway Amount & Currency verification
      const amtOk = SubscriptionLifecycleStateMachine.validateGatewayAmountAndCurrency({
        gatewayAmountPaise: 99900,
        gatewayCurrency: "INR",
        expectedAmountValue: "999.00",
        expectedCurrency: "INR",
      });
      assert.strictEqual(amtOk.valid, true);

      const amtMismatch = SubscriptionLifecycleStateMachine.validateGatewayAmountAndCurrency({
        gatewayAmountPaise: 100, // Partial attacker payload!
        gatewayCurrency: "INR",
        expectedAmountValue: "999.00",
        expectedCurrency: "INR",
      });
      assert.strictEqual(amtMismatch.valid, false);
      assert.strictEqual(amtMismatch.code, "AMOUNT_MISMATCH");

      const currMismatch = SubscriptionLifecycleStateMachine.validateGatewayAmountAndCurrency({
        gatewayAmountPaise: 99900,
        gatewayCurrency: "USD",
        expectedAmountValue: "999.00",
        expectedCurrency: "INR",
      });
      assert.strictEqual(currMismatch.valid, false);
      assert.strictEqual(currMismatch.code, "CURRENCY_MISMATCH");
    });

    // 3. Payment Webhook Deduplication, Replay & Uncertain Outcome Handling
    await test("3. /webhooks/payment enforces deterministic eventId deduplication, replay mismatch 409 & retains AUTHORIZED uncertain state", async () => {
      PaymentIdempotencyService.resetStore();
      PaymentLifecycleService.resetStore();

      const payId = "pay_sim_uncertain_01";
      PaymentLifecycleService.setPaymentState(payId, "PENDING");

      const authPayload = MockPaymentProvider.createSimulatedWebhookPayload(
        "payment.authorized",
        "mock_ord_01",
        payId,
        49900,
        "INR"
      );

      // Uncertain authorization keeps AUTHORIZED state & PENDING_RECONCILIATION (never premature CAPTURED)
      const r1 = createMockReq({
        headers: { "x-mock-signature": authPayload.signature },
        body: Buffer.from(authPayload.rawBody, "utf8"),
      });
      const res1 = createMockRes();
      await WebhookController.handlePaymentWebhook(r1, res1.res);
      assert.strictEqual(res1.getResult().statusCode, 200);
      assert.strictEqual(res1.getResult().body.status, "PENDING_RECONCILIATION");
      assert.strictEqual(PaymentLifecycleService.getPaymentState(payId), "AUTHORIZED");

      // Exact duplicate replay -> 200 duplicated: true
      const rDup = createMockReq({
        headers: { "x-mock-signature": authPayload.signature },
        body: Buffer.from(authPayload.rawBody, "utf8"),
      });
      const resDup = createMockRes();
      await WebhookController.handlePaymentWebhook(rDup, resDup.res);
      assert.strictEqual(resDup.getResult().statusCode, 200);
      assert.strictEqual(resDup.getResult().body.duplicated, true);

      // Reused eventId with mutated payload (replay attack) -> 409 IDEMPOTENCY_KEY_MISMATCH
      const mutatedObj = JSON.parse(authPayload.rawBody);
      mutatedObj.payload.payment.entity.amount = 100;
      const mutatedRaw = JSON.stringify(mutatedObj);
      const mutatedSig = crypto
        .createHmac("sha256", MockPaymentProvider.getSimulatedSecret())
        .update(mutatedRaw)
        .digest("hex");

      const rTamper = createMockReq({
        headers: { "x-mock-signature": mutatedSig },
        body: Buffer.from(mutatedRaw, "utf8"),
      });
      const resTamper = createMockRes();
      await WebhookController.handlePaymentWebhook(rTamper, resTamper.res);
      assert.strictEqual(resTamper.getResult().statusCode, 409);
      assert.strictEqual(resTamper.getResult().body.error, "IDEMPOTENCY_KEY_MISMATCH");
    });

    // 4. Read-Only Recovery Engine & Strict RBAC / No-Store Headers
    await test("4. SubscriptionPaymentRecoveryService detects all stuck/orphan/mismatch/duplicate states read-only & enforces PAYOUT_READ", async () => {
      const nowMs = Date.parse("2026-12-07T12:00:00.000Z");
      const mutatingQueries: string[] = [];

      const mockPool = {
        query: async (sql: string) => {
          if (/^\s*(INSERT|UPDATE|DELETE|ALTER|DROP|CREATE)/i.test(sql)) {
            mutatingQueries.push(sql);
          }
          if (sql.includes("FROM pg_tables")) {
            return {
              rows: [
                { table_name: "payments" },
                { table_name: "user_subscriptions" },
                { table_name: "razorpay_subscriptions" },
                { table_name: "razorpay_webhook_events" },
                { table_name: "webhook_processing_jobs" },
                { table_name: "payment_refunds" },
                { table_name: "payment_state_transitions" },
                { table_name: "payment_reconciliation_findings" },
              ],
            };
          }
          if (sql.includes("FROM public.payments")) {
            return {
              rows: [
                {
                  id: "pay-stuck",
                  user_id: "u1-aaaa",
                  subscription_id: "sub-pending",
                  gateway: "razorpay",
                  gateway_order_id: "ord_stuck",
                  gateway_payment_id: null,
                  amount: "999.00",
                  currency: "INR",
                  status: "pending",
                  paid_at: null,
                  created_at: "2026-12-07T11:00:00.000Z", // 60 mins old -> stuck + missing webhook
                  user_email: "student.a@example.com",
                },
                {
                  id: "pay-paid-no-act",
                  user_id: "u2-bbbb",
                  subscription_id: "sub-still-pending",
                  gateway: "razorpay",
                  gateway_order_id: "ord_paid_orphan",
                  gateway_payment_id: "pay_ok_orphan",
                  amount: "499.00",
                  currency: "INR",
                  status: "paid",
                  paid_at: "2026-12-07T11:50:00.000Z",
                  created_at: "2026-12-07T11:50:00.000Z",
                  user_email: "student.b@example.com",
                },
                {
                  id: "pay-refunded-still-active",
                  user_id: "u3-cccc",
                  subscription_id: "sub-active-after-refund",
                  gateway: "mock",
                  gateway_order_id: "mock_ord_ref",
                  gateway_payment_id: "pay_ref",
                  amount: "799.00",
                  currency: "INR",
                  status: "refunded",
                  paid_at: "2026-12-06T10:00:00.000Z",
                  created_at: "2026-12-06T10:00:00.000Z",
                  user_email: "student.c@example.com",
                },
              ],
            };
          }
          if (sql.includes("FROM public.user_subscriptions")) {
            return {
              rows: [
                {
                  id: "sub-pending",
                  user_id: "u1-aaaa",
                  status: "pending",
                  starts_at: "2026-12-07T11:00:00.000Z",
                  ends_at: "2027-01-07T11:00:00.000Z",
                  price: "999.00",
                  created_at: "2026-12-07T11:00:00.000Z",
                },
                {
                  id: "sub-still-pending",
                  user_id: "u2-bbbb",
                  status: "pending",
                  starts_at: "2026-12-07T11:50:00.000Z",
                  ends_at: "2027-01-07T11:50:00.000Z",
                  price: "499.00",
                  created_at: "2026-12-07T11:50:00.000Z",
                },
                {
                  id: "sub-active-after-refund",
                  user_id: "u3-cccc",
                  status: "active",
                  starts_at: "2026-12-06T10:00:00.000Z",
                  ends_at: "2027-01-06T10:00:00.000Z",
                  price: "0.00",
                  created_at: "2026-12-06T10:00:00.000Z",
                },
                {
                  id: "sub-dup-1",
                  user_id: "u4-dddd",
                  status: "active",
                  starts_at: "2026-12-01T00:00:00.000Z",
                  ends_at: "2027-01-01T00:00:00.000Z",
                  price: "999.00", // also lacks paid payment -> ACTIVATION_WITHOUT_VERIFIED_PAYMENT
                  created_at: "2026-12-01T00:00:00.000Z",
                },
                {
                  id: "sub-dup-2",
                  user_id: "u4-dddd",
                  status: "active",
                  starts_at: "2026-12-02T00:00:00.000Z",
                  ends_at: "2027-01-02T00:00:00.000Z",
                  price: "0.00",
                  created_at: "2026-12-02T00:00:00.000Z",
                },
              ],
            };
          }
          if (sql.includes("FROM public.razorpay_subscriptions")) {
            return {
              rows: [
                {
                  id: "rzp-map-1",
                  user_id: "other-user", // Cross-user mismatch vs u4-dddd!
                  subscription_id: "sub-dup-1",
                  razorpay_subscription_id: "sub_rzp_mismatch",
                },
              ],
            };
          }
          if (sql.includes("FROM public.razorpay_webhook_events")) {
            return {
              rows: [
                {
                  event_id: "evt_dead_letter_1",
                  event_type: "payment.captured",
                  payload: {},
                  signature_valid: true,
                  processed: false,
                  received_at: "2026-12-07T11:30:00.000Z",
                },
              ],
            };
          }
          if (sql.includes("FROM public.webhook_processing_jobs")) {
            return {
              rows: [
                {
                  job_id: "job-1",
                  event_id: "evt_dead_letter_1",
                  status: "dead_letter",
                  attempt_count: 5,
                },
              ],
            };
          }
          if (sql.includes("FROM public.payment_state_transitions")) {
            return {
              rows: [
                {
                  id: "tr-1",
                  payment_id: "pay-stuck",
                  to_status: "AUTHORIZED",
                  created_at: "2026-12-07T11:02:00.000Z",
                },
              ],
            };
          }
          return { rows: [] };
        },
      };

      const report = await SubscriptionPaymentRecoveryService.getOperationsReport(
        { nowMs },
        { dbPool: mockPool }
      );

      assert.strictEqual(mutatingQueries.length, 0);
      assert.strictEqual(report.readOnly, true);
      assert.strictEqual(report.autoRepairPerformed, false);
      assert.strictEqual(report.manualMutationsBlocked, true);
      assert.strictEqual(report.summary.overallStatus, "FAILED");
      assert.strictEqual(report.summary.automatedRecoveryStatus, "BLOCKED");
      assert.strictEqual(report.summary.stuckPendingCount, 1);
      assert.strictEqual(report.summary.uncertainPaymentsCount, 1);
      assert.strictEqual(report.summary.duplicateActiveSubsCount, 1);

      const codes = new Set(report.alerts.map((a) => a.code));
      for (const expected of [
        "STUCK_PENDING_PAYMENT",
        "PAYMENT_MISSING_WEBHOOK_EVENT",
        "FAILED_OR_DEAD_LETTER_WEBHOOK_JOB",
        "PAYMENT_SUCCESS_WITHOUT_ACTIVATION",
        "ACTIVATION_WITHOUT_VERIFIED_PAYMENT",
        "DUPLICATE_ACTIVE_SUBSCRIPTION",
        "RENEWAL_PAYMENT_MISMATCH",
        "INTERRUPTED_OR_UNCERTAIN_PAYMENT",
        "REFUND_ENTITLEMENT_MISMATCH",
      ]) {
        assert(codes.has(expected as any), `Expected recovery alert ${expected}`);
      }

      // Masked PII check
      assert(!JSON.stringify(report).includes("student.a@example.com"));

      // RBAC route check on /api/admin/financial-operations/subscription-lifecycle
      const layer: any = adminFinancialOperationsRouter.stack.find(
        (l: any) => l.route?.path === "/subscription-lifecycle"
      );
      assert(layer, "subscription-lifecycle route must exist");
      assert.deepStrictEqual(Object.keys(layer.route.methods), ["get"]);

      const handles = layer.route.stack.map((s: any) => s.handle);
      const genRes = createMockRes();
      const reached = await runMiddlewareChain(
        handles.slice(1, 3),
        createMockReq({ user: { id: genericAdminId, role: "admin", isAdminVerified: true } }),
        genRes.res
      );
      assert.strictEqual(reached, false);
      assert.strictEqual(genRes.getResult().statusCode, 403);
      assert.strictEqual(genRes.getResult().body.code, "INSUFFICIENT_PAYOUT_PERMISSION");

      // Authorized financial_reviewer receives no-store response
      const okReq = createMockReq({
        user: { id: reviewerId, role: "admin" },
        payoutAuth: { userId: reviewerId, roles: ["financial_reviewer"], capabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ] },
        query: {},
      });
      const okRes = createMockRes();
      await AdminFinancialOperationsController.getSubscriptionLifecycleOps(okReq, okRes.res, {
        dbPool: mockPool,
      });
      assert.strictEqual(okRes.getResult().statusCode, 200);
      assert.strictEqual(
        okRes.getResult().headers["cache-control"],
        "no-store, no-cache, must-revalidate, private"
      );
    });

    // 5. Idempotency Forwarding & Unapproved Policy Freeze Check
    await test("5. Checkout idempotency forwarding, fail-closed verifyPayment & unapproved policy boundaries hold", async () => {
      const subCtrlSrc = fs.readFileSync(
        path.resolve(__dirname, "../controllers/subscription.controller.ts"),
        "utf8"
      );
      assert(subCtrlSrc.includes('req.headers["idempotency-key"]'));
      assert(subCtrlSrc.includes("idempotencyKey"));

      // verifyPayment fails closed when RAZORPAY_KEY_SECRET unset for live order
      delete process.env.RAZORPAY_KEY_SECRET;
      await assert.rejects(
        () =>
          SubscriptionService.verifyPayment({
            userId: genericAdminId,
            orderId: "order_live_123",
            paymentId: "pay_live_123",
            signature: "a".repeat(64),
          }),
        (err: any) => err instanceof WebhookSecurityError && err.code === "GATEWAY_SECRET_UNCONFIGURED"
      );

      // All policies remain pending_review
      const policies = await FinancialPolicyGovernanceService.getPolicies();
      assert.strictEqual(policies.filter((p) => p.status === "approved").length, 0);
    });
  } finally {
    if (origRzpWebhookSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = origRzpWebhookSecret;

    if (origRzpKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = origRzpKeySecret;

    FinancialPolicyGovernanceService.setMockStore(false);
    PayoutRbacService.setMockStoreOverride(false);
    PaymentIdempotencyService.resetStore();
    PaymentLifecycleService.resetStore();
    PaymentReconciliationService.resetStore();
    MockPaymentProvider.resetStore();
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runP10Tests().catch((err) => {
  console.error("Fatal error running P10 tests:", err);
  process.exit(1);
});
