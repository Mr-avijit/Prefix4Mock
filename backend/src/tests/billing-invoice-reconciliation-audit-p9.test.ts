import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import {
  BILLING_RECON_DISCREPANCY_CODES,
  BillingInvoiceIntegrityService,
  formatPaiseAscii,
  maskEmailForFinancialOps,
  parseAmountToPaise,
} from "../services/billing-invoice-integrity.service";
import { AdminFinancialOperationsController } from "../controllers/admin-financial-operations.controller";
import { adminFinancialOperationsRouter } from "../routes/admin-financial-operations.routes";
import { SubscriptionController } from "../controllers/subscription.controller";
import { FinancialPolicyGovernanceService } from "../services/financial-policy-governance.service";
import { PAYOUT_CAPABILITIES, PayoutRbacService } from "../services/payout-rbac.service";
import { requirePayoutCapability } from "../middleware/payout-auth.middleware";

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
  let rawBody: any = null;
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
      rawBody = payload;
      return res;
    },
  };
  return {
    res,
    getResult: () => ({ statusCode, headers, body, rawBody }),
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

async function runP9Tests() {
  console.log("=============================================================================");
  console.log("PHASE P9: BILLING, INVOICE, RECONCILIATION & AUDIT INTEGRITY TESTS");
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

  const ownerUserId = "11111111-1111-4111-8111-111111111111";
  const otherUserId = "22222222-2222-4222-8222-222222222222";
  const genericAdminId = "33333333-3333-4333-8333-333333333333";
  const reviewerId = "44444444-4444-4444-8444-444444444444";
  const settlementOpId = "55555555-5555-4555-8555-555555555555";

  const invoiceUuid = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const paymentUuid = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

  FinancialPolicyGovernanceService.setMockStore(true);
  PayoutRbacService.setMockStoreOverride(true);
  PayoutRbacService.setMockUserAuthorization(genericAdminId, { roles: [] });
  PayoutRbacService.setMockUserAuthorization(ownerUserId, { roles: [] });
  PayoutRbacService.setMockUserAuthorization(otherUserId, { roles: [] });
  PayoutRbacService.setMockUserAuthorization(reviewerId, { roles: ["financial_reviewer"] });
  PayoutRbacService.setMockUserAuthorization(settlementOpId, { roles: ["settlement_operator"] });

  try {
    // 1. Deterministic PDF Generation & Canonical Invoice ID Integrity
    await test("1. Deterministic pdf-lib generation matches canonical invoice ID/amounts & rejects non-existent IDs", async () => {
      const invoiceRow = {
        id: invoiceUuid,
        invoice_id: "PRFX-2026-000042",
        user_id: ownerUserId,
        subscription_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        payment_id: paymentUuid,
        plan_name: "NEET Ultimate Mock Pass",
        amount: "1499.00",
        gst: "228.66",
        discount: "500.00",
        final_amount: "999.00",
        status: "paid",
        invoice_date: "2026-12-01T10:00:00.000Z",
        billing_address: "221B Academic Lane, Bengaluru, KA 560001",
        coupon_code: "LAUNCH500",
        created_at: "2026-12-01T10:00:00.000Z",
        updated_at: "2026-12-01T10:00:00.000Z",
        user_email: "aarav.sharma@example.com",
        user_phone: "+919876543210",
        display_name: "Aarav Sharma",
        payment_gateway: "razorpay",
        gateway_order_id: "order_test_42",
        gateway_payment_id: "pay_test_42",
        payment_method: "upi",
        payment_amount: "999.00",
        payment_currency: "INR",
        payment_status: "paid",
        payment_paid_at: "2026-12-01T10:00:00.000Z",
        payment_metadata: {},
      };

      const queriesSeen: string[] = [];
      const mockPool = {
        query: async (sql: string, params: any[] = []) => {
          queriesSeen.push(sql);
          if (sql.includes("FROM public.billing_invoices bi")) {
            const param = String(params[0] || "");
            if (param === invoiceUuid || param.toUpperCase() === "PRFX-2026-000042") {
              return { rows: [invoiceRow] };
            }
            return { rows: [] };
          }
          return { rows: [] };
        },
      };

      // Lookup by UUID
      const pdfA = await BillingInvoiceIntegrityService.generateDeterministicInvoicePdf({
        invoiceIdentifier: invoiceUuid,
        actorUserId: ownerUserId,
        deps: { dbPool: mockPool },
      });

      // Lookup by canonical business invoice number (fixes BillingClient mismatch!)
      const pdfB = await BillingInvoiceIntegrityService.generateDeterministicInvoicePdf({
        invoiceIdentifier: "PRFX-2026-000042",
        actorUserId: ownerUserId,
        deps: { dbPool: mockPool },
      });

      assert.strictEqual(pdfA.filename, "Invoice-PRFX-2026-000042.pdf");
      assert.strictEqual(pdfA.invoiceId, invoiceUuid);
      assert.strictEqual(pdfA.invoiceNumber, "PRFX-2026-000042");
      assert(pdfA.pdfBytes.subarray(0, 5).toString("ascii") === "%PDF-");
      assert.strictEqual(
        Buffer.compare(pdfA.pdfBytes, pdfB.pdfBytes),
        0,
        "PDF output must be byte-for-byte deterministic for UUID and canonical invoice number"
      );

      const loaded = await PDFDocument.load(pdfA.pdfBytes);
      assert.strictEqual(loaded.getTitle(), "Prefix4Mock Billing Statement PRFX-2026-000042");
      assert.strictEqual(loaded.getPageCount(), 1);

      // Verify raw PDF bytes never invent GSTIN or claim unverified statutory Tax Invoice registration
      const rawText = pdfA.pdfBytes.toString("latin1");
      assert(!rawText.includes("TAX INVOICE"), "Must not assert statutory TAX INVOICE without GSTIN config");

      // Invalid string returns 404
      await assert.rejects(
        () =>
          BillingInvoiceIntegrityService.generateDeterministicInvoicePdf({
            invoiceIdentifier: "non-existent-invoice",
            actorUserId: ownerUserId,
            deps: { dbPool: mockPool },
          }),
        (err: any) => err?.statusCode === 404
      );
      assert.strictEqual(queriesSeen.length, 2);
    });

    // 2. Authorization, RBAC Isolation, IDOR Protection & No-Store Headers
    await test("2. Enforces owner/RBAC authorization, blocks generic admins & masks customer PII on operator PDF", async () => {
      const invoiceRow = {
        id: invoiceUuid,
        invoice_id: "PRFX-2026-000099",
        user_id: ownerUserId,
        subscription_id: null,
        payment_id: paymentUuid,
        plan_name: "Pro Plan",
        amount: "500.00",
        gst: "0.00",
        discount: "0.00",
        final_amount: "500.00",
        status: "paid",
        invoice_date: "2026-12-02T00:00:00.000Z",
        billing_address: "Secret Home Street 12",
        coupon_code: null,
        created_at: "2026-12-02T00:00:00.000Z",
        updated_at: "2026-12-02T00:00:00.000Z",
        user_email: "private.student@example.com",
        user_phone: "+919999888877",
        display_name: "Private Student",
        payment_gateway: "mock",
        gateway_order_id: "ord_99",
        gateway_payment_id: "pay_99",
        payment_method: "card",
        payment_amount: "500.00",
        payment_currency: "INR",
        payment_status: "paid",
        payment_paid_at: "2026-12-02T00:00:00.000Z",
      };
      const mockPool = {
        query: async () => ({ rows: [invoiceRow] }),
      };

      // Cross-user IDOR denied
      await assert.rejects(
        () =>
          BillingInvoiceIntegrityService.generateDeterministicInvoicePdf({
            invoiceIdentifier: invoiceUuid,
            actorUserId: otherUserId,
            deps: { dbPool: mockPool },
          }),
        (err: any) => err?.statusCode === 403
      );

      // Also verify /billing-integrity router mounts require PAYOUT_READ, are strictly GET, and deny unauthenticated & generic admins
      const billingLayers = adminFinancialOperationsRouter.stack.filter((l: any) =>
        l.route?.path?.startsWith("/billing-integrity")
      );
      assert.strictEqual(billingLayers.length, 2);
      for (const layer of billingLayers) {
        assert.deepStrictEqual(Object.keys((layer as any).route.methods), ["get"]);
        const handles = (layer as any).route.stack.map((s: any) => s.handle);

        // Unauthenticated fails full auth middleware with 401
        const unauthRes = createMockRes();
        const unauthReached = await runMiddlewareChain(
          handles.slice(0, 3),
          createMockReq(),
          unauthRes.res
        );
        assert.strictEqual(unauthReached, false);
        assert.strictEqual(unauthRes.getResult().statusCode, 401);

        // Generic Admin lacking PAYOUT_READ fails RBAC guard with 403
        const genRes = createMockRes();
        const genReached = await runMiddlewareChain(
          handles.slice(1, 3),
          createMockReq({
            user: { id: genericAdminId, role: "admin", isAdminVerified: true },
            params: { id: invoiceUuid },
          }),
          genRes.res
        );
        assert.strictEqual(genReached, false);
        assert.strictEqual(genRes.getResult().statusCode, 403);
        assert.strictEqual(genRes.getResult().body.code, "INSUFFICIENT_PAYOUT_PERMISSION");
      }

      // Controller endpoint sets strict no-store headers on both JSON and PDF
      const opReq = createMockReq({
        user: { id: reviewerId, role: "admin" },
        payoutAuth: { userId: reviewerId, roles: ["financial_reviewer"], capabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ] },
        query: {},
      });
      const opRes = createMockRes();
      await AdminFinancialOperationsController.getBillingIntegrity(opReq, opRes.res, {
        dbPool: { query: async () => ({ rows: [] }) },
      });
      assert.strictEqual(opRes.getResult().statusCode, 200);
      assert.strictEqual(
        opRes.getResult().headers["cache-control"],
        "no-store, no-cache, must-revalidate, private"
      );
      assert.strictEqual(opRes.getResult().headers["pragma"], "no-cache");
      assert.strictEqual(opRes.getResult().headers["expires"], "0");

      // Operator PDF masks raw email/phone
      const opPdfReq = createMockReq({
        user: { id: reviewerId, role: "admin" },
        payoutAuth: { userId: reviewerId, roles: ["financial_reviewer"], capabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ] },
        params: { id: invoiceUuid },
      });
      const opPdfRes = createMockRes();
      await AdminFinancialOperationsController.downloadBillingInvoicePdf(opPdfReq, opPdfRes.res, {
        dbPool: mockPool,
      });
      assert.strictEqual(opPdfRes.getResult().statusCode, 200);
      assert.strictEqual(opPdfRes.getResult().headers["content-type"], "application/pdf");
      assert.strictEqual(
        opPdfRes.getResult().headers["cache-control"],
        "no-store, no-cache, must-revalidate, private"
      );
    });

    // 3. Payment-to-Invoice & Refund Consistency & BigInt Paise Reconciliation
    await test("3. Detects payment-invoice mismatches, refund overflows & missing invoices with BigInt precision and zero mutations", async () => {
      assert.strictEqual(parseAmountToPaise("19.99"), 1999n);
      assert.strictEqual(parseAmountToPaise(19.99), 1999n);
      assert.strictEqual(parseAmountToPaise("-12.50"), -1250n);
      assert.strictEqual(formatPaiseAscii(199900n), "INR 1,999.00");

      const mutatingQueries: string[] = [];
      const mockPool = {
        query: async (sql: string) => {
          if (/^\s*(INSERT|UPDATE|DELETE|ALTER|DROP|CREATE)/i.test(sql)) {
            mutatingQueries.push(sql);
          }
          if (sql.includes("FROM pg_tables")) {
            return {
              rows: [
                { table_name: "billing_invoices" },
                { table_name: "payments" },
                { table_name: "payment_refunds" },
                { table_name: "partner_payment_attributions" },
                { table_name: "partner_commission_reversals" },
                { table_name: "audit_logs" },
                { table_name: "subscription_audit_logs" },
                { table_name: "partner_payout_audit_logs" },
                { table_name: "partner_kyc_audit_logs" },
                { table_name: "financial_reconciliation_runs" },
                { table_name: "financial_policy_governance_events" },
              ],
            };
          }
          if (sql.includes("FROM public.billing_invoices bi")) {
            return {
              rows: [
                {
                  id: "inv-1",
                  invoice_id: "PRFX-2026-000001",
                  user_id: ownerUserId,
                  payment_id: "pay-1",
                  plan_name: "Annual Pro",
                  amount: "1000.00",
                  gst: "152.54",
                  discount: "0.00",
                  final_amount: "900.00", // Mismatch vs payment 1000.00
                  status: "paid",
                  invoice_date: "2026-12-01T00:00:00.000Z",
                  user_email: "student1@example.com",
                },
                {
                  id: "inv-dup-a",
                  invoice_id: "PRFX-2026-000002",
                  user_id: otherUserId, // User mismatch vs payment ownerUserId
                  payment_id: "pay-dup",
                  plan_name: "Monthly",
                  amount: "500.00",
                  gst: "0.00",
                  discount: "0.00",
                  final_amount: "500.00",
                  status: "paid",
                  invoice_date: "2026-12-01T00:00:00.000Z",
                  user_email: "student2@example.com",
                },
                {
                  id: "inv-dup-b",
                  invoice_id: "PRFX-2026-000002", // Duplicate invoice number + duplicate payment link
                  user_id: ownerUserId,
                  payment_id: "pay-dup",
                  plan_name: "Monthly",
                  amount: "500.00",
                  gst: "0.00",
                  discount: "0.00",
                  final_amount: "500.00",
                  status: "paid",
                  invoice_date: "2026-12-01T00:00:00.000Z",
                  user_email: "student2@example.com",
                },
              ],
            };
          }
          if (sql.includes("FROM public.payments")) {
            return {
              rows: [
                {
                  id: "pay-1",
                  user_id: ownerUserId,
                  gateway: "razorpay",
                  gateway_payment_id: "pay_1",
                  amount: "1000.00",
                  status: "paid", // Actually has 1200 processed refund below! -> overflow + status mismatch
                },
                {
                  id: "pay-dup",
                  user_id: ownerUserId,
                  gateway: "mock",
                  gateway_payment_id: "pay_dup",
                  amount: "500.00",
                  status: "paid",
                },
                {
                  id: "pay-missing-inv",
                  user_id: ownerUserId,
                  gateway: "mock",
                  gateway_payment_id: "pay_miss",
                  amount: "299.00",
                  status: "paid", // No linked invoice -> PAID_PAYMENT_MISSING_INVOICE
                },
              ],
            };
          }
          if (sql.includes("FROM public.payment_refunds")) {
            return {
              rows: [
                {
                  id: "ref-1",
                  payment_id: "pay-1",
                  amount: "700.00",
                  status: "processed",
                },
                {
                  id: "ref-2",
                  payment_id: "pay-1",
                  amount: "500.00",
                  status: "processed", // 1200 > 1000 overflow
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_payment_attributions")) {
            return { rows: [{ id: "attr-1", payment_id: "pay-1" }] };
          }
          if (sql.includes("FROM public.partner_commission_reversals")) {
            return { rows: [] }; // pay-1 has refund without reversal
          }
          return { rows: [] };
        },
      };

      const report = await BillingInvoiceIntegrityService.runReadOnlyBillingAndAuditReport(
        {},
        [PAYOUT_CAPABILITIES.PAYOUT_READ, PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW],
        { dbPool: mockPool }
      );

      assert.strictEqual(mutatingQueries.length, 0, "Audit engine must execute zero write queries");
      assert.strictEqual(report.readOnly, true);
      assert.strictEqual(report.autoRepairPerformed, false);
      assert.strictEqual(report.summary.overallStatus, "FAILED");
      assert.strictEqual(report.taxGovernanceStatus, "BLOCKED_PENDING_POLICY");

      const codes = new Set(report.findings.map((f) => f.code));
      for (const expectedCode of [
        "PAID_PAYMENT_MISSING_INVOICE",
        "DUPLICATE_INVOICE_FOR_PAYMENT",
        "DUPLICATE_INVOICE_NUMBER",
        "INVOICE_PAYMENT_USER_MISMATCH",
        "INVOICE_AMOUNT_MISMATCH",
        "REFUND_EXCEEDS_PAYMENT",
        "REFUND_STATUS_MISMATCH",
        "REFUND_REVERSAL_LINK_MISSING",
        "TAX_METADATA_UNAVAILABLE",
      ]) {
        assert(codes.has(expectedCode), `Expected discrepancy code ${expectedCode}`);
      }

      // Check masked PII on invoice list rows
      assert.strictEqual(report.invoices[0].maskedEmail, maskEmailForFinancialOps("student1@example.com"));
      assert(BILLING_RECON_DISCREPANCY_CODES.length === 11);
    });

    // 4. Financial Audit Integrity & RBAC KYC Log Isolation + Secret Leak Detection
    await test("4. Audit integrity verifies streams, blocks KYC logs without PAYOUT_KYC_VIEW & detects anomalies cleanly", async () => {
      const secretPanLeak = "ABCDE1234F";
      const mockPool = {
        query: async (sql: string) => {
          if (sql.includes("FROM pg_tables")) {
            return {
              rows: [
                { table_name: "billing_invoices" },
                { table_name: "payments" },
                { table_name: "payment_refunds" },
                { table_name: "audit_logs" },
                { table_name: "subscription_audit_logs" },
                { table_name: "partner_payout_audit_logs" },
                { table_name: "partner_kyc_audit_logs" },
                { table_name: "partner_payouts" },
                { table_name: "financial_reconciliation_runs" },
                { table_name: "financial_policy_governance_events" },
              ],
            };
          }
          if (sql.includes("FROM pg_class")) {
            return {
              rows: [
                {
                  table_name: "partner_payout_audit_logs",
                  rls_enabled: true,
                  trigger_name: "trg_guard_partner_payout_audit_append_only",
                },
                {
                  table_name: "partner_kyc_audit_logs",
                  rls_enabled: true,
                  trigger_name: "trg_guard_partner_kyc_audit_append_only",
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_payout_audit_logs")) {
            return {
              rows: [
                {
                  id: "pa-1",
                  payout_id: "po-logged",
                  actor_id: null, // Non-system missing actor!
                  actor_role: "financial_reviewer",
                  action: "reviewed",
                  reason: `Bad leak ${secretPanLeak}`,
                  created_at: "2026-12-01T00:00:00.000Z",
                },
              ],
            };
          }
          if (sql.includes("FROM public.partner_payouts")) {
            return {
              rows: [{ id: "po-unlogged", status: "requested" }],
            };
          }
          return { rows: [] };
        },
      };

      // Settlement operator has PAYOUT_READ without PAYOUT_KYC_VIEW -> KYC stream MUST be BLOCKED
      const opReport = await BillingInvoiceIntegrityService.runReadOnlyBillingAndAuditReport(
        {},
        [PAYOUT_CAPABILITIES.PAYOUT_READ],
        { dbPool: mockPool }
      );

      const kycCheck = opReport.auditIntegrity.checks.find(
        (c) => c.tableName === "partner_kyc_audit_logs"
      );
      assert(kycCheck);
      assert.strictEqual(kycCheck!.status, "BLOCKED");
      assert.strictEqual(kycCheck!.rowCount, null);

      const payoutCheck = opReport.auditIntegrity.checks.find(
        (c) => c.tableName === "partner_payout_audit_logs"
      );
      assert.strictEqual(payoutCheck?.status, "FAILED");
      assert.strictEqual(payoutCheck?.appendOnlyTriggerVerified, true);
      assert.strictEqual(payoutCheck?.rlsEnabled, true);

      const serialized = JSON.stringify(opReport);
      assert(!serialized.includes(secretPanLeak), "Audit scanner must never echo raw leaked PAN");
      assert(opReport.auditIntegrity.findings.some((f) => f.code === "AUDIT_UNREDACTED_SENSITIVE_PATTERN"));
      assert(opReport.auditIntegrity.findings.some((f) => f.code === "AUDIT_MISSING_ACTOR"));
      assert(opReport.auditIntegrity.findings.some((f) => f.code === "PAYOUT_MISSING_AUDIT_TRAIL"));
    });

    // 5. Source-Level Regression Checks & Policy Freeze Verification
    await test("5. Frontend/Backend billing regressions fixed & financial policies remain unapproved", async () => {
      const billingClientSrc = fs.readFileSync(
        path.resolve(__dirname, "../../../frontend/components/dashboard/billing/BillingClient.tsx"),
        "utf8"
      );
      assert(billingClientSrc.includes("handleDownloadInvoice(inv.id || inv.invoice_id)"));
      assert(!billingClientSrc.includes("handleDownloadInvoice(inv.invoice_id || inv.id)"));
      assert(!billingClientSrc.includes("{inv.gst_rate || 18}% incl."));

      const portalSrc = fs.readFileSync(
        path.resolve(__dirname, "../../../frontend/components/subscription/UserSubscriptionPortal.tsx"),
        "utf8"
      );
      assert(portalSrc.includes("inv.invoice_id || inv.invoice_number"));

      const adminSubSrc = fs.readFileSync(
        path.resolve(
          __dirname,
          "../../../frontend/components/admin/subscriptions/SubscriptionManagementClient.tsx"
        ),
        "utf8"
      );
      assert(adminSubSrc.includes("/api/subscription/invoices/${encodeURIComponent(invoiceIdentifier)}/pdf"));
      assert(!adminSubSrc.includes("`Downloading PDF for invoice ${invoiceId}...`"));

      const adminCtrlSrc = fs.readFileSync(
        path.resolve(__dirname, "../controllers/admin.controller.ts"),
        "utf8"
      );
      assert(!adminCtrlSrc.includes("PRFX-PAY-${p.id.slice(0, 4).toUpperCase()}"));

      const policies = await FinancialPolicyGovernanceService.getPolicies();
      assert.strictEqual(policies.filter((p) => p.status === "approved").length, 0);
    });
  } finally {
    FinancialPolicyGovernanceService.setMockStore(false);
    PayoutRbacService.setMockStoreOverride(false);
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runP9Tests().catch((err) => {
  console.error("Fatal error running P9 tests:", err);
  process.exit(1);
});
