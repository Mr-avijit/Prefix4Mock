// frontend/tests/admin-partner-kyc-ui-p2c4b3.test.tsx
import assert from "assert";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  hasPayoutKycViewPermission,
  isExplicitlyDeniedPayoutKycView,
} from "@/lib/auth/payoutPermissions";
import { resolveSidebarNavigationSections } from "@/components/dashboard/sidebar/SidebarNavigation";
import {
  AdminKycApiError,
  AdminKycProfileDetail,
  AdminKycQueueResponse,
  buildAdminKycQueueQueryString,
  fetchAdminKycDetail,
  fetchAdminKycQueue,
} from "@/lib/services/admin-partner-kyc.service";
import { AdminPartnerKycConsole } from "@/components/admin/partners/kyc/AdminPartnerKycClient";
import KycProfileDetailDrawer from "@/components/admin/partners/kyc/KycProfileDetailDrawer";

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  [FAIL] ${name}:`, err?.stack || err);
  }
}

async function runTests() {
  console.log("=============================================================================");
  console.log("PHASE P2C.4B.3: ADMIN PARTNER KYC CONSOLE UI & CONTRACT TESTS (MOCKED)");
  console.log("=============================================================================\n");

  const sampleProfileId = "11111111-1111-4111-8111-111111111111";

  const sampleQueueResponse: AdminKycQueueResponse = {
    items: [
      {
        profileId: sampleProfileId,
        partner: {
          partnerCode: "PTR_UI_001",
          displayName: "UI Demo Academy",
          status: "active",
        },
        preferredMethod: "bank_transfer",
        maskedDestination: "XXXX5544",
        kycStatus: "pending_review",
        bankVerificationStatus: "pending",
        reviewedAt: "2026-12-06T08:00:00.000Z",
        verifiedAt: null,
        bankVerifiedAt: null,
        createdAt: "2026-12-06T07:00:00.000Z",
        updatedAt: "2026-12-06T10:00:00.000Z",
      },
    ],
    pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    filters: { kycStatus: null, bankVerificationStatus: null, preferredMethod: null },
  };

  const sampleDetail: AdminKycProfileDetail = {
    ...sampleQueueResponse.items[0],
    accountHolderName: "Demo Holder",
    bankName: "HDFC Bank",
    ifscMasked: "HDFCXXXX234",
    panMasked: "XXXXXX678L",
    hasPanOnFile: true,
    hasGstin: false,
    hasRejectionReason: true,
    rejectionReason: "PAN initials mismatch with Partner registration record.",
    recentAuditEvents: [
      {
        id: "22222222-2222-4222-8222-222222222222",
        action: "PAYOUT_PROFILE_CREATED",
        scope: null,
        fromKycStatus: null,
        toKycStatus: "pending_review",
        fromBankStatus: null,
        toBankStatus: "pending",
        actorRole: "partner",
        requestId: "req-ui-test-1",
        createdAt: "2026-12-06T07:00:00.000Z",
      },
    ],
  };

  await test("1. PAYOUT_KYC_VIEW permission visibility fails closed for generic Admin and PAYOUT_READ only", () => {
    assert.strictEqual(hasPayoutKycViewPermission(undefined), false);
    assert.strictEqual(hasPayoutKycViewPermission({ payoutCapabilities: null }), false);
    assert.strictEqual(hasPayoutKycViewPermission({ payoutCapabilities: [] }), false);
    assert.strictEqual(
      hasPayoutKycViewPermission({ payoutCapabilities: ["PAYOUT_READ", "PAYOUT_SETTLE"] }),
      false
    );
    assert.strictEqual(
      hasPayoutKycViewPermission({ payoutCapabilities: ["PAYOUT_KYC_VIEW"] }),
      true
    );

    assert.strictEqual(isExplicitlyDeniedPayoutKycView({ payoutCapabilities: undefined }), false);
    assert.strictEqual(isExplicitlyDeniedPayoutKycView({ payoutCapabilities: ["PAYOUT_READ"] }), true);
    assert.strictEqual(isExplicitlyDeniedPayoutKycView({ payoutCapabilities: ["PAYOUT_KYC_VIEW"] }), false);

    // Sidebar navigation hides /admin/partners/kyc for generic admin / settlement_operator
    const genericAdminNav = resolveSidebarNavigationSections({
      role: "admin",
      payoutCapabilities: undefined,
    });
    assert.strictEqual(
      genericAdminNav.secondaryItems.some((i) => i.href === "/admin/partners/kyc"),
      false
    );

    const settlementNav = resolveSidebarNavigationSections({
      role: "admin",
      payoutCapabilities: ["PAYOUT_READ", "PAYOUT_SETTLE"],
    });
    assert.strictEqual(
      settlementNav.secondaryItems.some((i) => i.href === "/admin/partners/kyc"),
      false
    );

    // Non-admin role never receives KYC link even if capability string passed
    const expertNav = resolveSidebarNavigationSections({
      role: "expert",
      payoutCapabilities: ["PAYOUT_KYC_VIEW"],
    });
    assert.strictEqual(
      expertNav.secondaryItems.some((i) => i.href === "/admin/partners/kyc"),
      false
    );

    // P13 Gate 3: Financial Ops & Partner KYC removed from all Admin sidebars (even when PAYOUT_KYC_VIEW is present)
    const kycAdminNav = resolveSidebarNavigationSections({
      role: "admin",
      payoutCapabilities: ["PAYOUT_READ", "PAYOUT_KYC_VIEW"],
    });
    assert.strictEqual(
      kycAdminNav.secondaryItems.some((i) => i.href === "/admin/partners/kyc"),
      false
    );
    assert.strictEqual(
      kycAdminNav.secondaryItems.some((i) => i.href === "/admin/financial-operations"),
      false
    );
  });

  await test("2. Queue query string enforces supported params and safe offset limit (<= 5000)", () => {
    const qs = buildAdminKycQueueQueryString({
      kycStatus: "pending_review",
      bankVerificationStatus: "pending",
      preferredMethod: "bank_transfer",
      page: 2,
      limit: 20,
    });
    assert.strictEqual(
      qs,
      "page=2&limit=20&kycStatus=pending_review&bankVerificationStatus=pending&preferredMethod=bank_transfer"
    );

    assert.throws(
      () => buildAdminKycQueueQueryString({ page: 100, limit: 100 }),
      (err: any) => err instanceof AdminKycApiError && err.status === 400
    );
  });

  await test("3. API client enforces no-store, credentials=include, zero web-storage writes, zero logging & safe error mapping", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const storageWrites: string[] = [];
    const consoleCalls: any[] = [];

    const origLog = console.log;
    const origInfo = console.info;
    const origWarn = console.warn;
    console.log = (...a: any[]) => consoleCalls.push(a);
    console.info = (...a: any[]) => consoleCalls.push(a);
    console.warn = (...a: any[]) => consoleCalls.push(a);

    const prevLs = (globalThis as any).localStorage;
    const prevSs = (globalThis as any).sessionStorage;
    (globalThis as any).localStorage = {
      setItem: (k: string) => storageWrites.push(`ls:${k}`),
      getItem: () => null,
    };
    (globalThis as any).sessionStorage = {
      setItem: (k: string) => storageWrites.push(`ss:${k}`),
      getItem: () => null,
    };

    try {
      const mockQueueFetch: typeof fetch = async (input, init) => {
        calls.push({ url: String(input), init });
        return new Response(JSON.stringify({ success: true, data: sampleQueueResponse }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      };

      const qRes = await fetchAdminKycQueue({ page: 1, limit: 20 }, { fetcher: mockQueueFetch });
      assert.strictEqual(qRes.items.length, 1);
      assert.strictEqual(calls[0].init?.method, "GET");
      assert.strictEqual(calls[0].init?.cache, "no-store");
      assert.strictEqual(calls[0].init?.credentials, "include");

      // Invalid profile UUID fails locally before fetch
      await assert.rejects(
        () => fetchAdminKycDetail("not-a-uuid", { fetcher: mockQueueFetch }),
        (err: any) => err instanceof AdminKycApiError && err.status === 400
      );
      assert.strictEqual(calls.length, 1);

      // Valid detail fetch
      const mockDetailFetch: typeof fetch = async (input, init) => {
        calls.push({ url: String(input), init });
        return new Response(JSON.stringify({ success: true, data: sampleDetail }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      };
      const dRes = await fetchAdminKycDetail(sampleProfileId, { fetcher: mockDetailFetch });
      assert.strictEqual(dRes.profileId, sampleProfileId);
      assert.strictEqual(calls[1].url, `/api/admin/partners/kyc/${sampleProfileId}`);
      assert.strictEqual(calls[1].init?.cache, "no-store");

      assert.strictEqual(storageWrites.length, 0);
      assert.strictEqual(consoleCalls.length, 0);

      // Safe mapping for 401, 403, 404, 429, 503
      for (const [status, headers] of [
        [401, undefined],
        [403, undefined],
        [404, undefined],
        [429, { "retry-after": "45" }],
        [503, undefined],
      ] as Array<[number, Record<string, string> | undefined]>) {
        const errFetch: typeof fetch = async () =>
          new Response(JSON.stringify({ success: false, code: `ERR_${status}` }), {
            status,
            headers: { "content-type": "application/json", ...(headers || {}) },
          });

        await assert.rejects(
          () => fetchAdminKycQueue({ page: 1, limit: 20 }, { fetcher: errFetch }),
          (err: any) =>
            err instanceof AdminKycApiError &&
            err.status === status &&
            (status !== 429 || err.retryAfterSeconds === 45)
        );
      }
    } finally {
      console.log = origLog;
      console.info = origInfo;
      console.warn = origWarn;
      (globalThis as any).localStorage = prevLs;
      (globalThis as any).sessionStorage = prevSs;
    }
  });

  await test("4. KYC Queue renders loading, empty, error (401/403/429/503), and safe populated table without fake actions", () => {
    const htmlLoading = renderToStaticMarkup(
      <AdminPartnerKycConsole initialLoading={true} payoutCapabilities={["PAYOUT_KYC_VIEW"]} />
    );
    assert.ok(htmlLoading.includes("Loading Partner KYC queue"));

    const htmlEmpty = renderToStaticMarkup(
      <AdminPartnerKycConsole
        initialLoading={false}
        initialQueueData={{
          items: [],
          pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
          filters: { kycStatus: null, bankVerificationStatus: null, preferredMethod: null },
        }}
        payoutCapabilities={["PAYOUT_KYC_VIEW"]}
      />
    );
    assert.ok(htmlEmpty.includes("No Partner KYC Profiles Found"));

    for (const status of [401, 403, 429, 503]) {
      const htmlErr = renderToStaticMarkup(
        <AdminPartnerKycConsole
          initialLoading={false}
          initialError={new AdminKycApiError(`Error ${status}`, status)}
          payoutCapabilities={status === 403 ? ["PAYOUT_READ"] : ["PAYOUT_KYC_VIEW"]}
        />
      );
      assert.ok(htmlErr.includes(`HTTP ${status}`));
      assert.ok(!htmlErr.includes("PTR_UI_001"));
    }

    const htmlPopulated = renderToStaticMarkup(
      <AdminPartnerKycConsole
        initialLoading={false}
        initialQueueData={sampleQueueResponse}
        payoutCapabilities={["PAYOUT_KYC_VIEW"]}
      />
    );
    assert.ok(htmlPopulated.includes("UI Demo Academy"));
    assert.ok(htmlPopulated.includes("PTR_UI_001"));
    assert.ok(htmlPopulated.includes("XXXX5544"));
    assert.ok(htmlPopulated.includes("Pending Review"));
    // Zero forbidden mutation CTAs
    for (const forbiddenButton of ["Verify KYC", "Reject KYC", "Reveal PAN", "Change Destination", "Approve Payout"]) {
      assert.ok(!htmlPopulated.includes(forbiddenButton), `Forbidden action rendered: ${forbiddenButton}`);
    }
  });

  await test("5. KYC Detail Drawer displays safe DTO fields only, conditional holder/bank, and zero sensitive fields or fake buttons", () => {
    const htmlDetail = renderToStaticMarkup(
      <KycProfileDetailDrawer
        profileId={sampleProfileId}
        onClose={() => {}}
        initialDetail={sampleDetail}
      />
    );
    assert.ok(htmlDetail.includes("UI Demo Academy"));
    assert.ok(htmlDetail.includes("XXXX5544"));
    assert.ok(htmlDetail.includes("Demo Holder"));
    assert.ok(htmlDetail.includes("HDFC Bank"));
    assert.ok(htmlDetail.includes("HDFCXXXX234"));
    assert.ok(htmlDetail.includes("XXXXXX678L"));
    assert.ok(htmlDetail.includes("Yes"));
    assert.ok(htmlDetail.includes("No"));
    assert.ok(htmlDetail.includes("PAYOUT_PROFILE_CREATED"));
    assert.ok(htmlDetail.includes("PAN initials mismatch with Partner registration record."));
    assert.ok(htmlDetail.includes("Read-Only View"));

    // Conditional accountHolderName / bankName absent -> rendered cleanly without blank/broken errors
    const minimalDetail: AdminKycProfileDetail = {
      ...sampleDetail,
      accountHolderName: undefined,
      bankName: undefined,
    };
    const htmlMinimal = renderToStaticMarkup(
      <KycProfileDetailDrawer
        profileId={sampleProfileId}
        onClose={() => {}}
        initialDetail={minimalDetail}
      />
    );
    assert.ok(!htmlMinimal.includes("Account Holder Name"));
    assert.ok(!htmlMinimal.includes("Bank Name"));

    for (const forbidden of [
      "Verify KYC",
      "Reject KYC",
      "Reveal PAN",
      "Reveal Bank",
      "pan_encrypted",
      "account_number_encrypted",
      "pan_hash",
    ]) {
      assert.ok(!htmlDetail.includes(forbidden), `Forbidden detail element present: ${forbidden}`);
    }

    const html404 = renderToStaticMarkup(
      <KycProfileDetailDrawer
        profileId={sampleProfileId}
        onClose={() => {}}
        initialError={new AdminKycApiError("Partner KYC profile not found.", 404, "PAYOUT_PROFILE_NOT_FOUND")}
      />
    );
    assert.ok(html404.includes("HTTP 404"));
    assert.ok(html404.includes("Partner KYC profile not found."));
  });

  console.log("\n=============================================================================");
  console.log(`P2C.4B.3 ADMIN KYC UI TEST SUMMARY: ${passed} PASSED, ${failed} FAILED.`);
  console.log("=============================================================================");
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error("Fatal P2C.4B.3 UI test error:", err);
  process.exit(1);
});
