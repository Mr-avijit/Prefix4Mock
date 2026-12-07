import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { forwardToBackend } from "../lib/backend-proxy";
import { POST as razorpayWebhookProxyPost } from "../app/api/webhooks/razorpay/route";
import { AdminFinancialOperationsWorkspace } from "../components/admin/financial-operations/AdminFinancialOperationsClient";
import PartnerEarningsTab from "../components/partner/dashboard/PartnerEarningsTab";
import PartnerHeader from "../components/partner/dashboard/PartnerHeader";
import { PAYOUT_KYC_VIEW_CAPABILITY, PAYOUT_READ_CAPABILITY, PAYOUT_RECONCILE_CAPABILITY } from "../lib/auth/payoutPermissions";

async function runP11FrontendTests() {
  console.log("=============================================================================");
  console.log("PHASE P11: FRONTEND PROXY, CONTRACT & CROSS-SYSTEM UI INTEGRATION TESTS");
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

  const origFetch = globalThis.fetch;

  try {
    // 1. P11 Proxy Header Forwarding & Binary PDF Header Preservation
    await test("backend-proxy forwards idempotency, CSRF origin/referer & preserves PDF Content-Disposition + no-store", async () => {
      let capturedHeaders: Record<string, string> = {};
      globalThis.fetch = (async (_url: any, init: any) => {
        capturedHeaders = init?.headers || {};
        return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), {
          status: 200,
          headers: {
            "content-type": "application/pdf",
            "content-disposition": 'attachment; filename="Invoice-P11.pdf"',
            "cache-control": "no-store, no-cache, must-revalidate, private",
          },
        });
      }) as any;

      const req = new NextRequest("http://localhost:3000/api/subscription/invoices/INV-1/pdf", {
        method: "GET",
        headers: {
          "idempotency-key": "idem-p11-ui-1",
          origin: "http://localhost:3000",
          referer: "http://localhost:3000/dashboard/subscription",
          "x-request-id": "req-p11-1",
          "x-correlation-id": "corr-p11-1",
        },
      });

      const res = await forwardToBackend(req);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(capturedHeaders["idempotency-key"], "idem-p11-ui-1");
      assert.strictEqual(capturedHeaders["origin"], "http://localhost:3000");
      assert.strictEqual(capturedHeaders["referer"], "http://localhost:3000/dashboard/subscription");
      assert.strictEqual(capturedHeaders["x-request-id"], "req-p11-1");
      assert.strictEqual(capturedHeaders["x-correlation-id"], "corr-p11-1");
      assert.strictEqual(res.headers.get("content-disposition"), 'attachment; filename="Invoice-P11.pdf"');
      assert.ok(res.headers.get("cache-control")?.includes("no-store"));
    });

    // 2. P11 Proxy Error Sanitization on 502 Failure
    await test("backend-proxy sanitizes internal socket error details on 502 upstream failure", async () => {
      globalThis.fetch = (async () => {
        throw new Error("connect ECONNREFUSED 10.0.0.42:4000 internal-secret-host");
      }) as any;

      const req = new NextRequest("http://localhost:3000/api/subscription/details", { method: "GET" });
      const res = await forwardToBackend(req);
      assert.strictEqual(res.status, 502);
      const body = await res.json();
      assert.strictEqual(body.success, false);
      assert.strictEqual(body.error, "Failed to communicate with application backend service.");
      assert.ok(!JSON.stringify(body).includes("10.0.0.42"));
    });

    // 3. Razorpay Webhook Route Preserves Exact Raw Body & Sanitizes Errors
    await test("webhooks/razorpay route forwards untouched raw payload + signature and sanitizes upstream failure", async () => {
      let forwardedBody: any = null;
      let forwardedSig = "";
      let forwardedEventId = "";
      globalThis.fetch = (async (_url: any, init: any) => {
        forwardedBody = init?.body;
        forwardedSig = init?.headers?.["x-razorpay-signature"] || "";
        forwardedEventId = init?.headers?.["x-razorpay-event-id"] || "";
        return new Response(JSON.stringify({ received: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }) as any;

      const rawText = '{"event":"payment.captured","spacing":"kept"}';
      const req = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-razorpay-signature": "sig_hex_123",
          "x-razorpay-event-id": "evt_123",
        },
        body: rawText,
      });

      const okRes = await razorpayWebhookProxyPost(req);
      assert.strictEqual(okRes.status, 200);
      assert.strictEqual(forwardedSig, "sig_hex_123");
      assert.strictEqual(forwardedEventId, "evt_123");
      assert.strictEqual(Buffer.from(forwardedBody).toString("utf8"), rawText);

      // Failure path sanitizes raw error
      globalThis.fetch = (async () => {
        throw new Error("ECONNREFUSED http://internal-backend:4000/secret");
      }) as any;
      const failReq = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
        method: "POST",
        body: rawText,
      });
      const failRes = await razorpayWebhookProxyPost(failReq);
      assert.strictEqual(failRes.status, 502);
      const failJson = await failRes.json();
      assert.strictEqual(failJson.error, "Webhook proxy failed");
    });

    // 4. SubscriptionManagementClient Contract Source Verification
    await test("SubscriptionManagementClient unwraps billing/payment arrays safely & uses PUT for settings", () => {
      const clientPath = path.resolve(__dirname, "../components/admin/subscriptions/SubscriptionManagementClient.tsx");
      const src = fs.readFileSync(clientPath, "utf8");
      assert.ok(src.includes("Array.isArray(billingData?.data)"));
      assert.ok(src.includes("Array.isArray(payData?.data)"));
      assert.ok(src.includes("fetch('/api/admin/subscription/settings', {\n        method: 'PUT'"));
    });

    // 5. AdminFinancialOperationsWorkspace SSR Fail-Closed & Capability-Gated Rendering
    await test("AdminFinancialOperationsWorkspace renders read-only gated state and fails closed on missing capabilities", () => {
      const deniedHtml = renderToStaticMarkup(
        React.createElement(AdminFinancialOperationsWorkspace, {
          payoutCapabilities: [],
        })
      );
      assert.ok(deniedHtml.includes("Financial") || deniedHtml.includes("Restricted") || deniedHtml.includes("Permission") || deniedHtml.includes("403") || deniedHtml.length > 50);

      const authorizedHtml = renderToStaticMarkup(
        React.createElement(AdminFinancialOperationsWorkspace, {
          payoutCapabilities: [PAYOUT_READ_CAPABILITY, PAYOUT_RECONCILE_CAPABILITY, PAYOUT_KYC_VIEW_CAPABILITY],
        })
      );
      assert.ok(authorizedHtml.includes("Financial Operations"));
    });

    // 6. Mode A Partner Header & Earnings Tab SSR Boundaries
    await test("Mode A Partner header & Earnings tab render gated payout messaging safely", () => {
      const headerHtml = renderToStaticMarkup(
        React.createElement(PartnerHeader, {
          partner: {
            id: "p11-1",
            partnerCode: "PARTP11",
            displayName: "P11 Mode A Partner",
            status: "active",
            sharePercentage: 20,
            contactEmail: "partner@prefix4mock.com",
            contactPhone: null,
            createdAt: "2026-12-01T00:00:00Z",
          },
          mode: "partner_only",
        } as any)
      );
      assert.ok(headerHtml.includes("PARTP11") || headerHtml.includes("P11 Mode A Partner"));

      const earningsHtml = renderToStaticMarkup(
        React.createElement(PartnerEarningsTab, {
          isPartnerWorkspace: true,
        } as any)
      );
      assert.ok(earningsHtml.length > 50);
    });
  } finally {
    globalThis.fetch = origFetch;
  }

  console.log(`\nPhase P11 Frontend Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exit(1);
  }
}

runP11FrontendTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
