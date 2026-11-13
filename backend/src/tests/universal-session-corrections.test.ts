/**
 * PREFIX4MOCK — UNIVERSAL SESSION BUILDER PHASE 3 FINAL CORRECTIONS & LIVE SESSION ANALYTICS UNIFICATION
 * Comprehensive Automated Verification Suite
 */

import http from "http";
import crypto from "crypto";
import { createApp } from "../app";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { QuizKeyService } from "../services/quiz-key.service";

let server: http.Server;
let baseUrl: string;
let passed = 0;
let failed = 0;

function check(cond: boolean, name: string, detail?: any) {
  if (cond) {
    console.log(`  \x1b[32mPASS\x1b[0m: ${name}`);
    passed++;
  } else {
    console.error(
      `  \x1b[31mFAIL\x1b[0m: ${name}`,
      detail !== undefined ? JSON.stringify(detail) : ""
    );
    failed++;
  }
}

async function apiReq(
  method: string,
  endpoint: string,
  token?: string,
  body?: any
): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, baseUrl);
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    let rawPayload: string | undefined;
    if (body !== undefined) {
      rawPayload = JSON.stringify(body);
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = String(Buffer.byteLength(rawPayload));
    }

    const req = http.request(url, { method, headers }, (res) => {
      let raw = "";
      res.on("data", (chunk) => (raw += chunk));
      res.on("end", () => {
        try {
          resolve({ status: res.statusCode || 500, body: JSON.parse(raw) });
        } catch {
          resolve({ status: res.statusCode || 500, body: raw });
        }
      });
    });
    req.on("error", reject);
    if (rawPayload) req.write(rawPayload);
    req.end();
  });
}

