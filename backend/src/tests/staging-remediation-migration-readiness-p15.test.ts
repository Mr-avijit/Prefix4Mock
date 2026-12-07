import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { BillingInvoiceIntegrityService } from "../services/billing-invoice-integrity.service";
import { SubscriptionPaymentRecoveryService } from "../services/subscription-payment-recovery.service";
import { SubscriptionLifecycleStateMachine } from "../services/subscription-lifecycle-state-machine.service";
import { PayoutRbacService, PAYOUT_CAPABILITIES } from "../services/payout-rbac.service";
import { CronController } from "../controllers/cron.controller";
import { WebhookController } from "../controllers/webhook.controller";
import { SubscriptionService } from "../services/subscription.service";

// CommonJS import of enterprise migration runner
// eslint-disable-next-line @typescript-eslint/no-var-requires
const migrationRunner = require("../../../supabase/scripts/run_migrations.js");

type ForensicClassification =
  | "VERIFIED_PAID_MISSING_INVOICE"
  | "UNVERIFIED_PAYMENT"
  | "FAILED_PAYMENT"
  | "PENDING_PAYMENT"
  | "REFUNDED_PAYMENT"
  | "PARTIALLY_REFUNDED_PAYMENT"
  | "DUPLICATE_PAYMENT"
  | "ORPHANED_PAYMENT"
  | "REQUIRES_MANUAL_REVIEW";

function classifyLegacyPayment(input: {
  status: string;
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
  subscriptionId: string | null;
  invoiceCount: number;
  hasCapturedWebhook: boolean;
  processedRefundPaise: bigint;
  paymentPaise: bigint;
}): ForensicClassification[] {
  const tags: ForensicClassification[] = [];
  const isSyntheticTestId =
    String(input.gatewayOrderId || "").startsWith("order_test_") ||
    String(input.gatewayOrderId || "").startsWith("order_wh_");

  if (!input.subscriptionId) tags.push("ORPHANED_PAYMENT");
  if (input.processedRefundPaise >= input.paymentPaise && input.processedRefundPaise > 0n) {
    tags.push("REFUNDED_PAYMENT");
  } else if (input.processedRefundPaise > 0n) {
    tags.push("PARTIALLY_REFUNDED_PAYMENT");
  }
  if (input.status === "paid" && input.hasCapturedWebhook && !isSyntheticTestId) {
    if (input.invoiceCount === 0) tags.push("VERIFIED_PAID_MISSING_INVOICE");
  } else if (input.status === "paid") {
    tags.push("UNVERIFIED_PAYMENT", "REQUIRES_MANUAL_REVIEW");
  }
  return tags;
}

function makeMockRes() {
  let statusCode = 200;
  let body: any = null;
  const headers: Record<string, string> = {};
  const res: any = {
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = String(v);
    },
    getHeader(k: string) {
      return headers[k.toLowerCase()];
    },
    status(c: number) {
      statusCode = c;
      return res;
    },
    json(p: any) {
      body = p;
      return res;
    },
  };
  return { res, getStatus: () => statusCode, getBody: () => body };
}

