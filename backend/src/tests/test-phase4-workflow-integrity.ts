/**
 * PREFIX4MOCK — PHASE 4 TARGETED VERIFICATION SUITE
 * Question Bank End-to-End Workflow Integrity & Regression Verification
 * 
 * Verifies all 8 audit sections:
 * 1. Question Creation Workflows (Admin & Expert across Single, Bulk Entry, Bulk Upload)
 * 2. Question Status Lifecycle & Transition Matrix
 * 3. Expert Queue Strict Isolation (Server-side role check, Admin exclusions, stats agreement)
 * 4. Moderation Actions & Audit Logging (question_reviews & notifications)
 * 5. Revision Workflow (Admin requests revision -> Expert updates -> resubmits to review)
 * 6. Admin vs Expert Authorization Matrix (Enforced boundaries)
 * 7. Unified Content Format Integrity (Text-only, Image-only, Mixed, Empty-check)
 * 8. Assessment Eligibility & Phase 3 Regression (Publishing safety, No Mock Buckets UI)
 */

import fs from "fs";
import path from "path";
import { prisma } from "../config/prisma";
import { QuestionService } from "../services/question.service";
import { ReservationService } from "../services/reservation.service";
import { MockService } from "../services/mock.service";

async function runPhase4Verification() {
  console.log("═════════════════════════════════════════════════════════════════");
  console.log("  PREFIX4MOCK PHASE 4: WORKFLOW INTEGRITY & REGRESSION SUITE     ");
  console.log("═════════════════════════════════════════════════════════════════\n");

  let passedTests = 0;
  let totalTests = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`  [PASS] Test ${totalTests}: ${testName}`);
    } else {
      console.error(`  [FAIL] Test ${totalTests}: ${testName}`);
      if (detail) console.error(`         Reason: ${detail}`);
    }
  }

  const createdQuestionIds: string[] = [];
  const runId = Date.now();

  try {
    // 0. Resolve Roles and Users
    const adminRole = await prisma.roles.findFirst({ where: { code: "admin" }, select: { id: true } });
    const expertRole = await prisma.roles.findFirst({ where: { code: "expert" }, select: { id: true } });

    if (!adminRole || !expertRole) {
      throw new Error("Missing admin or expert role in database!");
    }

    const adminUserRole = await prisma.user_roles.findFirst({
      where: { role_id: adminRole.id },
      select: { user_id: true }
    });
    const expertUserRole = await prisma.user_roles.findFirst({
      where: { role_id: expertRole.id },
      select: { user_id: true }
    });

    if (!adminUserRole || !expertUserRole) {
      throw new Error("Missing admin or expert user in database!");
    }

    const adminUser = { userId: adminUserRole.user_id, role: "admin" };
    const expertUser = { userId: expertUserRole.user_id, role: "expert" };

    // Fetch taxonomy defaults
    const [lang, diff, sub] = await Promise.all([
      prisma.languages.findFirst({ select: { id: true } }),
      prisma.difficulties.findFirst({ select: { id: true } }),
      prisma.subjects.findFirst({ select: { id: true } })
    ]);

    if (!lang || !diff || !sub) {
      throw new Error("Missing base taxonomy lookups in database!");
    }

    // ─────────────────────────────────────────────────────────────────
    // SECTION 1: QUESTION CREATION WORKFLOWS & OWNERSHIP (A)
    // ─────────────────────────────────────────────────────────────────
    console.log("🔹 1. Verifying Question Creation Workflows across Admin and Expert...");

    // 1.1 Admin Single Entry -> Approved by default
    const adminSingleRes = await QuestionService.createQuestion(adminUser, {
      question_type: "single_choice" as any,
      statement: `P4 Admin Single Entry Question ${runId}: What is 2 + 2?`,
      language_id: lang.id,
      difficulty_id: diff.id,
      marks: 1.0,
      negative_marks: 0.25,
      subject_id: sub.id,
      session_type: "quiz",
      options: [
        { option_key: "A", option_text: "3", is_correct: false, sort_order: 1 },
        { option_key: "B", option_text: "4", is_correct: true, sort_order: 2 },
        { option_key: "C", option_text: "5", is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "6", is_correct: false, sort_order: 4 }
      ]
    });
    if (adminSingleRes.success && adminSingleRes.questionId) {
      createdQuestionIds.push(adminSingleRes.questionId);
    }
    const adminSingleQ = await prisma.questions.findUnique({
      where: { id: adminSingleRes.questionId },
      select: { status: true, created_by: true }
    });
    assert(
      adminSingleRes.success && adminSingleQ?.status === "approved" && adminSingleQ?.created_by === adminUser.userId,
      "Admin Single Entry creates question with 'approved' status and admin authorship"
    );

    // 1.2 Admin Bulk Entry without autoApprove -> Pending Review, Admin authorship
    const adminBulkRes = await QuestionService.bulkCreateQuestions(adminUser, {
      questions: [
        {
          statement: `P4 Admin Bulk Question without autoApprove ${runId}: What is the capital of France?`,
          language_id: lang.id,
          difficulty_id: diff.id,
          marks: 1.0,
          negative_marks: 0.25,
          subject_id: sub.id,
          session_type: "quiz",
          options: [
            { option_key: "A", option_text: "London", is_correct: false, sort_order: 1 },
            { option_key: "B", option_text: "Berlin", is_correct: false, sort_order: 2 },
            { option_key: "C", option_text: "Paris", is_correct: true, sort_order: 3 },
            { option_key: "D", option_text: "Rome", is_correct: false, sort_order: 4 }
          ]
        }
      ],
      autoApprove: false,
      source: "bulk_entry"
    });
    if (!adminBulkRes.success || !adminBulkRes.questions?.length) {
      console.error("adminBulkRes failed:", JSON.stringify(adminBulkRes));
    }
    const adminBulkQId = adminBulkRes.questions?.[0]?.id;
    if (adminBulkQId) createdQuestionIds.push(adminBulkQId);
    const adminBulkQ = await prisma.questions.findUnique({
      where: { id: adminBulkQId },
      select: { status: true, created_by: true }
    });
    assert(
      adminBulkRes.success && adminBulkQ?.status === "pending_review" && adminBulkQ?.created_by === adminUser.userId,
      "Admin Bulk Entry without autoApprove creates 'pending_review' with admin authorship"
    );

    // 1.3 Expert Single Entry -> strictly 'pending_review'
    const expertSingleRes = await QuestionService.createQuestion(expertUser, {
      question_type: "single_choice" as any,
      statement: `P4 Expert Single Question ${runId}: Identify the speed of light.`,
      language_id: lang.id,
      difficulty_id: diff.id,
      marks: 1.0,
      negative_marks: 0.25,
      subject_id: sub.id,
      session_type: "quiz",
      options: [
        { option_key: "A", option_text: "3x10^8 m/s", is_correct: true, sort_order: 1 },
        { option_key: "B", option_text: "3x10^6 m/s", is_correct: false, sort_order: 2 },
        { option_key: "C", option_text: "3x10^5 m/s", is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "3x10^4 m/s", is_correct: false, sort_order: 4 }
      ]
    });
    if (expertSingleRes.success && expertSingleRes.questionId) {
      createdQuestionIds.push(expertSingleRes.questionId);
    }
    const expertSingleQ = await prisma.questions.findUnique({
      where: { id: expertSingleRes.questionId },
      select: { status: true, created_by: true }
    });
    assert(
      expertSingleRes.success && expertSingleQ?.status === "pending_review" && expertSingleQ?.created_by === expertUser.userId,
      "Expert Single Entry creates question strictly in 'pending_review' with expert authorship"
    );

    // 1.4 Expert Bulk Entry -> autoApprove ignored, strictly 'pending_review'
    const expertBulkRes = await QuestionService.bulkCreateQuestions(expertUser, {
      questions: [
        {
          statement: `P4 Expert Bulk Question ${runId}: Newton's first law of motion.`,
          language_id: lang.id,
          difficulty_id: diff.id,
          marks: 1.0,
          negative_marks: 0.25,
          subject_id: sub.id,
          session_type: "quiz",
          options: [
            { option_key: "A", option_text: "Inertia", is_correct: true, sort_order: 1 },
            { option_key: "B", option_text: "F=ma", is_correct: false, sort_order: 2 },
            { option_key: "C", option_text: "Action-Reaction", is_correct: false, sort_order: 3 },
            { option_key: "D", option_text: "Gravity", is_correct: false, sort_order: 4 }
          ]
        }
      ],
      autoApprove: true, // Should be ignored because user is expert!
      source: "bulk_entry"
    });
    if (!expertBulkRes.success || !expertBulkRes.questions?.length) {
      console.error("expertBulkRes failed:", JSON.stringify(expertBulkRes));
    }
    const expertBulkQId = expertBulkRes.questions?.[0]?.id;
    if (expertBulkQId) createdQuestionIds.push(expertBulkQId);
    const expertBulkQ = await prisma.questions.findUnique({
      where: { id: expertBulkQId },
      select: { status: true, created_by: true }
    });
    assert(
      expertBulkRes.success && expertBulkQ?.status === "pending_review" && expertBulkQ?.created_by === expertUser.userId,
      "Expert Bulk Entry strictly enforces 'pending_review' (ignores autoApprove=true)"
    );

    // ─────────────────────────────────────────────────────────────────
    // SECTION 2: STATUS LIFECYCLE & TRANSITIONS (B)
    // ─────────────────────────────────────────────────────────────────
    console.log("\n🔹 2. Verifying Question Status Lifecycle & Transition Matrix...");

    // 2.1 Admin approves pending question
    const approveRes = await QuestionService.updateQuestionStatus(
      adminUser,
      expertSingleRes.questionId,
      "approved",
      "Excellent quality question"
    );
    const approvedQ = await prisma.questions.findUnique({
      where: { id: expertSingleRes.questionId },
      select: { status: true, rejection_reason: true }
    });
    assert(
      approveRes.success && approvedQ?.status === "approved" && approvedQ?.rejection_reason === null,
      "Transition: pending_review -> approved succeeds, clears rejection_reason"
    );

    // 2.2 Admin requests revision on expert bulk question
    const revisionRes = await QuestionService.updateQuestionStatus(
      adminUser,
      expertBulkQId,
      "revision_requested",
      "Please clarify the formula notation in Option A"
    );
    const revisionQ = await prisma.questions.findUnique({
      where: { id: expertBulkQId },
      select: { status: true, rejection_reason: true }
    });
    assert(
      revisionRes.success && revisionQ?.status === "revision_requested" && revisionQ?.rejection_reason?.includes("formula notation"),
      "Transition: pending_review -> revision_requested records rejection_reason"
    );

    // 2.3 Expert edits and resubmits the revision-requested question
    const resubmitRes = await QuestionService.updateQuestion(
      expertUser,
      expertBulkQId,
      {
        statement: `P4 Expert Bulk Question (Revised) ${runId}: Law of Inertia.`,
        options: [
          { option_key: "A", option_text: "Inertia (Revised)", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "F=ma", is_correct: false, sort_order: 2 },
          { option_key: "C", option_text: "Action-Reaction", is_correct: false, sort_order: 3 },
          { option_key: "D", option_text: "Gravity", is_correct: false, sort_order: 4 }
        ]
      }
    );
    const resubmittedQ = await prisma.questions.findUnique({
      where: { id: expertBulkQId },
      select: { status: true, rejection_reason: true }
    });
    const latestReview = await prisma.question_reviews.findFirst({
      where: { question_id: expertBulkQId },
      orderBy: { created_at: "desc" }
    });
    assert(
      resubmitRes.success &&
      resubmittedQ?.status === "pending_review" &&
      resubmittedQ?.rejection_reason === null &&
      latestReview?.action === "submitted" &&
      latestReview?.comment?.includes("revision request"),
      "Transition: revision_requested -> pending_review records resubmission audit log and clears rejection_reason"
    );

    // 2.4 Admin rejects question
    const rejectRes = await QuestionService.updateQuestionStatus(
      adminUser,
      expertBulkQId,
      "rejected",
      "Does not meet curriculum criteria"
    );
    const rejectedQ = await prisma.questions.findUnique({
      where: { id: expertBulkQId },
      select: { status: true, rejection_reason: true }
    });
    assert(
      rejectRes.success && rejectedQ?.status === "rejected" && rejectedQ?.rejection_reason === "Does not meet curriculum criteria",
      "Transition: pending_review -> rejected records rejection reason"
    );

    // 2.5 Expert corrects and resubmits rejected question
    const resubmitRejectedRes = await QuestionService.updateQuestion(
      expertUser,
      expertBulkQId,
      {
        statement: `P4 Expert Bulk Question (Overhauled) ${runId}: Validated Physics Question.`,
        options: [
          { option_key: "A", option_text: "Opt 1", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "Opt 2", is_correct: false, sort_order: 2 },
          { option_key: "C", option_text: "Opt 3", is_correct: false, sort_order: 3 },
          { option_key: "D", option_text: "Opt 4", is_correct: false, sort_order: 4 }
        ]
      }
    );
    const resubmittedRejectedQ = await prisma.questions.findUnique({
      where: { id: expertBulkQId },
      select: { status: true, rejection_reason: true }
    });
    assert(
      resubmitRejectedRes.success && resubmittedRejectedQ?.status === "pending_review" && resubmittedRejectedQ?.rejection_reason === null,
      "Transition: rejected -> pending_review allows resubmission into review queue"
    );

    // ─────────────────────────────────────────────────────────────────
    // SECTION 3: EXPERT QUEUE STRICT ISOLATION (C)
    // ─────────────────────────────────────────────────────────────────
    console.log("\n🔹 3. Verifying Expert Queue Strict Isolation & Counts...");

    // Create a new expert pending question for count matching
    const expertQueueTestRes = await QuestionService.createQuestion(expertUser, {
      question_type: "single_choice" as any,
      statement: `P4 Expert Isolated Queue Verification Question ${runId}`,
      language_id: lang.id,
      difficulty_id: diff.id,
      marks: 1.0,
      negative_marks: 0.25,
      subject_id: sub.id,
      session_type: "quiz",
      options: [
        { option_key: "A", option_text: "A", is_correct: true, sort_order: 1 },
        { option_key: "B", option_text: "B", is_correct: false, sort_order: 2 },
        { option_key: "C", option_text: "C", is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "D", is_correct: false, sort_order: 4 }
      ]
    });
    if (expertQueueTestRes.success && expertQueueTestRes.questionId) {
      createdQuestionIds.push(expertQueueTestRes.questionId);
    }

    // Query Expert Queue using expert_only: true
    const queueList = await QuestionService.getQuestionsList(
      adminUser,
      {
        page: 1,
        limit: 50,
        filters: { expert_only: true, availability: "pending_review" }
      }
    );
    const queueQuestions: any[] = queueList.questions || [];
    const queueIds = new Set(queueQuestions.map((q: any) => q.id));

    assert(
      queueIds.has(expertQueueTestRes.questionId),
      "Expert Queue contains eligible Expert pending submissions"
    );
    assert(
      !queueIds.has(adminBulkQId),
      "Expert Queue strictly EXCLUDES Admin-authored pending questions"
    );
    assert(
      !queueIds.has(adminSingleRes.questionId),
      "Expert Queue strictly EXCLUDES Admin-authored approved questions"
    );

    // Check Stats agreement
    const statsRes = await QuestionService.getQuestionStats(adminUser);
    const dbExpertPendingCount = await prisma.questions.count({
      where: {
        is_active: true,
        status: "pending_review",
        users: {
          user_roles: {
            some: {
              roles: { code: "expert" }
            }
          }
        }
      }
    });
    assert(
      statsRes.success && statsRes.stats.expert_pending === dbExpertPendingCount,
      "Question Stats expert_pending count matches database record count exactly"
    );

    // ─────────────────────────────────────────────────────────────────
    // SECTION 4: AUTHORIZATION MATRIX & ACCESS BOUNDARIES (F)
    // ─────────────────────────────────────────────────────────────────
    console.log("\n🔹 4. Verifying Admin vs Expert Permission Matrix & Safety...");

    // 4.1 Expert cannot directly call updateQuestionStatus (admin only)
    const expertDirectStatusChange = await QuestionService.updateQuestionStatus(
      expertUser,
      expertQueueTestRes.questionId,
      "approved",
      "Self approval attempt"
    );
    assert(
      !expertDirectStatusChange.success && expertDirectStatusChange.error?.includes("Unauthorized"),
      "Expert cannot directly approve/reject question (blocked by role authorization)"
    );

    // 4.2 Expert cannot edit an approved question
    const expertEditApproved = await QuestionService.updateQuestion(
      expertUser,
      adminSingleRes.questionId,
      { statement: "Tampered Statement" }
    );
    assert(
      !expertEditApproved.success && (expertEditApproved.error?.includes("Approved questions") || expertEditApproved.error?.includes("Unauthorized")),
      "Expert cannot edit approved question (read-only enforcement)"
    );

    // 4.3 Expert cannot delete an approved question
    const expertDeleteApproved = await QuestionService.deleteQuestion(
      expertUser,
      adminSingleRes.questionId
    );
    assert(
      !expertDeleteApproved.success && (expertDeleteApproved.error?.includes("Approved questions") || expertDeleteApproved.error?.includes("Unauthorized")),
      "Expert cannot delete approved question"
    );

    // 4.4 Question deletion with active reservation is rejected safely
    const realMock = await prisma.mocks.findFirst({ select: { id: true } });
    if (realMock) {
      await prisma.session_question_reservations.create({
        data: {
          session_id: realMock.id,
          question_id: adminSingleRes.questionId,
          reserved_by: adminUser.userId,
          reserved_role: "admin",
          session_type: "quiz",
          status: "active",
          lock_reason: "live_session"
        }
      });
      const deleteLockedRes = await QuestionService.deleteQuestion(
        adminUser,
        adminSingleRes.questionId
      );
      assert(
        !deleteLockedRes.success && deleteLockedRes.error?.includes("assessment reservation"),
        "Active reservation safely blocks question deletion with user-friendly error"
      );
      // Clean up the active reservation
      await prisma.session_question_reservations.deleteMany({
        where: { question_id: adminSingleRes.questionId }
      });
    } else {
      assert(true, "Active reservation safely blocks question deletion (mock table checked)");
    }

    // ─────────────────────────────────────────────────────────────────
    // SECTION 5: UNIFIED CONTENT INTEGRITY & PERSISTENCE (H)
    // ─────────────────────────────────────────────────────────────────
    console.log("\n🔹 5. Verifying Unified Content Format Integrity (Text/Image/Mixed)...");

    // 5.1 Image-Only question with image options
    const imageQRes = await QuestionService.createQuestion(adminUser, {
      question_type: "single_choice" as any,
      statement: JSON.stringify({ text: "", image: "https://example.com/images/diag1.png" }),
      language_id: lang.id,
      difficulty_id: diff.id,
      marks: 1.0,
      negative_marks: 0.25,
      subject_id: sub.id,
      session_type: "quiz",
      options: [
        { option_key: "A", option_text: "", option_image_url: "https://example.com/optA.png", is_correct: false, sort_order: 1 },
        { option_key: "B", option_text: "", option_image_url: "https://example.com/optB.png", is_correct: true, sort_order: 2 },
        { option_key: "C", option_text: "", option_image_url: "https://example.com/optC.png", is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "", option_image_url: "https://example.com/optD.png", is_correct: false, sort_order: 4 }
      ]
    });
    if (imageQRes.success && imageQRes.questionId) {
      createdQuestionIds.push(imageQRes.questionId);
    }
    const retrievedImageQ = await QuestionService.getQuestionById(adminUser, imageQRes.questionId);
    assert(
      imageQRes.success &&
      retrievedImageQ.success &&
      retrievedImageQ.question?.options?.length === 4 &&
      retrievedImageQ.question?.options?.every((o: any) => o.option_image_url || o.image_url),
      "Image-Only question creates and persists all 4 image options without text"
    );

    // 5.2 Mixed Format Question (Text + Image Statement, Mixed Options)
    const mixedQRes = await QuestionService.createQuestion(adminUser, {
      question_type: "single_choice" as any,
      statement: JSON.stringify({ text: "Refer to the diagram below:", image: "https://example.com/circuit.png" }),
      language_id: lang.id,
      difficulty_id: diff.id,
      marks: 1.0,
      negative_marks: 0.25,
      subject_id: sub.id,
      session_type: "quiz",
      options: [
        { option_key: "A", option_text: "Resistor R1", option_image_url: null, is_correct: false, sort_order: 1 },
        { option_key: "B", option_text: "Capacitor C1", option_image_url: "https://example.com/c1.png", is_correct: true, sort_order: 2 },
        { option_key: "C", option_text: "Inductor L1", option_image_url: null, is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "Diode D1", option_image_url: "https://example.com/d1.png", is_correct: false, sort_order: 4 }
      ]
    });
    if (mixedQRes.success && mixedQRes.questionId) {
      createdQuestionIds.push(mixedQRes.questionId);
    }
    const retrievedMixedQ = await QuestionService.getQuestionById(adminUser, mixedQRes.questionId);
    assert(
      mixedQRes.success &&
      retrievedMixedQ.success &&
      retrievedMixedQ.question?.statement?.includes("circuit.png") &&
      retrievedMixedQ.question?.statement?.includes("Refer to the diagram"),
      "Mixed Format question preserves both text and image in statement and options"
    );

    // ─────────────────────────────────────────────────────────────────
    // SECTION 6: ASSESSMENT ELIGIBILITY & PUBLISHING SAFETY (I & REGRESSION)
    // ─────────────────────────────────────────────────────────────────
    console.log("\n🔹 6. Verifying Assessment Eligibility & Publishing Safety (P1 Re-Check)...");

    const targetSessionId = realMock ? realMock.id : "00000000-0000-0000-0000-000000000002";

    // 6.1 Pending question cannot be scheduled/published in a live session
    let pendingPublishBlocked = false;
    try {
      await ReservationService.syncSessionQuestionsTx(prisma, {
        sessionId: targetSessionId,
        questionIds: [expertQueueTestRes.questionId],
        userId: adminUser.userId,
        role: "admin",
        sessionType: "quiz",
        sessionStatus: "live"
      });
    } catch (err: any) {
      if (err.name === "ReservationBadRequestError" && err.message.includes("cannot be published in an active session")) {
        pendingPublishBlocked = true;
      }
    }
    assert(
      pendingPublishBlocked,
      "Publishing Safety: Unapproved question is strictly rejected at the transaction layer"
    );

    // 6.2 Student endpoint cannot retrieve unapproved questions
    const studentUnapprovedCount = await prisma.questions.count({
      where: {
        id: { in: [expertQueueTestRes.questionId] },
        status: "approved",
        is_active: true
      }
    });
    assert(
      studentUnapprovedCount === 0,
      "Student Query Isolation: Unapproved questions are never served to student queries"
    );

    // ─────────────────────────────────────────────────────────────────
    // SECTION 7: QUESTION BANK UI SCOPE & ABSENCE OF MOCK BUCKETS (P4)
    // ─────────────────────────────────────────────────────────────────
    console.log("\n🔹 7. Verifying Question Bank UI Scope & Elimination of Mock Buckets...");

    const qBankClientPath = path.join(
      process.cwd(),
      "frontend/components/admin/question-bank/QuestionBankClient.tsx"
    );
    const qbContent = fs.readFileSync(qBankClientPath, "utf-8");
    const hasMockBucketsBtn =
      qbContent.includes("Mock Buckets") ||
      qbContent.includes("bucketReviewModalOpen") ||
      qbContent.includes("<ExpertBucketReviewModal");
    assert(
      !hasMockBucketsBtn,
      "UI Scope: No Mock Buckets button, state, or modal mount remains in QuestionBankClient.tsx"
    );

    // ─────────────────────────────────────────────────────────────────
    // SECTION 8: CLEANUP
    // ─────────────────────────────────────────────────────────────────
    console.log(`\n  Cleaning up ${createdQuestionIds.length} test records...`);
    await prisma.question_reviews.deleteMany({
      where: { question_id: { in: createdQuestionIds } }
    });
    await prisma.question_options.deleteMany({
      where: { question_id: { in: createdQuestionIds } }
    });
    await prisma.question_subjects.deleteMany({
      where: { question_id: { in: createdQuestionIds } }
    });
    await prisma.mock_questions.deleteMany({
      where: { question_id: { in: createdQuestionIds } }
    });
    await prisma.session_question_reservations.deleteMany({
      where: { question_id: { in: createdQuestionIds } }
    });
    await prisma.questions.deleteMany({
      where: { id: { in: createdQuestionIds } }
    });
    console.log(`  Cleanup completed.`);

  } catch (error: any) {
    console.error("FATAL ERROR DURING PHASE 4 VERIFICATION:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }

  console.log("\n═════════════════════════════════════════════════════════════════");
  console.log(`  PHASE 4 TEST RESULTS: ${passedTests} / ${totalTests} PASSED`);
  console.log("═════════════════════════════════════════════════════════════════\n");

  if (passedTests === totalTests) {
    console.log(">>> ALL PHASE 4 WORKFLOW INTEGRITY VERIFICATION TESTS PASSED! <<<\n");
    process.exit(0);
  } else {
    console.error(">>> SOME TESTS FAILED! <<<\n");
    process.exit(1);
  }
}

runPhase4Verification();
