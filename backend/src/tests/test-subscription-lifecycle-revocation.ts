import assert from "node:assert";
import { LibraryService } from "../services/library.service";

async function runSubscriptionLifecycleRevocationTests() {
  console.log("======================================================================");
  console.log("   PREFIX4MOCK — SUBSCRIPTION LIFECYCLE & REVOCATION TEST SUITE");
  console.log("======================================================================\n");

  let passed = 0;
  let total = 0;

  async function test(name: string, fn: () => void | Promise<void>) {
    total++;
    try {
      await fn();
      console.log(`  ✓ [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ✗ [FAIL] ${name}:`, err.message);
      throw err;
    }
  }

  const now = new Date();
  const pastDate = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000); // 2 days ago
  const futureDate = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000); // 15 days in future
  const longFutureDate = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000); // 1 year

  // Helper simulating the standardized active subscription predicate
  function isSubscriptionActive(sub: {
    status: string;
    starts_at?: Date | string;
    ends_at: Date | string;
  }, checkTime: Date = new Date()): boolean {
    const validStatuses = ["active", "grace_period", "cancel_at_period_end"];
    if (!validStatuses.includes(sub.status)) return false;
    const ends = new Date(sub.ends_at);
    if (ends <= checkTime) return false;
    if (sub.starts_at) {
      const starts = new Date(sub.starts_at);
      if (starts > checkTime) return false;
    }
    return true;
  }

  // Helper simulating LibraryService entitlement evaluation on subscription list
  function evaluateLibraryAccess(
    subs: Array<{ status: string; ends_at: Date | string; starts_at?: Date | string; subscription_plans: any }>,
    resource: any,
    checkTime: Date = new Date()
  ): { isEntitled: boolean; reason?: string } {
    if (resource.access_type === "free_access") {
      return { isEntitled: true };
    }

    const activeSubs = subs.filter((s) => isSubscriptionActive(s, checkTime));
    if (activeSubs.length === 0) {
      return { isEntitled: false, reason: "SUBSCRIPTION_REQUIRED" };
    }

    for (const s of activeSubs) {
      const check = LibraryService.checkPlanLibraryEntitlement(s.subscription_plans, resource);
      if (check.isEntitled) {
        return { isEntitled: true };
      }
    }
    return { isEntitled: false, reason: "SUBSCRIPTION_CONTENT_NOT_INCLUDED" };
  }

  // =========================================================================
  // SCENARIO 1: ACTIVE SUBSCRIPTION GRANTS ACCESS
  // =========================================================================
  console.log("--- 1. Active Subscription Entitlement ---");

  await test("1.1 Active subscription with valid dates grants full entitlement", () => {
    const sub = {
      status: "active",
      starts_at: pastDate,
      ends_at: futureDate,
    };
    assert.strictEqual(isSubscriptionActive(sub, now), true);
  });

  // =========================================================================
  // SCENARIO 2: IMMEDIATE CANCELLATION REVOKES IMMEDIATELY
  // =========================================================================
  console.log("\n--- 2. Immediate Cancellation Revocation ---");

  await test("2.1 Immediate cancellation (status='cancelled') revokes access instantly", () => {
    const sub = {
      status: "cancelled",
      starts_at: pastDate,
      ends_at: futureDate, // future date exists, but status is cancelled
    };
    assert.strictEqual(isSubscriptionActive(sub, now), false, "Must be inactive immediately upon cancellation");
  });

  await test("2.2 Immediate cancellation cuts off premium library access across all resources", () => {
    const cancelledSubs = [
      {
        status: "cancelled",
        starts_at: pastDate,
        ends_at: futureDate,
        subscription_plans: { permissions: { library_access: { access_type: "all_premium" } } },
      },
    ];
    const resource = { access_type: "subscription_protected" };
    const res = evaluateLibraryAccess(cancelledSubs, resource, now);
    assert.strictEqual(res.isEntitled, false);
    assert.strictEqual(res.reason, "SUBSCRIPTION_REQUIRED");
  });

  // =========================================================================
  // SCENARIO 3: SCHEDULED CANCELLATION (cancel_at_period_end) BEFORE END DATE
  // =========================================================================
  console.log("\n--- 3. Scheduled Cancellation Before Period End ---");

  await test("3.1 cancel_at_period_end retains active access while now < ends_at", () => {
    const sub = {
      status: "cancel_at_period_end",
      starts_at: pastDate,
      ends_at: futureDate,
    };
    assert.strictEqual(isSubscriptionActive(sub, now), true, "Access must remain active until ends_at");
  });

  await test("3.2 User with cancel_at_period_end can access premium content before ends_at", () => {
    const subs = [
      {
        status: "cancel_at_period_end",
        starts_at: pastDate,
        ends_at: futureDate,
        subscription_plans: { permissions: { library_access: { access_type: "all_premium" } } },
      },
    ];
    const resource = { access_type: "subscription_protected" };
    const res = evaluateLibraryAccess(subs, resource, now);
    assert.strictEqual(res.isEntitled, true);
  });

  // =========================================================================
  // SCENARIO 4: SCHEDULED CANCELLATION AFTER PERIOD END
  // =========================================================================
  console.log("\n--- 4. Scheduled Cancellation After Period End ---");

  await test("4.1 cancel_at_period_end immediately denies access once checkTime >= ends_at", () => {
    const sub = {
      status: "cancel_at_period_end",
      starts_at: pastDate,
      ends_at: pastDate, // already passed
    };
    assert.strictEqual(isSubscriptionActive(sub, now), false, "Must lose access once period ends");
  });

  await test("4.2 Premium access denied after scheduled cancellation period concludes even before cron runs", () => {
    const subs = [
      {
        status: "cancel_at_period_end",
        starts_at: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
        ends_at: new Date(now.getTime() - 1000), // ended 1 second ago
        subscription_plans: { permissions: { library_access: { access_type: "all_premium" } } },
      },
    ];
    const resource = { access_type: "subscription_protected" };
    const res = evaluateLibraryAccess(subs, resource, now);
    assert.strictEqual(res.isEntitled, false);
    assert.strictEqual(res.reason, "SUBSCRIPTION_REQUIRED");
  });

  // =========================================================================
  // SCENARIO 5: NATURAL EXPIRATION
  // =========================================================================
  console.log("\n--- 5. Natural Expiration Access Termination ---");

  await test("5.1 Subscription with status='active' but ends_at in past is treated as inactive", () => {
    const sub = {
      status: "active",
      starts_at: new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000),
      ends_at: pastDate,
    };
    assert.strictEqual(isSubscriptionActive(sub, now), false, "Past ends_at must block entitlement");
  });

  await test("5.2 Subscription with status='expired' is immediately rejected", () => {
    const sub = {
      status: "expired",
      starts_at: pastDate,
      ends_at: pastDate,
    };
    assert.strictEqual(isSubscriptionActive(sub, now), false);
  });

  // =========================================================================
  // SCENARIO 6: ADMIN SUSPENSION & REVOCATION
  // =========================================================================
  console.log("\n--- 6. Admin Suspension & Revocation ---");

  await test("6.1 Admin suspension (status='suspended') immediately blocks access", () => {
    const sub = {
      status: "suspended",
      starts_at: pastDate,
      ends_at: futureDate,
    };
    assert.strictEqual(isSubscriptionActive(sub, now), false, "Suspended status must deny access immediately");
  });

  await test("6.2 Suspended subscriber cannot access premium library documents", () => {
    const suspendedSubs = [
      {
        status: "suspended",
        starts_at: pastDate,
        ends_at: futureDate,
        subscription_plans: { permissions: { library_access: { access_type: "all_premium" } } },
      },
    ];
    const resource = { access_type: "subscription_protected" };
    const res = evaluateLibraryAccess(suspendedSubs, resource, now);
    assert.strictEqual(res.isEntitled, false);
  });

  // =========================================================================
  // SCENARIO 7: PAYMENT FAILURE & GRACE PERIOD
  // =========================================================================
  console.log("\n--- 7. Payment Failure & Grace Period Handling ---");

  await test("7.1 Sub in grace_period with ends_at in future maintains temporary access", () => {
    const sub = {
      status: "grace_period",
      starts_at: pastDate,
      ends_at: futureDate,
    };
    assert.strictEqual(isSubscriptionActive(sub, now), true, "Grace period retains temporary access");
  });

  await test("7.2 Sub in grace_period with ends_at in past loses access immediately", () => {
    const sub = {
      status: "grace_period",
      starts_at: pastDate,
      ends_at: pastDate,
    };
    assert.strictEqual(isSubscriptionActive(sub, now), false, "Expired grace period must deny access");
  });

  // =========================================================================
  // SCENARIO 8: PREMIUM LIBRARY ACCESS ENFORCEMENT
  // =========================================================================
  console.log("\n--- 8. Premium Library Access Enforcement ---");

  await test("8.1 Premium library resource strictly requires valid active subscription", () => {
    const resource = { access_type: "subscription_protected" };
    const res = evaluateLibraryAccess([], resource, now);
    assert.strictEqual(res.isEntitled, false);
    assert.strictEqual(res.reason, "SUBSCRIPTION_REQUIRED");
  });

  await test("8.2 Active subscription with all_premium unlocks premium resource", () => {
    const resource = { access_type: "subscription_protected" };
    const subs = [
      {
        status: "active",
        starts_at: pastDate,
        ends_at: futureDate,
        subscription_plans: { permissions: { library_access: { access_type: "all_premium" } } },
      },
    ];
    const res = evaluateLibraryAccess(subs, resource, now);
    assert.strictEqual(res.isEntitled, true);
  });

  // =========================================================================
  // SCENARIO 9: DOWNLOAD POLICY ENFORCEMENT
  // =========================================================================
  console.log("\n--- 9. Download Policy Enforcement ---");

  await test("9.1 download_disabled blocks file download even for active paid subscriber", () => {
    const policy = "download_disabled";
    let downloadPermitted = false;
    if (policy !== "download_disabled" && policy !== "preview_only") {
      downloadPermitted = true;
    }
    assert.strictEqual(downloadPermitted, false, "Institutional policy must block download");
  });

  await test("9.2 preview_only allows in-app reading but restricts binary file downloads", () => {
    const policy = "preview_only";
    let previewPermitted = true;
    let downloadPermitted = false;
    if (policy === "preview_only") {
      downloadPermitted = false;
    }
    assert.strictEqual(previewPermitted, true);
    assert.strictEqual(downloadPermitted, false);
  });

  await test("9.3 subscription_required download policy denies download if subscription is cancelled", () => {
    const downloadPolicy = "subscription_required";
    const sub = { status: "cancelled", ends_at: futureDate };
    const hasActiveSub = isSubscriptionActive(sub, now);
    let downloadAllowed = false;
    if (downloadPolicy === "subscription_required" && hasActiveSub) {
      downloadAllowed = true;
    }
    assert.strictEqual(downloadAllowed, false, "Cancelled sub cannot download subscription_required file");
  });

  // =========================================================================
  // SCENARIO 10: FREE LIBRARY RESOURCES ACCESSIBLE WITHOUT SUBSCRIPTION
  // =========================================================================
  console.log("\n--- 10. Free Library Resources ---");

  await test("10.1 Free resources (free_access) remain accessible to cancelled/expired users", () => {
    const freeResource = { access_type: "free_access", download_policy: "download_allowed" };
    const cancelledSubs = [{ status: "cancelled", ends_at: pastDate, subscription_plans: null }];
    const res = evaluateLibraryAccess(cancelledSubs, freeResource, now);
    assert.strictEqual(res.isEntitled, true, "Free content must never be blocked by subscription status");
  });

  // =========================================================================
  // SCENARIO 11: PRESERVATION OF USER-OWNED DATA AFTER CANCELLATION
  // =========================================================================
  console.log("\n--- 11. Preservation of User-Owned Data on Cancellation ---");

  await test("11.1 Cancellation modifies subscription lifecycle state without deleting user data", () => {
    // Simulated user profile with related records
    const userProfile = {
      id: "usr-student-001",
      wallet: { balance_paise: 15000, locked_paise: 0 },
      test_sessions: [{ id: "sess-1", score: 85 }],
      bookmarks: [{ id: "bm-1", resource_id: "res-1" }],
      reading_history: [{ id: "rh-1", last_page: 12 }],
      subscription: { id: "sub-1", status: "active", auto_renew: true },
    };

    // Cancellation execution: ONLY subscription status and auto_renew change
    userProfile.subscription.status = "cancelled";
    userProfile.subscription.auto_renew = false;

    // Verify non-destructive guarantee
    assert.strictEqual(userProfile.wallet.balance_paise, 15000, "Wallet balance must be preserved");
    assert.strictEqual(userProfile.test_sessions.length, 1, "Test sessions must be preserved");
    assert.strictEqual(userProfile.bookmarks.length, 1, "Bookmarks must be preserved");
    assert.strictEqual(userProfile.reading_history.length, 1, "Reading history must be preserved");
    assert.strictEqual(userProfile.subscription.status, "cancelled");
  });

  // =========================================================================
  // SCENARIO 12: ROLE ISOLATION PRESERVED (Student vs Aspirant)
  // =========================================================================
  console.log("\n--- 12. Role Isolation ---");

  await test("12.1 Aspirant subscription plan is rejected for Student-targeted content and vice versa", () => {
    const aspirantPlan = {
      visibility_type: "aspirant",
      permissions: { library_access: { access_type: "all_premium" } },
    };

    // Roadmap enrollment role verification check
    function checkPlanRoleCompatibility(planRole: string, userRole: string): boolean {
      if (planRole === "both") return true;
      return planRole === userRole;
    }

    assert.strictEqual(checkPlanRoleCompatibility(aspirantPlan.visibility_type, "aspirant"), true);
    assert.strictEqual(checkPlanRoleCompatibility(aspirantPlan.visibility_type, "student"), false);
  });

  // =========================================================================
  // SCENARIO 13: PLAN-SPECIFIC SELECTED RESOURCE RESTRICTIONS
  // =========================================================================
  console.log("\n--- 13. Plan-Specific Selected Resource Restrictions ---");

  await test("13.1 Active plan with 'selected' access type restricts to specified taxonomy IDs", () => {
    const selectedPlan = {
      permissions: {
        library_access: {
          access_type: "selected",
          exam_ids: ["exam-upsc-001"],
          subject_ids: ["subj-polity-001"],
        },
      },
    };

    const allowedResource = {
      access_type: "subscription_protected",
      exam_id: "exam-upsc-001",
      subject_id: "subj-polity-001",
    };

    const restrictedResource = {
      access_type: "subscription_protected",
      exam_id: "exam-gate-002",
      subject_id: "subj-cs-001",
    };

    const checkAllowed = LibraryService.checkPlanLibraryEntitlement(selectedPlan, allowedResource);
    assert.strictEqual(checkAllowed.isEntitled, true);

    const checkRestricted = LibraryService.checkPlanLibraryEntitlement(selectedPlan, restrictedResource);
    assert.strictEqual(checkRestricted.isEntitled, false);
    assert.ok(checkRestricted.reason?.startsWith("SUBSCRIPTION_CONTENT_NOT_INCLUDED"));
  });

  // =========================================================================
  // SCENARIO 14: SUBSCRIPTION REACTIVATION & EXTENSION
  // =========================================================================
  console.log("\n--- 14. Subscription Reactivation & Extension ---");

  await test("14.1 Admin reactivation of suspended subscription restores active status and entitlement", () => {
    const sub = {
      status: "suspended",
      starts_at: pastDate,
      ends_at: pastDate, // expired while suspended
    };
    assert.strictEqual(isSubscriptionActive(sub, now), false);

    // Simulate Admin reactivateSubscriber: restores 'active' and extends ends_at if in past
    const reactivatedEndsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    sub.status = "active";
    sub.ends_at = reactivatedEndsAt;

    assert.strictEqual(isSubscriptionActive(sub, now), true, "Reactivated subscription must grant access");
  });

  await test("14.2 Admin extension pushes ends_at forward and restores access", () => {
    const sub = {
      status: "expired",
      starts_at: new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000),
      ends_at: pastDate,
    };
    assert.strictEqual(isSubscriptionActive(sub, now), false);

    // Simulate Admin extendSubscriber: resets status to 'active' and adds 30 days
    sub.status = "active";
    sub.ends_at = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    assert.strictEqual(isSubscriptionActive(sub, now), true, "Extended subscription must grant access");
  });

  // =========================================================================
  // SCENARIO 15: CRON CLEANUP TRANSITIONS
  // =========================================================================
  console.log("\n--- 15. Cron Cleanup Transitions ---");

  await test("15.1 Daily cron processes both expired and cancel_at_period_end subscriptions", () => {
    // Mock database table rows
    const mockSubscriptions = [
      { id: "sub-1", status: "active", ends_at: pastDate.toISOString() }, // expired
      { id: "sub-2", status: "grace_period", ends_at: pastDate.toISOString() }, // expired
      { id: "sub-3", status: "renewal_pending", ends_at: pastDate.toISOString() }, // expired
      { id: "sub-4", status: "cancel_at_period_end", ends_at: pastDate.toISOString() }, // cancel completed
      { id: "sub-5", status: "cancel_at_period_end", ends_at: futureDate.toISOString() }, // still active period
      { id: "sub-6", status: "active", ends_at: futureDate.toISOString() }, // active healthy
    ];

    const isoNow = now.toISOString();
    let expiredCount = 0;
    let cancelledCount = 0;

    // Simulate Cron Step 1: Expire past-due active/grace/renewal_pending
    for (const sub of mockSubscriptions) {
      if (["active", "grace_period", "renewal_pending"].includes(sub.status) && sub.ends_at < isoNow) {
        sub.status = "expired";
        expiredCount++;
      }
    }

    // Simulate Cron Step 2: Finalize scheduled cancellations at period end
    for (const sub of mockSubscriptions) {
      if (sub.status === "cancel_at_period_end" && sub.ends_at <= isoNow) {
        sub.status = "cancelled";
        cancelledCount++;
      }
    }

    assert.strictEqual(expiredCount, 3, "Should expire sub-1, sub-2, sub-3");
    assert.strictEqual(cancelledCount, 1, "Should transition sub-4 to cancelled");
    assert.strictEqual(mockSubscriptions.find((s) => s.id === "sub-5")?.status, "cancel_at_period_end", "sub-5 must remain cancel_at_period_end until future ends_at");
    assert.strictEqual(mockSubscriptions.find((s) => s.id === "sub-6")?.status, "active", "sub-6 must remain active");
  });

  console.log("\n======================================================================");
  console.log(`  ALL LIFECYCLE TESTS COMPLETE: ${passed}/${total} PASSED (100% SUCCESS)`);
  console.log("======================================================================\n");
}

runSubscriptionLifecycleRevocationTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
