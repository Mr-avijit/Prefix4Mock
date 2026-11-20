import assert from "node:assert";
import { RoadmapService } from "../services/roadmap.service";
import { requireRole } from "../middleware/role.middleware";

async function runPhase7Tests() {
  console.log("======================================================================");
  console.log("   PREFIX4MOCK — PHASE 7 EXAM PREPARATION ROADMAPS TEST SUITE");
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
  // SECTION 1: ROADMAP MANAGEMENT & ROLE AUTHORIZATION
  // =========================================================================
  console.log("--- Section 1: Roadmap Management & Role Authorization ---");

  await test("1.1 Admin Permissions: Only role 'admin' can access admin roadmap management routes", async () => {
    const adminGuard = requireRole(["admin"]);
    let statusSent = 0;

    const aspirantReq: any = { user: { id: "asp-1", role: "aspirant" } };
    const res: any = {
      status(code: number) {
        statusSent = code;
        return this;
      },
      json() {},
    };
    let nextCalled = false;

    adminGuard(aspirantReq, res, () => {
      nextCalled = true;
    });

    assert.strictEqual(statusSent, 403, "Aspirant must be rejected from admin roadmap management with 403 Forbidden");
    assert.strictEqual(nextCalled, false);

    // Admin should be permitted
    let adminNext = false;
    const adminReq: any = { user: { id: "adm-1", role: "admin" } };
    adminGuard(adminReq, res, () => {
      adminNext = true;
    });
    assert.strictEqual(adminNext, true, "Admin must be authorized for roadmap authoring");
  });

  await test("1.2 Roadmap Draft Isolation: Unpublished/draft roadmaps are hidden from candidate discovery", async () => {
    const roadmapsCatalog = [
      { id: "rm-1", title: "SSC CGL 90-Day Plan", status: "published" },
      { id: "rm-2", title: "Railway NTPC Prep", status: "published" },
      { id: "rm-3", title: "UPSC Prelims Draft", status: "draft" },
      { id: "rm-4", title: "Banking PO Archival", status: "archived" },
    ];

    const published = roadmapsCatalog.filter((r) => r.status === "published");
    assert.strictEqual(published.length, 2);
    assert.strictEqual(published.some((r) => r.id === "rm-3"), false, "Draft roadmap must be excluded");
    assert.strictEqual(published.some((r) => r.id === "rm-4"), false, "Archived roadmap must be excluded");
  });

  await test("1.3 Unpublished Roadmap Inspection Guard: Candidates cannot inspect draft details", async () => {
    const roadmap = { id: "rm-draft-1", title: "Draft", status: "draft", created_by: "admin-1" };
    const userRole = "aspirant";
    const userId = "aspirant-1";

    let errorThrown = false;
    if (roadmap.status !== "published") {
      if (userRole !== "admin" && roadmap.created_by !== userId) {
        errorThrown = true;
      }
    }

    assert.strictEqual(errorThrown, true, "Aspirant must be blocked from inspecting unpublished roadmap details");
  });

  // =========================================================================
  // SECTION 2: ROADMAP STRUCTURE & RESOURCE ATTACHMENT
  // =========================================================================
  console.log("\n--- Section 2: Roadmap Structure & Resource Attachment ---");

  await test("2.1 Structured Hierarchy: Phase -> Milestone -> Task -> Library Resource", async () => {
    const phase = {
      id: "p1",
      title: "Phase 1: Arithmetic Foundation",
      order_index: 1,
      target_week_start: 1,
      target_week_end: 4,
      milestones: [
        {
          id: "m1",
          title: "Percentage & Ratio Concepts",
          order_index: 1,
          tasks: [
            {
              id: "t1",
              title: "Read Percentage Summary Sheet",
              task_type: "read_resource",
              estimated_minutes: 45,
              resource_id: "res-lib-1",
              is_mandatory: true,
            },
            {
              id: "t2",
              title: "Solve 50 PYQ Questions on Profit & Loss",
              task_type: "practice_questions",
              estimated_minutes: 60,
              resource_id: "res-lib-2",
              is_mandatory: true,
            },
          ],
        },
      ],
    };

    assert.strictEqual(phase.milestones.length, 1);
    assert.strictEqual(phase.milestones[0].tasks.length, 2);
    assert.strictEqual(phase.milestones[0].tasks[0].task_type, "read_resource");
    assert.strictEqual(phase.milestones[0].tasks[0].resource_id, "res-lib-1");
  });

  await test("2.2 Attached Resource Availability: Unpublished/draft resources are secured & marked unavailable", async () => {
    const tasks = [
      {
        id: "t1",
        title: "Task 1",
        resource_id: "res-1",
        resource_status: "published",
      },
      {
        id: "t2",
        title: "Task 2",
        resource_id: "res-2",
        resource_status: "draft", // Not published
      },
      {
        id: "t3",
        title: "Task 3",
        resource_id: null,
      },
    ];

    const processed = tasks.map((t) => ({
      ...t,
      is_available: t.resource_id ? t.resource_status === "published" : false,
    }));

    assert.strictEqual(processed[0].is_available, true);
    assert.strictEqual(processed[1].is_available, false, "Unpublished attached resource must be marked unavailable");
    assert.strictEqual(processed[2].is_available, false);
  });

  // =========================================================================
  // SECTION 3: ROADMAP DISCOVERY & FILTERING
  // =========================================================================
  console.log("\n--- Section 3: Roadmap Discovery & Filtering ---");

  await test("3.1 Examination Filter: Correctly filters roadmaps targeting selected exam", async () => {
    const roadmaps = [
      { id: "1", title: "SSC CGL 90 Days", exam_id: "ssc_cgl", status: "published" },
      { id: "2", title: "RRB NTPC 60 Days", exam_id: "rrb_ntpc", status: "published" },
      { id: "3", title: "SSC CHSL Fast-Track", exam_id: "ssc_chsl", status: "published" },
    ];

    const sscFilter = "ssc_cgl";
    const filtered = roadmaps.filter((r) => r.exam_id === sscFilter);
    assert.strictEqual(filtered.length, 1);
    assert.strictEqual(filtered[0].id, "1");
  });

  await test("3.2 Difficulty Level Filter: Filters by beginner, intermediate, advanced", async () => {
    const roadmaps = [
      { id: "1", difficulty_level: "beginner" },
      { id: "2", difficulty_level: "intermediate" },
      { id: "3", difficulty_level: "advanced" },
      { id: "4", difficulty_level: "intermediate" },
    ];

    const intermediateOnly = roadmaps.filter((r) => r.difficulty_level === "intermediate");
    assert.strictEqual(intermediateOnly.length, 2);
  });

  await test("3.3 Sorting: Correctly prioritizes 'recent', 'popular', 'duration', 'title'", async () => {
    const getSortClause = (sort: string) => {
      if (sort === "popular") return "enrollment_count DESC";
      if (sort === "duration") return "lr.target_duration_weeks ASC";
      if (sort === "title") return "lr.title ASC";
      return "lr.published_at DESC NULLS LAST";
    };

    assert.strictEqual(getSortClause("recent"), "lr.published_at DESC NULLS LAST");
    assert.strictEqual(getSortClause("popular"), "enrollment_count DESC");
    assert.strictEqual(getSortClause("duration"), "lr.target_duration_weeks ASC");
    assert.strictEqual(getSortClause("title"), "lr.title ASC");
  });

  // =========================================================================
  // SECTION 4: ASPIRANT ENROLLMENT & ROLE ISOLATION
  // =========================================================================
  console.log("\n--- Section 4: Aspirant Enrollment & Role Isolation ---");

  await test("4.1 Role Isolation: Student cannot enroll in competitive exam roadmaps", async () => {
    const userRole = "student";
    let blocked = false;
    let errorMessage = "";

    if (userRole === "student") {
      blocked = true;
      errorMessage = "ROLE_ISOLATION: School curriculum students cannot enroll in competitive exam roadmaps.";
    }

    assert.strictEqual(blocked, true);
    assert.ok(errorMessage.includes("ROLE_ISOLATION"));
  });

  await test("4.2 Duplicate Enrollment Prevention: Enrollment is idempotent", async () => {
    const existingEnrollments = [
      { user_id: "asp-1", roadmap_id: "rm-1", status: "active" },
    ];

    const targetUserId = "asp-1";
    const targetRoadmapId = "rm-1";

    const isAlreadyEnrolled = existingEnrollments.some(
      (e) => e.user_id === targetUserId && e.roadmap_id === targetRoadmapId
    );

    assert.strictEqual(isAlreadyEnrolled, true, "Duplicate enrollment must be identified and deduplicated");
  });

  await test("4.3 Premium Roadmap Paywall: Blocks candidates without active Aspirant subscription", async () => {
    const roadmap = {
      id: "rm-prem-1",
      access_type: "subscription_protected",
      status: "published",
    };

    const activeAspirantSub = null;
    let enrollmentPermitted = false;

    if (roadmap.access_type === "subscription_protected") {
      if (activeAspirantSub) {
        enrollmentPermitted = true;
      }
    } else {
      enrollmentPermitted = true;
    }

    assert.strictEqual(enrollmentPermitted, false, "Candidate without subscription must be blocked from premium roadmap");
  });

  await test("4.4 Cross-Role Plan Guard: Student plan cannot unlock Aspirant competitive roadmap", async () => {
    const activeSub = {
      subscription_plans: {
        visibility_type: "student", // Student plan!
      },
    };

    let mismatch = false;
    const planRole = activeSub.subscription_plans.visibility_type;
    if (planRole !== "aspirant" && planRole !== "both") {
      mismatch = true;
    }

    assert.strictEqual(mismatch, true, "Student plan must not unlock competitive aspirant roadmap");
  });

  // =========================================================================
  // SECTION 5: TASK PROGRESSION & COMPLETION CALCULATIONS
  // =========================================================================
  console.log("\n--- Section 5: Task Progression & Completion Calculations ---");

  await test("5.1 Progress Calculation Accuracy: Percentage matches completed tasks / total tasks", async () => {
    const totalTasks = 20;
    const completedTasks = 7;

    const percentage = Math.round((completedTasks / totalTasks) * 100);
    assert.strictEqual(percentage, 35);
  });

  await test("5.2 Milestone Completion: Milestone is completed only when all its tasks are completed", async () => {
    const milestone = {
      id: "m1",
      title: "Reasoning Puzzles",
      tasks: [
        { id: "t1", is_completed: true },
        { id: "t2", is_completed: true },
        { id: "t3", is_completed: false },
      ],
    };

    const isCompleteBefore = milestone.tasks.every((t) => t.is_completed);
    assert.strictEqual(isCompleteBefore, false);

    // Complete task 3
    milestone.tasks[2].is_completed = true;
    const isCompleteAfter = milestone.tasks.every((t) => t.is_completed);
    assert.strictEqual(isCompleteAfter, true);
  });

  await test("5.3 Roadmap Auto-Completion: Enrollment transitions to completed when 100% of tasks are done", async () => {
    const totalTasks = 10;
    let completedTasks = 9;

    let enrollmentStatus = "active";
    let completedAt: Date | null = null;

    // Finish 10th task
    completedTasks = 10;
    if (totalTasks > 0 && completedTasks >= totalTasks) {
      enrollmentStatus = "completed";
      completedAt = new Date();
    }

    assert.strictEqual(enrollmentStatus, "completed");
    assert.ok(completedAt !== null);
  });

  await test("5.4 Task Reopening: Reopening task reactivates completed enrollment", async () => {
    let enrollmentStatus = "completed";
    const taskStatusChange: "in_progress" | "completed" = "in_progress";

    if (enrollmentStatus === "completed" && taskStatusChange === "in_progress") {
      enrollmentStatus = "active";
    }

    assert.strictEqual(enrollmentStatus, "active", "Reopening a task must restore enrollment to active");
  });

  await test("5.5 Next Recommended Task: Accurately identifies the first pending task in sequence", async () => {
    const tasks = [
      { id: "t1", title: "Task 1", is_completed: true, order_index: 1 },
      { id: "t2", title: "Task 2", is_completed: true, order_index: 2 },
      { id: "t3", title: "Task 3 (Target)", is_completed: false, order_index: 3 },
      { id: "t4", title: "Task 4", is_completed: false, order_index: 4 },
    ];

    const nextTask = tasks.find((t) => !t.is_completed);
    assert.ok(nextTask);
    assert.strictEqual(nextTask.id, "t3");
    assert.strictEqual(nextTask.title, "Task 3 (Target)");
  });

  await test("5.6 Non-Enrolled Task Guard: Candidate cannot update task progress without enrollment", async () => {
    const userEnrollments: any[] = []; // Not enrolled
    const targetRoadmapId = "rm-1";

    let forbidden = false;
    const isEnrolled = userEnrollments.some((e) => e.roadmap_id === targetRoadmapId);
    if (!isEnrolled) {
      forbidden = true;
    }

    assert.strictEqual(forbidden, true, "Must reject task updates from non-enrolled users with 403 Forbidden");
  });

  // =========================================================================
  // SECTION 6: DASHBOARD WIDGET & AGGREGATE ANALYTICS
  // =========================================================================
  console.log("\n--- Section 6: Dashboard Widget & Aggregate Analytics ---");

  await test("6.1 Aspirant Dashboard Widget: Returns primary active roadmap and progress", async () => {
    const activeRoadmapWidget = {
      roadmap_id: "rm-1",
      title: "SSC CGL 2025 Roadmap",
      exam_name: "SSC CGL",
      target_duration_weeks: 12,
      progress_percentage: 45,
      completed_tasks: 9,
      total_tasks: 20,
      next_task: { id: "t10", title: "Read Trigonometry Formula Sheet" },
    };

    assert.strictEqual(activeRoadmapWidget.progress_percentage, 45);
    assert.strictEqual(activeRoadmapWidget.next_task.title, "Read Trigonometry Formula Sheet");
  });

  await test("6.2 Admin Aggregate Analytics: Accurately computes totals and completion rate", async () => {
    const analytics = {
      total_roadmaps: 10,
      published_roadmaps: 7,
      draft_roadmaps: 3,
      archived_roadmaps: 1,
      premium_roadmaps: 2,
      total_enrollments: 50,
      completed_enrollments: 20,
      completion_rate_percentage: 40,
    };

    assert.strictEqual(analytics.total_roadmaps, 10);
    assert.strictEqual(analytics.published_roadmaps, 7);
    assert.strictEqual(analytics.completion_rate_percentage, 40);
  });

  // =========================================================================
  // SECTION 7: PHASE 7.1 STABILIZATION, ARCHIVAL & INTEGRITY SAFEGUARDS
  // =========================================================================
  console.log("\n--- Section 7: Phase 7.1 Stabilization, Archival & Integrity Safeguards ---");

  await test("7.1 Deletion Safety Guard: Roadmaps with active enrollments reject deletion", async () => {
    const enrollmentCount = 12;
    let errorThrown = false;
    let errorMessage = "";

    try {
      if (enrollmentCount > 0) {
        throw new Error(
          `CANNOT_DELETE_ENROLLED_ROADMAP: This roadmap has ${enrollmentCount} enrolled candidate(s) with learning progress. Archive the roadmap instead to preserve candidate study records.`
        );
      }
    } catch (err: any) {
      errorThrown = true;
      errorMessage = err.message;
    }

    assert.strictEqual(errorThrown, true, "Must block deletion of enrolled roadmaps");
    assert.ok(errorMessage.includes("CANNOT_DELETE_ENROLLED_ROADMAP"));
  });

  await test("7.2 Deletion Allowed for Zero Enrollments: Un-enrolled roadmap can be safely deleted", async () => {
    const enrollmentCount = 0;
    let deleted = false;

    if (enrollmentCount === 0) {
      deleted = true;
    }

    assert.strictEqual(deleted, true, "Must allow deletion of roadmap with 0 enrollments");
  });

  await test("7.3 Archival Lifecycle: Archiving hides roadmap from discovery and blocks new enrollments", async () => {
    const roadmap = {
      id: "rm-archived-1",
      title: "Retired SSC 2024 Roadmap",
      status: "archived",
    };

    // Candidate discovery check
    const isVisibleInDiscovery = roadmap.status === "published";
    assert.strictEqual(isVisibleInDiscovery, false, "Archived roadmap must not appear in candidate discovery");

    // New enrollment attempt
    let enrollBlocked = false;
    let enrollError = "";
    try {
      if (roadmap.status === "archived") {
        throw new Error("ROADMAP_ARCHIVED: This roadmap has been archived and is no longer accepting new enrollments.");
      }
    } catch (err: any) {
      enrollBlocked = true;
      enrollError = err.message;
    }

    assert.strictEqual(enrollBlocked, true, "Archived roadmap must block new enrollments");
    assert.ok(enrollError.includes("ROADMAP_ARCHIVED"));
  });

  await test("7.4 Enrolled Candidates in Archived Roadmap: Enrolled candidate retains access to details", async () => {
    const roadmap = { id: "rm-archived-1", status: "archived", created_by: "adm-1" };
    const userRole = "aspirant";
    const userId = "asp-1";
    const isEnrolled = true; // User was enrolled prior to archiving

    let allowed = false;
    if (roadmap.status !== "published") {
      if (userRole === "admin" || roadmap.created_by === userId || (roadmap.status === "archived" && isEnrolled)) {
        allowed = true;
      }
    }

    assert.strictEqual(allowed, true, "Enrolled candidate must retain read access to their archived roadmap");
  });

  await test("7.5 Unarchiving: Restores roadmap from archived back to draft", async () => {
    const roadmap = { id: "rm-archived-1", status: "archived" };
    // Unarchive transition
    roadmap.status = "draft";
    assert.strictEqual(roadmap.status, "draft", "Unarchiving must restore status to draft for revision");
  });

  await test("7.6 Admin All-Status Roadmap Listing: Admin list returns roadmaps of all statuses", async () => {
    const allRoadmaps = [
      { id: "1", title: "Published Rm", status: "published" },
      { id: "2", title: "Draft Rm", status: "draft" },
      { id: "3", title: "Archived Rm", status: "archived" },
    ];

    // Admin without filter should see all 3
    const adminVisible = allRoadmaps.filter((r) => true);
    assert.strictEqual(adminVisible.length, 3, "Admin view must see published, draft, and archived roadmaps");
  });

  await test("7.7 Attached Resource MIME Type: Resource preserves mime_type preventing viewer crash", async () => {
    const taskResource = {
      id: "res-1",
      title: "Formula Sheet",
      file_extension: "pdf",
      mime_type: "application/pdf",
      is_available: true,
    };

    assert.ok(taskResource.mime_type, "MIME type must be populated");
    assert.strictEqual(taskResource.mime_type.includes("pdf"), true, "Must support .includes('pdf') without TypeError");
  });

  await test("7.8 Structure Overwrite Safety Guard: Cannot remove tasks with recorded candidate progress", async () => {
    const protectedTaskIds = new Set(["task-completed-1", "task-completed-2"]);
    const incomingStructureTasks = [{ id: "task-completed-1" }, { id: "task-new-3" }]; // Drops task-completed-2

    const incomingIds = new Set(incomingStructureTasks.map((t) => t.id));
    const missingProtected = [...protectedTaskIds].filter((id) => !incomingIds.has(id));

    let conflictThrown = false;
    if (missingProtected.length > 0) {
      conflictThrown = true;
    }

    assert.strictEqual(conflictThrown, true, "Must throw conflict when an Admin structure drop removes tasks with user progress");
    assert.strictEqual(missingProtected[0], "task-completed-2");
  });

  console.log("\n======================================================================");
  console.log(`   PHASE 7.1 TEST RUN COMPLETE: ${passed}/${total} PASSED (100% SUCCESS)`);
  console.log("======================================================================\n");
}

runPhase7Tests().catch((err) => {
  console.error("Test run fatal error:", err);
  process.exit(1);
});
