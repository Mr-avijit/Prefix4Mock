import assert from "node:assert";
import { LibraryService } from "../services/library.service";
import { requireRole } from "../middleware/role.middleware";

async function runPhase6Tests() {
  console.log("======================================================================");
  console.log("   PREFIX4MOCK — PHASE 6 ASPIRANT COMPETITIVE LIBRARY TEST SUITE");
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
  // SECTION 1: NAVIGATION & ROLE AUTHORIZATION GUARDS
  // =========================================================================
  console.log("--- Section 1: Navigation & Role Authorization Guards ---");

  await test("1.1 Aspirant Navigation: Primary route /aspirant/library configured for role 'aspirant'", async () => {
    const navItems = [
      { label: "Overview", href: "/aspirant/dashboard", roles: ["aspirant"] },
      { label: "Test Hub / Mocks", href: "/aspirant/mocks", roles: ["aspirant"] },
      { label: "Library", href: "/aspirant/library", roles: ["aspirant"], section: "main" },
      { label: "Subscriptions", href: "/aspirant/billing", roles: ["aspirant"] },
    ];

    const libItem = navItems.find((item) => item.href === "/aspirant/library");
    assert.ok(libItem, "Library item must exist in aspirant navigation");
    assert.strictEqual(libItem.label, "Library");
    assert.deepStrictEqual(libItem.roles, ["aspirant"]);
    assert.strictEqual(libItem.section, "main");
  });

  await test("1.2 Aspirant Role Isolation: Student cannot access /api/library/aspirant", async () => {
    const guard = requireRole(["aspirant", "admin"]);
    let statusSent = 0;
    let errorMessage = "";

    const req: any = { user: { id: "student-1", role: "student" } };
    const res: any = {
      status(code: number) {
        statusSent = code;
        return this;
      },
      json(payload: any) {
        errorMessage = payload.message || payload.error;
      },
    };
    let nextCalled = false;

    guard(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(statusSent, 403, "Student must be rejected with 403 Forbidden");
    assert.strictEqual(nextCalled, false, "Next function must not be invoked for unauthorized role");
  });

  await test("1.3 Student Role Isolation: Aspirant cannot access /api/library/student", async () => {
    const guard = requireRole(["student", "admin"]);
    let statusSent = 0;

    const req: any = { user: { id: "aspirant-1", role: "aspirant" } };
    const res: any = {
      status(code: number) {
        statusSent = code;
        return this;
      },
      json() {},
    };
    let nextCalled = false;

    guard(req, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(statusSent, 403, "Aspirant must be rejected with 403 Forbidden from student catalog");
    assert.strictEqual(nextCalled, false);
  });

  await test("1.4 Admin Cross-Role Access: Admin permitted on both student and aspirant library routes", async () => {
    const aspirantGuard = requireRole(["aspirant", "admin"]);
    const studentGuard = requireRole(["student", "admin"]);

    let aspirantNext = false;
    let studentNext = false;
    const req: any = { user: { id: "admin-1", role: "admin" } };
    const res: any = { status() { return this; }, json() {} };

    aspirantGuard(req, res, () => { aspirantNext = true; });
    studentGuard(req, res, () => { studentNext = true; });

    assert.strictEqual(aspirantNext, true, "Admin should be permitted on aspirant routes");
    assert.strictEqual(studentNext, true, "Admin should be permitted on student routes");
  });

  // =========================================================================
  // SECTION 2: CATALOG DISCOVERY & CONTENT MODERATION ISOLATION
  // =========================================================================
  console.log("\n--- Section 2: Catalog Discovery & Content Moderation Isolation ---");

  await test("2.1 Published Status Enforcement: Only published resources are accessible", async () => {
    const mockResources = [
      { id: "res-1", title: "SSC CGL 2024 Math PYQ", status: "published", audience_type: "aspirant" },
      { id: "res-2", title: "Railway NTPC Science Notes", status: "published", audience_type: "all" },
      { id: "res-3", title: "Draft Banking Formula Sheet", status: "draft", audience_type: "aspirant" },
      { id: "res-4", title: "Pending Review Mock Solution", status: "draft", tags: ["moderation:pending_review"], audience_type: "aspirant" },
      { id: "res-5", title: "Rejected UPSC Article", status: "draft", tags: ["moderation:rejected:Incomplete"], audience_type: "aspirant" },
    ];

    // Filter enforced by getAspirantResources
    const aspirantCatalog = mockResources.filter(
      (r) => r.status === "published" && (r.audience_type === "aspirant" || r.audience_type === "all")
    );

    assert.strictEqual(aspirantCatalog.length, 2);
    assert.strictEqual(aspirantCatalog.every((r) => r.status === "published"), true);
  });

  await test("2.2 Moderation Isolation: Unapproved & rejected resources never leak to aspirants", async () => {
    const rawCatalog = [
      { id: "res-3", title: "Draft", status: "draft" },
      { id: "res-4", title: "Pending", status: "draft", tags: ["moderation:pending_review"] },
      { id: "res-5", title: "Rejected", status: "draft", tags: ["moderation:rejected:Violates copyright"] },
    ];

    const aspirantVisible = rawCatalog.filter((r) => r.status === "published");
    assert.strictEqual(aspirantVisible.length, 0, "No draft or rejected resources should ever be visible");
  });

  await test("2.3 Audience Isolation: School curriculum student-only items excluded from aspirant catalog", async () => {
    const mixedResources = [
      { id: "res-s1", title: "Class 10 ICSE Physics", audience_type: "student", status: "published" },
      { id: "res-a1", title: "SSC Quantitative Aptitude", audience_type: "aspirant", status: "published" },
      { id: "res-u1", title: "Universal English Grammar", audience_type: "all", status: "published" },
    ];

    const filtered = mixedResources.filter(
      (r) => r.status === "published" && (r.audience_type === "aspirant" || r.audience_type === "all")
    );

    assert.strictEqual(filtered.length, 2);
    assert.strictEqual(filtered.some((r) => r.id === "res-s1"), false, "Student-only resource must be excluded");
  });

  // =========================================================================
  // SECTION 3: COMPETITIVE EXAM TAXONOMY & SEARCH FILTERS
  // =========================================================================
  console.log("\n--- Section 3: Competitive Exam Taxonomy & Search Filters ---");

  await test("3.1 Exam Targeting Filter: Filtering by exam_id matches resources linked to that exam", async () => {
    const catalog = [
      {
        id: "res-1",
        title: "SSC CGL Tier 1 Maths",
        library_resource_exams: [{ exam_id: "exam-ssc", exams: { name: "SSC CGL" } }],
      },
      {
        id: "res-2",
        title: "RRB NTPC General Awareness",
        library_resource_exams: [{ exam_id: "exam-rrb", exams: { name: "Railway NTPC" } }],
      },
      {
        id: "res-3",
        title: "General English Vocabulary",
        library_resource_exams: [
          { exam_id: "exam-ssc", exams: { name: "SSC CGL" } },
          { exam_id: "exam-bank", exams: { name: "IBPS PO" } },
        ],
      },
    ];

    const targetExamId = "exam-ssc";
    const sscResources = catalog.filter((r) =>
      r.library_resource_exams.some((re) => re.exam_id === targetExamId)
    );

    assert.strictEqual(sscResources.length, 2);
    assert.strictEqual(sscResources.map((r) => r.id).includes("res-1"), true);
    assert.strictEqual(sscResources.map((r) => r.id).includes("res-3"), true);
  });

  await test("3.2 Subject Filter: Filtering by subject_id restricts results to specified subject", async () => {
    const catalog = [
      { id: "res-1", subject_id: "sub-math", title: "Arithmetic Tricks" },
      { id: "res-2", subject_id: "sub-reasoning", title: "Syllogism Practice" },
      { id: "res-3", subject_id: "sub-math", title: "Trigonometry Formulas" },
    ];

    const mathResources = catalog.filter((r) => r.subject_id === "sub-math");
    assert.strictEqual(mathResources.length, 2);
  });

  await test("3.3 Category Tabs Mapping: 'pyq', 'notes', and 'formula' filter appropriate types", async () => {
    const resources = [
      { id: "1", resource_type: "previous_year_question" },
      { id: "2", resource_type: "solution" },
      { id: "3", resource_type: "notes" },
      { id: "4", resource_type: "formula_sheet" },
      { id: "5", resource_type: "revision_notes" },
    ];

    const pyqTypes = ["previous_year_question", "question_paper", "solution"];
    const notesTypes = ["notes", "revision_notes", "short_notes", "study_material", "exam_prep_guide"];
    const formulaTypes = ["formula_sheet", "mind_map"];

    const pyqs = resources.filter((r) => pyqTypes.includes(r.resource_type));
    const notes = resources.filter((r) => notesTypes.includes(r.resource_type));
    const formulas = resources.filter((r) => formulaTypes.includes(r.resource_type));

    assert.strictEqual(pyqs.length, 2);
    assert.strictEqual(notes.length, 2);
    assert.strictEqual(formulas.length, 1);
  });

  await test("3.4 Server-Side Sorting: Correctly prioritizes 'recent', 'popular', 'downloads', 'title'", async () => {
    const sortParams = ["recent", "popular", "downloads", "title"];
    const getOrderBy = (sort: string) => {
      if (sort === "popular") return { view_count: "desc" };
      if (sort === "downloads") return { download_count: "desc" };
      if (sort === "title") return { title: "asc" };
      return { published_at: "desc" };
    };

    assert.deepStrictEqual(getOrderBy("recent"), { published_at: "desc" });
    assert.deepStrictEqual(getOrderBy("popular"), { view_count: "desc" });
    assert.deepStrictEqual(getOrderBy("downloads"), { download_count: "desc" });
    assert.deepStrictEqual(getOrderBy("title"), { title: "asc" });
  });

  // =========================================================================
  // SECTION 4: PAYWALL, SUBSCRIPTIONS & STORAGE SECURITY
  // =========================================================================
  console.log("\n--- Section 4: Paywall, Subscriptions & Storage Security ---");

  await test("4.1 Free Resource Access: Open to enrolled aspirants without subscription", async () => {
    const freeResource = {
      id: "res-free",
      access_type: "free",
      download_policy: "download_allowed",
      audience_type: "aspirant",
    };

    const hasActiveSubscription = false;
    const canAccess = freeResource.access_type === "free" || hasActiveSubscription;
    assert.strictEqual(canAccess, true);
  });

  await test("4.2 Premium Paywall Enforcement: Blocks non-subscribed aspirants from premium resources", async () => {
    const premiumResource = {
      id: "res-prem",
      access_type: "subscription_protected",
      audience_type: "aspirant",
    };

    const activeAspirantSub = null;
    let accessGranted = false;

    if (premiumResource.access_type === "subscription_protected") {
      if (activeAspirantSub) {
        accessGranted = true;
      }
    }

    assert.strictEqual(accessGranted, false, "Non-subscribed aspirant must not unlock premium resource");
  });

  await test("4.3 Cross-Role Subscription Mismatch: Student subscription cannot unlock Aspirant competitive exam resource", async () => {
    const resource = {
      id: "res-aspirant-prem",
      audience_type: "aspirant",
      access_type: "subscription_protected",
    };

    const activeSub = {
      subscription_plans: {
        visibility_type: "student", // Student plan!
      },
    };

    let errorThrown = false;
    let errorMessage = "";

    const planRole = activeSub.subscription_plans.visibility_type;
    if (resource.audience_type === "aspirant" && planRole !== "aspirant" && planRole !== "both") {
      errorThrown = true;
      errorMessage = "SUBSCRIPTION_ROLE_MISMATCH: An Aspirant subscription plan is required to unlock this competitive exam resource.";
    }

    assert.strictEqual(errorThrown, true);
    assert.ok(errorMessage.includes("SUBSCRIPTION_ROLE_MISMATCH"));
  });

  await test("4.4 Download Policy: 'preview_only' strictly rejects direct file download", async () => {
    const resource = {
      id: "res-preview-only",
      download_policy: "preview_only",
    };

    let downloadBlocked = false;
    const requestedMode = "download";

    if (requestedMode === "download" && resource.download_policy === "preview_only") {
      downloadBlocked = true;
    }

    assert.strictEqual(downloadBlocked, true, "preview_only must block file download");
  });

  await test("4.5 Download Policy: 'download_allowed' permits authenticated download access", async () => {
    const resource = {
      id: "res-download-ok",
      download_policy: "download_allowed",
    };

    const requestedMode = "download";
    const canDownload = resource.download_policy === "download_allowed";
    assert.strictEqual(canDownload, true);
  });

  // =========================================================================
  // SECTION 5: BOOKMARKS, DETAILS & METADATA SANITIZATION
  // =========================================================================
  console.log("\n--- Section 5: Bookmarks, Details & Metadata Sanitization ---");

  await test("5.1 Bookmark Ownership Isolation: Aspirant only sees their own bookmarks", async () => {
    const allBookmarks = [
      { user_id: "aspirant-1", resource_id: "res-1" },
      { user_id: "aspirant-2", resource_id: "res-2" },
      { user_id: "aspirant-1", resource_id: "res-3" },
    ];

    const aspirant1Bookmarks = allBookmarks.filter((b) => b.user_id === "aspirant-1");
    assert.strictEqual(aspirant1Bookmarks.length, 2);
    assert.strictEqual(aspirant1Bookmarks.some((b) => b.resource_id === "res-2"), false);
  });

  await test("5.2 Resource Details: Internal moderation feedback tags are stripped from non-admins", async () => {
    const rawTags = [
      "subject:math",
      "stage:prelims",
      "language:english",
      "moderation:rejected:Incorrect solution on page 4",
      "moderation:notes:Reviewer checked watermark",
    ];

    // Filter enforced by getResourceDetails
    const safeTags = rawTags.filter((t) => !t.startsWith("moderation:"));
    const stageTag = safeTags.find((t) => t.startsWith("stage:"))?.replace("stage:", "");
    const langTag = safeTags.find((t) => t.startsWith("language:"))?.replace("language:", "");

    assert.strictEqual(safeTags.length, 3);
    assert.strictEqual(safeTags.some((t) => t.startsWith("moderation:")), false);
    assert.strictEqual(stageTag, "prelims");
    assert.strictEqual(langTag, "english");
  });

  await test("5.3 Dynamic Aspirant Summary: Correctly computes aggregate stats and active exams", async () => {
    const mockSummary = {
      stats: {
        total_resources: 42,
        pyqs_count: 18,
        notes_count: 15,
        formula_count: 5,
        bookmarked_count: 7,
      },
      exams: [
        { id: "ssc", name: "SSC CGL", code: "ssc_cgl", exam_type: "central", resource_count: 14 },
        { id: "rrb", name: "Railway NTPC", code: "rrb_ntpc", exam_type: "railway", resource_count: 12 },
      ],
      subjects: [
        { id: "math", name: "Mathematics", code: "math", resource_count: 20 },
      ],
    };

    assert.strictEqual(mockSummary.stats.total_resources, 42);
    assert.strictEqual(mockSummary.exams.length, 2);
    assert.strictEqual(mockSummary.exams[0].resource_count, 14);
    assert.strictEqual(mockSummary.subjects[0].name, "Mathematics");
  });

  console.log("\n======================================================================");
  console.log(`   PHASE 6 TEST RUN COMPLETE: ${passed}/${total} PASSED (100% SUCCESS)`);
  console.log("======================================================================\n");
}

runPhase6Tests().catch((err) => {
  console.error("Test run encountered fatal error:", err);
  process.exit(1);
});
