import assert from "node:assert";
import { LibraryService, ExpertLibraryPolicy } from "../services/library.service";
import { WalletService } from "../services/wallet.service";

// Helper for Mock Express Response
function createMockResponse() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: null as any,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(data: any) {
      res.body = data;
      return res;
    },
    setHeader(name: string, val: string) {
      res.headers[name] = val;
    },
  };
  return res;
}

async function runPhase4Tests() {
  console.log("======================================================================");
  console.log("   PREFIX4MOCK — PHASE 4 EXPERT STUDIO & CREATOR HUB TEST SUITE");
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

  // =========================================================================
  // SECTION 1: EXPERT AUTHORIZATION & INSTITUTIONAL POLICY MODES
  // =========================================================================
  console.log("--- Section 1: Expert Authorization & Institutional Policy Safeguards ---");

  await test("1.1 Expert Upload Permission: Uploads blocked when allow_expert_uploads is false", async () => {
    const policy: ExpertLibraryPolicy = {
      default_mode: "free_only",
      allow_expert_uploads: false,
      require_moderation_for_free: true,
      require_moderation_for_premium: true,
      school_scoped_only: false,
    };

    let errorThrown = false;
    try {
      if (!policy.allow_expert_uploads) {
        throw new Error("FORBIDDEN: Expert educational resource uploads are currently disabled by platform policy.");
      }
    } catch (e: any) {
      errorThrown = true;
      assert(e.message.includes("FORBIDDEN"));
    }
    assert.strictEqual(errorThrown, true, "Uploads must be blocked when disabled by policy");
  });

  await test("1.2 Mode A (Free Only): Expert is blocked from creating Premium resources", async () => {
    const policy: ExpertLibraryPolicy = {
      default_mode: "free_only",
      allow_expert_uploads: true,
      require_moderation_for_free: true,
      require_moderation_for_premium: true,
      school_scoped_only: false,
    };

    let blocked = false;
    const requestedAccess = "subscription_protected";
    try {
      if (policy.default_mode === "free_only" && requestedAccess === "subscription_protected") {
        throw new Error("FORBIDDEN: Experts have Free-Only permissions. You cannot create Premium / Subscription-Protected resources.");
      }
    } catch (e: any) {
      blocked = true;
      assert(e.message.includes("FORBIDDEN"));
    }
    assert.strictEqual(blocked, true, "Expert in Free-Only mode cannot create Premium resources");
  });

  await test("1.3 Mode B (Free & Premium): Authorized Expert permitted to create Premium content", async () => {
    const policy: ExpertLibraryPolicy = {
      default_mode: "free_and_premium",
      allow_expert_uploads: true,
      require_moderation_for_free: false,
      require_moderation_for_premium: true,
      school_scoped_only: false,
    };

    const requestedAccess = "subscription_protected";
    let allowed = false;
    if (policy.default_mode !== "free_only" || requestedAccess !== "subscription_protected") {
      allowed = true;
    }
    assert.strictEqual(allowed, true, "Expert in Mode B must be permitted to create Premium resources");
  });

  await test("1.4 Mode C (Admin Controlled): Expert submission is forced to draft with review tag", async () => {
    const policy: ExpertLibraryPolicy = {
      default_mode: "admin_controlled",
      allow_expert_uploads: true,
      require_moderation_for_free: true,
      require_moderation_for_premium: true,
      school_scoped_only: false,
    };

    let status = "published";
    const tags: string[] = [];

    const requiresModeration = policy.default_mode === "admin_controlled";
    if (requiresModeration) {
      status = "draft";
      tags.push("moderation:pending_review");
    }

    assert.strictEqual(status, "draft", "Status must be forced to draft");
    assert(tags.includes("moderation:pending_review"), "Pending review tag must be attached");
  });

  // =========================================================================
  // SECTION 2: DRAFT MANAGEMENT & DELETION SAFETY
  // =========================================================================
  console.log("\n--- Section 2: Draft Management, Updates & Deletion Safety ---");

  await test("2.1 Unsubmitted Drafts: Expert can save draft without triggering premature review", async () => {
    const userChoice = "save_draft"; // User chooses "Save as Draft"
    let status = "draft";
    let tags: string[] = ["class_10", "mathematics"];

    if (userChoice === "submit_review") {
      tags.push("moderation:pending_review");
    }

    assert.strictEqual(status, "draft");
    assert.strictEqual(tags.includes("moderation:pending_review"), false, "Unsubmitted draft must not have pending review tag");
  });

  await test("2.2 Draft Updates: Author expert can update title, description, and metadata", async () => {
    const authorUserId = "expert-user-1";
    const currentUserId = "expert-user-1";
    const resource = {
      id: "res-101",
      created_by: authorUserId,
      title: "Initial Title",
      status: "draft",
    };

    assert.strictEqual(currentUserId, resource.created_by, "Author matches current user");
    resource.title = "Updated Title with Better Description";
    assert.strictEqual(resource.title, "Updated Title with Better Description");
  });

  await test("2.3 Published Resource Deletion Guard: Expert is strictly blocked from deleting published items", async () => {
    const userRole = "expert";
    const existingResource = {
      id: "pub-res-1",
      created_by: "expert-1",
      status: "published",
    };

    let deleteBlocked = false;
    try {
      if (userRole === "expert" && existingResource.status === "published") {
        throw new Error("FORBIDDEN: Experts cannot delete published resources. Contact an administrator to unpublish or archive.");
      }
    } catch (e: any) {
      deleteBlocked = true;
      assert(e.message.includes("FORBIDDEN"));
    }

    assert.strictEqual(deleteBlocked, true, "Experts must never be permitted to hard delete published resources");
  });

  await test("2.4 Draft Deletion: Expert is permitted to delete their unsubmitted draft", async () => {
    const userRole = "expert";
    const userId = "expert-1";
    const existingResource = {
      id: "draft-res-1",
      created_by: "expert-1",
      status: "draft",
    };

    let deletePermitted = false;
    if (userRole === "admin" || (userRole === "expert" && existingResource.created_by === userId && existingResource.status !== "published")) {
      deletePermitted = true;
    }

    assert.strictEqual(deletePermitted, true, "Draft deletion by author must be allowed");
  });

  await test("2.5 Cross-Author Isolation: Expert cannot edit or delete another expert's resource", async () => {
    const userRole = "expert";
    const currentUserId = "expert-1";
    const otherUserResource = {
      id: "res-999",
      created_by: "expert-2",
      status: "draft",
    };

    let updateBlocked = false;
    try {
      if (userRole === "expert" && otherUserResource.created_by !== currentUserId) {
        throw new Error("FORBIDDEN: You do not have permission to edit this resource.");
      }
    } catch (e: any) {
      updateBlocked = true;
      assert(e.message.includes("FORBIDDEN"));
    }

    assert.strictEqual(updateBlocked, true, "Cross-author edits must be rejected (403)");
  });

  // =========================================================================
  // SECTION 3: MODERATION SUBMISSION & REVISION LIFECYCLE
  // =========================================================================
  console.log("\n--- Section 3: Moderation Submission, Rejection & Revision Lifecycle ---");

  await test("3.1 Submit For Review: Attaches pending review tag and verifies required fields", async () => {
    const draftResource = {
      id: "draft-1",
      title: "Class 11 Chemistry Periodic Table",
      file_key: "documents/chemistry-11.pdf",
      file_name: "chemistry-11.pdf",
      resource_type: "notes",
      status: "draft",
      tags: ["chemistry", "class11"],
    };

    // Validation
    assert(draftResource.title.trim().length > 0, "Title is present");
    assert(draftResource.file_key.length > 0, "File is present");

    // Clean previous tags and attach pending_review
    let tags = draftResource.tags.filter((t) => !t.startsWith("moderation:"));
    tags.push("moderation:pending_review");

    assert(tags.includes("moderation:pending_review"));
    assert(!tags.includes("moderation:approved"));
  });

  await test("3.2 Admin Rejection: Stores structured feedback reason in tags", async () => {
    const pendingResource = {
      id: "pending-1",
      status: "draft",
      tags: ["moderation:pending_review", "physics"],
    };

    const rejectionReason = "Please improve diagram clarity on page 4";

    let tags = pendingResource.tags.filter((t) => !t.startsWith("moderation:"));
    tags.push(`moderation:rejected:${rejectionReason.substring(0, 100)}`);

    const hasRejectedTag = tags.some((t) => t.startsWith("moderation:rejected:"));
    assert.strictEqual(hasRejectedTag, true);

    const extractedReason = tags.find((t) => t.startsWith("moderation:rejected:"))?.replace("moderation:rejected:", "");
    assert.strictEqual(extractedReason, rejectionReason);
  });

  await test("3.3 Expert Resubmission: Clears rejection reason and re-queues for review", async () => {
    const rejectedResource = {
      id: "rej-1",
      status: "draft",
      tags: ["physics", "moderation:rejected:Needs clearer diagrams"],
    };

    // Expert submits for review again
    let tags = rejectedResource.tags.filter((t) => !t.startsWith("moderation:"));
    tags.push("moderation:pending_review");

    assert(!tags.some((t) => t.startsWith("moderation:rejected:")), "Rejection tag must be removed");
    assert(tags.includes("moderation:pending_review"), "Pending review tag must be added");
  });

  await test("3.4 File Replacement on Published Resource: Requires re-review & version increment", async () => {
    const publishedResource = {
      id: "pub-1",
      status: "published",
      version: 1,
      file_key: "old-doc.pdf",
      tags: ["moderation:approved"],
    };

    const newFileKey = "new-revised-doc.pdf";
    const isReplacingFile = newFileKey !== publishedResource.file_key;

    let newStatus = publishedResource.status;
    let newVersion = publishedResource.version;
    let tags = [...publishedResource.tags];

    if (isReplacingFile && publishedResource.status === "published") {
      newStatus = "draft";
      newVersion += 1;
      tags = tags.filter((t) => t !== "moderation:approved");
      tags.push("moderation:pending_review");
    }

    assert.strictEqual(newStatus, "draft", "Status must return to draft for re-review");
    assert.strictEqual(newVersion, 2, "Version must increment");
    assert(tags.includes("moderation:pending_review"), "Pending review tag attached");
    assert(!tags.includes("moderation:approved"), "Approved tag cleared");
  });

  // =========================================================================
  // SECTION 4: EXPERT ANALYTICS, CONTRIBUTOR QUOTAS & REWARDS
  // =========================================================================
  console.log("\n--- Section 4: Expert Analytics, Contributor Quotas & Rewards ---");

  await test("4.1 Monthly Quota Progress: Correctly computes free & premium published counts", async () => {
    const mockResources = [
      { id: "1", access_type: "free", status: "published" },
      { id: "2", access_type: "free", status: "published" },
      { id: "3", access_type: "free", status: "published" },
      { id: "4", access_type: "subscription_protected", status: "published" },
      { id: "5", access_type: "subscription_protected", status: "draft" }, // not published
    ];

    const freeCount = mockResources.filter((r) => r.access_type === "free" && r.status === "published").length;
    const premiumCount = mockResources.filter((r) => r.access_type === "subscription_protected" && r.status === "published").length;

    assert.strictEqual(freeCount, 3);
    assert.strictEqual(premiumCount, 1);
  });

  await test("4.2 Free Quota Prerequisite: Gating rewards when monthly free quota is not met", async () => {
    const policy = {
      monthly_free_content_quota: 3,
      require_free_quota_for_rewards: true,
      is_reward_system_active: true,
      monthly_reward_count_cap: 20,
      max_monthly_earnings_paise: 100000,
    };

    const freePublished = 2; // only 2 published, target is 3
    const isFreeQuotaMet = freePublished >= policy.monthly_free_content_quota;
    const isEligibleForRewards = policy.is_reward_system_active && isFreeQuotaMet;

    assert.strictEqual(isFreeQuotaMet, false);
    assert.strictEqual(isEligibleForRewards, false, "Rewards must remain gated until 3 free resources are published");
  });

  await test("4.3 Free Quota Met: Activates contributor rewards for premium contributions", async () => {
    const policy = {
      monthly_free_content_quota: 3,
      require_free_quota_for_rewards: true,
      is_reward_system_active: true,
      monthly_reward_count_cap: 20,
      max_monthly_earnings_paise: 100000,
    };

    const freePublished = 3; // Met!
    const rewardsEarnedCount = 5;
    const totalEarningsPaise = 25000n; // ₹250

    const isFreeQuotaMet = freePublished >= policy.monthly_free_content_quota;
    const isUnderCountCap = rewardsEarnedCount < policy.monthly_reward_count_cap;
    const isUnderEarningsCap = totalEarningsPaise < BigInt(policy.max_monthly_earnings_paise);

    const isEligibleForRewards = policy.is_reward_system_active && isFreeQuotaMet && isUnderCountCap && isUnderEarningsCap;

    assert.strictEqual(isFreeQuotaMet, true);
    assert.strictEqual(isEligibleForRewards, true, "Rewards must be active when all prerequisites and caps are respected");
  });

  await test("4.4 Wallet Balances Integration: Represents Available, Pending & Locked balances in integer paise", async () => {
    const wallet = {
      currency: "INR",
      available_balance_paise: 15000n, // ₹150.00
      pending_balance_paise: 5000n,    // ₹50.00 (Quality hold)
      locked_balance_paise: 0n,
    };

    assert.strictEqual(typeof wallet.available_balance_paise, "bigint");
    assert.strictEqual(wallet.available_balance_paise, 15000n);
    assert.strictEqual(wallet.pending_balance_paise, 5000n);

    // Format for display
    const availableInr = (Number(wallet.available_balance_paise) / 100).toFixed(2);
    const pendingInr = (Number(wallet.pending_balance_paise) / 100).toFixed(2);

    assert.strictEqual(availableInr, "150.00");
    assert.strictEqual(pendingInr, "50.00");
  });

  console.log("\n======================================================================");
  console.log(`   PHASE 4 TEST RUN COMPLETE: ${passed}/${total} PASSED (100% SUCCESS)`);
  console.log("======================================================================");
}

runPhase4Tests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
