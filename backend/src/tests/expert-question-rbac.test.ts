import assert from "assert";
import { prisma } from "../config/prisma";
import { QuestionService } from "../services/question.service";

async function runExpertRBACTests() {
  console.log("\n=======================================================");
  console.log("  PREFIX4MOCK EXPERT QUESTION BANK & RBAC FOCUSED TESTS");
  console.log("=======================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ❌ [FAIL] ${name}`);
      console.error(`      ${err.message || err}`);
      failed++;
    }
  }

  // 1. Resolve Admin and Expert users
  const adminRole = await prisma.roles.findFirst({ where: { code: "admin" } });
  assert(adminRole, "Admin role exists");
  const adminUserRole = await prisma.user_roles.findFirst({
    where: { role_id: adminRole.id, is_primary: true }
  });
  assert(adminUserRole, "At least one user has admin role");
  const adminContext = { userId: adminUserRole.user_id, role: "admin" };

  // Resolve or locate two expert users
  const expertRole = await prisma.roles.findFirst({ where: { code: "expert" } });
  let expert1User = await prisma.user_roles.findFirst({
    where: { role_id: expertRole?.id }
  });

  // If expert user doesn't exist, we can use distinct valid user IDs
  const allUsers = await prisma.public_users.findMany({ take: 3 });
  const expert1UserId = expert1User ? expert1User.user_id : (allUsers[1]?.id || adminContext.userId);
  const expert2UserId = allUsers[2]?.id && allUsers[2].id !== expert1UserId
    ? allUsers[2].id
    : (allUsers[0]?.id !== expert1UserId ? allUsers[0].id : "00000000-0000-0000-0000-000000000002");

  const expert1Context = { userId: expert1UserId, role: "expert" };
  const expert2Context = { userId: expert2UserId, role: "expert" };

  console.log(`  Identified test actors:`);
  console.log(`    Admin:   ${adminContext.userId}`);
  console.log(`    Expert1: ${expert1Context.userId}`);
  console.log(`    Expert2: ${expert2Context.userId}\n`);

  // Shared metadata fixtures
  const [lang, diff, subject, targetClass] = await Promise.all([
    prisma.languages.findFirst(),
    prisma.difficulties.findFirst(),
    prisma.subjects.findFirst(),
    prisma.classes.findFirst()
  ]);

  assert(lang && diff && subject && targetClass, "Required lookup records must exist");

  let createdQuestion1Id: string = "";
  let createdQuestion2Id: string = "";

  try {
    // ══════════════════════════════════════════════════════════
    // PHASE 1: QUESTION CREATION & AUTHORSHIP ENFORCEMENT
    // ══════════════════════════════════════════════════════════
    console.log("🔹 1. Question Creation & Authorship Verification");

    await test("1.1: Expert 1 can create a new question (status defaults to pending_review)", async () => {
      const res = await QuestionService.createQuestion(expert1Context, {
        question_type: "single_choice",
        statement: JSON.stringify({ text: "Expert 1 Test Question on Photosynthesis", image: "" }),
        explanation: "Chlorophyll absorbs sunlight",
        language_id: lang.id,
        difficulty_id: diff.id,
        marks: 2.0,
        negative_marks: 0.5,
        class_id: targetClass.id,
        subject_id: subject.id,
        audience: "student",
        session_type: "quiz",
        options: [
          { option_key: "A", option_text: "Chloroplast", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "Mitochondria", is_correct: false, sort_order: 2 }
        ]
      });

      assert(res.success, `Question creation failed: ${res.error}`);
      assert(res.questionId, "Question ID returned");
      createdQuestion1Id = res.questionId;

      const record = await prisma.questions.findUnique({ where: { id: createdQuestion1Id } });
      assert.strictEqual(record?.created_by, expert1Context.userId, "created_by must match Expert 1");
      assert.strictEqual(record?.status, "pending_review", "Initial status for expert must be pending_review");
    });

    await test("1.2: Expert 2 can create their own question", async () => {
      const res = await QuestionService.createQuestion(expert2Context, {
        question_type: "single_choice",
        statement: JSON.stringify({ text: "Expert 2 Test Question on Gravitation", image: "" }),
        language_id: lang.id,
        difficulty_id: diff.id,
        marks: 1.0,
        negative_marks: 0.25,
        class_id: targetClass.id,
        subject_id: subject.id,
        audience: "student",
        session_type: "mock",
        options: [
          { option_key: "A", option_text: "9.8 m/s^2", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "100 m/s^2", is_correct: false, sort_order: 2 }
        ]
      });

      assert(res.success, `Question creation failed: ${res.error}`);
      assert(res.questionId, "Question ID returned");
      createdQuestion2Id = res.questionId;

      const record = await prisma.questions.findUnique({ where: { id: createdQuestion2Id } });
      assert.strictEqual(record?.created_by, expert2Context.userId, "created_by must match Expert 2");
      assert.strictEqual(record?.status, "pending_review", "Initial status for expert must be pending_review");
    });

    // ══════════════════════════════════════════════════════════
    // PHASE 2: SCOPED STATS & CROSS-EXPERT DATA ISOLATION
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 2. Scoped KPI Stats & Cross-Expert Isolation");

    await test("2.1: Expert 1 KPI stats are strictly scoped to their own questions", async () => {
      const res = await QuestionService.getQuestionStats(expert1Context);
      assert(res.success, "Stats fetch succeeded");
      assert(res.stats, "Stats returned");
      
      // Count in DB for expert1 directly
      const actualCount = await prisma.questions.count({
        where: { created_by: expert1Context.userId, is_active: true }
      });
      assert.strictEqual(res.stats.total, actualCount, "Total stats must strictly equal Expert 1's questions");
    });

    await test("2.2: Expert 2 CANNOT see Expert 1's pending_review question in listing", async () => {
      const res = await QuestionService.getQuestionsList(expert2Context, {
        page: 1,
        limit: 100,
        filters: { search: "Photosynthesis" }
      });
      assert(res.success, "Questions list succeeded");
      const found = (res.questions || []).find((q: any) => q.id === createdQuestion1Id);
      assert(!found, "Expert 2 must NOT see Expert 1's unapproved/pending question");
    });

    await test("2.3: Expert 1 CAN see their own pending_review question", async () => {
      const res = await QuestionService.getQuestionsList(expert1Context, {
        page: 1,
        limit: 100,
        filters: { search: "Photosynthesis" }
      });
      assert(res.success, "Questions list succeeded");
      const found = (res.questions || []).find((q: any) => q.id === createdQuestion1Id);
      assert(found, "Expert 1 MUST see their own pending question");
      assert.strictEqual(found.author_role, "You", "Expert 1 should see author_role as 'You'");
    });

    // ══════════════════════════════════════════════════════════
    // PHASE 3: EDITING PERMISSIONS & CROSS-EXPERT PROTECTION
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 3. Question Update & Cross-Expert Security");

    await test("3.1: Expert 1 can edit their own pending question", async () => {
      const res = await QuestionService.updateQuestion(expert1Context, createdQuestion1Id, {
        statement: JSON.stringify({ text: "Expert 1 Updated Photosynthesis Question", image: "" }),
        marks: 3.0
      });
      assert(res.success, `Update should succeed: ${res.error}`);

      const record = await prisma.questions.findUnique({ where: { id: createdQuestion1Id } });
      assert(record?.statement?.includes("Updated"), "Statement updated in database");
      assert.strictEqual(Number(record?.marks), 3.0, "Marks updated in database");
    });

    await test("3.2: Expert 2 is BLOCKED from editing Expert 1's question (403)", async () => {
      const res = await QuestionService.updateQuestion(expert2Context, createdQuestion1Id, {
        statement: "Hacked by Expert 2"
      });
      assert(!res.success, "Update must fail");
      assert(res.error?.includes("Unauthorized"), "Must return Unauthorized error");
    });

    // ══════════════════════════════════════════════════════════
    // PHASE 4: REVIEW LIFECYCLE (REJECTION & RESUBMISSION)
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 4. Review Lifecycle: Rejection & Resubmission");

    await test("4.1: Expert is BLOCKED from approving or rejecting questions (403)", async () => {
      const res = await QuestionService.updateQuestionStatus(expert1Context, createdQuestion2Id, "approved");
      assert(!res.success, "Expert approval must fail");
      assert(res.error?.includes("Only administrators"), "Must return Only administrators error");
    });

    await test("4.2: Admin rejects Expert 1's question with feedback", async () => {
      const rejectionReason = "Please improve the explanation clarity and provide 4 options.";
      const res = await QuestionService.updateQuestionStatus(adminContext, createdQuestion1Id, "rejected", rejectionReason);
      assert(res.success, "Admin rejection succeeded");

      const record = await prisma.questions.findUnique({ where: { id: createdQuestion1Id } });
      assert.strictEqual(record?.status, "rejected", "Status should be rejected");
      assert.strictEqual(record?.rejection_reason, rejectionReason, "Rejection reason saved");
    });

    await test("4.3: Expert 1 sees rejection feedback and review history", async () => {
      const res = await QuestionService.getQuestionsList(expert1Context, {
        page: 1,
        limit: 10,
        filters: { search: "Photosynthesis" }
      });
      assert(res.success, "List succeeded");
      const q = (res.questions || []).find((x: any) => x.id === createdQuestion1Id);
      assert(q, "Question found");
      assert.strictEqual(q.status, "rejected", "Status is rejected");
      assert(q.rejection_reason?.includes("Please improve the explanation"), "Rejection feedback included in response");
      assert(q.reviews && q.reviews.length > 0, "Review audit history is attached");
      assert.strictEqual(q.reviews[0].action, "rejected", "Latest review action is rejected");
    });

    await test("4.4: Expert 1 resubmits corrected question (status -> pending_review, rejection_reason cleared)", async () => {
      const res = await QuestionService.updateQuestion(expert1Context, createdQuestion1Id, {
        statement: JSON.stringify({ text: "Expert 1 Fully Corrected Photosynthesis Question", image: "" }),
        explanation: "Comprehensive explanation with balanced chemical equation.",
        options: [
          { option_key: "A", option_text: "Chloroplast", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "Mitochondria", is_correct: false, sort_order: 2 },
          { option_key: "C", option_text: "Ribosome", is_correct: false, sort_order: 3 },
          { option_key: "D", option_text: "Nucleus", is_correct: false, sort_order: 4 }
        ]
      });
      assert(res.success, `Resubmission succeeded: ${res.error}`);

      const record = await prisma.questions.findUnique({ where: { id: createdQuestion1Id } });
      assert.strictEqual(record?.status, "pending_review", "Status automatically transitioned to pending_review");
      assert.strictEqual(record?.rejection_reason, null, "Rejection reason cleared upon resubmission");
    });

    // ══════════════════════════════════════════════════════════
    // PHASE 5: READ-ONLY LOCK ON APPROVED QUESTIONS
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 5. Read-Only Lock on Approved Questions");

    await test("5.1: Admin approves the resubmitted question", async () => {
      const res = await QuestionService.updateQuestionStatus(adminContext, createdQuestion1Id, "approved", "Looks great!");
      assert(res.success, "Approval succeeded");

      const record = await prisma.questions.findUnique({ where: { id: createdQuestion1Id } });
      assert.strictEqual(record?.status, "approved", "Status is approved");
    });

    await test("5.2: Expert 1 is BLOCKED from modifying approved question (403)", async () => {
      const res = await QuestionService.updateQuestion(expert1Context, createdQuestion1Id, {
        statement: "Trying to modify approved question"
      });
      assert(!res.success, "Modification of approved question must be blocked");
      assert(res.error?.includes("read-only") || res.error?.includes("cannot be modified"), "Returns read-only error message");
    });

    await test("5.3: Expert 1 is BLOCKED from deleting approved question (403)", async () => {
      const res = await QuestionService.deleteQuestion(expert1Context, createdQuestion1Id);
      assert(!res.success, "Deletion of approved question must be blocked");
      assert(res.error?.includes("cannot be deleted"), "Returns cannot be deleted by experts error");
    });

    // ══════════════════════════════════════════════════════════
    // PHASE 6: DELETION PERMISSIONS & TAXONOMY RBAC
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 6. Deletion Permissions & Taxonomy Protection");

    await test("6.1: Expert 1 is BLOCKED from deleting Expert 2's question (403)", async () => {
      const res = await QuestionService.deleteQuestion(expert1Context, createdQuestion2Id);
      assert(!res.success, "Deletion of another expert's question must fail");
      assert(res.error?.includes("Unauthorized"), "Returns Unauthorized error");
    });

    await test("6.2: Expert 2 CAN delete their own pending_review question", async () => {
      const res = await QuestionService.deleteQuestion(expert2Context, createdQuestion2Id);
      assert(res.success, `Deletion should succeed: ${res.error}`);

      const record = await prisma.questions.findUnique({ where: { id: createdQuestion2Id } });
      assert(!record, "Question 2 was removed from database");
    });

    await test("6.3: Expert is BLOCKED from mutating Class/Category taxonomy (403)", async () => {
      const classRes = await QuestionService.createClass(expert1Context, "Fake Class", "FC99");
      assert(!classRes.success, "Expert class creation must fail");
      assert(classRes.error?.includes("Admin privileges required"), "Returns Admin privileges required");

      const catRes = await QuestionService.createExamCategory(expert1Context, "Fake Category", "FCAT", "fake-id");
      assert(!catRes.success, "Expert category creation must fail");
      assert(catRes.error?.includes("Admin privileges required"), "Returns Admin privileges required");
    });

    // ══════════════════════════════════════════════════════════
    // PHASE 7: ADMIN CLEANUP
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 7. Admin Full Privilege & Cleanup");

    await test("7.1: Admin can delete approved questions without restriction", async () => {
      const res = await QuestionService.deleteQuestion(adminContext, createdQuestion1Id);
      assert(res.success, `Admin deletion should succeed: ${res.error}`);

      const record = await prisma.questions.findUnique({ where: { id: createdQuestion1Id } });
      assert(!record, "Question 1 removed from database by admin");
    });

  } catch (unexpected) {
    console.error("Unexpected test runner error:", unexpected);
  } finally {
    // Teardown any leftover test questions
    if (createdQuestion1Id) {
      await prisma.question_options.deleteMany({ where: { question_id: createdQuestion1Id } }).catch(() => {});
      await prisma.question_reviews.deleteMany({ where: { question_id: createdQuestion1Id } }).catch(() => {});
      await prisma.questions.deleteMany({ where: { id: createdQuestion1Id } }).catch(() => {});
    }
    if (createdQuestion2Id) {
      await prisma.question_options.deleteMany({ where: { question_id: createdQuestion2Id } }).catch(() => {});
      await prisma.question_reviews.deleteMany({ where: { question_id: createdQuestion2Id } }).catch(() => {});
      await prisma.questions.deleteMany({ where: { id: createdQuestion2Id } }).catch(() => {});
    }
    await prisma.$disconnect();
  }

  console.log("\n=======================================================");
  console.log(`  EXPERT RBAC RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log("=======================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runExpertRBACTests();
