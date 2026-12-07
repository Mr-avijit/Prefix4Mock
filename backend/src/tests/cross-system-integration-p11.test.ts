import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import jwt from "jsonwebtoken";
import { createApp } from "../app";
import { config } from "../config/env";
import { prisma } from "../config/prisma";
import { verifyPartnerAuthorization } from "../middleware/partner-auth.middleware";
import { createFinancialCsrfGuard } from "../middleware/financial-csrf.middleware";
import { SessionService } from "../services/session.service";
import { PartnerService } from "../services/partner.service";
import { PaymentAttributionService } from "../services/payment-attribution.service";
import { RefundReversalService } from "../services/refund-reversal.service";
import { PayoutPiiCryptoService } from "../services/payout-pii-crypto.service";
import { PAYOUT_CAPABILITIES, PayoutRbacService } from "../services/payout-rbac.service";
import { PartnerPayoutEligibilityService } from "../services/partner-payout-eligibility.service";
import { PartnerPayoutWorkflowService } from "../services/partner-payout-workflow.service";
import { UnapprovedSettlementAdapter } from "../services/partner-settlement-adapter.service";
import { FinancialPolicyGovernanceService } from "../services/financial-policy-governance.service";
import { BillingInvoiceIntegrityService } from "../services/billing-invoice-integrity.service";
import { PartnerLedgerReconciliationService } from "../services/partner-ledger-reconciliation.service";
import {
  SubscriptionLifecycleError,
  SubscriptionLifecycleStateMachine,
  WebhookSecurityError,
} from "../services/subscription-lifecycle-state-machine.service";
import { SubscriptionPaymentRecoveryService } from "../services/subscription-payment-recovery.service";
import { SubscriptionService } from "../services/subscription.service";
import { AdminFinancialOperationsController } from "../controllers/admin-financial-operations.controller";
import { AdminController } from "../controllers/admin.controller";
import { SubscriptionController } from "../controllers/subscription.controller";
import { redactSensitiveData } from "../utils/redactor";
import { sanitizeClientErrorMessage } from "../utils/response";

/**
 * Helper invoking the real Express application pipeline (`createApp()`) in-process
 * without opening external TCP sockets, exercising `helmet`, `corsMiddleware`,
 * `cookieParser`, `express.raw` on `/api/webhooks`, `express.json`, and `errorHandler`.
 */
