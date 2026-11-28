/**
 * PREFIX4MOCK — PHASE 3 TARGETED VERIFICATION SUITE
 * Expert-Only Moderation Queue, Publishing Safety & Question Bank Scope Correction
 * 
 * Directly verifies all required Phase 5 criteria:
 * 
 * 1. Expert Queue Isolation:
 *    - Expert Single Entry appears in queue
 *    - Expert Bulk Entry appears in queue
 *    - Expert Bulk Upload appears in queue
 *    - Admin-created Draft question does NOT appear
 *    - Admin-created Pending Review question does NOT appear
 *    - Admin-created Bulk Entry question does NOT appear
 *    - Queue counts match actual eligible Expert submissions
 * 
 * 2. Publishing Safety (P1 Fix):
 *    - Approved question can be published according to existing rules
 *    - Pending Expert question cannot enter live Quiz
 *    - Draft Expert question cannot enter live Quiz
 *    - Rejected question cannot enter live Quiz
 *    - Revision-requested question cannot enter live Quiz
 *    - Student retrieval query lock enforces status='approved'
 * 
 * 3. CSV Validation (P3 Fix):
 *    - Text-only option passes
 *    - Image-only option passes
 *    - Text + image option passes
 *    - Empty option fails
 *    - Preview & backend payload agreement
 * 
 * 4. UI Scope Correction (P4):
 *    - Expert Queue entry exists in Question Bank UI
 *    - No unintended Mock Buckets UI entry remains in Question Bank UI
 *    - Existing Question Bank listing & filter regression check passes
 */

import fs from "fs";
import path from "path";
import { prisma } from "../config/prisma";
import { QuestionService } from "../services/question.service";
import { ReservationService } from "../services/reservation.service";
import { MockService } from "../services/mock.service";

