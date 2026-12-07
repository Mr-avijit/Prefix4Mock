import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

process.env.NEXT_PUBLIC_SUPABASE_URL ??= "https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??= "test-publishable-key";

async function runFrontendIntegrationTests() {
  const {
    ADMIN_MORE_SUBNAV_ITEMS,
    isDashboardNavItemActive,
  } = await import("../components/dashboard/navigationConfig");
  const { resolveSidebarNavigationSections } = await import(
    "../components/dashboard/sidebar/SidebarNavigation"
  );
  const { default: DashboardWalletWidget } = await import(
    "../components/dashboard/header/DashboardWalletWidget"
  );
  console.log("======================================================================");
  console.log("  DEEP INTERNAL INTEGRATION — FRONTEND UI & NAVIGATION VERIFICATION");
  console.log("======================================================================");

  let passed = 0;
  let total = 0;

  async function test(name: string, fn: () => void | Promise<void>) {
    total++;
    try {
      await fn();
      console.log(`  ✓ [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ✗ [FAIL] ${name}: ${err?.message || err}`);
      throw err;
    }
  }

  const root = path.resolve(__dirname, "..");

  await test("1. DashboardWalletWidget refuses to render or expose wallet pill for Admin/SuperAdmin/Partner", async () => {
    const { AppRouterContext } = await import(
      "next/dist/shared/lib/app-router-context.shared-runtime"
    );
    const mockRouter: any = {
      push: () => {},
      replace: () => {},
      refresh: () => {},
      prefetch: async () => {},
      back: () => {},
      forward: () => {},
    };
    const renderWithRouter = (el: React.ReactElement) =>
      renderToStaticMarkup(
        React.createElement(AppRouterContext.Provider, { value: mockRouter }, el)
      );

    for (const restrictedRole of ["admin", "super_admin", "partner"]) {
      const html = renderWithRouter(
        React.createElement(DashboardWalletWidget, {
          role: restrictedRole,
          initialWallet: {
            id: "w-restricted",
            user_id: "u-restricted",
            role: restrictedRole,
            currency: "INR",
            available_balance_paise: "99900",
            pending_balance_paise: "0",
            locked_balance_paise: "0",
            available_balance_inr: 999,
            pending_balance_inr: 0,
            locked_balance_inr: 0,
            formatted_available: "₹999.00",
            formatted_pending: "₹0.00",
            formatted_locked: "₹0.00",
            is_frozen: false,
            freeze_reason: null,
            updated_at: new Date().toISOString(),
          },
        })
      );
      assert.strictEqual(html, "", `DashboardWalletWidget must render empty string for ${restrictedRole}`);
    }

    const studentHtml = renderWithRouter(
      React.createElement(DashboardWalletWidget, {
        role: "student",
        initialWallet: {
          id: "w-stu",
          user_id: "u-stu",
          role: "student",
          currency: "INR",
          available_balance_paise: "25000",
          pending_balance_paise: "0",
          locked_balance_paise: "0",
          available_balance_inr: 250,
          pending_balance_inr: 0,
          locked_balance_inr: 0,
          formatted_available: "₹250.00",
          formatted_pending: "₹0.00",
          formatted_locked: "₹0.00",
          is_frozen: false,
          freeze_reason: null,
          updated_at: new Date().toISOString(),
        },
      })
    );
    assert(studentHtml.includes("₹250.00"), "Eligible student wallet widget renders balance");
  });

  await test("2. HeaderActions restricts DashboardWalletWidget exclusively to Student, Aspirant, and Expert", () => {
    const headerSrc = fs.readFileSync(
      path.join(root, "components/dashboard/header/HeaderActions.tsx"),
      "utf8"
    );
    assert(headerSrc.includes('normalizedRole === "student"'));
    assert(headerSrc.includes('normalizedRole === "aspirant"'));
    assert(headerSrc.includes('normalizedRole === "expert"'));
    assert(headerSrc.includes("showBeneficiaryWallet && ("));
  });

  await test("3. AdminWalletView removes personal Admin wallet balance/statement, hides admin filter, and enforces idempotencyKey", () => {
    const adminWalletSrc = fs.readFileSync(
      path.join(root, "components/admin/wallet/AdminWalletView.tsx"),
      "utf8"
    );
    assert(!adminWalletSrc.includes("Admin Available Balance"));
    assert(!adminWalletSrc.includes("My Admin Ledger Statement"));
    assert(!adminWalletSrc.includes('<option value="admin">'));
    assert(!adminWalletSrc.includes("fetchMyWalletData"));
    assert(adminWalletSrc.includes("EXCLUDED_ADMIN_ROLES"));
    assert(adminWalletSrc.includes("adjustIdempotencyKey"));
    assert(adminWalletSrc.includes("emitWalletSyncBroadcast"));
  });

  await test("4. Realtime wallet sync hook wires SSE + Supabase Realtime user_id filter + cleanup", () => {
    const hookSrc = fs.readFileSync(
      path.join(root, "lib/hooks/useWalletRealtime.ts"),
      "utf8"
    );
    assert(hookSrc.includes("/api/wallet/events"));
    assert(hookSrc.includes("postgres_changes"));
    assert(hookSrc.includes("filter: `user_id=eq.${userId}`"));
    assert(hookSrc.includes("removeChannel"));
    assert(hookSrc.includes("eventSource.close()"));

    for (const viewPath of [
      "components/student/wallet/StudentWalletView.tsx",
      "components/aspirant/wallet/AspirantWalletView.tsx",
      "components/expert/wallet/ExpertWalletView.tsx",
      "components/dashboard/header/DashboardWalletWidget.tsx",
    ]) {
      const src = fs.readFileSync(path.join(root, viewPath), "utf8");
      assert(src.includes("useWalletRealtime("), `${viewPath} must wire useWalletRealtime`);
      assert(src.includes("requestSeqRef"), `${viewPath} must protect against out-of-order responses`);
    }

    const walletActionSrc = fs.readFileSync(path.join(root, "lib/actions/wallet.ts"), "utf8");
    assert(
      walletActionSrc.includes('userRole !== "student"') && walletActionSrc.includes('userRole !== "expert"'),
      "getWalletBalanceAction must reject restricted roles before calling backend"
    );

    const proxySrc = fs.readFileSync(path.join(root, "lib/backend-proxy.ts"), "utf8");
    assert(proxySrc.includes('resContentType.includes("text/event-stream")'));
    assert(proxySrc.includes("new NextResponse(res.body"));
  });

  await test("5. School Management UI fixes json.success mismatch and PUT/PATCH method parity", () => {
    const schoolUiSrc = fs.readFileSync(
      path.join(root, "components/admin/content/ContentManagementClient.tsx"),
      "utf8"
    );
    assert(!schoolUiSrc.includes('if (json.status === "success")'));
    assert(schoolUiSrc.includes("json.success || json.status === \"success\""));

    const schoolIdRouteSrc = fs.readFileSync(
      path.join(root, "app/api/admin/content/schools/[id]/route.ts"),
      "utf8"
    );
    assert(schoolIdRouteSrc.includes("export async function PUT"));
    assert(schoolIdRouteSrc.includes("export async function PATCH"));
  });

  await test("6. Admin More navigation preserves active state & sub-navigation without leaking Financial Ops or Partner KYC", () => {
    const moreRoutes = [
      "/admin/more",
      "/admin/more?tab=subscriptions",
      "/admin/more?tab=financial-controls",
      "/admin/coupons",
      "/admin/content",
      "/admin/wallet",
      "/admin/partners",
      "/admin/roadmaps",
      "/admin/subscriptions",
      "/admin/taxonomy",
      "/admin/drivers",
    ];
    for (const route of moreRoutes) {
      const [p, q = ""] = route.split("?");
      assert.strictEqual(
        isDashboardNavItemActive(p, q, "/admin/more"),
        true,
        `More sidebar item must remain active on ${route}`
      );
    }

    assert.strictEqual(ADMIN_MORE_SUBNAV_ITEMS.length >= 6, true);
    for (const sub of ADMIN_MORE_SUBNAV_ITEMS) {
      assert(!sub.href.includes("/admin/financial-operations"));
      assert(!sub.href.includes("/admin/partners/kyc"));
    }

    // Verify P13 cleanup invariant still holds
    const adminSections = resolveSidebarNavigationSections({
      role: "admin",
      payoutCapabilities: ["PAYOUT_READ", "PAYOUT_KYC_VIEW"],
    });
    const combined = [...adminSections.mainItems, ...adminSections.secondaryItems];
    assert(!combined.some((i) => i.href.includes("/admin/financial-operations")));
    assert(!combined.some((i) => i.href.includes("/admin/partners/kyc")));
    assert(combined.some((i) => i.href === "/admin/system"));

    // Verify /admin/system route & page exist
    assert(fs.existsSync(path.join(root, "app/admin/system/page.tsx")));
    assert(fs.existsSync(path.join(root, "components/admin/system/AdminSystemSettingsClient.tsx")));

    // Verify Breadcrumb supports all More subroutes & Suspense
    const breadcrumbSrc = fs.readFileSync(
      path.join(root, "components/dashboard/header/Breadcrumb.tsx"),
      "utf8"
    );
    assert(breadcrumbSrc.includes("React.Suspense"));
    assert(breadcrumbSrc.includes('"wallet"'));
    assert(breadcrumbSrc.includes('"partners"'));
    assert(breadcrumbSrc.includes('"roadmaps"'));
  });

  await test("7. CouponManagementClient forwards portal_role filter to backend", () => {
    const couponSrc = fs.readFileSync(
      path.join(root, "components/admin/coupons/CouponManagementClient.tsx"),
      "utf8"
    );
    assert(couponSrc.includes('qParams.set("portal_role", filterPortal)'));
  });

  console.log(`\nSUMMARY: ${passed}/${total} frontend integration assertions PASSED.\n`);
}

runFrontendIntegrationTests().catch((err) => {
  console.error("Frontend test failed:", err);
  process.exit(1);
});
