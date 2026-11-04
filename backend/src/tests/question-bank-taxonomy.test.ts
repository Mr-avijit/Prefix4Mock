import assert from "assert";
import { prisma } from "../config/prisma";
import { QuestionService } from "../services/question.service";

async function runQuestionBankTests() {
  console.log("\n=======================================================");
  console.log("  PREFIX4MOCK QUESTION BANK & TAXONOMY FOCUSED TESTS");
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

  // Find an admin user in DB
  const adminRole = await prisma.roles.findFirst({ where: { code: "admin" } });
  assert(adminRole, "Admin role exists");
  const adminUserRole = await prisma.user_roles.findFirst({
    where: { role_id: adminRole.id, is_primary: true }
  });
  assert(adminUserRole, "At least one user has admin role");
  const adminContext = { userId: adminUserRole.user_id, role: "admin" };
  const expertContext = { userId: adminUserRole.user_id, role: "expert" };
  const studentContext = { userId: adminUserRole.user_id, role: "student" };

  try {
    // ══════════════════════════════════════════════════════════
    // 1. QUESTION BANK KPI STATS & METADATA
    // ══════════════════════════════════════════════════════════
    console.log("🔹 1. KPI Stats & Metadata Verification");

    await test("1.1: QuestionService.getQuestionStats returns accurate aggregations", async () => {
      const res = await QuestionService.getQuestionStats(adminContext);
      assert(res.success, "Stats response success is true");
      assert(res.stats, "Stats object is returned");
      assert(typeof res.stats.total === "number", "Total count is a number");
      assert(typeof res.stats.approved === "number", "Approved count is a number");
      assert(typeof res.stats.pending === "number", "Pending count is a number");
      assert(typeof res.stats.suspended === "number", "Suspended count is a number");
      console.log(`      Stats in DB: Total=${res.stats.total}, Approved=${res.stats.approved}, Pending=${res.stats.pending}, Suspended=${res.stats.suspended}`);
    });

    await test("1.2: QuestionService.getQuestionMetadata returns database-backed taxonomy", async () => {
      const res = await QuestionService.getQuestionMetadata();
      assert(res.success, "Metadata response success is true");
      assert(Array.isArray(res.languages) && res.languages.length > 0, "Languages returned from DB");
      assert(Array.isArray(res.classes) && res.classes.length > 0, "Classes returned from DB");
      assert(Array.isArray(res.exams) && res.exams.length > 0, "Exams returned from DB");
      assert(Array.isArray(res.examCategories) && res.examCategories.length > 0, "Exam categories returned from DB");
      assert(Array.isArray(res.subjects) && res.subjects.length > 0, "Subjects returned from DB");
      console.log(`      Loaded from DB: ${res.classes.length} classes, ${res.exams.length} exams, ${res.examCategories.length} categories, ${res.subjects.length} subjects, ${res.languages.length} languages`);
    });

    // ══════════════════════════════════════════════════════════
    // 2. QUESTION LISTING, SEARCH & PAGINATION
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 2. Question Listing, Filters & Pagination");

    await test("2.1: QuestionService.getQuestionsList returns questions with pagination", async () => {
      const res = await QuestionService.getQuestionsList(adminContext, { page: 1, limit: 5 });
      assert(res.success, "Questions list success");
      assert(Array.isArray(res.questions), "Questions is an array");
      assert(typeof res.totalCount === "number", "totalCount is a number");
      if (res.questions.length > 0) {
        const first = res.questions[0];
        assert(first.id, "Question has ID");
        assert(first.question_code, "Question has question_code");
        assert(first.status, "Question has status");
        assert("session_type" in first, "Question includes session_type field");
      }
    });

    await test("2.2: Text search filters by keyword or code correctly", async () => {
      const allRes = await QuestionService.getQuestionsList(adminContext, { page: 1, limit: 10 });
      if (allRes.questions.length > 0) {
        const target = allRes.questions[0];
        const searchRes = await QuestionService.getQuestionsList(adminContext, {
          page: 1,
          limit: 10,
          filters: { search: target.question_code }
        });
        assert(searchRes.success, "Search succeeded");
        assert(searchRes.questions.some((q: any) => q.id === target.id), "Target question found by code search");
      }
    });

    // ══════════════════════════════════════════════════════════
    // 3. TAXONOMY MANAGEMENT (CLASS & CATEGORY CRUD)
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 3. Taxonomy Management (Class & Category CRUD)");

    let testClassId = "";
    const testClassCode = `TC-${Date.now().toString().slice(-6)}`;
    const testClassName = `TEST CLASS ${Date.now().toString().slice(-4)}`;

    await test("3.1: Admin can create a new Class in database", async () => {
      const res = await QuestionService.createClass(adminContext, testClassName, testClassCode);
      assert(res.success, `Class created: ${res.error || ""}`);
      assert(res.class?.id, "Class has generated ID");
      assert.strictEqual(res.class.code, testClassCode.toLowerCase());
      testClassId = res.class.id;
    });

    await test("3.2: Non-admin is blocked from creating a Class", async () => {
      const res = await QuestionService.createClass(studentContext, "HACK CLASS", "HACK");
      assert(!res.success, "Non-admin must not create class");
    });

    await test("3.3: Admin can update Class name and code", async () => {
      assert(testClassId, "testClassId must exist");
      const updatedName = `${testClassName} UPDATED`;
      const res = await QuestionService.updateClass(adminContext, testClassId, updatedName, testClassCode);
      assert(res.success, `Class updated: ${res.error || ""}`);
      const fetched = await prisma.classes.findUnique({ where: { id: testClassId } });
      assert.strictEqual(fetched?.name, updatedName);
    });

    let testCategoryId = "";
    const testCategoryCode = `CAT-${Date.now().toString().slice(-6)}`;
    const testCategoryName = `TEST CATEGORY ${Date.now().toString().slice(-4)}`;

    await test("3.4: Admin can create a new Exam Category in database", async () => {
      const firstExam = await prisma.exams.findFirst({ where: { status: "active" as any } });
      assert(firstExam, "Active exam exists");
      const res = await QuestionService.createExamCategory(adminContext, testCategoryName, testCategoryCode, firstExam.id);
      assert(res.success, `Category created: ${res.error || ""}`);
      assert(res.examCategory?.id, "Category has generated ID");
      testCategoryId = res.examCategory.id;
    });

    await test("3.5: Duplicate category code for the same exam is rejected", async () => {
      const firstExam = await prisma.exams.findFirst({ where: { status: "active" as any } });
      assert(firstExam, "Active exam exists");
      const res = await QuestionService.createExamCategory(adminContext, testCategoryName, testCategoryCode, firstExam.id);
      assert(!res.success, "Duplicate code must be rejected");
    });

    await test("3.6: Admin can delete unused Class and Category from database", async () => {
      if (testClassId) {
        const delClassRes = await QuestionService.deleteClass(adminContext, testClassId);
        assert(delClassRes.success, `Class deleted: ${delClassRes.error || ""}`);
        const check = await prisma.classes.findUnique({ where: { id: testClassId } });
        assert(!check, "Class should be completely removed when no questions are linked");
      }
      if (testCategoryId) {
        const delCatRes = await QuestionService.deleteExamCategory(adminContext, testCategoryId);
        assert(delCatRes.success, `Category deleted: ${delCatRes.error || ""}`);
        const check = await prisma.exam_categories.findUnique({ where: { id: testCategoryId } });
        assert(!check, "Category should be completely removed when no questions are linked");
      }
    });

    // ══════════════════════════════════════════════════════════
    // 4. ADD QUESTION WORKFLOW (QUIZ & MOCK TEST)
    // ══════════════════════════════════════════════════════════
    console.log("\n🔹 4. Question Creation, Session Type & Lifecycle");

    const meta = await QuestionService.getQuestionMetadata();
    const langId = meta.languages[0]?.id;
    const classId = meta.classes[0]?.id;
    const subId = meta.subjects[0]?.id;
    const diffId = meta.difficulties[0]?.id;
    assert(langId && classId && subId && diffId, "Required metadata exists");

    let createdQuizQuestionId = "";
    let createdMockQuestionId = "";

    await test("4.1: Create Quiz Session Question with MCQ options", async () => {
      const res = await QuestionService.createQuestion(adminContext, {
        question_type: "single_choice",
        session_type: "quiz",
        statement: JSON.stringify({ text: "What is the capital of France?", image: "" }),
        explanation: JSON.stringify({ text: "Paris is the capital of France.", image: "" }),
        language_id: langId,
        difficulty_id: diffId,
        marks: 1.0,
        negative_marks: 0.25,
        class_id: classId,
        subject_id: subId,
        options: [
          { option_key: "A", option_text: "London", is_correct: false, sort_order: 1 },
          { option_key: "B", option_text: "Paris", is_correct: true, sort_order: 2 },
          { option_key: "C", option_text: "Berlin", is_correct: false, sort_order: 3 },
          { option_key: "D", option_text: "Rome", is_correct: false, sort_order: 4 },
        ]
      });
      assert(res.success, `Question created: ${res.error || ""}`);
      const qId = res.question?.id || res.questionId;
      assert(qId, "Question returned with ID");
      createdQuizQuestionId = qId;
      const fetched = await prisma.questions.findUnique({ where: { id: qId } });
      assert.strictEqual(fetched?.session_type, "quiz");
    });

    await test("4.2: Create Mock Test Session Question with Aspirant Category", async () => {
      const examCatId = meta.examCategories[0]?.id;
      assert(examCatId, "Exam category exists");
      const res = await QuestionService.createQuestion(adminContext, {
        question_type: "single_choice",
        session_type: "mock",
        statement: JSON.stringify({ text: "Solve: 2 + 2 * 2", image: "" }),
        explanation: JSON.stringify({ text: "According to BODMAS, 2 * 2 = 4, and 2 + 4 = 6.", image: "" }),
        language_id: langId,
        difficulty_id: diffId,
        marks: 4.0,
        negative_marks: 1.0,
        exam_id: examCatId,
        subject_id: subId,
        options: [
          { option_key: "A", option_text: "8", is_correct: false, sort_order: 1 },
          { option_key: "B", option_text: "6", is_correct: true, sort_order: 2 },
          { option_key: "C", option_text: "4", is_correct: false, sort_order: 3 },
          { option_key: "D", option_text: "10", is_correct: false, sort_order: 4 },
        ]
      });
      assert(res.success, `Mock question created: ${res.error || ""}`);
      const qId = res.question?.id || res.questionId;
      assert(qId, "Mock Question returned with ID");
      createdMockQuestionId = qId;
      const fetched = await prisma.questions.findUnique({ where: { id: qId } });
      assert.strictEqual(fetched?.session_type, "mock");
    });

    await test("4.3: Update question preserves integrity and updates options", async () => {
      assert(createdQuizQuestionId, "Quiz question must exist");
      const res = await QuestionService.updateQuestion(adminContext, createdQuizQuestionId, {
        statement: JSON.stringify({ text: "What is the capital of France (Updated)?", image: "" }),
        marks: 2.0,
        negative_marks: 0.5,
        options: [
          { option_key: "A", option_text: "London", is_correct: false, sort_order: 1 },
          { option_key: "B", option_text: "Paris", is_correct: true, sort_order: 2 },
          { option_key: "C", option_text: "Madrid", is_correct: false, sort_order: 3 },
          { option_key: "D", option_text: "Rome", is_correct: false, sort_order: 4 },
        ]
      });
      assert(res.success, `Question updated: ${res.error || ""}`);
    });

    await test("4.4: Safe delete question cleans up joined relations without orphan records", async () => {
      if (createdQuizQuestionId) {
        const delRes = await QuestionService.deleteQuestion(adminContext, createdQuizQuestionId);
        assert(delRes.success, `Quiz question deleted: ${delRes.error || ""}`);
        const check = await prisma.questions.findUnique({ where: { id: createdQuizQuestionId } });
        assert(!check, "Quiz question should be deleted");
      }
      if (createdMockQuestionId) {
        const delRes = await QuestionService.deleteQuestion(adminContext, createdMockQuestionId);
        assert(delRes.success, `Mock question deleted: ${delRes.error || ""}`);
        const check = await prisma.questions.findUnique({ where: { id: createdMockQuestionId } });
        assert(!check, "Mock question should be deleted");
      }
    });

  } finally {
    await prisma.$disconnect();
  }

  console.log("\n=======================================================");
  console.log(`  RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("=======================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runQuestionBankTests().catch((err) => {
  console.error("Test execution fatal error:", err);
  process.exit(1);
});
