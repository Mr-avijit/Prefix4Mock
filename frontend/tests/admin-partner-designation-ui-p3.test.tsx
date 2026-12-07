import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import DesignatePartnerModal from "../components/admin/partners/DesignatePartnerModal";
import { resolveAccountAccess } from "../lib/auth/accessDecision";
import { getDashboardRoute } from "../lib/auth/dashboardRoute";

async function runUiTests() {
  console.log("=============================================================================");
  console.log("PHASE P3: ADMIN PARTNER DESIGNATION & ROUTING UI TESTS (MOCKED)");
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

  await test("1. DesignatePartnerModal renders both Mode A and Mode B tabs plus Review & Confirm flow", () => {
    const html = renderToStaticMarkup(
      React.createElement(DesignatePartnerModal, {
        isOpen: true,
        onClose: () => {},
        onSuccess: () => {},
      })
    );

    assert(html.includes("Mode B: Select Eligible Expert"), "Must show Mode B tab");
    assert(html.includes("Mode A: Create New Partner"), "Must show Mode A tab");
    assert(html.includes("Eligible verified only"), "Must provide verified-only toggle");
    assert(html.includes("Review &amp; Confirm") || html.includes("Review & Confirm"), "Must require confirm step");
    assert(html.includes("Role Coexistence Protected"), "Must preserve Mode B role safety banner");
  });

  await test("2. DesignatePartnerModal source enforces server search restriction, conflict alerts & result summary", () => {
    const modalSource = fs.readFileSync(
      path.resolve(__dirname, "../components/admin/partners/DesignatePartnerModal.tsx"),
      "utf8"
    );
    assert(modalSource.includes('role: "expert"'), "Mode B search restricts role=expert");
    assert(modalSource.includes("disabled={!isSelectable}"), "Prevents clicking ineligible/duplicate candidates");
    assert(modalSource.includes("Resulting Partner Code"), "Displays created Partner Code on success");
    assert(modalSource.includes("Initial Partner Status"), "Displays created Partner Status on success");
    assert(modalSource.includes("onSuccess();"), "Triggers PartnerManagementClient list refresh on success");
  });

  await test("3. Frontend middleware & dashboardRoute protect /partner and route Partners accurately", () => {
    assert.strictEqual(getDashboardRoute("partner"), "/partner");
    assert.strictEqual(getDashboardRoute("expert"), "/expert/dashboard");

    const mwSource = fs.readFileSync(
      path.resolve(__dirname, "../lib/supabase/middleware.ts"),
      "utf8"
    );
    assert(mwSource.includes('"/partner"'), "Middleware protectedPrefixes includes /partner");
    assert(mwSource.includes("isPartner: isPartnerEligible"), "Middleware passes live isPartner into resolveAccountAccess");

    const unauth = resolveAccountAccess({
      isAuthenticated: false,
      isRegistered: false,
      accountStatus: null,
      onboardingCompleted: false,
      role: null,
      pathname: "/partner",
    });
    assert.strictEqual(unauth.action, "REDIRECT");

    const partnerAllowed = resolveAccountAccess({
      isAuthenticated: true,
      isRegistered: true,
      accountStatus: "active",
      onboardingCompleted: true,
      role: "partner",
      pathname: "/partner",
      isPartner: true,
      defaultDashboard: "partner",
    });
    assert.strictEqual(partnerAllowed.action, "ALLOW");
  });

  console.log("\n=============================================================================");
  console.log(`PHASE P3 UI TEST SUMMARY: ${passed} PASSED, ${failed} FAILED.`);
  console.log("=============================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runUiTests().catch((err) => {
  console.error("FATAL UI TEST ERROR:", err);
  process.exit(1);
});