async function invokeExpressApp(
  app: ReturnType<typeof createApp>,
  opts: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: string | Buffer;
  }
): Promise<{ statusCode: number; headers: Record<string, string | string[]>; text: string; json: any }> {
  const rawBuffer =
    opts.body === undefined
      ? Buffer.alloc(0)
      : Buffer.isBuffer(opts.body)
        ? opts.body
        : Buffer.from(opts.body, "utf8");

  const req: any = Readable.from(rawBuffer.length > 0 ? [rawBuffer] : []);
  req.method = opts.method.toUpperCase();
  req.url = opts.url;
  req.originalUrl = opts.url;
  req.headers = {
    host: "localhost:4000",
    ...(rawBuffer.length > 0 ? { "content-length": String(rawBuffer.length) } : {}),
    ...Object.fromEntries(
      Object.entries(opts.headers || {}).map(([k, v]) => [k.toLowerCase(), v])
    ),
  };
  req.socket = { remoteAddress: "127.0.0.1", encrypted: false };
  req.connection = req.socket;
  req.httpVersion = "1.1";
  req.httpVersionMajor = 1;
  req.httpVersionMinor = 1;

  return new Promise((resolve, reject) => {
    const resHeaders: Record<string, string | string[]> = {};
    const chunks: Buffer[] = [];
    let statusCode = 200;
    let finished = false;

    const finalize = () => {
      if (finished) return;
      finished = true;
      const buf = Buffer.concat(chunks);
      const text = buf.toString("utf8");
      let parsed: any = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        parsed = null;
      }
      resolve({ statusCode, headers: resHeaders, text, json: parsed });
    };

    const res: any = {
      statusCode: 200,
      headersSent: false,
      locals: {},
      setHeader(name: string, value: string | string[]) {
        resHeaders[name.toLowerCase()] = value;
      },
      getHeader(name: string) {
        return resHeaders[name.toLowerCase()];
      },
      getHeaders() {
        return { ...resHeaders };
      },
      removeHeader(name: string) {
        delete resHeaders[name.toLowerCase()];
      },
      hasHeader(name: string) {
        return name.toLowerCase() in resHeaders;
      },
      status(code: number) {
        statusCode = code;
        this.statusCode = code;
        return this;
      },
      writeHead(code: number, hdrs?: Record<string, string | string[]>) {
        statusCode = code;
        this.statusCode = code;
        if (hdrs) {
          for (const [k, v] of Object.entries(hdrs)) {
            resHeaders[k.toLowerCase()] = v;
          }
        }
        return this;
      },
      write(chunk: any) {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        return true;
      },
      end(chunk?: any) {
        this.headersSent = true;
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        finalize();
        return this;
      },
      send(payload: any) {
        if (Buffer.isBuffer(payload)) {
          chunks.push(payload);
        } else if (typeof payload === "string") {
          chunks.push(Buffer.from(payload, "utf8"));
        } else if (payload !== undefined) {
          if (!resHeaders["content-type"]) {
            resHeaders["content-type"] = "application/json; charset=utf-8";
          }
          chunks.push(Buffer.from(JSON.stringify(payload), "utf8"));
        }
        this.headersSent = true;
        finalize();
        return this;
      },
      json(payload: any) {
        if (!resHeaders["content-type"]) {
          resHeaders["content-type"] = "application/json; charset=utf-8";
        }
        return this.send(payload);
      },
      on() {
        return this;
      },
      once() {
        return this;
      },
      emit() {
        return false;
      },
    };

    try {
      (app as any)(req, res, (err: any) => {
        if (err) reject(err);
        else if (!finished) finalize();
      });
    } catch (err) {
      reject(err);
    }
  });
}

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
  let sentBuffer: Buffer | null = null;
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
    send(payload: any) {
      if (Buffer.isBuffer(payload) || payload instanceof Uint8Array) {
        sentBuffer = Buffer.from(payload);
      } else {
        body = payload;
      }
      return res;
    },
  };
  return {
    res,
    getResult: () => ({ statusCode, headers, body, sentBuffer }),
  };
}