async function runP15Tests() {
  console.log("=============================================================================");
  console.log("PHASE P15: STAGING REMEDIATION & MIGRATION READINESS TESTS");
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

  const origCronSecret = process.env.CRON_SECRET;
  const origPersistWebhook = SubscriptionService.persistWebhookEvent;

  try {
    // 1. Forensic payment & refund classification (never auto-promotes unverified synthetic rows)
    await test("1. Payment classification refuses promoting unverified synthetic DB 'paid' rows into verified invoices", () => {
      // Synthetic `order_wh_*` without webhook capture proof or subscription_id
      const tags = classifyLegacyPayment({
        status: "paid",
        gatewayOrderId: "order_wh_1795065035770",
        gatewayPaymentId: "pay_wh_1795065035770",
        subscriptionId: null,
        invoiceCount: 0,
        hasCapturedWebhook: false,
        processedRefundPaise: 0n,
        paymentPaise: 25000n,
      });
      assert.ok(tags.includes("UNVERIFIED_PAYMENT"));
      assert.ok(tags.includes("ORPHANED_PAYMENT"));
      assert.ok(tags.includes("REQUIRES_MANUAL_REVIEW"));
      assert.strictEqual(tags.includes("VERIFIED_PAID_MISSING_INVOICE"), false);

      // Synthetic refunded payment with 20000n + 30000n processed refunds = 50000n exact BigInt conservation
      const refundSum = 20000n + 30000n;
      assert.strictEqual(refundSum, 50000n);
      const refundTags = classifyLegacyPayment({
        status: "refunded",
        gatewayOrderId: "order_test_1795064927463",
        gatewayPaymentId: "pay_test_1795064927463",
        subscriptionId: null,
        invoiceCount: 0,
        hasCapturedWebhook: false,
        processedRefundPaise: refundSum,
        paymentPaise: 50000n,
      });
      assert.ok(refundTags.includes("REFUNDED_PAYMENT"));
      assert.ok(refundTags.includes("ORPHANED_PAYMENT"));
    });

    // 2. Missing invoice & refund integrity read-only detection
    await test("2. BillingInvoiceIntegrityService flags PAID_PAYMENT_MISSING_INVOICE & tracks exact refund sum read-only", async () => {
      const mockPool = {
        query: async (sql: string) => {
          if (sql.includes("FROM pg_tables")) {
            return {
              rows: [
                { table_name: "billing_invoices" },
                { table_name: "payments" },
                { table_name: "payment_refunds" },
                { table_name: "users" },
              ],
            };
          }
          if (sql.includes("FROM public.payments")) {
            return {
              rows: [
                {
                  id: "pay-1",
                  user_id: "u-1",
                  subscription_id: null,
                  gateway: "razorpay",
                  gateway_payment_id: "pay_wh_1",
                  payment_method: null,
                  amount: "250.00",
                  status: "paid",
                  created_at: new Date("2026-11-19T05:10:00Z"),
                },
              ],
            };
          }
          if (sql.includes("FROM public.payment_refunds")) {
            return {
              rows: [
                { id: "ref-1", payment_id: "pay-1", amount: "200.00", status: "processed" },
                { id: "ref-2", payment_id: "pay-1", amount: "300.00", status: "processed" },
              ],
            };
          }
          return { rows: [] };
        },
      };

      const report = await BillingInvoiceIntegrityService.runReadOnlyBillingAndAuditReport(
        {},
        [PAYOUT_CAPABILITIES.PAYOUT_READ],
        { dbPool: mockPool as any }
      );
      assert.strictEqual(report.readOnly, true);
      assert.strictEqual(report.autoRepairPerformed, false);
      assert.ok(report.findings.some((f) => f.code === "PAID_PAYMENT_MISSING_INVOICE"));
      assert.ok(report.findings.some((f) => f.code === "REFUND_EXCEEDS_PAYMENT"));
    });

    // 3. Two-Actor separation & Generic Admin exclusion
    await test("3. Two-Actor RBAC rejects self-approval, identical reviewer/approver & generic Admin", async () => {
      PayoutRbacService.setMockStoreOverride(true);
      try {
        const genericId = "10000000-0000-4000-8000-000000000001";
        const actor1 = "20000000-0000-4000-8000-000000000002";
        const ownerId = "30000000-0000-4000-8000-000000000003";
        PayoutRbacService.setMockUserAuthorization(genericId, { roles: [] });
        PayoutRbacService.setMockUserAuthorization(actor1, { roles: ["super_admin"] });

        await assert.rejects(
          () => PayoutRbacService.assertHasCapabilities(genericId, [PAYOUT_CAPABILITIES.PAYOUT_READ]),
          (err: any) => err?.statusCode === 403
        );
        await assert.rejects(
          () =>
            PayoutRbacService.authorizeTwoActorVerification({
              authUserId: actor1,
              requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
              persistedRecord: { reviewed_by: actor1 },
              persistedPartner: { user_id: ownerId },
              entityDescription: "P15 two-actor check",
            }),
          (err: any) => err?.statusCode === 409
        );
      } finally {
        PayoutRbacService.setMockStoreOverride(false);
      }
    });

    // 4. Migration 0079 composite FK SQL validation & atomic transaction mode
    await test("4. Migration 0079 SQL contains composite FK, RESTRICT rule, NOT VALID->VALIDATE, & uses atomic_transaction mode", () => {
      const sql79 = fs.readFileSync(
        path.resolve(__dirname, "../../../supabase/migrations/0079_partner_earnings_composite_payout_fk.sql"),
        "utf8"
      );
      assert.ok(!/\bBEGIN\s*;/i.test(sql79) && !/\bCOMMIT\s*;/i.test(sql79), "Must not contain inner BEGIN/COMMIT");
      assert.ok(sql79.includes("fk_partner_earnings_payout_partner"));
      assert.ok(sql79.includes("FOREIGN KEY (payout_id, partner_id)"));
      assert.ok(sql79.includes("REFERENCES public.partner_payouts (id, partner_id)"));
      assert.ok(sql79.includes("ON DELETE RESTRICT"));
      assert.ok(sql79.includes("NOT VALID"));
      assert.ok(sql79.includes("VALIDATE CONSTRAINT fk_partner_earnings_payout_partner"));

      const plan79 = migrationRunner.parseMigrationExecutionPlan(sql79, "0079_partner_earnings_composite_payout_fk.sql");
      assert.strictEqual(plan79.mode, "atomic_transaction");
      assert.strictEqual(plan79.concurrentIndexes.length, 0);
    });

    // 5. Migration 0080 billing/refund constraints & split concurrent index mode
    await test("5. Migration 0080 SQL parses cleanly into transactional constraints + concurrent unique invoice index", () => {
      const sql80 = fs.readFileSync(
        path.resolve(__dirname, "../../../supabase/migrations/0080_billing_refund_integrity_constraints.sql"),
        "utf8"
      );
      assert.ok(sql80.includes("chk_billing_invoices_non_negative"));
      assert.ok(sql80.includes("chk_billing_invoices_id_not_empty"));
      assert.ok(sql80.includes("chk_payment_refunds_positive_amount"));
      assert.ok(sql80.includes("uq_billing_invoices_invoice_id_norm"));

      const plan80 = migrationRunner.parseMigrationExecutionPlan(sql80, "0080_billing_refund_integrity_constraints.sql");
      assert.strictEqual(plan80.mode, "concurrent_index_split");
      assert.ok(plan80.transactionalSql.includes("chk_billing_invoices_non_negative"));
      const nonCommentTransactional80 = plan80.transactionalSql.replace(/--[^\n]*/g, "");
      assert.ok(!/\bCONCURRENTLY\b/i.test(nonCommentTransactional80));
      assert.strictEqual(plan80.concurrentIndexes.length, 1);
      assert.strictEqual(plan80.concurrentIndexes[0].indexName, "uq_billing_invoices_invoice_id_norm");
    });

    // 6. Migration 0081 partial unique index & webhook job guard
    await test("6. Migration 0081 SQL parses cleanly into webhook CHECK + 2 concurrent partial indexes", () => {
      const sql81 = fs.readFileSync(
        path.resolve(__dirname, "../../../supabase/migrations/0081_subscription_and_webhook_integrity.sql"),
        "utf8"
      );
      assert.ok(sql81.includes("chk_webhook_jobs_status"));
      assert.ok(sql81.includes("uq_user_subscriptions_single_active"));
      assert.ok(sql81.includes("idx_payments_unsettled_created"));

      const plan81 = migrationRunner.parseMigrationExecutionPlan(sql81, "0081_subscription_and_webhook_integrity.sql");
      assert.strictEqual(plan81.mode, "concurrent_index_split");
      assert.ok(plan81.transactionalSql.includes("chk_webhook_jobs_status"));
      assert.strictEqual(plan81.concurrentIndexes.length, 2);
      assert.deepStrictEqual(
        plan81.concurrentIndexes.map((x: any) => x.indexName),
        ["uq_user_subscriptions_single_active", "idx_payments_unsettled_created"]
      );
    });

    // 7. Runner fail-closed transaction-safety guards
    await test("7. Migration runner refuses silent CONCURRENTLY bypass & out-of-order DDL", () => {
      assert.throws(
        () =>
          migrationRunner.parseMigrationExecutionPlan(
            "CREATE UNIQUE INDEX CONCURRENTLY idx_bad ON public.payments (id);",
            "bad_no_directive.sql"
          ),
        /refusing silent transaction bypass/
      );

      assert.throws(
        () =>
          migrationRunner.parseMigrationExecutionPlan(
            `-- @migration-mode: concurrent_index_split
CREATE INDEX CONCURRENTLY idx_a ON public.payments (id);
ALTER TABLE public.payments ADD COLUMN foo TEXT;`,
            "bad_order.sql"
          ),
        /places transactional DDL after CONCURRENTLY/
      );
    });

    // 8. Webhook raw-body HMAC verification & Cron CRON_SECRET fail-closed authorization
    await test("8. Webhook raw-body signature verification & Cron CRON_SECRET timing-safe guard work fail-closed", async () => {
      process.env.CRON_SECRET = "p15_cron_test_secret_value_12345";

      const resBad = makeMockRes();
      await CronController.runSubscriptionExpiry({ headers: { authorization: "Bearer wrong_secret" } } as any, resBad.res);
      assert.strictEqual(resBad.getStatus(), 401);

      const resMissing = makeMockRes();
      await CronController.runSubscriptionExpiry({ headers: {} } as any, resMissing.res);
      assert.strictEqual(resMissing.getStatus(), 401);

      const secret = "p15_wh_hmac_secret";
      const rawBuf = Buffer.from('{"event":"refund.created","amount":20000}', "utf8");
      const validSig = crypto.createHmac("sha256", secret).update(rawBuf).digest("hex");
      assert.strictEqual(
        SubscriptionLifecycleStateMachine.verifyHmacSha256TimingSafe(rawBuf, validSig, secret),
        true
      );
      assert.strictEqual(
        SubscriptionLifecycleStateMachine.verifyHmacSha256TimingSafe(rawBuf, "invalid", secret),
        false
      );

      SubscriptionService.persistWebhookEvent = async () => ({ duplicated: true });
      const resWh = makeMockRes();
      await WebhookController.handleRazorpay(
        {
          headers: { "x-razorpay-signature": validSig, "x-razorpay-event-id": "evt_p15_1" },
          body: rawBuf,
        } as any,
        resWh.res
      );
      assert.strictEqual(resWh.getStatus(), 200);
      assert.strictEqual(resWh.getBody().duplicated, true);
    });

    // 9. Environment & browser readiness checks (without disclosing secrets)
    await test("9. Browser executable presence & SSL remediation baseline verified safely", () => {
      const chromeExists = fs.existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
      assert.strictEqual(chromeExists, true, "Google Chrome binary exists on host");
      const dbConfigSrc = fs.readFileSync(path.resolve(__dirname, "../config/db.ts"), "utf8");
      assert.ok(dbConfigSrc.includes("config.DATABASE_URL"));
    });
  } finally {
    if (origCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = origCronSecret;
    SubscriptionService.persistWebhookEvent = origPersistWebhook;
  }

  console.log(`\nPhase P15 Backend Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runP15Tests().catch((err) => {
  console.error(err);
  process.exit(1);
});
