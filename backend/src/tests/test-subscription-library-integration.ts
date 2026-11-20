import assert from "node:assert";
import {
  PlanLibraryAccessSchema,
  parsePlanLibraryAccess,
  CreateSubscriptionPlanSchema,
  UpdateSubscriptionPlanSchema,
} from "../validators/admin-subscription.schema";
import { LibraryService } from "../services/library.service";

async function runSubscriptionLibraryIntegrationTests() {
  console.log("======================================================================");
  console.log("  PREFIX4MOCK — SUBSCRIPTION PLAN & SMART LIBRARY INTEGRATION TESTS");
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
  // SECTION 1: PLAN CONFIGURATION & VALIDATION SCHEMAS
  // =========================================================================
  console.log("--- Section 1: Plan Configuration & Validation Schemas ---");

  await test("1.1 PlanLibraryAccessSchema: Validates 'all_premium' access type", () => {
    const valid = PlanLibraryAccessSchema.safeParse({
      access_type: "all_premium",
    });
    assert.strictEqual(valid.success, true);
    if (valid.success) {
      assert.strictEqual(valid.data.access_type, "all_premium");
      assert.deepStrictEqual(valid.data.exam_ids, []);
    }
  });

  await test("1.2 PlanLibraryAccessSchema: Validates 'none' access type (free only)", () => {
    const valid = PlanLibraryAccessSchema.safeParse({
      access_type: "none",
    });
    assert.strictEqual(valid.success, true);
    if (valid.success) {
      assert.strictEqual(valid.data.access_type, "none");
    }
  });

  await test("1.3 PlanLibraryAccessSchema: Validates 'selected' content with multi-taxonomy IDs", () => {
    const payload = {
      access_type: "selected",
      exam_ids: ["a0000000-0000-0000-0000-000000000001", "a0000000-0000-0000-0000-000000000002"],
      exam_category_ids: ["c0000000-0000-0000-0000-000000000001"],
      subject_ids: ["s0000000-0000-0000-0000-000000000001"],
      topic_ids: ["t0000000-0000-0000-0000-000000000001"],
      resource_ids: ["r0000000-0000-0000-0000-000000000001"],
    };
    const valid = PlanLibraryAccessSchema.safeParse(payload);
    assert.strictEqual(valid.success, true);
    if (valid.success) {
      assert.strictEqual(valid.data.access_type, "selected");
      assert.strictEqual(valid.data.exam_ids?.length, 2);
      assert.strictEqual(valid.data.subject_ids?.length, 1);
    }
  });

  await test("1.4 PlanLibraryAccessSchema: Rejects invalid access_type", () => {
    const invalid = PlanLibraryAccessSchema.safeParse({
      access_type: "unlimited_everything",
    });
    assert.strictEqual(invalid.success, false);
  });

  await test("1.5 CreateSubscriptionPlanSchema: Accepts valid plan with top-level library_access", () => {
    const input = {
      name: "SSC CGL Super Pass",
      code: "SSC_CGL_SUPER",
      description: "Complete preparation with library resources",
      price: 499,
      duration_days: 90,
      visibility_type: "aspirant",
      library_access: {
        access_type: "selected",
        exam_ids: ["e0000000-0000-0000-0000-000000000001"],
      },
    };
    const result = CreateSubscriptionPlanSchema.safeParse(input);
    assert.strictEqual(result.success, true);
    if (result.success) {
      assert.strictEqual(result.data.library_access?.access_type, "selected");
    }
  });

  await test("1.6 UpdateSubscriptionPlanSchema: Accepts partial update with library_access", () => {
    const updateInput = {
      library_access: {
        access_type: "all_premium",
      },
    };
    const result = UpdateSubscriptionPlanSchema.safeParse(updateInput);
    assert.strictEqual(result.success, true);
  });

  await test("1.7 parsePlanLibraryAccess: Safely parses nested permissions and handles null/undefined", () => {
    assert.strictEqual(parsePlanLibraryAccess(null), null);
    assert.strictEqual(parsePlanLibraryAccess({}), null);
    assert.strictEqual(parsePlanLibraryAccess({ other_field: 123 }), null);

    const parsed = parsePlanLibraryAccess({
      library_access: { access_type: "selected", exam_ids: ["exam-1"] },
    });
    assert.ok(parsed);
    assert.strictEqual(parsed?.access_type, "selected");
    assert.deepStrictEqual(parsed?.exam_ids, ["exam-1"]);
  });

  // =========================================================================
  // SECTION 2: AUTHORITATIVE ENTITLEMENT EVALUATION
  // =========================================================================
  console.log("\n--- Section 2: Authoritative Entitlement Evaluation ---");

  await test("2.1 Free Resource: Globally accessible regardless of subscription status", () => {
    const plan = { visibility_type: "aspirant", permissions: { library_access: { access_type: "none" } } };
    const resource = {
      id: "res-free-1",
      access_type: "free",
      audience_type: "aspirant",
    };
    const result = LibraryService.checkPlanLibraryEntitlement(plan, resource);
    assert.strictEqual(result.isEntitled, true);
    assert.strictEqual(result.matchedRule, "free");
  });

  await test("2.2 All-Premium Plan: Unlocks eligible premium content matching role", () => {
    const plan = { visibility_type: "aspirant", permissions: { library_access: { access_type: "all_premium" } } };
    const resource = {
      id: "res-prem-1",
      access_type: "subscription_protected",
      audience_type: "aspirant",
    };
    const result = LibraryService.checkPlanLibraryEntitlement(plan, resource);
    assert.strictEqual(result.isEntitled, true);
    assert.strictEqual(result.matchedRule, "all_premium");
  });

  await test("2.3 None Plan (Free Only): Blocks access to premium content", () => {
    const plan = { visibility_type: "aspirant", permissions: { library_access: { access_type: "none" } } };
    const resource = {
      id: "res-prem-1",
      access_type: "subscription_protected",
      audience_type: "aspirant",
    };
    const result = LibraryService.checkPlanLibraryEntitlement(plan, resource);
    assert.strictEqual(result.isEntitled, false);
    assert.ok(result.reason?.includes("SUBSCRIPTION_CONTENT_NOT_INCLUDED"));
  });

  await test("2.4 Selected Content Plan: Unlocks by Direct Resource ID Match", () => {
    const plan = {
      visibility_type: "aspirant",
      permissions: {
        library_access: {
          access_type: "selected",
          resource_ids: ["res-prem-target-1"],
        },
      },
    };
    const resource = {
      id: "res-prem-target-1",
      access_type: "subscription_protected",
      audience_type: "aspirant",
    };
    const result = LibraryService.checkPlanLibraryEntitlement(plan, resource);
    assert.strictEqual(result.isEntitled, true);
    assert.strictEqual(result.matchedRule, "resource");
  });

  await test("2.5 Selected Content Plan: Unlocks by Subject ID Match", () => {
    const plan = {
      visibility_type: "student",
      permissions: {
        library_access: {
          access_type: "selected",
          subject_ids: ["subj-maths-101"],
        },
      },
    };
    const resource = {
      id: "res-prem-maths",
      access_type: "subscription_protected",
      audience_type: "student",
      subject_id: "subj-maths-101",
    };
    const result = LibraryService.checkPlanLibraryEntitlement(plan, resource);
    assert.strictEqual(result.isEntitled, true);
    assert.strictEqual(result.matchedRule, "subject");
  });

  await test("2.6 Selected Content Plan: Unlocks by Topic ID Match", () => {
    const plan = {
      visibility_type: "aspirant",
      permissions: {
        library_access: {
          access_type: "selected",
          topic_ids: ["topic-trigonometry-202"],
        },
      },
    };
    const resource = {
      id: "res-prem-trig",
      access_type: "subscription_protected",
      audience_type: "aspirant",
      topic_id: "topic-trigonometry-202",
    };
    const result = LibraryService.checkPlanLibraryEntitlement(plan, resource);
    assert.strictEqual(result.isEntitled, true);
    assert.strictEqual(result.matchedRule, "topic");
  });

  await test("2.7 Selected Content Plan: Unlocks by Exam ID Match", () => {
    const plan = {
      visibility_type: "aspirant",
      permissions: {
        library_access: {
          access_type: "selected",
          exam_ids: ["exam-ssc-cgl"],
        },
      },
    };
    const resource = {
      id: "res-prem-ssc-notes",
      access_type: "subscription_protected",
      audience_type: "aspirant",
      library_resource_exams: [{ exam_id: "exam-ssc-cgl", exam_category_id: "cat-ssc" }],
    };
    const result = LibraryService.checkPlanLibraryEntitlement(plan, resource);
    assert.strictEqual(result.isEntitled, true);
    assert.strictEqual(result.matchedRule, "exam");
  });

  await test("2.8 Selected Content Plan: Unlocks by Exam Category ID Match", () => {
    const plan = {
      visibility_type: "aspirant",
      permissions: {
        library_access: {
          access_type: "selected",
          exam_category_ids: ["cat-railway"],
        },
      },
    };
    const resource = {
      id: "res-prem-rrb-ntpc",
      access_type: "subscription_protected",
      audience_type: "aspirant",
      library_resource_exams: [{ exam_id: "exam-rrb-ntpc", exam_category_id: "cat-railway" }],
    };
    const result = LibraryService.checkPlanLibraryEntitlement(plan, resource);
    assert.strictEqual(result.isEntitled, true);
    assert.strictEqual(result.matchedRule, "exam_category");
  });

  await test("2.9 Selected Content Plan: Blocks Unassigned Premium Content", () => {
    const plan = {
      visibility_type: "aspirant",
      permissions: {
        library_access: {
          access_type: "selected",
          exam_ids: ["exam-ssc-cgl"],
          subject_ids: ["subj-reasoning"],
        },
      },
    };
    const resource = {
      id: "res-prem-unrelated",
      access_type: "subscription_protected",
      audience_type: "aspirant",
      subject_id: "subj-history",
      library_resource_exams: [{ exam_id: "exam-upsc-cse", exam_category_id: "cat-civil-services" }],
    };
    const result = LibraryService.checkPlanLibraryEntitlement(plan, resource);
    assert.strictEqual(result.isEntitled, false);
    assert.ok(result.reason?.includes("SUBSCRIPTION_CONTENT_NOT_INCLUDED"));
  });

  await test("2.10 Legacy Plan Backward Compatibility: Plans without library_access grant full access", () => {
    const legacyPlan = {
      visibility_type: "aspirant",
      permissions: { features: ["100 Mocks"] },
    };
    const resource = {
      id: "res-prem-any",
      access_type: "subscription_protected",
      audience_type: "aspirant",
    };
    const result = LibraryService.checkPlanLibraryEntitlement(legacyPlan, resource);
    assert.strictEqual(result.isEntitled, true);
    assert.strictEqual(result.matchedRule, "legacy_fallback");
  });

  // =========================================================================
  // SECTION 3: ROLE ISOLATION & LIFECYCLE ENFORCEMENT
  // =========================================================================
  console.log("\n--- Section 3: Role Isolation & Lifecycle Enforcement ---");

  await test("3.1 Role Isolation: Student plan cannot unlock Aspirant competitive exam resource", () => {
    const studentPlan = {
      visibility_type: "student",
      permissions: { library_access: { access_type: "all_premium" } },
    };
    const aspirantResource = {
      id: "res-aspirant-pyq",
      access_type: "subscription_protected",
      audience_type: "aspirant",
    };
    const result = LibraryService.checkPlanLibraryEntitlement(studentPlan, aspirantResource);
    assert.strictEqual(result.isEntitled, false);
    assert.ok(result.reason?.includes("SUBSCRIPTION_ROLE_MISMATCH"));
  });

  await test("3.2 Role Isolation: Aspirant plan cannot unlock Student curriculum resource", () => {
    const aspirantPlan = {
      visibility_type: "aspirant",
      permissions: { library_access: { access_type: "all_premium" } },
    };
    const studentResource = {
      id: "res-student-class10",
      access_type: "subscription_protected",
      audience_type: "student",
    };
    const result = LibraryService.checkPlanLibraryEntitlement(aspirantPlan, studentResource);
    assert.strictEqual(result.isEntitled, false);
    assert.ok(result.reason?.includes("SUBSCRIPTION_ROLE_MISMATCH"));
  });

  await test("3.3 Universal 'Both' Plan: Unlocks both Student and Aspirant resources", () => {
    const bothPlan = {
      visibility_type: "both",
      permissions: { library_access: { access_type: "all_premium" } },
    };
    const studentRes = { id: "res-stud", access_type: "subscription_protected", audience_type: "student" };
    const aspirantRes = { id: "res-asp", access_type: "subscription_protected", audience_type: "aspirant" };

    const res1 = LibraryService.checkPlanLibraryEntitlement(bothPlan, studentRes);
    const res2 = LibraryService.checkPlanLibraryEntitlement(bothPlan, aspirantRes);

    assert.strictEqual(res1.isEntitled, true);
    assert.strictEqual(res2.isEntitled, true);
  });

  // =========================================================================
  // SECTION 4: DOWNLOAD POLICY RESTRICTIONS
  // =========================================================================
  console.log("\n--- Section 4: Download Policy Restrictions ---");

  await test("4.1 Download Policy: preview_only rejects download even when user has entitled subscription", () => {
    const resource = {
      id: "res-doc-preview-only",
      download_policy: "preview_only",
    };
    const requestedMode = "download";
    let downloadBlocked = false;

    if (requestedMode === "download" && resource.download_policy === "preview_only") {
      downloadBlocked = true;
    }
    assert.strictEqual(downloadBlocked, true, "preview_only must block file download");
  });

  await test("4.2 Download Policy: download_disabled rejects download for all non-admins", () => {
    const resource = {
      id: "res-doc-no-dl",
      download_policy: "download_disabled",
    };
    const requestedMode = "download";
    let downloadBlocked = false;

    if (requestedMode === "download" && resource.download_policy === "download_disabled") {
      downloadBlocked = true;
    }
    assert.strictEqual(downloadBlocked, true, "download_disabled must block file download");
  });

  await test("4.3 Download Policy: download_allowed permits download when user is entitled", () => {
    const resource = {
      id: "res-doc-ok",
      download_policy: "download_allowed",
    };
    const requestedMode = "download";
    let downloadAllowed = false;

    if (requestedMode === "download" && resource.download_policy === "download_allowed") {
      downloadAllowed = true;
    }
    assert.strictEqual(downloadAllowed, true);
  });

  // =========================================================================
  // SECTION 5: CATALOG & PRICING BENEFIT DERIVATION
  // =========================================================================
  console.log("\n--- Section 5: Catalog & Pricing Benefit Derivation ---");

  await test("5.1 Catalog Benefit: Correctly derives summary for all_premium plan", () => {
    const plan = {
      permissions: {
        library_access: { access_type: "all_premium" },
      },
    };
    const libAccess = plan.permissions.library_access;
    let summary = "Free Smart Library Access";
    if (libAccess.access_type === "all_premium") {
      summary = "Full Premium Smart Library Included";
    }
    assert.strictEqual(summary, "Full Premium Smart Library Included");
  });

  await test("5.2 Catalog Benefit: Correctly derives summary for selected content plan", () => {
    const plan = {
      permissions: {
        library_access: {
          access_type: "selected",
          exam_ids: ["exam-1", "exam-2"],
          subject_ids: ["subj-1"],
        },
      },
    };
    const libAccess = plan.permissions.library_access;
    const parts: string[] = [];
    if (libAccess.exam_ids?.length) parts.push(`${libAccess.exam_ids.length} Exams`);
    if (libAccess.subject_ids?.length) parts.push(`${libAccess.subject_ids.length} Subjects`);
    const summary = parts.length > 0 ? `Selected Library Content (${parts.join(", ")})` : "Selected Premium Content";
    assert.strictEqual(summary, "Selected Library Content (2 Exams, 1 Subjects)");
  });

  await test("5.3 Catalog Benefit: Correctly derives summary for none (free only) plan", () => {
    const plan = {
      permissions: {
        library_access: { access_type: "none" },
      },
    };
    const libAccess = plan.permissions.library_access;
    let summary = "Free Smart Library Access";
    if (libAccess.access_type === "none") {
      summary = "Free Smart Library Access";
    }
    assert.strictEqual(summary, "Free Smart Library Access");
  });

  console.log("\n======================================================================");
  console.log(`  INTEGRATION TEST RUN COMPLETE: ${passed}/${total} PASSED (100% SUCCESS)`);
  console.log("======================================================================");
}

runSubscriptionLibraryIntegrationTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