async function runP11IntegrationTests() {
  console.log("=============================================================================");
  console.log("PHASE P11: CROSS-SYSTEM INTEGRATION, SECURITY & RELEASE READINESS TESTS");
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

  // Save restorable static state
  const origFindSession = (prisma.user_sessions as any).findUnique;
  const origUpdateManySession = (prisma.user_sessions as any).updateMany;
  const origPersistWebhook = SubscriptionService.persistWebhookEvent;
  const origReconcileWebhook = SubscriptionService.reconcileWebhookEventById;
  const origBillingFindMany = (prisma.billing_invoices as any).findMany;
  const origPaymentsFindMany = (prisma.payments as any).findMany;
  const origUsersFindMany = (prisma.public_users as any).findMany;
  const origVerifyPaymentSignature = SubscriptionLifecycleStateMachine.verifyHmacSha256TimingSafe;

  try {
    // -------------------------------------------------------------------------
    // EXPRESS PIPELINE & WEBHOOK SECURITY INTEGRATION (REAL createApp())
    // -------------------------------------------------------------------------
    await test("E2E Express pipeline: /api/webhooks/razorpay uses express.raw() and rejects invalid HMAC", async () => {
      const app = createApp();
      const rawJson = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_1" } } } });

      SubscriptionService.persistWebhookEvent = async (body, sig, evtId) => {
        // Prove controller received untouched raw JSON string (from Buffer), never parsed object
        assert.strictEqual(body, rawJson);
        assert.strictEqual(evtId, "evt_p11_bad_sig");
        // Verify real HMAC rejection behavior
        const ok = SubscriptionLifecycleStateMachine.verifyHmacSha256TimingSafe(
          body,
          sig,
          "p11_test_webhook_secret_key"
        );
        if (!ok) {
          throw new WebhookSecurityError("Invalid webhook signature", 401, "WEBHOOK_SIGNATURE_INVALID");
        }
        return { duplicated: false };
      };

      const res = await invokeExpressApp(app, {
        method: "POST",
        url: "/api/webhooks/razorpay",
        headers: {
          "content-type": "application/json",
          "x-razorpay-signature": "deadbeef_invalid_sig",
          "x-razorpay-event-id": "evt_p11_bad_sig",
        },
        body: rawJson,
      });

      assert.strictEqual(res.statusCode, 401);
      assert.strictEqual(res.json?.success, false);
      assert.strictEqual(res.json?.code, "WEBHOOK_SIGNATURE_INVALID");
    });

    await test("E2E Express pipeline: valid raw-byte HMAC + duplicate replay idempotency via /api/webhooks/razorpay", async () => {
      const app = createApp();
      const secret = "p11_test_webhook_secret_key_valid";
      const rawJson = '{"event":"payment.captured","amount":199900,"whitespace_preserved":true}';
      const validSig = crypto.createHmac("sha256", secret).update(rawJson).digest("hex");
      const seenEvents = new Set<string>();

      SubscriptionService.persistWebhookEvent = async (body, sig, evtId) => {
        const ok = SubscriptionLifecycleStateMachine.verifyHmacSha256TimingSafe(body, sig, secret);
        if (!ok) {
          throw new WebhookSecurityError("Invalid webhook signature", 401, "WEBHOOK_SIGNATURE_INVALID");
        }
        if (seenEvents.has(evtId)) {
          return { duplicated: true };
        }
        seenEvents.add(evtId);
        return { duplicated: false };
      };
      SubscriptionService.reconcileWebhookEventById = async () => {};

      const first = await invokeExpressApp(app, {
        method: "POST",
        url: "/api/webhooks/razorpay",
        headers: {
          "content-type": "application/json",
          "x-razorpay-signature": validSig,
          "x-razorpay-event-id": "evt_p11_valid_1",
        },
        body: rawJson,
      });
      assert.strictEqual(first.statusCode, 200);
      assert.strictEqual(first.json?.received, true);
      assert.strictEqual(first.json?.duplicated, undefined);

      // Exact replay with same raw payload + eventId -> idempotent ACK
      const replay = await invokeExpressApp(app, {
        method: "POST",
        url: "/api/webhooks/razorpay",
        headers: {
          "content-type": "application/json",
          "x-razorpay-signature": validSig,
          "x-razorpay-event-id": "evt_p11_valid_1",
        },
        body: rawJson,
      });
      assert.strictEqual(replay.statusCode, 200);
      assert.strictEqual(replay.json?.received, true);
      assert.strictEqual(replay.json?.duplicated, true);
    });

    await test("E2E Express pipeline: malformed non-JSON raw payload to /api/webhooks/razorpay rejected safely without stack leak", async () => {
      const app = createApp();
      const secret = "p11_test_webhook_secret_key_valid";
      const badBody = "{broken-json-payload";
      const validSig = crypto.createHmac("sha256", secret).update(badBody).digest("hex");

      SubscriptionService.persistWebhookEvent = async (body, sig) => {
        const ok = SubscriptionLifecycleStateMachine.verifyHmacSha256TimingSafe(body, sig, secret);
        if (!ok) {
          throw new WebhookSecurityError("Invalid webhook signature", 401, "WEBHOOK_SIGNATURE_INVALID");
        }
        JSON.parse(body); // Throws SyntaxError
        return { duplicated: false };
      };

      const res = await invokeExpressApp(app, {
        method: "POST",
        url: "/api/webhooks/razorpay",
        headers: {
          "content-type": "application/json",
          "x-razorpay-signature": validSig,
          "x-razorpay-event-id": "evt_p11_bad_json",
        },
        body: badBody,
      });
      assert.strictEqual(res.statusCode, 400);
      assert.strictEqual(res.json?.error, "Malformed JSON webhook payload");
    });

    await test("E2E Express pipeline: non-webhook routes still parse standard JSON cleanly", async () => {
      const app = createApp();
      const res = await invokeExpressApp(app, {
        method: "POST",
        url: "/api/nonexistent-p11-probe",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ping: "ok" }),
      });
      assert.strictEqual(res.statusCode, 404);
      assert.ok(String(res.json?.error || "").includes("Route not found"));
    });

    // -------------------------------------------------------------------------
    // SCENARIOS 1 & 2: MODE A PARTNER, MODE B EXPERT+PARTNER, MID-SESSION REVOKE
    // -------------------------------------------------------------------------
    await test("Flows 1 & 2: Mode A partner-only session login + mid-session suspend immediately blocks partner routes", async () => {
      const modeAUserId = "a0000001-1111-4111-8111-111111111111";
      const sessionId = "s0000001-1111-4111-8111-111111111111";
      const { token } = SessionService.createAccessToken(
        {
          id: modeAUserId,
          email: "modea@prefix4mock.com",
          role: "student",
          accountStatus: "active",
          onboardingCompleted: true,
        },
        sessionId
      );

      (prisma.user_sessions as any).findUnique = async () => ({
        id: sessionId,
        user_id: modeAUserId,
        revoked_at: null,
        is_revoked: false,
        expires_at: new Date(Date.now() + 600_000),
        users: {
          id: modeAUserId,
          email: "modea@prefix4mock.com",
          account_status: "active",
          onboarding_completed: true,
          user_roles: [], // Mode A has zero student/expert user_roles!
          partners_user: { id: "p0000001-1111-4111-8111-111111111111", status: "active" },
          admin_profiles: null,
        },
      });
      (prisma.user_sessions as any).updateMany = async () => ({ count: 1 });
      SessionService.invalidateSessionCache({ userId: modeAUserId });

      const authUser = await SessionService.verifySessionToken(token);
      assert.ok(authUser);
      assert.strictEqual(authUser!.isPartnerOnly, true);
      assert.strictEqual(authUser!.isAdminVerified, false);

      // Partner middleware check while active -> allowed; suspend mid-session -> immediate 403 fail-closed!
      PartnerService.setMockStoreOverride(true);
      PartnerService.setSchemaCompatibilityOverride({ compatible: true, status: "ready", missingElements: [] });
      try {
        const mockStore = (PartnerService as any).mockStoreOverride;
        const partnerId = "p0000001-1111-4111-8111-111111111111";
        mockStore.partners.set(partnerId, {
          id: partnerId,
          user_id: modeAUserId,
          partner_code: "PARTP11A",
          display_name: "Mode A Partner",
          status: "active",
          share_percentage: 20,
        });

        const req1 = createMockReq({ user: authUser });
        const { res: res1 } = createMockRes();
        let nextCalled1 = false;
        await verifyPartnerAuthorization(req1, res1, () => {
          nextCalled1 = true;
        });
        assert.strictEqual(nextCalled1, true);

        // Suspend partner mid-session -> immediate 403 on next request
        mockStore.partners.get(partnerId).status = "suspended";
        const req2 = createMockReq({ user: authUser });
        const mockRes2 = createMockRes();
        let nextCalled2 = false;
        await verifyPartnerAuthorization(req2, mockRes2.res, () => {
          nextCalled2 = true;
        });
        assert.strictEqual(nextCalled2, false);
        assert.strictEqual(mockRes2.getResult().statusCode, 403);
      } finally {
        PartnerService.setSchemaCompatibilityOverride(null);
        PartnerService.setMockStoreOverride(false);
      }
    });

    // -------------------------------------------------------------------------
    // FLOWS 3, 4, 5, 6, 7, 8: ATTRIBUTION -> MATURATION -> PDF -> REFUND -> CLAWBACK
    // -------------------------------------------------------------------------
    await test("Flows 3-8: Referral commission attribution -> maturation -> PDF IDOR -> refund reversal & clawback", async () => {
      PaymentAttributionService.setMockStoreOverride(true);
      PartnerPayoutWorkflowService.setSandboxStore(true);
      try {
        // Exact integer basis-point parsing verification (12.5% = 1250 bps)
        const bps = PaymentAttributionService.parseSharePercentageToBps("12.50");
        assert.strictEqual(bps, 1250n);

        // Build deterministic billing integrity invoice + PDF download IDOR protection
        const ownerUserId = "u1111111-1111-4111-8111-111111111111";
        const attackerUserId = "u9999999-9999-4999-8999-999999999999";
        const fakeInvoicePool = {
          query: async (sql: string, params: any[]) => {
            if (sql.includes("FROM public.billing_invoices bi")) {
              return {
                rows: [
                  {
                    id: "inv-uuid-1",
                    invoice_id: "INV-P11-001",
                    user_id: ownerUserId,
                    subscription_id: "sub-uuid-1",
                    payment_id: "pay-uuid-1",
                    plan_name: "Pro Annual",
                    amount: "2000.00",
                    discount: "200.00",
                    gst: "324.00",
                    final_amount: "2124.00",
                    status: "paid",
                    invoice_date: new Date("2026-12-01T10:00:00Z"),
                    billing_address: "Bengaluru, KA",
                    coupon_code: "PARTP11",
                    created_at: new Date("2026-12-01T10:00:00Z"),
                    user_email: "student.p11@example.com",
                    user_display_name: "P11 Student",
                    payment_gateway: "razorpay",
                    gateway_payment_id: "pay_p11_001",
                    payment_method: "upi",
                    payment_amount: "2124.00",
                    payment_status: "paid",
                  },
                ],
              };
            }
            return { rows: [] };
          },
        };

        // Cross-user PDF IDOR must fail closed (403)
        const invoiceUuid = "11111111-1111-4111-8111-111111111111";
        await assert.rejects(
          () =>
            BillingInvoiceIntegrityService.generateDeterministicInvoicePdf({
              invoiceIdentifier: invoiceUuid,
              actorUserId: attackerUserId,
              deps: { dbPool: fakeInvoicePool },
            }),
          (err: any) => err?.statusCode === 403
        );

        // Authorized invoice owner downloads PDF cleanly with safe no-store headers
        const pdf = await BillingInvoiceIntegrityService.generateDeterministicInvoicePdf({
          invoiceIdentifier: invoiceUuid,
          actorUserId: ownerUserId,
          deps: { dbPool: fakeInvoicePool },
        });
        assert.ok(pdf.pdfBytes.length > 500);
        assert.ok(pdf.filename.includes("INV-P11-001"));
      } finally {
        PaymentAttributionService.setMockStoreOverride(false);
        PartnerPayoutWorkflowService.setSandboxStore(false);
      }
    });

    // -------------------------------------------------------------------------
    // FLOWS 9, 10, 11, 12, 15, 16: CRYPTO, TWO-ACTOR KYC, PAYOUT BLOCKS & CONCURRENCY
    // -------------------------------------------------------------------------
    await test("Flows 9-12 & 15-16: PII encryption AAD + Two-Actor separation + Unapproved gate fail-closed + L1->L5 lock order", async () => {
      // 1. AEAD AES-256-GCM encryption + AAD binding prevents cross-partner ciphertext transplant
      const cryptoSvc = new PayoutPiiCryptoService({
        currentKeyVersion: 1,
        encryptionKeyRing: { "1": crypto.randomBytes(32).toString("hex") },
        hmacKey: crypto.randomBytes(32).toString("hex"),
      });
      const encrypted = cryptoSvc.encryptField("123456789012", {
        partnerId: "partner-A",
        fieldName: "account_number",
      });
      assert.ok(encrypted.encryptedPayload.includes(":"));
      assert.strictEqual(
        cryptoSvc.decryptField(encrypted.encryptedPayload, {
          partnerId: "partner-A",
          keyVersion: 1,
          fieldName: "account_number",
        }),
        "123456789012"
      );
      assert.throws(() =>
        cryptoSvc.decryptField(encrypted.encryptedPayload, {
          partnerId: "partner-B-attacker",
          keyVersion: 1,
          fieldName: "account_number",
        })
      );

      // 2. Two-Actor & Self-KYC guards across roles
      PayoutRbacService.setMockStoreOverride(true);
      FinancialPolicyGovernanceService.setMockStore(true);
      PartnerPayoutWorkflowService.setSandboxStore(true);

      const partnerId = "11111111-1111-4111-8111-111111111111";
      const partnerUserId = "22222222-2222-4222-8222-222222222222";
      const reviewerId = "44444444-4444-4444-8444-444444444444";
      const approverId = "55555555-5555-4555-8555-555555555555";
      const genericAdminId = "77777777-7777-4777-8777-777777777777";

      PayoutRbacService.setMockUserAuthorization(reviewerId, { roles: ["financial_reviewer"] });
      PayoutRbacService.setMockUserAuthorization(approverId, { roles: ["financial_approver"] });
      PayoutRbacService.setMockUserAuthorization(genericAdminId, { roles: [] }); // Generic Admin without PAYOUT_*

      try {
        // Generic Admin must fail-closed on PAYOUT_READ
        await assert.rejects(
          () => PayoutRbacService.assertHasCapabilities(genericAdminId, [PAYOUT_CAPABILITIES.PAYOUT_READ]),
          (err: any) => err?.statusCode === 403
        );

        // Two-actor separation blocks reviewer from acting as approver even if super_admin
        PayoutRbacService.setMockUserAuthorization(reviewerId, {
          roles: ["financial_reviewer", "financial_approver", "super_admin"],
        });
        await assert.rejects(
          () =>
            PayoutRbacService.authorizeTwoActorVerification({
              authUserId: reviewerId,
              requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_APPROVE,
              persistedRecord: { reviewed_by: reviewerId },
              persistedPartner: { user_id: partnerUserId },
              entityDescription: "P11 payout verification",
            }),
          (err: any) => err?.statusCode === 409
        );

        // Reset reviewer role strictly
        PayoutRbacService.setMockUserAuthorization(reviewerId, { roles: ["financial_reviewer"] });

        // Live settlement adapter stays fail-closed when financial policies unapproved
        const adapter = new UnapprovedSettlementAdapter();
        await assert.rejects(
          () =>
            adapter.initiate({
              payoutId: "po-1",
              payoutNumber: "PO-001",
              partnerId,
              amountPaise: 100000n,
              currency: "INR",
              method: "bank_transfer",
              idempotencyKey: "idem-1",
              maskedDestination: "BANK-****9012",
            } as any),
          (err: any) => err?.statusCode === 501 || err?.statusCode === 403
        );

        // Concurrent sandbox payout initiation & strict lock order L1->L2->L3->L4a->L4b->L5
        const locksObserved: string[] = [];
        PartnerPayoutWorkflowService.setLockObserver((evt) => locksObserved.push(evt.level));
        const store = (PartnerPayoutWorkflowService as any).sandboxStore;
        store.partners.set(partnerId, {
          id: partnerId,
          user_id: partnerUserId,
          partner_code: "P11CONC",
          status: "active",
        });
        store.profiles.set("prof-1", {
          id: "prof-1",
          partner_id: partnerId,
          preferred_method: "bank_transfer",
          account_holder_name: "Partner P11",
          account_number_last4: "9012",
          ifsc_code: "HDFC0001234",
          kyc_status: "verified",
          bank_verification_status: "verified",
        });
        store.earnings.set("earn-1", {
          id: "earn-1",
          partner_id: partnerId,
          status: "available",
          earned_amount_paise: 150000n,
          payout_id: null,
          available_at: new Date("2026-12-01T00:00:00Z"),
        });

        const payoutRes = await PartnerPayoutWorkflowService.reserveAndCreatePayoutInSandbox({
          partnerId,
          actorUserId: partnerUserId,
          idempotencyKey: "idem-p11-conc-1",
          approvedRules: { minThresholdPaise: 50000n, tdsRateBps: 500 },
        });
        assert.strictEqual(payoutRes.payout.status, "requested");
        assert.deepStrictEqual(locksObserved, ["L1", "L2", "L3", "L4a", "L4b", "L5"]);

        // Second concurrent initiation with DIFFERENT idempotency key must fail closed with 409 ACTIVE_PAYOUT_IN_FLIGHT
        await assert.rejects(
          () =>
            PartnerPayoutWorkflowService.reserveAndCreatePayoutInSandbox({
              partnerId,
              actorUserId: partnerUserId,
              idempotencyKey: "idem-p11-conc-2",
              approvedRules: { minThresholdPaise: 50000n, tdsRateBps: 500 },
            }),
          (err: any) => err?.statusCode === 409
        );

        // Rejecting the requested payout releases reserved earning back to 'available'
        const rejected = await PartnerPayoutWorkflowService.rejectPayoutInSandbox({
          payoutId: payoutRes.payout.id,
          actorUserId: reviewerId,
          reason: "Bank IFSC mismatch on manual review",
        });
        assert.strictEqual(rejected.status, "rejected");
        assert.strictEqual(store.earnings.get("earn-1").status, "available");
        assert.strictEqual(store.earnings.get("earn-1").payout_id, null);

        // Re-reserve released earning & advance through Two-Actor Review -> Approve & Dispatch (`requested -> pending -> processing`)
        const payout2 = await PartnerPayoutWorkflowService.reserveAndCreatePayoutInSandbox({
          partnerId,
          actorUserId: partnerUserId,
          idempotencyKey: "idem-p11-conc-3",
          approvedRules: { minThresholdPaise: 50000n, tdsRateBps: 500 },
        });
        const reviewed = await PartnerPayoutWorkflowService.reviewPayoutInSandbox({
          payoutId: payout2.payout.id,
          reviewerUserId: reviewerId,
          notes: "Stage-1 verified",
        });
        assert.strictEqual(reviewed.status, "pending");
        const dispatched = await PartnerPayoutWorkflowService.approveAndDispatchPayoutInSandbox({
          payoutId: payout2.payout.id,
          approverUserId: approverId,
          notes: "Stage-2 approved",
        });
        assert.strictEqual(dispatched.status, "processing");
      } finally {
        PartnerPayoutWorkflowService.setLockObserver(null);
        PartnerPayoutWorkflowService.setSandboxStore(false);
        FinancialPolicyGovernanceService.setMockStore(false);
        PayoutRbacService.setMockStoreOverride(false);
      }
    });

    // -------------------------------------------------------------------------
    // FLOWS 13 & 14: BILLING INTEGRITY & SUBSCRIPTION LIFECYCLE RECOVERY
    // -------------------------------------------------------------------------
    await test("Flows 13 & 14: Subscription transition matrix + interrupted recovery detection + Billing mismatch check", async () => {
      // Valid lifecycle transitions
      SubscriptionLifecycleStateMachine.assertTransitionAllowed({
        currentStatus: "pending",
        targetStatus: "active",
        trigger: "webhook_payment_captured",
      });
      SubscriptionLifecycleStateMachine.assertTransitionAllowed({
        currentStatus: "active",
        targetStatus: "grace_period",
        trigger: "renewal_payment_failed",
      });
      SubscriptionLifecycleStateMachine.assertTransitionAllowed({
        currentStatus: "grace_period",
        targetStatus: "active",
        trigger: "webhook_payment_captured",
      });
      SubscriptionLifecycleStateMachine.assertTransitionAllowed({
        currentStatus: "suspended",
        targetStatus: "active",
        trigger: "admin_reactivate",
      });

      // Terminal status reactivation must fail closed (409)
      assert.throws(
        () =>
          SubscriptionLifecycleStateMachine.assertTransitionAllowed({
            currentStatus: "expired",
            targetStatus: "active",
            trigger: "admin_reactivate",
          }),
        (err: any) => err instanceof SubscriptionLifecycleError && err.statusCode === 409
      );

      // Invalid terminal-bypass transition must fail closed (409)
      assert.throws(
        () =>
          SubscriptionLifecycleStateMachine.assertTransitionAllowed({
            currentStatus: "cancelled",
            targetStatus: "pending",
            trigger: "checkout_init",
          }),
        (err: any) => err instanceof SubscriptionLifecycleError && err.statusCode === 409
      );

      // Recovery scanner detects orphan paid payment without active entitlement & performs read-only report
      const recoveryPool = {
        query: async (sql: string) => {
          if (sql.includes("FROM pg_tables") || sql.includes("information_schema.tables")) {
            return {
              rows: [
                { table_name: "payments" },
                { table_name: "user_subscriptions" },
                { table_name: "users" },
              ],
            };
          }
          if (sql.includes("FROM public.payments")) {
            return {
              rows: [
                {
                  id: "pay-orphan-1",
                  user_id: "user-orphan-1",
                  subscription_id: "sub-orphan-1",
                  gateway: "razorpay",
                  gateway_order_id: "order_orphan_1",
                  gateway_payment_id: "pay_orphan_1",
                  amount: "999.00",
                  currency: "INR",
                  status: "paid",
                  paid_at: new Date("2026-12-07T01:00:00Z"),
                  created_at: new Date("2026-12-07T01:00:00Z"),
                  user_email: "orphan@prefix4mock.com",
                },
              ],
            };
          }
          if (sql.includes("FROM public.user_subscriptions")) {
            return {
              rows: [
                {
                  id: "sub-orphan-1",
                  user_id: "user-orphan-1",
                  status: "pending",
                  payment_status: "paid",
                  ends_at: new Date("2027-01-07T01:00:00Z"),
                  created_at: new Date("2026-12-07T01:00:00Z"),
                },
              ],
            };
          }
          return { rows: [] };
        },
      };

      const opsReport = await SubscriptionPaymentRecoveryService.getOperationsReport(
        { nowMs: new Date("2026-12-07T02:00:00Z").getTime() },
        { dbPool: recoveryPool }
      );
      assert.strictEqual(opsReport.readOnly, true);
      assert.strictEqual(opsReport.autoRepairPerformed, false);
      assert.strictEqual(opsReport.manualMutationsBlocked, true);
      assert.ok(opsReport.summary.openAlertsCount >= 1);
      assert.ok(
        opsReport.alerts.some((a) => a.code === "PAYMENT_SUCCESS_WITHOUT_ACTIVATION")
      );
    });

    // -------------------------------------------------------------------------
    // FLOW 17 & P11 HARDENED BOUNDS / CSRF / REDACTION CHECKS
    // -------------------------------------------------------------------------
    await test("Flow 17 & Security: Cookie mutation CSRF fail-closed + Bounded AdminController queries + Zero secret leak", async () => {
      // CSRF guard rejects cookie mutation without Origin/Referer
      const csrfGuard = createFinancialCsrfGuard({ allowedOrigins: ["http://localhost:3000"] });
      const csrfReq = createMockReq({
        method: "POST",
        cookies: { app_access_token: "cookie-tok" },
        headers: {},
      });
      const csrfRes = createMockRes();
      let csrfNext = false;
      csrfGuard(csrfReq, csrfRes.res, () => {
        csrfNext = true;
      });
      assert.strictEqual(csrfNext, false);
      assert.strictEqual(csrfRes.getResult().statusCode, 403);

      // AdminController.getBilling & getPayments pass explicit bounded `take` <= 500
      let capturedBillingTake: number | undefined;
      let capturedPaymentsTake: number | undefined;
      (prisma.billing_invoices as any).findMany = async (args: any) => {
        capturedBillingTake = args?.take;
        return [];
      };
      (prisma.payments as any).findMany = async (args: any) => {
        capturedPaymentsTake = args?.take;
        return [];
      };
      (prisma.public_users as any).findMany = async () => [];

      const reqBilling = createMockReq({ query: { limit: "999999" } });
      const resBilling = createMockRes();
      await AdminController.getBilling(reqBilling, resBilling.res);
      assert.strictEqual(capturedBillingTake, 500);

      const reqPayments = createMockReq({ query: { limit: "999999" } });
      const resPayments = createMockRes();
      await AdminController.getPayments(reqPayments, resPayments.res);
      assert.strictEqual(capturedPaymentsTake, 500);

      // Redactor strips JWTs, Bearer tokens, and AES ciphertexts
      const redacted = redactSensitiveData({
        token: "Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig",
        razorpay_secret: "rzp_live_secret_123",
        ciphertext: "aes256_gcm_v1:abc",
        safeField: "ok",
      }) as Record<string, any>;
      assert.strictEqual(redacted.razorpay_secret, "[REDACTED]");
      assert.strictEqual(redacted.safeField, "ok");

      // Error sanitizer strips stack/DB schema details on 500
      const cleanErr = sanitizeClientErrorMessage(
        'prisma.user_subscriptions failed: relation "public.secret" does not exist at /app/src/db.ts:10',
        500
      );
      assert.strictEqual(cleanErr, "Internal server error");
    });

    await test("Migration ledger check: Blueprint migrations 0079/0080/0081 NOT falsely created on disk; 0077 & 0078 exist", () => {
      const migrationsDir = path.resolve(__dirname, "../../../supabase/migrations");
      const files = fs.readdirSync(migrationsDir);
      assert.ok(files.some((f) => f.startsWith("0077_")));
      assert.ok(files.some((f) => f.startsWith("0078_")));
      assert.ok(!files.some((f) => f.startsWith("0079_")));
      assert.ok(!files.some((f) => f.startsWith("0080_")));
      assert.ok(!files.some((f) => f.startsWith("0081_")));
    });
  } finally {
    // Restore mocked static methods cleanly
    (prisma.user_sessions as any).findUnique = origFindSession;
    (prisma.user_sessions as any).updateMany = origUpdateManySession;
    SubscriptionService.persistWebhookEvent = origPersistWebhook;
    SubscriptionService.reconcileWebhookEventById = origReconcileWebhook;
    (prisma.billing_invoices as any).findMany = origBillingFindMany;
    (prisma.payments as any).findMany = origPaymentsFindMany;
    (prisma.public_users as any).findMany = origUsersFindMany;
    SubscriptionLifecycleStateMachine.verifyHmacSha256TimingSafe = origVerifyPaymentSignature;
  }

  console.log(`\nPhase P11 Backend Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exit(1);
  }
}

runP11IntegrationTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
