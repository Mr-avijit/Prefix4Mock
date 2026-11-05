import assert from "assert";
import { prisma } from "../config/prisma";
import { QuestionService } from "../services/question.service";
import { BucketService } from "../services/bucket.service";

async function runQuestionDifficultyAndBucketTests() {
  console.log("\n==========================================================================");
  console.log("  PREFIX4MOCK QUESTION DIFFICULTY, BUCKETS & STRICT QUIZ ISOLATION TESTS");
  console.log("==========================================================================\n");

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
  assert(adminRole, "Admin role exists in database");
  const adminUserRole = await prisma.user_roles.findFirst({
    where: { role_id: adminRole.id, is_primary: true }
  });
  assert(adminUserRole, "At least one user has admin role");
  const adminContext = { userId: adminUserRole.user_id, role: "admin" };

  const allUsers = await prisma.public_users.findMany({ take: 5 });
  assert(allUsers.length >= 2, "At least 2 users exist for isolation testing");

  const expert1UserId = allUsers.find(u => u.id !== adminContext.userId)?.id || allUsers[0].id;
  const expert2UserId = allUsers.find(u => u.id !== adminContext.userId && u.id !== expert1UserId)?.id || "00000000-0000-0000-0000-000000000002";

  const expert1Context = { userId: expert1UserId, role: "expert" };
  const expert2Context = { userId: expert2UserId, role: "expert" };

  console.log(`  Identified test actors:`);
  console.log(`    Admin:    ${adminContext.userId}`);
  console.log(`    Expert 1: ${expert1Context.userId}`);
  console.log(`    Expert 2: ${expert2Context.userId}\n`);

  // Shared metadata fixtures
  const [lang, difficulties, targetClass, subject, allMocks] = await Promise.all([
    prisma.languages.findFirst({ where: { status: "active" as any } }),
    prisma.difficulties.findMany({ orderBy: { weight: "asc" } }),
    prisma.classes.findFirst({ where: { status: "active" as any } }),
    prisma.subjects.findFirst({ where: { status: "active" as any } }),
    prisma.mocks.findMany({ take: 3, select: { id: true, title: true, mock_code: true, scheduled_at: true, starts_at: true } })
  ]);

  assert(lang, "Language exists");
  assert(difficulties.length >= 3, "At least Easy, Medium, Hard difficulties exist");
  assert(targetClass, "Class exists");
  assert(subject, "Subject exists");
  assert(allMocks.length >= 1, "At least 1 mock exists");

  const testMock = allMocks[0];
  const secondMock = allMocks.length > 1 ? allMocks[1] : null;

  const easyDiff = difficulties.find(d => d.code?.toLowerCase() === "easy") || difficulties[0];
  const mediumDiff = difficulties.find(d => d.code?.toLowerCase() === "medium") || difficulties[1];
  const hardDiff = difficulties.find(d => d.code?.toLowerCase() === "hard") || difficulties[2];

  // Track created IDs for cleanup
  const createdQuestionIds: string[] = [];
  const createdBucketIds: string[] = [];

  try {
    // ── TEST 1: Question Difficulty Metadata & Validation ───────────────────
    await test("1. Question metadata includes Easy, Medium, Hard difficulties and Mocks", async () => {
      const meta = await QuestionService.getQuestionMetadata();
      assert(meta.success, "Metadata retrieval succeeded");
      assert(Array.isArray(meta.difficulties), "Difficulties array returned");
      assert(meta.difficulties.length >= 3, "Contains at least 3 difficulty levels");
      assert(Array.isArray(meta.mocks), "Mocks array returned");
    });

    await test("2. Creating question without difficulty_id is rejected with validation error", async () => {
      const res = await QuestionService.createQuestion(adminContext, {
        question_type: "single_choice",
        statement: "Test without difficulty",
        language_id: lang.id,
        difficulty_id: "", // Missing
        marks: 1.0,
        negative_marks: 0.25,
        options: [
          { option_key: "A", option_text: "Option A", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "Option B", is_correct: false, sort_order: 2 }
        ],
        class_id: targetClass.id,
        subject_id: subject.id,
        session_type: "quiz"
      });

      assert(!res.success, "Should fail without difficulty_id");
      assert(res.error?.includes("difficulty is required"), `Expected difficulty required error, got: ${res.error}`);
    });

    await test("3. Creating question with invalid difficulty_id is rejected", async () => {
      const res = await QuestionService.createQuestion(adminContext, {
        question_type: "single_choice",
        statement: "Test with invalid difficulty",
        language_id: lang.id,
        difficulty_id: "00000000-0000-0000-0000-000000000099", // Non-existent
        marks: 1.0,
        negative_marks: 0.25,
        options: [
          { option_key: "A", option_text: "Option A", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "Option B", is_correct: false, sort_order: 2 }
        ],
        class_id: targetClass.id,
        subject_id: subject.id,
        session_type: "quiz"
      });

      assert(!res.success, "Should fail with invalid difficulty_id");
      assert(res.error?.includes("Invalid difficulty level"), `Expected invalid difficulty error, got: ${res.error}`);
    });

    // ── TEST 2: Expert Mock Session Question Bucket Auto-Assignment ────────
    let expertMockQ1Id = "";
    let expertMockQ2Id = "";
    let expertBucketId = "";

    await test("4. Expert Mock question is automatically assigned to an open draft bucket", async () => {
      const res = await QuestionService.createQuestion(expert1Context, {
        question_type: "single_choice",
        statement: "Expert Mock Question #1 - Physics Mechanics",
        language_id: lang.id,
        difficulty_id: easyDiff.id,
        marks: 2.0,
        negative_marks: 0.5,
        options: [
          { option_key: "A", option_text: "10 m/s", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "20 m/s", is_correct: false, sort_order: 2 }
        ],
        class_id: targetClass.id,
        subject_id: subject.id,
        session_type: "mock",
        mock_id: testMock?.id,
        session_name: "Mock Session Mechanics 2026"
      });

      assert(res.success, `Creation failed: ${res.error}`);
      assert(res.bucketId, "Bucket ID must be returned on question creation");
      assert(res.bucketCode, "Bucket code must be returned on question creation");
      expertMockQ1Id = res.questionId!;
      createdQuestionIds.push(expertMockQ1Id);

      const dbQ = await prisma.questions.findUnique({
        where: { id: expertMockQ1Id },
        include: { mock_submission_buckets: true }
      });

      assert(dbQ, "Question exists in DB");
      assert(dbQ.bucket_id, "Question has bucket_id assigned");
      assert.strictEqual(dbQ.status, "draft", "Initial status in open bucket must be draft");
      assert(dbQ.mock_submission_buckets, "Bucket relation loaded");
      assert.strictEqual(dbQ.mock_submission_buckets.status, "draft", "Bucket status must be draft");
      assert.strictEqual(dbQ.mock_submission_buckets.expert_id, expert1Context.userId, "Bucket belongs to Expert 1");

      expertBucketId = dbQ.bucket_id;
      createdBucketIds.push(expertBucketId);
    });

    await test("5. Second Expert Mock question for the same session reuses the same open bucket", async () => {
      const res = await QuestionService.createQuestion(expert1Context, {
        question_type: "single_choice",
        statement: "Expert Mock Question #2 - Thermodynamics",
        language_id: lang.id,
        difficulty_id: hardDiff.id,
        marks: 4.0,
        negative_marks: 1.0,
        options: [
          { option_key: "A", option_text: "300 K", is_correct: false, sort_order: 1 },
          { option_key: "B", option_text: "400 K", is_correct: true, sort_order: 2 }
        ],
        class_id: targetClass.id,
        subject_id: subject.id,
        session_type: "mock",
        mock_id: testMock?.id,
        session_name: "Mock Session Mechanics 2026"
      });

      assert(res.success, `Second question creation failed: ${res.error}`);
      expertMockQ2Id = res.questionId!;
      createdQuestionIds.push(expertMockQ2Id);

      const dbQ2 = await prisma.questions.findUnique({ where: { id: expertMockQ2Id } });
      assert(dbQ2, "Question 2 exists in DB");
      assert.strictEqual(dbQ2.bucket_id, expertBucketId, "Second question must be grouped into the same bucket");
    });

    await test("5.1. Different session date/time window for same Mock generates a distinct draft bucket", async () => {
      const distinctTime = new Date("2026-12-15T10:00:00.000Z");
      const res = await QuestionService.createQuestion(expert1Context, {
        question_type: "single_choice",
        statement: "Expert Mock Question #3 - Rescheduled Slot",
        language_id: lang.id,
        difficulty_id: mediumDiff.id,
        marks: 2.0,
        negative_marks: 0.5,
        options: [
          { option_key: "A", option_text: "Slot A", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "Slot B", is_correct: false, sort_order: 2 }
        ],
        class_id: targetClass.id,
        subject_id: subject.id,
        session_type: "mock",
        mock_id: testMock?.id,
        session_name: "Mock Session Mechanics 2026 (Different Slot)",
        session_datetime: distinctTime.toISOString()
      });

      assert(res.success, `Creation failed: ${res.error}`);
      assert(res.bucketId, "Must return bucketId");
      assert.notStrictEqual(res.bucketId, expertBucketId, "Different session datetime window must NOT share bucket");
      createdQuestionIds.push(res.questionId!);
      createdBucketIds.push(res.bucketId!);
    });

    if (secondMock) {
      await test("5.2. Different Mock session generates a distinct draft bucket", async () => {
        const res = await QuestionService.createQuestion(expert1Context, {
          question_type: "single_choice",
          statement: "Expert Mock Question #4 - Second Mock Session",
          language_id: lang.id,
          difficulty_id: easyDiff.id,
          marks: 2.0,
          negative_marks: 0.5,
          options: [
            { option_key: "A", option_text: "Option A", is_correct: true, sort_order: 1 },
            { option_key: "B", option_text: "Option B", is_correct: false, sort_order: 2 }
          ],
          class_id: targetClass.id,
          subject_id: subject.id,
          session_type: "mock",
          mock_id: secondMock.id,
          session_name: secondMock.title
        });

        assert(res.success, `Creation failed: ${res.error}`);
        assert(res.bucketId, "Must return bucketId");
        assert.notStrictEqual(res.bucketId, expertBucketId, "Different mock session must NOT share bucket");
        createdQuestionIds.push(res.questionId!);
        createdBucketIds.push(res.bucketId!);
      });
    }

    let generalMockBucketId = "";
    await test("5.3. Mock question with null mock_id generates a distinct draft bucket and never matches mock session buckets", async () => {
      const res = await QuestionService.createQuestion(expert1Context, {
        question_type: "single_choice",
        statement: "Expert General Mock Question (No Mock ID)",
        language_id: lang.id,
        difficulty_id: mediumDiff.id,
        marks: 2.0,
        negative_marks: 0.5,
        options: [
          { option_key: "A", option_text: "Gen A", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "Gen B", is_correct: false, sort_order: 2 }
        ],
        class_id: targetClass.id,
        subject_id: subject.id,
        session_type: "mock",
        // mock_id is omitted / null
        session_name: "General Expert Question Pool"
      });

      assert(res.success, `Creation failed: ${res.error}`);
      assert(res.bucketId, "Must return bucketId");
      assert.notStrictEqual(res.bucketId, expertBucketId, "Null mock_id must NEVER match mock session bucket");
      generalMockBucketId = res.bucketId!;
      createdQuestionIds.push(res.questionId!);
      createdBucketIds.push(generalMockBucketId);

      const dbBucket = await prisma.mock_submission_buckets.findUnique({ where: { id: generalMockBucketId } });
      assert(dbBucket, "Bucket exists in DB");
      assert.strictEqual(dbBucket.mock_id, null, "Bucket mock_id must be strictly null");

      // Verify second general question reuses the general draft bucket
      const res2 = await QuestionService.createQuestion(expert1Context, {
        question_type: "single_choice",
        statement: "Expert General Mock Question #2",
        language_id: lang.id,
        difficulty_id: easyDiff.id,
        marks: 2.0,
        negative_marks: 0.5,
        options: [
          { option_key: "A", option_text: "Gen 2A", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "Gen 2B", is_correct: false, sort_order: 2 }
        ],
        class_id: targetClass.id,
        subject_id: subject.id,
        session_type: "mock"
      });

      assert(res2.success, `Second general mock creation failed: ${res2.error}`);
      assert.strictEqual(res2.bucketId, generalMockBucketId, "Second general mock question must reuse general bucket");
      createdQuestionIds.push(res2.questionId!);
    });

    await test("5.4. Different Expert creates question for the same Mock session -> isolated into separate draft bucket", async () => {
      const res = await QuestionService.createQuestion(expert2Context, {
        question_type: "single_choice",
        statement: "Expert 2 Mock Question - Mechanics",
        language_id: lang.id,
        difficulty_id: mediumDiff.id,
        marks: 2.0,
        negative_marks: 0.5,
        options: [
          { option_key: "A", option_text: "Exp2 A", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "Exp2 B", is_correct: false, sort_order: 2 }
        ],
        class_id: targetClass.id,
        subject_id: subject.id,
        session_type: "mock",
        mock_id: testMock?.id,
        session_name: "Mock Session Mechanics 2026"
      });

      assert(res.success, `Expert 2 question creation failed: ${res.error}`);
      assert(res.bucketId, "Must return bucketId");
      assert.notStrictEqual(res.bucketId, expertBucketId, "Expert 2 must NEVER share bucket with Expert 1");
      createdQuestionIds.push(res.questionId!);
      createdBucketIds.push(res.bucketId!);

      const dbBucket = await prisma.mock_submission_buckets.findUnique({ where: { id: res.bucketId! } });
      assert(dbBucket, "Bucket exists");
      assert.strictEqual(dbBucket.expert_id, expert2Context.userId, "Bucket belongs to Expert 2");
    });

    // ── TEST 3: Bucket Aggregates & Sequential Details ─────────────────────
    await test("6. Bucket aggregate counts calculate Easy/Medium/Hard and Status breakdown correctly", async () => {
      const details = await BucketService.getBucketDetails(expert1Context, expertBucketId);
      assert(details.success, `Details retrieval failed: ${details.error}`);
      assert(details.bucket, "Bucket returned");

      const stats = details.bucket.stats;
      assert.strictEqual(stats.totalCount, 2, "Total count must be 2");
      assert.strictEqual(stats.easyCount, 1, "Easy count must be 1");
      assert.strictEqual(stats.hardCount, 1, "Hard count must be 1");
      assert.strictEqual(stats.draftCount, 2, "Draft count must be 2");

      assert.strictEqual(details.bucket.questions?.length, 2, "Must return 2 questions sequentially");
      assert.strictEqual(details.bucket.questions[0].questionNumber, 1, "First question has sequence #1");
      assert.strictEqual(details.bucket.questions[1].questionNumber, 2, "Second question has sequence #2");
    });

    // ── TEST 4: Submit Bucket & Question Locking ───────────────────────────
    await test("7. Submitting bucket locks all questions into pending_review", async () => {
      const subRes = await BucketService.submitBucket(expert1Context, expertBucketId);
      assert(subRes.success, `Submission failed: ${subRes.error}`);

      const bCheck = await prisma.mock_submission_buckets.findUnique({
        where: { id: expertBucketId },
        include: { questions: true }
      });

      assert(bCheck, "Bucket exists");
      assert.strictEqual(bCheck.status, "pending_review", "Bucket must transition to pending_review");
      for (const q of bCheck.questions) {
        assert.strictEqual(q.status, "pending_review", "All bucket questions must transition to pending_review");
      }
    });

    await test("8. Expert cannot edit or delete questions while bucket is under Admin review", async () => {
      // Edit attempt
      const editRes = await QuestionService.updateQuestion(expert1Context, expertMockQ1Id, {
        statement: "Unauthorized modification attempt"
      });
      assert(!editRes.success, "Edit must be blocked while under review");
      assert(editRes.error?.includes("locked"), `Expected locked error, got: ${editRes.error}`);

      // Delete attempt
      const delRes = await QuestionService.deleteQuestion(expert1Context, expertMockQ1Id);
      assert(!delRes.success, "Delete must be blocked while under review");
      assert(delRes.error?.includes("locked"), `Expected locked error, got: ${delRes.error}`);
    });

    // ── TEST 5: Admin Sequential Review & Feedback ─────────────────────────
    await test("9. Admin rejecting a question without feedback is blocked", async () => {
      const res = await BucketService.reviewQuestion(adminContext, {
        bucketId: expertBucketId,
        questionId: expertMockQ1Id,
        action: "rejected",
        comment: "" // Empty feedback
      });

      assert(!res.success, "Rejection without feedback must fail");
      assert(res.error?.includes("mandatory"), `Expected mandatory feedback error, got: ${res.error}`);
    });

    await test("10. Admin rejecting with feedback records reason and recalculates bucket status", async () => {
      const feedback = "Please correct the unit in Option A and rephrase question statement.";
      const res = await BucketService.reviewQuestion(adminContext, {
        bucketId: expertBucketId,
        questionId: expertMockQ1Id,
        action: "rejected",
        comment: feedback
      });

      assert(res.success, `Rejection failed: ${res.error}`);

      const q1Check = await prisma.questions.findUnique({ where: { id: expertMockQ1Id } });
      assert(q1Check, "Question 1 exists");
      assert.strictEqual(q1Check.status, "rejected", "Question 1 status must be rejected");
      assert.strictEqual(q1Check.rejection_reason, feedback, "Rejection reason saved");

      const bCheck = await prisma.mock_submission_buckets.findUnique({ where: { id: expertBucketId } });
      assert(bCheck, "Bucket exists");
      assert(
        bCheck.status === "partially_reviewed" || bCheck.status === "partially_rejected",
        `Bucket status must reflect partial review, got: ${bCheck.status}`
      );
    });

    await test("11. Admin approves Question 2 individually", async () => {
      const res = await BucketService.reviewQuestion(adminContext, {
        bucketId: expertBucketId,
        questionId: expertMockQ2Id,
        action: "approved"
      });

      assert(res.success, `Approval failed: ${res.error}`);

      const q2Check = await prisma.questions.findUnique({ where: { id: expertMockQ2Id } });
      assert(q2Check, "Question 2 exists");
      assert.strictEqual(q2Check.status, "approved", "Question 2 must be approved");

      const bCheck = await prisma.mock_submission_buckets.findUnique({ where: { id: expertBucketId } });
      assert(bCheck, "Bucket exists");
      assert.strictEqual(bCheck.status, "partially_rejected", "With 1 approved and 1 rejected, bucket is partially_rejected");
    });

    // ── TEST 6: Resubmission & Bulk Entire Bucket Approval ─────────────────
    await test("12. Expert corrects rejected question and resubmits bucket", async () => {
      // Expert edits rejected question
      const editRes = await QuestionService.updateQuestion(expert1Context, expertMockQ1Id, {
        statement: "Expert Mock Question #1 - Fixed Mechanics Units",
        options: [
          { option_key: "A", option_text: "10 m/s (SI Units)", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "20 m/s (SI Units)", is_correct: false, sort_order: 2 }
        ]
      });

      assert(editRes.success, `Edit failed: ${editRes.error}`);

      const q1AfterEdit = await prisma.questions.findUnique({ where: { id: expertMockQ1Id } });
      assert.strictEqual(q1AfterEdit?.status, "draft", "Status must become draft ready for resubmission");

      // Resubmit bucket
      const subRes = await BucketService.submitBucket(expert1Context, expertBucketId);
      assert(subRes.success, `Resubmission failed: ${subRes.error}`);
    });

    await test("13. Admin bulk approves entire bucket in one atomic transaction", async () => {
      const bulkRes = await BucketService.approveEntireBucket(adminContext, expertBucketId);
      assert(bulkRes.success, `Bulk approve failed: ${bulkRes.error}`);

      const bFinal = await prisma.mock_submission_buckets.findUnique({
        where: { id: expertBucketId },
        include: { questions: true }
      });

      assert(bFinal, "Bucket exists");
      assert.strictEqual(bFinal.status, "approved", "Bucket status must be approved");
      for (const q of bFinal.questions) {
        assert.strictEqual(q.status, "approved", "All questions in bucket must be approved");
      }
    });

    // ── TEST 7: Strict Quiz Session Question Ownership & Access Isolation ───
    let adminQuizQId = "";
    let expert1QuizQId = "";

    await test("14. Admin Quiz question is NEVER assigned to buckets", async () => {
      const res = await QuestionService.createQuestion(adminContext, {
        question_type: "single_choice",
        statement: "Admin Official Quiz Question - Calculus Derivative",
        language_id: lang.id,
        difficulty_id: mediumDiff.id,
        marks: 1.0,
        negative_marks: 0.25,
        options: [
          { option_key: "A", option_text: "cos(x)", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "-sin(x)", is_correct: false, sort_order: 2 }
        ],
        class_id: targetClass.id,
        subject_id: subject.id,
        session_type: "quiz" // QUIZ SESSION
      });

      assert(res.success, `Admin quiz question creation failed: ${res.error}`);
      assert.strictEqual(res.bucketId, null, "Quiz questions must return bucketId as null");
      assert.strictEqual(res.bucketCode, null, "Quiz questions must return bucketCode as null");
      adminQuizQId = res.questionId!;
      createdQuestionIds.push(adminQuizQId);

      const dbQ = await prisma.questions.findUnique({ where: { id: adminQuizQId } });
      assert(dbQ, "Question exists");
      assert.strictEqual(dbQ.bucket_id, null, "Quiz questions must NEVER have a bucket_id assigned");
      assert.strictEqual(dbQ.session_type, "quiz", "Must be quiz session");
    });

    await test("15. Admin Quiz question is strictly NEVER accessible to Experts via getQuestionById", async () => {
      const res = await QuestionService.getQuestionById(expert1Context, adminQuizQId);
      assert(!res.success, "Expert MUST NOT be able to view Admin Quiz question");
      assert(
        res.error?.includes("isolated") || res.error?.includes("Forbidden"),
        `Expected isolation/forbidden error, got: ${res.error}`
      );
    });

    await test("16. Admin Quiz question is completely excluded from Expert's getQuestionsList", async () => {
      const listRes = await QuestionService.getQuestionsList(expert1Context, {
        page: 1,
        limit: 100,
        filters: { session_type: "quiz" } as any
      });

      assert(listRes.success, "List retrieval succeeded");
      const foundAdminQ = (listRes.questions || []).find((q: any) => q.id === adminQuizQId);
      assert(!foundAdminQ, "Admin Quiz question MUST NEVER appear in Expert's questions list");
    });

    await test("17. Expert A's Quiz question is strictly isolated from Expert B", async () => {
      // Expert 1 creates a Quiz question
      const res1 = await QuestionService.createQuestion(expert1Context, {
        question_type: "single_choice",
        statement: "Expert 1 Private Quiz Question",
        language_id: lang.id,
        difficulty_id: mediumDiff.id,
        marks: 1.0,
        negative_marks: 0.25,
        options: [
          { option_key: "A", option_text: "True", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "False", is_correct: false, sort_order: 2 }
        ],
        class_id: targetClass.id,
        subject_id: subject.id,
        session_type: "quiz"
      });

      assert(res1.success, `Expert 1 quiz question creation failed: ${res1.error}`);
      expert1QuizQId = res1.questionId!;
      createdQuestionIds.push(expert1QuizQId);

      // Expert 1 can access their own Quiz question
      const selfAccess = await QuestionService.getQuestionById(expert1Context, expert1QuizQId);
      assert(selfAccess.success, "Expert 1 should be able to view their own Quiz question");

      // Expert 2 CANNOT access Expert 1's Quiz question
      const crossAccess = await QuestionService.getQuestionById(expert2Context, expert1QuizQId);
      assert(!crossAccess.success, "Expert 2 MUST NOT be able to view Expert 1's Quiz question");
      assert(
        crossAccess.error?.includes("isolated") || crossAccess.error?.includes("Forbidden"),
        `Expected isolation error, got: ${crossAccess.error}`
      );

      // Expert 2's question list does not contain Expert 1's Quiz question
      const expert2List = await QuestionService.getQuestionsList(expert2Context, {
        page: 1,
        limit: 100,
        filters: { session_type: "quiz" } as any
      });
      assert(expert2List.success, "Expert 2 list succeeded");
      const foundInExp2 = (expert2List.questions || []).find((q: any) => q.id === expert1QuizQId);
      assert(!foundInExp2, "Expert 1 Quiz question must not appear in Expert 2 list");
    });

  } finally {
    // Teardown / Cleanup
    console.log("\n  Cleaning up test fixtures...");
    for (const qId of createdQuestionIds) {
      try {
        await prisma.question_options.deleteMany({ where: { question_id: qId } });
        await prisma.question_subjects.deleteMany({ where: { question_id: qId } });
        await prisma.question_reviews.deleteMany({ where: { question_id: qId } });
        await prisma.questions.delete({ where: { id: qId } });
      } catch {}
    }
    for (const bId of createdBucketIds) {
      try {
        await prisma.mock_submission_buckets.delete({ where: { id: bId } });
      } catch {}
    }
    console.log("  Cleanup finished.\n");
  }

  console.log("==========================================================================");
  console.log(`  SUMMARY: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log("==========================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runQuestionDifficultyAndBucketTests()
  .catch((e) => {
    console.error("Test execution fatal error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