async function runTests() {
  console.log("\n==========================================================================");
  console.log(" UNIVERSAL SESSION BUILDER: PHASE 3 FINAL CORRECTIONS & ANALYTICS UNIFICATION");
  console.log("==========================================================================\n");

  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const port = (server.address() as any).port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });

  const stamp = Date.now();
  const createdUserIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdQuestionIds: string[] = [];

  const roles = await prisma.roles.findMany({
    where: { code: { in: ["admin", "expert", "student"] } },
  });
  const roleMap = new Map(roles.map((r) => [r.code, r.id]));

  const createTestUser = async (
    roleName: "admin" | "expert" | "student",
    prefix: string,
    displayName: string
  ) => {
    const uid = crypto.randomUUID();
    const email = `${prefix}.${stamp}@prefix4mock.test`;
    await prisma.public_users.create({
      data: {
        id: uid,
        email,
        account_status: "active",
        onboarding_completed: true,
      },
    });
    await prisma.user_profiles.create({
      data: {
        user_id: uid,
        display_name: displayName,
        first_name: displayName.split(" ")[0] || "Test",
        last_name: displayName.split(" ")[1] || "User",
        onboarding_completed: true,
      },
    });
    const rid = roleMap.get(roleName);
    if (rid) {
      await prisma.user_roles.create({ data: { user_id: uid, role_id: rid } });
    }
    if (roleName === "expert") {
      await prisma.expert_profiles.create({
        data: {
          user_id: uid,
          qualification: "PhD",
          designation: "Subject Expert",
          verification_status: "verified" as any,
        },
      });
    }
    const sess = await SessionService.createSession(
      {
        id: uid,
        email,
        role: roleName,
        accountStatus: "active",
        onboardingCompleted: true,
      },
      { headers: { "user-agent": "Phase3-Corr-Suite/1.0" } } as any
    );
    createdUserIds.push(uid);
    if (sess.sessionId) createdSessionIds.push(sess.sessionId);
    return { id: uid, email, token: sess.accessToken };
  };

  console.log("1. Setting up synthetic test accounts & questions...");
  const adminUser = await createTestUser("admin", "corr_admin", "Correction Admin");
  const expertUser1 = await createTestUser("expert", "corr_exp1", "Correction Expert 1");
  const expertUser2 = await createTestUser("expert", "corr_exp2", "Correction Expert 2");
  const studentUser = await createTestUser("student", "corr_stud", "Correction Student");

  // Fetch taxonomy IDs
  const lang = await prisma.languages.findFirst({ select: { id: true } });
  const diff = await prisma.difficulties.findFirst({ select: { id: true } });
  const classObj = await prisma.classes.findFirst({ select: { id: true } });
  const subjectObj = await prisma.subjects.findFirst({ select: { id: true } });
  const examCatObj = await prisma.exam_categories.findFirst({ select: { id: true } });

  if (!lang || !diff) {
    throw new Error("Database missing seeded languages or difficulties.");
  }

  // Create 40 synthetic questions
  for (let i = 1; i <= 40; i++) {
    const q = await prisma.questions.create({
      data: {
        question_code: `CORRQ-${stamp}-${i}`,
        statement: `Synthetic Correction Question #${i} (${stamp})`,
        question_type: "single_choice",
        marks: 1.0,
        negative_marks: 0.33,
        language_id: lang.id,
        difficulty_id: diff.id,
        created_by: adminUser.id,
        status: "approved",
        session_type: "mock",
        question_options: {
          create: [
            { option_key: "A", option_text: "Option A", is_correct: true },
            { option_key: "B", option_text: "Option B", is_correct: false },
          ],
        },
      },
    });
    createdQuestionIds.push(q.id);
  }
  check(createdQuestionIds.length === 40, "Created 40 synthetic test questions");

  try {
    // ═════════════════════════════════════════════════════════════════════
    // TASK 1: QUIZ ENTRY KEY: UI, BACKEND & SECURITY VERIFICATION
    // ═════════════════════════════════════════════════════════════════════
    console.log("\n[TASK 1] Testing Quiz Entry Key Generation, Storage & Security...");

    // 1.1 Draft Creation should NOT generate entry key
    const draftRes = await apiReq("POST", "/api/admin/mocks/draft", adminUser.token, {
      title: `Draft Quiz Session - ${stamp}`,
      session_type: "quiz",
      class_id: classObj?.id,
      subject_id: subjectObj?.id,
      exam_category_id: examCatObj?.id,
    });
    check(draftRes.status === 200 || draftRes.status === 201, "Admin creates Quiz Draft", draftRes.body);
    const quizDraftId = draftRes.body?.data?.mock?.id || draftRes.body?.data?.id;

    // Verify no entry key exists in DB for draft
    const dbKeyDraft = await prisma.quiz_entry_keys.findUnique({ where: { mock_id: quizDraftId } });
    check(dbKeyDraft === null, "Draft quiz does NOT generate Quiz Entry Key in DB");

    // 1.2 Reserve 3 questions for quiz
    const reserveQuizRes = await apiReq(
      "POST",
      `/api/admin/mocks/${quizDraftId}/questions/reserve`,
      adminUser.token,
      { question_ids: createdQuestionIds.slice(0, 3) }
    );
    check(reserveQuizRes.status === 200, "Reserve 3 questions for Quiz draft");

    // 1.3 Publish Quiz Session -> Automatically generates 4-character entry key
    const publishQuizRes = await apiReq(
      "PUT",
      `/api/admin/mocks/${quizDraftId}`,
      adminUser.token,
      {
        title: `Published Quiz Session - ${stamp}`,
        session_type: "quiz",
        status: "scheduled",
        start_time: new Date(Date.now() + 86400000).toISOString(),
        end_time: new Date(Date.now() + 90000000).toISOString(),
        duration_mins: 60,
        venue_location: "Dhaka City College, Dhanmondi, Dhaka - 1205",
      }
    );
    check(publishQuizRes.status === 200, "Publish Quiz Session", publishQuizRes.body);
    const publishedKey = publishQuizRes.body?.data?.mock?.quiz_key || publishQuizRes.body?.data?.quiz_key;
    check(
      typeof publishedKey === "string" && publishedKey.length === 4 && /^[0-9A-Z]{4}$/.test(publishedKey),
      `Quiz Entry Key is 4-char uppercase alphanumeric: "${publishedKey}"`
    );

    // 1.4 Admin retrieves Quiz Entry Key via /api/admin/mocks/:id/entry-key
    const adminGetKeyRes = await apiReq("GET", `/api/admin/mocks/${quizDraftId}/entry-key`, adminUser.token);
    check(adminGetKeyRes.status === 200, "Admin can retrieve Quiz Entry Key");
    check(
      adminGetKeyRes.body.data?.entryKey === publishedKey,
      "Retrieved key matches published key"
    );

    // 1.5 Student attempts to access /entry-key -> Forbidden (403)
    const studentGetKeyRes = await apiReq("GET", `/api/admin/mocks/${quizDraftId}/entry-key`, studentUser.token);
    check(studentGetKeyRes.status === 403, "Student cannot access Admin entry-key endpoint (403 Forbidden)");

    // 1.6 Expert creates and publishes their own Quiz Session
    const expertQuizDraft = await apiReq("POST", "/api/expert/mocks/draft", expertUser1.token, {
      title: `Expert 1 Quiz Session - ${stamp}`,
      session_type: "quiz",
      class_id: classObj?.id,
      subject_id: subjectObj?.id,
    });
    const expertQuizId = expertQuizDraft.body?.data?.mock?.id || expertQuizDraft.body?.data?.id;

    await apiReq("POST", `/api/expert/mocks/${expertQuizId}/questions/reserve`, expertUser1.token, {
      question_ids: createdQuestionIds.slice(3, 6),
    });

    const expertPublishRes = await apiReq("PUT", `/api/expert/mocks/${expertQuizId}`, expertUser1.token, {
      title: `Expert 1 Published Quiz - ${stamp}`,
      session_type: "quiz",
      status: "scheduled",
      start_time: new Date(Date.now() + 86400000).toISOString(),
      end_time: new Date(Date.now() + 90000000).toISOString(),
      duration_mins: 45,
      venue_location: "Chittagong University Campus",
    });
    check(expertPublishRes.status === 200, "Expert publishes Quiz Session directly (no admin approval required)");
    const expertQuizKey = expertPublishRes.body?.data?.mock?.quiz_key || expertPublishRes.body?.data?.quiz_key;
    check(
      typeof expertQuizKey === "string" && expertQuizKey.length === 4,
      `Expert Quiz generated 4-char key: "${expertQuizKey}"`
    );

    // 1.7 Owning Expert can retrieve key
    const expertOwnKeyRes = await apiReq("GET", `/api/expert/mocks/${expertQuizId}/entry-key`, expertUser1.token);
    check(expertOwnKeyRes.status === 200, "Owning Expert retrieves their Quiz Entry Key");
    check(expertOwnKeyRes.body.data?.entryKey === expertQuizKey, "Expert retrieved key matches");

    // 1.8 Another Expert (Expert 2) attempts to access Expert 1's key -> 403 Forbidden
    const expert2AttemptRes = await apiReq("GET", `/api/expert/mocks/${expertQuizId}/entry-key`, expertUser2.token);
    check(
      expert2AttemptRes.status === 403,
      "Unauthorized Expert cannot access another Expert's Quiz Entry Key (403 Forbidden)"
    );

    // 1.9 Regenerate Key: Expert regenerates key for Quiz session
    const oldKey = expertQuizKey;
    const regenRes = await apiReq(
      "POST",
      `/api/expert/mocks/${expertQuizId}/regenerate-entry-key`,
      expertUser1.token
    );
    check(regenRes.status === 200, "Expert regenerates Quiz Entry Key", regenRes.body);
    const newKey = regenRes.body.data?.entryKey;
    check(
      typeof newKey === "string" && newKey.length === 4 && newKey !== oldKey,
      `New active key generated: "${newKey}" (different from old: "${oldKey}")`
    );

    // 1.10 Invalidation Verification: Old key fails verifyKey, New key passes
    const oldVerify = await QuizKeyService.verifyKey(expertQuizId, oldKey, studentUser.id, "127.0.0.1");
    check(oldVerify.valid === false, "Old Quiz Entry Key is IMMEDIATELY INVALIDATED");

    const newVerify = await QuizKeyService.verifyKey(expertQuizId, newKey, studentUser.id, "127.0.0.1");
    check(newVerify.valid === true, "New Quiz Entry Key is active and verified successfully");

    // 1.11 Mock Session never generates Quiz Entry Key
    const mockDraftRes = await apiReq("POST", "/api/admin/mocks/draft", adminUser.token, {
      title: `Admin Mock Session - ${stamp}`,
      session_type: "mock",
      class_id: classObj?.id,
      subject_id: subjectObj?.id,
    });
    const adminMockId = mockDraftRes.body?.data?.mock?.id || mockDraftRes.body?.data?.id;
    await apiReq("POST", `/api/admin/mocks/${adminMockId}/questions/reserve`, adminUser.token, {
      question_ids: createdQuestionIds.slice(6, 16),
    });
    const publishMockRes = await apiReq("PUT", `/api/admin/mocks/${adminMockId}`, adminUser.token, {
      title: `Published Admin Mock - ${stamp}`,
      session_type: "mock",
      status: "scheduled",
      start_time: new Date(Date.now() + 86400000).toISOString(),
      end_time: new Date(Date.now() + 90000000).toISOString(),
      duration_mins: 60,
    });
    check(publishMockRes.status === 200, "Publish Mock Session");
    check(
      publishMockRes.body?.data?.mock?.quiz_key === undefined || publishMockRes.body?.data?.mock?.quiz_key === null,
      "Mock session does NOT generate or return Quiz Entry Key"
    );

    const mockKeyRes = await apiReq("GET", `/api/admin/mocks/${adminMockId}/entry-key`, adminUser.token);
    check(
      mockKeyRes.status === 400 || mockKeyRes.status === 404,
      "Entry key endpoint correctly rejects Mock sessions (400)"
    );

    // ═════════════════════════════════════════════════════════════════════
    // TASK 2: UNIVERSAL SESSIONS: UNIFIED SESSIONS & FILTERS
    // ═════════════════════════════════════════════════════════════════════
    console.log("\n[TASK 2] Testing Universal Sessions (Unified list & Session Type filter)...");

    // 2.1 Admin Universal Sessions: session_type = 'all'
    const adminAllRes = await apiReq("GET", "/api/admin/mocks?session_type=all&limit=50", adminUser.token);
    check(adminAllRes.status === 200, "Admin queries Universal Sessions (session_type=all)");
    const allMocksList = adminAllRes.body.data?.mocks || [];
    const hasMock = allMocksList.some((m: any) => m.session_type === "mock");
    const hasQuiz = allMocksList.some((m: any) => m.session_type === "quiz");
    check(hasMock && hasQuiz, "Universal Sessions list contains BOTH Mock and Quiz sessions");
    check(
      typeof adminAllRes.body.data?.tabCounts?.mockCount === "number" &&
      typeof adminAllRes.body.data?.tabCounts?.quizCount === "number",
      "tabCounts accurately returns both mockCount and quizCount"
    );

    // 2.2 Admin Filter: session_type = 'mock'
    const adminMockOnlyRes = await apiReq("GET", "/api/admin/mocks?session_type=mock&limit=50", adminUser.token);
    check(adminMockOnlyRes.status === 200, "Admin queries Mock-only sessions");
    const mockOnlyList = adminMockOnlyRes.body.data?.mocks || [];
    const onlyMocks = mockOnlyList.every((m: any) => m.session_type === "mock");
    check(onlyMocks && mockOnlyList.length > 0, "session_type=mock strictly returns only Mock sessions");

    // 2.3 Admin Filter: session_type = 'quiz'
    const adminQuizOnlyRes = await apiReq("GET", "/api/admin/mocks?session_type=quiz&limit=50", adminUser.token);
    check(adminQuizOnlyRes.status === 200, "Admin queries Quiz-only sessions");
    const quizOnlyList = adminQuizOnlyRes.body.data?.mocks || [];
    const onlyQuizzes = quizOnlyList.every((m: any) => m.session_type === "quiz");
    check(onlyQuizzes && quizOnlyList.length > 0, "session_type=quiz strictly returns only Quiz sessions");

    // 2.4 Creator Scope Filter: creator_scope = 'mine' vs 'expert'
    const adminMineRes = await apiReq("GET", "/api/admin/mocks?creator_scope=mine&session_type=all", adminUser.token);
    check(adminMineRes.status === 200, "Admin queries own sessions (creator_scope=mine)");
    const adminMineList = adminMineRes.body.data?.mocks || [];
    const allAdminOwned = adminMineList.every((m: any) => m.created_by === adminUser.id);
    check(allAdminOwned, "creator_scope=mine strictly isolates to logged-in Admin's sessions");

    const adminExpertScopeRes = await apiReq("GET", "/api/admin/mocks?creator_scope=expert&session_type=all", adminUser.token);
    check(adminExpertScopeRes.status === 200, "Admin queries Expert-authored sessions (creator_scope=expert)");
    const expertScopeList = adminExpertScopeRes.body.data?.mocks || [];
    const allExpertAuthored = expertScopeList.every((m: any) => m.created_by !== adminUser.id);
    check(allExpertAuthored, "creator_scope=expert contains only Expert sessions");

    // 2.5 Expert Studio Universal Sessions
    const expertAllRes = await apiReq("GET", "/api/expert/mocks?session_type=all", expertUser1.token);
    check(expertAllRes.status === 200, "Expert queries Universal Sessions (session_type=all)");
    const expert1List = expertAllRes.body.data?.mocks || [];
    const allBelongToExpert1 = expert1List.every((m: any) => m.created_by === expertUser1.id);
    check(allBelongToExpert1, "Expert view is strictly multi-tenant isolated to expert's own records");

    // 2.6 Expert Mock Submission & Admin Approval / Rejection Workflow
    console.log("\n[TASK 2.6] Testing Expert Mock Approval & Question Reservation Release...");

    const expertMockDraft = await apiReq("POST", "/api/expert/mocks/draft", expertUser1.token, {
      title: `Expert Mock For Approval - ${stamp}`,
      session_type: "mock",
      class_id: classObj?.id,
      subject_id: subjectObj?.id,
    });
    const expMockId = expertMockDraft.body?.data?.mock?.id || expertMockDraft.body?.data?.id;

    // Reserve 10 distinct questions (index 16-25)
    await apiReq("POST", `/api/expert/mocks/${expMockId}/questions/reserve`, expertUser1.token, {
      question_ids: createdQuestionIds.slice(16, 26),
    });

    // Expert submits Mock for review -> status becomes pending_review
    const submitReviewRes = await apiReq("PUT", `/api/expert/mocks/${expMockId}`, expertUser1.token, {
      title: `Expert Mock Submitted - ${stamp}`,
      session_type: "mock",
      status: "pending_review",
      start_time: new Date(Date.now() + 86400000).toISOString(),
      end_time: new Date(Date.now() + 90000000).toISOString(),
      duration_mins: 90,
    });
    check(submitReviewRes.status === 200, "Expert submits Mock for Admin approval", submitReviewRes.body);
    check(
      (submitReviewRes.body?.data?.mock?.status || submitReviewRes.body?.data?.status) === "pending_review",
      "Session status is pending_review"
    );

    // Verify questions remain locked during review
    const reservationsDuringReview = await prisma.session_question_reservations.findMany({
      where: { session_id: expMockId, status: "active" },
    });
    check(
      reservationsDuringReview.length === 10,
      `Questions remain locked during pending_review: ${reservationsDuringReview.length}/10 active reserved`
    );

    // Admin approves Mock via POST /api/admin/mocks/approval
    const approveRes = await apiReq("POST", "/api/admin/mocks/approval", adminUser.token, {
      id: expMockId,
      action: "approve",
      review_notes: "High quality questions, approved for schedule.",
    });
    check(approveRes.status === 200, "Admin approves Expert Mock session", approveRes.body);

    const approvedMock = await prisma.mocks.findUnique({ where: { id: expMockId } });
    check(
      approvedMock?.status === "scheduled" || approvedMock?.status === "approved",
      `Approved mock transitioned to: "${approvedMock?.status}"`
    );

    // Reservations remain held after approval
    const reservationsAfterApprove = await prisma.session_question_reservations.findMany({
      where: { session_id: expMockId, status: "active" },
    });
    check(
      reservationsAfterApprove.length === 10,
      "Question reservations remain held after Admin approval"
    );

    // Now test Rejection with mandatory feedback releasing questions safely
    const expertMockToReject = await apiReq("POST", "/api/expert/mocks/draft", expertUser1.token, {
      title: `Expert Mock To Reject - ${stamp}`,
      session_type: "mock",
      class_id: classObj?.id,
      subject_id: subjectObj?.id,
    });
    const rejectMockId = expertMockToReject.body?.data?.mock?.id || expertMockToReject.body?.data?.id;

    // Reserve 10 distinct questions (index 26-35)
    await apiReq("POST", `/api/expert/mocks/${rejectMockId}/questions/reserve`, expertUser1.token, {
      question_ids: createdQuestionIds.slice(26, 36),
    });

    await apiReq("PUT", `/api/expert/mocks/${rejectMockId}`, expertUser1.token, {
      title: `Expert Mock Pending Rejection - ${stamp}`,
      session_type: "mock",
      status: "pending_review",
      start_time: new Date(Date.now() + 86400000).toISOString(),
      end_time: new Date(Date.now() + 90000000).toISOString(),
      duration_mins: 60,
    });

    // Admin rejects with mandatory feedback via POST /api/admin/mocks/approval
    const rejectRes = await apiReq("POST", "/api/admin/mocks/approval", adminUser.token, {
      id: rejectMockId,
      action: "reject",
      feedback: {
        reason: "Please replace Question #2 and #4 with Class 10 standard syllabus.",
      },
    });
    check(rejectRes.status === 200, "Admin rejects Expert Mock with mandatory feedback", rejectRes.body);

    const rejectedMock = await prisma.mocks.findUnique({ where: { id: rejectMockId } });
    check(rejectedMock?.status === "rejected", "Rejected mock status is 'rejected'");

    // Verify reservations are safely released
    const reservationsAfterReject = await prisma.session_question_reservations.findMany({
      where: { session_id: rejectMockId, status: "active" },
    });
    check(
      reservationsAfterReject.length === 0,
      `Question reservations safely released after rejection: ${reservationsAfterReject.length} active reservations remaining`
    );

  } finally {
    // Cleanup test data
    console.log("\nCleaning up test artifacts...");
    try {
      const mockIds = (await prisma.mocks.findMany({ where: { title: { contains: String(stamp) } }, select: { id: true } })).map((m) => m.id);
      await prisma.session_question_reservations.deleteMany({
        where: { session_id: { in: mockIds } },
      });
      await prisma.quiz_entry_keys.deleteMany({
        where: { mock_id: { in: mockIds } },
      });
      await prisma.mock_questions.deleteMany({
        where: { mock_id: { in: mockIds } },
      });
      await prisma.mock_schedules.deleteMany({
        where: { mock_id: { in: mockIds } },
      });
      await prisma.mock_media.deleteMany({
        where: { mock_id: { in: mockIds } },
      });
      await prisma.mock_rules_and_security.deleteMany({
        where: { mock_id: { in: mockIds } },
      });
      await prisma.mocks.deleteMany({
        where: { id: { in: mockIds } },
      });
      await prisma.question_options.deleteMany({
        where: { question_id: { in: createdQuestionIds } },
      });
      await prisma.questions.deleteMany({
        where: { id: { in: createdQuestionIds } },
      });
      await prisma.user_roles.deleteMany({
        where: { user_id: { in: createdUserIds } },
      });
      await prisma.expert_profiles.deleteMany({
        where: { user_id: { in: createdUserIds } },
      });
      await prisma.user_profiles.deleteMany({
        where: { user_id: { in: createdUserIds } },
      });
      await prisma.user_sessions.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
      await prisma.public_users.deleteMany({
        where: { id: { in: createdUserIds } },
      });
      await prisma.$disconnect();
    } catch (e: any) {
      console.warn("Cleanup warning:", e.message);
    }

    server.close();
  }

  console.log("\n==========================================================================");
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("==========================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test runner encountered an error:", err);
  process.exit(1);
});