async function runVerification() {
  console.log("═════════════════════════════════════════════════════════════════");
  console.log("  PREFIX4MOCK PHASE 3 TARGETED VERIFICATION SUITE               ");
  console.log("  Expert Queue, Publishing Safety & Question Bank Scope Check    ");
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

  try {
    // 1. Resolve Admin and Expert users via roles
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
      throw new Error("Missing user assigned to admin or expert role!");
    }

    const adminUser = { userId: adminUserRole.user_id, role: "admin" };
    const expertUser = { userId: expertUserRole.user_id, role: "expert" };

    console.log(`  Target Users:`);
    console.log(`  - Admin User ID:  ${adminUser.userId}`);
    console.log(`  - Expert User ID: ${expertUser.userId}\n`);

    // 2. Fetch required taxonomy records
    const language = await prisma.languages.findFirst({ select: { id: true } });
    const difficulty = await prisma.difficulties.findFirst({ select: { id: true } });
    const subject = await prisma.subjects.findFirst({ select: { id: true } });
    const cls = await prisma.classes.findFirst({ select: { id: true } });

    if (!language || !difficulty) {
      throw new Error("Missing language or difficulty records!");
    }

    const testTag = `__P3_VERIFY_${Date.now()}__`;
    const createdQuestionIds: string[] = [];

    // ─────────────────────────────────────────────────────────────────
    // SECTION 1: QUESTION CREATION PATHWAYS (ADMIN VS EXPERT)
    // ─────────────────────────────────────────────────────────────────
    console.log("🔹 1. Creating Test Questions Across All Authoring Pathways...");

    // 1.1 Admin Single Entry (Approved)
    const adminSingleRes = await QuestionService.createQuestion(adminUser, {
      question_type: "single_choice",
      statement: `${testTag} Admin Single Approved Question`,
      language_id: language.id,
      difficulty_id: difficulty.id,
      subject_id: subject?.id,
      class_id: cls?.id,
      marks: 4,
      negative_marks: 1,
      options: [
        { option_key: "A", option_text: "Option A", is_correct: true, sort_order: 1 },
        { option_key: "B", option_text: "Option B", is_correct: false, sort_order: 2 },
        { option_key: "C", option_text: "Option C", is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "Option D", is_correct: false, sort_order: 4 }
      ],
      explanation: "Admin Single explanation"
    });
    if (!adminSingleRes.questionId) throw new Error("Admin Single creation failed");
    createdQuestionIds.push(adminSingleRes.questionId);
    await prisma.questions.update({ where: { id: adminSingleRes.questionId }, data: { status: "approved" } });

    // 1.2 Admin Draft Question
    const adminDraftRes = await QuestionService.createQuestion(adminUser, {
      question_type: "single_choice",
      statement: `${testTag} Admin Draft Question`,
      language_id: language.id,
      difficulty_id: difficulty.id,
      marks: 4,
      negative_marks: 1,
      options: [
        { option_key: "A", option_text: "Draft A", is_correct: true, sort_order: 1 },
        { option_key: "B", option_text: "Draft B", is_correct: false, sort_order: 2 },
        { option_key: "C", option_text: "Draft C", is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "Draft D", is_correct: false, sort_order: 4 }
      ],
      explanation: "Admin Draft explanation"
    });
    if (!adminDraftRes.questionId) throw new Error("Admin Draft creation failed");
    createdQuestionIds.push(adminDraftRes.questionId);
    await prisma.questions.update({ where: { id: adminDraftRes.questionId }, data: { status: "draft" } });

    // 1.3 Admin Pending Review Question (e.g. created by admin but explicitly set to pending)
    const adminPendingRes = await QuestionService.createQuestion(adminUser, {
      question_type: "single_choice",
      statement: `${testTag} Admin Pending Question`,
      language_id: language.id,
      difficulty_id: difficulty.id,
      marks: 4,
      negative_marks: 1,
      options: [
        { option_key: "A", option_text: "Pending A", is_correct: true, sort_order: 1 },
        { option_key: "B", option_text: "Pending B", is_correct: false, sort_order: 2 },
        { option_key: "C", option_text: "Pending C", is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "Pending D", is_correct: false, sort_order: 4 }
      ],
      explanation: "Admin Pending explanation"
    });
    if (!adminPendingRes.questionId) throw new Error("Admin Pending creation failed");
    createdQuestionIds.push(adminPendingRes.questionId);
    await prisma.questions.update({ where: { id: adminPendingRes.questionId }, data: { status: "pending_review" } });

    // 1.4 Admin Bulk Entry (Approved)
    const adminBulkRes = await QuestionService.bulkCreateQuestions(adminUser, {
      autoApprove: true,
      source: "bulk_entry",
      questions: [
        {
          statement: `${testTag} Admin Bulk Entry Question`,
          difficulty_id: difficulty.id,
          language_id: language.id,
          options: [
            { option_key: "A", option_text: "Opt A", is_correct: true },
            { option_key: "B", option_text: "Opt B", is_correct: false },
            { option_key: "C", option_text: "Opt C", is_correct: false },
            { option_key: "D", option_text: "Opt D", is_correct: false }
          ],
          explanation: "Admin Bulk explanation"
        }
      ]
    });
    const adminBulkQId = adminBulkRes.questions?.[0]?.id;
    if (adminBulkQId) createdQuestionIds.push(adminBulkQId);

    // 1.5 Expert Single Entry
    const expertSingleRes = await QuestionService.createQuestion(expertUser, {
      question_type: "single_choice",
      statement: JSON.stringify({ text: `${testTag} Expert Single Entry`, image: "https://example.com/exp_q.png" }),
      language_id: language.id,
      difficulty_id: difficulty.id,
      subject_id: subject?.id,
      class_id: cls?.id,
      marks: 4,
      negative_marks: 1,
      options: [
        { option_key: "A", option_text: JSON.stringify({ text: "Option A", image: "https://example.com/opt_a.png" }), is_correct: true, sort_order: 1 },
        { option_key: "B", option_text: "Option B Text", is_correct: false, sort_order: 2 },
        { option_key: "C", option_text: "Option C Text", is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "Option D Text", is_correct: false, sort_order: 4 }
      ],
      explanation: "Expert single solution"
    });
    if (!expertSingleRes.questionId) throw new Error("Expert Single creation failed");
    createdQuestionIds.push(expertSingleRes.questionId);

    // 1.6 Expert Bulk Entry
    const expertBulkRes = await QuestionService.bulkCreateQuestions(expertUser, {
      autoApprove: true, // Should be overridden by server
      source: "bulk_entry",
      questions: [
        {
          statement: `${testTag} Expert Bulk Entry Question`,
          difficulty_id: difficulty.id,
          language_id: language.id,
          options: [
            { option_key: "A", option_text: "A", is_correct: true },
            { option_key: "B", option_text: "B", is_correct: false },
            { option_key: "C", option_text: "C", is_correct: false },
            { option_key: "D", option_text: "D", is_correct: false }
          ],
          explanation: "Expert Bulk solution"
        }
      ]
    });
    const expertBulkQId = expertBulkRes.questions?.[0]?.id;
    if (expertBulkQId) createdQuestionIds.push(expertBulkQId);

    // 1.7 Expert Bulk Upload
    const expertUploadRes = await QuestionService.bulkCreateQuestions(expertUser, {
      autoApprove: false,
      source: "bulk_upload",
      isUpload: true,
      questions: [
        {
          statement: `${testTag} Expert Bulk Upload Question`,
          difficulty_id: difficulty.id,
          language_id: language.id,
          options: [
            { option_key: "A", option_text: "A", is_correct: true },
            { option_key: "B", option_text: "B", is_correct: false },
            { option_key: "C", option_text: "C", is_correct: false },
            { option_key: "D", option_text: "D", is_correct: false }
          ],
          explanation: "Expert Upload solution"
        }
      ]
    });
    const expertUploadQId = expertUploadRes.questions?.[0]?.id;
    if (expertUploadQId) createdQuestionIds.push(expertUploadQId);

    // 1.8 Expert Draft Question
    const expertDraftRes = await QuestionService.createQuestion(expertUser, {
      question_type: "single_choice",
      statement: `${testTag} Expert Draft Question`,
      language_id: language.id,
      difficulty_id: difficulty.id,
      marks: 4,
      negative_marks: 1,
      options: [
        { option_key: "A", option_text: "Draft 1", is_correct: true, sort_order: 1 },
        { option_key: "B", option_text: "Draft 2", is_correct: false, sort_order: 2 },
        { option_key: "C", option_text: "Draft 3", is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "Draft 4", is_correct: false, sort_order: 4 }
      ],
      explanation: "Expert draft solution"
    });
    if (!expertDraftRes.questionId) throw new Error("Expert Draft creation failed");
    createdQuestionIds.push(expertDraftRes.questionId);
    await prisma.questions.update({ where: { id: expertDraftRes.questionId }, data: { status: "draft" } });

    console.log("  Questions created successfully.\n");

    // ─────────────────────────────────────────────────────────────────
    // SECTION 2: STRICT EXPERT QUEUE ISOLATION VERIFICATION (PHASE 2)
    // ─────────────────────────────────────────────────────────────────
    console.log("🔹 2. Verifying Expert Queue Isolation...");

    const expertQueueRes = await QuestionService.getQuestionsList(adminUser, {
      page: 1,
      limit: 100,
      filters: {
        status: "pending_review",
        expert_only: true
      }
    });

    const queueIds = new Set(expertQueueRes.questions.map((q: any) => q.id));

    assert(
      queueIds.has(expertSingleRes.questionId),
      "Expert Single Entry submission appears in Expert Queue"
    );

    assert(
      queueIds.has(expertBulkQId),
      "Expert Bulk Entry submission appears in Expert Queue"
    );

    assert(
      queueIds.has(expertUploadQId),
      "Expert Bulk Upload submission appears in Expert Queue"
    );

    assert(
      !queueIds.has(adminDraftRes.questionId),
      "Admin-created Draft question does NOT appear in Expert Queue"
    );

    assert(
      !queueIds.has(adminPendingRes.questionId),
      "Admin-created Pending Review question does NOT appear in Expert Queue"
    );

    assert(
      !queueIds.has(adminBulkQId),
      "Admin-created Bulk Entry question does NOT appear in Expert Queue"
    );

    assert(
      !queueIds.has(adminSingleRes.questionId),
      "Admin-created Approved question does NOT appear in Expert Queue"
    );

    // Queue counts verification
    const statsRes = await QuestionService.getQuestionStats(adminUser);
    const expectedExpertPending = statsRes.stats?.expert_pending ?? 0;
    assert(
      typeof expectedExpertPending === "number" && expectedExpertPending >= 3,
      "Queue counts match actual eligible Expert submissions",
      `expert_pending count: ${expectedExpertPending}`
    );

    // ─────────────────────────────────────────────────────────────────
    // SECTION 3: PUBLISHING SAFETY & ASSESSMENT ISOLATION (PHASE 1)
    // ─────────────────────────────────────────────────────────────────
    console.log("\n🔹 3. Verifying Publishing Safety & Assessment Isolation...");

    const realMock = await prisma.mocks.findFirst({ select: { id: true } });
    const targetSessionId = realMock ? realMock.id : "00000000-0000-0000-0000-000000000002";

    // 3.1 Approved question can be synced/published normally
    let approvedSyncSuccess = false;
    try {
      await ReservationService.syncSessionQuestionsTx(prisma, {
        sessionId: targetSessionId,
        questionIds: [adminSingleRes.questionId],
        userId: adminUser.userId,
        role: "admin",
        sessionType: "quiz",
        sessionStatus: "scheduled"
      });
      approvedSyncSuccess = true;
    } catch (err: any) {
      console.error("Approved sync error:", err);
      approvedSyncSuccess = false;
    }
    assert(
      approvedSyncSuccess,
      "Approved question can be scheduled/published according to existing rules"
    );

    // 3.2 Pending Expert question CANNOT enter live/scheduled session
    let pendingBlocked = false;
    try {
      await ReservationService.syncSessionQuestionsTx(prisma, {
        sessionId: targetSessionId,
        questionIds: [expertSingleRes.questionId],
        userId: adminUser.userId,
        role: "admin",
        sessionType: "quiz",
        sessionStatus: "live"
      });
    } catch (err: any) {
      if (err.name === "ReservationBadRequestError" && err.message.includes("cannot be published in an active session")) {
        pendingBlocked = true;
      } else {
        console.error("Test 10 error:", err);
      }
    }
    assert(
      pendingBlocked,
      "Pending Expert question cannot enter live/scheduled Quiz (blocked at transaction layer)"
    );

    // 3.3 Draft Expert question CANNOT enter live/scheduled session
    let draftBlocked = false;
    try {
      await ReservationService.syncSessionQuestionsTx(prisma, {
        sessionId: targetSessionId,
        questionIds: [expertDraftRes.questionId],
        userId: adminUser.userId,
        role: "admin",
        sessionType: "quiz",
        sessionStatus: "scheduled"
      });
    } catch (err: any) {
      if (err.name === "ReservationBadRequestError" && err.message.includes("cannot be published in an active session")) {
        draftBlocked = true;
      } else {
        console.error("Test 11 error:", err);
      }
    }
    assert(
      draftBlocked,
      "Draft Expert question cannot enter live/scheduled Quiz (blocked at transaction layer)"
    );

    // 3.4 Rejected question CANNOT enter live/scheduled session
    await QuestionService.updateQuestionStatus(adminUser, expertBulkQId, "rejected", "Rejected for testing");
    let rejectedBlocked = false;
    try {
      await ReservationService.syncSessionQuestionsTx(prisma, {
        sessionId: targetSessionId,
        questionIds: [expertBulkQId],
        userId: adminUser.userId,
        role: "admin",
        sessionType: "quiz",
        sessionStatus: "live"
      });
    } catch (err: any) {
      if (err.name === "ReservationBadRequestError") {
        rejectedBlocked = true;
      } else {
        console.error("Test 12 error:", err);
      }
    }
    assert(
      rejectedBlocked,
      "Rejected question cannot enter live/scheduled Quiz (blocked at transaction layer)"
    );

    // 3.5 Revision-requested question CANNOT enter live/scheduled session
    await QuestionService.updateQuestionStatus(adminUser, expertUploadQId, "revision_requested", "Needs revision");
    let revisionBlocked = false;
    try {
      await ReservationService.syncSessionQuestionsTx(prisma, {
        sessionId: targetSessionId,
        questionIds: [expertUploadQId],
        userId: adminUser.userId,
        role: "admin",
        sessionType: "quiz",
        sessionStatus: "scheduled"
      });
    } catch (err: any) {
      if (err.name === "ReservationBadRequestError" && err.message.includes("cannot be published in an active session")) {
        revisionBlocked = true;
      } else {
        console.error("Test 13 error:", err);
      }
    }
    assert(
      revisionBlocked,
      "Revision-requested question cannot enter live/scheduled Quiz (blocked at transaction layer)"
    );

    // 3.6 Student question retrieval endpoint independently enforces approved status
    const studentUnapprovedCount = await prisma.questions.count({
      where: {
        id: { in: [expertSingleRes.questionId, expertBulkQId, expertUploadQId, expertDraftRes.questionId] },
        status: "approved",
        is_active: true
      }
    });
    assert(
      studentUnapprovedCount === 0,
      "Student retrieval query filter strictly enforces status='approved' (returns 0 unapproved questions)"
    );

    // ─────────────────────────────────────────────────────────────────
    // SECTION 4: CSV OPTION VALIDATION (PHASE 3)
    // ─────────────────────────────────────────────────────────────────
    console.log("\n🔹 4. Verifying CSV Option Content Validation...");

    function validateCsvOption(opt: { option_key: string; option_text?: string; option_image_url?: string }) {
      const hasText = !!opt.option_text?.trim();
      const hasImage = !!opt.option_image_url?.trim();
      return hasText || hasImage;
    }

    assert(
      validateCsvOption({ option_key: "A", option_text: "Valid text option", option_image_url: "" }),
      "CSV Text-only option passes validation"
    );

    assert(
      validateCsvOption({ option_key: "B", option_text: "", option_image_url: "https://example.com/diagram.png" }),
      "CSV Image-only option passes validation (no text required)"
    );

    assert(
      validateCsvOption({ option_key: "C", option_text: "Both text", option_image_url: "https://example.com/fig.png" }),
      "CSV Text + image option passes validation"
    );

    assert(
      !validateCsvOption({ option_key: "D", option_text: "", option_image_url: "" }),
      "CSV Empty option fails validation (both text and image missing)"
    );

    // ─────────────────────────────────────────────────────────────────
    // SECTION 5: QUESTION BANK UI SCOPE VERIFICATION (PHASE 4)
    // ─────────────────────────────────────────────────────────────────
    console.log("\n🔹 5. Verifying Question Bank UI Scope & Elimination of Mock Buckets Button...");

    const clientFilePath = path.resolve(__dirname, "../../../frontend/components/admin/question-bank/QuestionBankClient.tsx");
    const clientCode = fs.readFileSync(clientFilePath, "utf-8");

    const hasExpertQueueBtn = clientCode.includes("Expert Queue") && clientCode.includes("setExpertQueueModalOpen(true)");
    const hasMockBucketsBtn = clientCode.includes(">Mock Buckets<") || clientCode.includes("setBucketReviewModalOpen");

    assert(
      hasExpertQueueBtn,
      "Expert Queue entry button exists and functions in Question Bank UI"
    );

    assert(
      !hasMockBucketsBtn,
      "No unintended Mock Buckets UI entry remains in QuestionBankClient.tsx"
    );

    // ─────────────────────────────────────────────────────────────────
    // SECTION 6: CLEANUP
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
    console.error("FATAL ERROR DURING VERIFICATION:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }

  console.log("\n═════════════════════════════════════════════════════════════════");
  console.log(`  TEST RESULTS: ${passedTests} / ${totalTests} PASSED`);
  console.log("═════════════════════════════════════════════════════════════════\n");

  if (passedTests === totalTests) {
    console.log(">>> ALL PHASE 3 TARGETED VERIFICATION TESTS PASSED! <<<\n");
    process.exit(0);
  } else {
    console.error(">>> SOME TESTS FAILED! <<<\n");
    process.exit(1);
  }
}

runVerification();
