/**
 * PREFIX4MOCK — UNIVERSAL SESSION BUILDER PHASE 2
 * Concurrency, Locking, Workflow & RBAC Backend Verification Suite
 */

import http from "http";
import crypto from "crypto";
import { createApp } from "../app";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { ControlRoomService } from "../services/control-room.service";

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

async function main() {
  console.log("\n=======================================================");
  console.log("  UNIVERSAL SESSION BUILDER PHASE 2 — BACKEND VERIFICATION");
  console.log("=======================================================\n");

  const createdUserIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdMockIds: string[] = [];
  const createdQuestionIds: string[] = [];

  try {
    const app = createApp();
    server = app.listen(0);
    const addr = server.address() as any;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const stamp = Date.now();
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
        { headers: { "user-agent": "Phase2-Backend-Suite/1.0" } } as any
      );
      createdUserIds.push(uid);
      if (sess.sessionId) createdSessionIds.push(sess.sessionId);
      return { id: uid, email, token: sess.accessToken };
    };

    const adminUser = await createTestUser("admin", "p2admin", "Phase2 Admin");
    const expertUser = await createTestUser("expert", "p2expert", "Phase2 Expert");
    const studentUser = await createTestUser("student", "p2student", "Phase2 Student");

    // Fetch real taxonomy IDs to create clean isolated synthetic test questions
    const lang = await prisma.languages.findFirst({ select: { id: true } });
    const diff = await prisma.difficulties.findFirst({ select: { id: true } });
    const subj = await prisma.subjects.findFirst({ select: { id: true } });
    if (!lang || !diff) {
      throw new Error("Database missing seeded languages or difficulties.");
    }

    // Create 12 synthetic approved test questions for isolated concurrency & lifecycle verification
    for (let i = 1; i <= 12; i++) {
      const qid = crypto.randomUUID();
      await prisma.questions.create({
        data: {
          id: qid,
          question_code: `P2Q-${stamp}-${i}`,
          created_by: adminUser.id,
          question_type: "single_choice",
          statement: `Phase 2 Test Question #${i} (${stamp})`,
          language_id: lang.id,
          difficulty_id: diff.id,
          marks: 2,
          negative_marks: 0.5,
          status: "approved",
          session_type: "mock",
          question_options: {
            create: [
              { option_key: "A", option_text: "Option A", is_correct: true, sort_order: 1 },
              { option_key: "B", option_text: "Option B", is_correct: false, sort_order: 2 },
            ],
          },
          ...(subj
            ? {
                question_subjects: {
                  create: [{ subject_id: subj.id }],
                },
              }
            : {}),
        },
      });
      createdQuestionIds.push(qid);
    }

    const q = createdQuestionIds;

    // 1. Metadata & Question Bank Access
    console.log("1. Metadata & Question Bank Verification");
    const expertMetaRes = await apiReq("GET", "/api/questions/metadata", expertUser.token);
    check(
      expertMetaRes.status === 200 && Array.isArray(expertMetaRes.body?.data?.subjects),
      "Expert accesses GET /api/questions/metadata (200)"
    );

    const bankRes = await apiReq(
      "GET",
      `/api/questions?search=P2Q-${stamp}&limit=20`,
      adminUser.token
    );
    check(
      bankRes.status === 200 && (bankRes.body?.data?.questions || []).length === 12,
      "GET /api/questions returns all 12 synthetic questions"
    );

    // 2. Admin Draft Save + Reserve + Reload Persistence + Idempotency + Reorder + Unlock
    console.log("\n2. Admin Draft, Reserve, Idempotency, Reorder & Unlock");
    const draftRes = await apiReq("POST", "/api/admin/mocks/draft", adminUser.token, {
      session_type: "mock",
      title: `P2 Admin Draft ${stamp}`,
      est_duration_mins: 60,
    });
    const adminDraftId = draftRes.body?.data?.mock?.id;
    if (adminDraftId) createdMockIds.push(adminDraftId);
    check(draftRes.status === 200 && Boolean(adminDraftId), "Admin creates Draft session (200)");

    const resvAdmin = await apiReq(
      "POST",
      `/api/admin/mocks/${adminDraftId}/questions/reserve`,
      adminUser.token,
      { question_ids: [q[0], q[1], q[2]] }
    );
    check(
      resvAdmin.status === 200 && resvAdmin.body?.data?.totalQuestions === 3,
      "Admin reserves 3 questions atomically inside PostgreSQL tx"
    );

    // Idempotent re-reserve in same session
    const idempRes = await apiReq(
      "POST",
      `/api/admin/mocks/${adminDraftId}/questions/reserve`,
      adminUser.token,
      { question_ids: [q[0]] }
    );
    check(
      idempRes.status === 200 && idempRes.body?.data?.totalQuestions === 3,
      "Re-reserving already-locked question in SAME session is idempotent (200)"
    );

    // Verify reload persistence via GET /api/admin/mocks/:id
    const reloadRes = await apiReq("GET", `/api/admin/mocks/${adminDraftId}`, adminUser.token);
    check(
      reloadRes.status === 200 && reloadRes.body?.data?.mock?.questions?.length === 3,
      "Reloading GET /api/admin/mocks/:id preserves 3 locked questions"
    );

    // Reorder persistence
    const reorderRes = await apiReq(
      "PUT",
      `/api/admin/mocks/${adminDraftId}/questions/reorder`,
      adminUser.token,
      { question_ids: [q[2], q[0], q[1]] }
    );
    check(reorderRes.status === 200, "PUT /questions/reorder succeeds (200)");
    const reloadAfterReorder = await apiReq(
      "GET",
      `/api/admin/mocks/${adminDraftId}`,
      adminUser.token
    );
    const reorderedFirst = reloadAfterReorder.body?.data?.mock?.questions?.[0]?.question_id;
    check(reorderedFirst === q[2], "Reordered question sequence persisted in Postgres");

    // Bank visibility for Expert shows q[0] locked
    const expertBankCheck = await apiReq(
      "GET",
      `/api/questions?search=P2Q-${stamp}&limit=20`,
      expertUser.token
    );
    const q0BankItem = (expertBankCheck.body?.data?.questions || []).find(
      (x: any) => x.id === q[0]
    );
    check(
      Boolean(q0BankItem?.is_reserved) && q0BankItem?.reserved_by_session_id === adminDraftId,
      "Question Bank exposes live is_reserved & reserved_by_session_id state"
    );

    // Remove/Unlock q[2]
    const unlockRes = await apiReq(
      "DELETE",
      `/api/admin/mocks/${adminDraftId}/questions/${q[2]}`,
      adminUser.token
    );
    check(unlockRes.status === 200, "DELETE /questions/:questionId unlocks question (200)");

    // 3. Parallel Race Condition (Promise.all) between Admin & Expert for SAME question q[3]
    console.log("\n3. Parallel Concurrency Race Condition (Postgres Partial Unique Index + FOR UPDATE)");
    const adminRaceDraftRes = await apiReq("POST", "/api/admin/mocks/draft", adminUser.token, {
      session_type: "quiz",
      title: `P2 Admin Quiz Race ${stamp}`,
      est_duration_mins: 15,
    });
    const adminRaceId = adminRaceDraftRes.body?.data?.mock?.id;
    if (adminRaceId) createdMockIds.push(adminRaceId);

    const expertRaceDraftRes = await apiReq("POST", "/api/expert/mocks/draft", expertUser.token, {
      session_type: "quiz",
      title: `P2 Expert Quiz Race ${stamp}`,
      est_duration_mins: 15,
    });
    const expertRaceId = expertRaceDraftRes.body?.data?.mock?.id;
    if (expertRaceId) createdMockIds.push(expertRaceId);

    const [raceA, raceB] = await Promise.all([
      apiReq("POST", `/api/admin/mocks/${adminRaceId}/questions/reserve`, adminUser.token, {
        question_ids: [q[3]],
      }),
      apiReq("POST", `/api/expert/mocks/${expertRaceId}/questions/reserve`, expertUser.token, {
        question_ids: [q[3]],
      }),
    ]);

    const raceStatuses = [raceA.status, raceB.status].sort((a, b) => a - b);
    check(
      raceStatuses[0] === 200 && raceStatuses[1] === 409,
      "Concurrent reserve of identical question yields exactly 1x 200 and 1x 409 Conflict",
      raceStatuses
    );

    // Discard draft releases reservations cleanly
    const discardRaceWinner =
      raceA.status === 200
        ? await apiReq("POST", `/api/admin/mocks/${adminRaceId}/discard`, adminUser.token)
        : await apiReq("POST", `/api/expert/mocks/${expertRaceId}/discard`, expertUser.token);
    check(discardRaceWinner.status === 200, "Draft discard succeeds & releases locks (200)");

    const raceLoserCanNowReserve =
      raceA.status === 200
        ? await apiReq("POST", `/api/expert/mocks/${expertRaceId}/questions/reserve`, expertUser.token, {
            question_ids: [q[3]],
          })
        : await apiReq("POST", `/api/admin/mocks/${adminRaceId}/questions/reserve`, adminUser.token, {
            question_ids: [q[3]],
          });
    check(
      raceLoserCanNowReserve.status === 200,
      "Question released after draft discard can immediately be reserved by another creator"
    );

    // 4. Expert Mock Workflow: Forbidden direct live -> Submit Under Review -> Reject Releases -> Re-submit -> Approve Retains
    console.log("\n4. Expert Mock Review Lifecycle & Admin Default Creator Filter");
    const expertMockDraft = await apiReq("POST", "/api/expert/mocks/draft", expertUser.token, {
      session_type: "mock",
      title: `P2 Expert Mock ${stamp}`,
      est_duration_mins: 60,
    });
    const expMockId = expertMockDraft.body?.data?.mock?.id;
    if (expMockId) createdMockIds.push(expMockId);

    // Reserve 10 questions (q[2], q[4]..q[11], plus reserve 1 created inline)
    const expResv = await apiReq(
      "POST",
      `/api/expert/mocks/${expMockId}/questions/reserve`,
      expertUser.token,
      { question_ids: [q[2], q[4], q[5], q[6], q[7], q[8], q[9], q[10], q[11]] }
    );
    check(expResv.status === 200, "Expert reserves 9 questions into draft");

    // Author 10th question inline as Expert and reserve it
    const expCreateQ = await apiReq("POST", "/api/questions", expertUser.token, {
      question_type: "single_choice",
      statement: `Expert Inline Authored Q ${stamp}`,
      difficulty_id: diff.id,
      language_id: lang.id,
      marks: 1,
      negative_marks: 0.25,
      session_type: "mock",
      options: [
        { option_key: "A", option_text: "Right", is_correct: true, sort_order: 1 },
        { option_key: "B", option_text: "Wrong", is_correct: false, sort_order: 2 },
      ],
    });
    const expCreatedQId = expCreateQ.body?.data?.question?.id;
    if (expCreatedQId) createdQuestionIds.push(expCreatedQId);
    check(
      [200, 201].includes(expCreateQ.status) && Boolean(expCreatedQId),
      "Expert inline Create Question creates real Postgres record (200/201)"
    );

    const expResv10 = await apiReq(
      "POST",
      `/api/expert/mocks/${expMockId}/questions/reserve`,
      expertUser.token,
      { question_ids: [expCreatedQId] }
    );
    check(
      expResv10.status === 200 && expResv10.body?.data?.totalQuestions === 10,
      "Expert reserves 10th inline question cleanly"
    );

    // Expert cannot bypass approval to live/scheduled for Mock
    const forbiddenLiveRes = await apiReq("PUT", `/api/expert/mocks/${expMockId}`, expertUser.token, {
      status: "live",
    });
    check(
      forbiddenLiveRes.status === 403,
      "Expert PUT Mock with status=live returns 403 Forbidden"
    );

    // Submit Mock for Admin Review -> pending_review
    const submitRes = await apiReq(
      "POST",
      `/api/expert/mocks/${expMockId}/submit`,
      expertUser.token
    );
    check(
      submitRes.status === 200 &&
        (submitRes.body?.data?.newStatus === "pending_review" ||
          submitRes.body?.data?.mock?.status === "pending_review"),
      "Expert submit transitions Mock to pending_review (Under Review)"
    );

    // Verify Admin default creator filter ('mine') hides Expert's pending_review, whereas creator_scope='expert' or 'all' returns it!
    const adminMineList = await apiReq(
      "GET",
      `/api/admin/mocks?session_type=mock&creator_scope=mine&search=${stamp}`,
      adminUser.token
    );
    const foundInMine = (adminMineList.body?.data?.mocks || []).some((m: any) => m.id === expMockId);
    check(!foundInMine, "Admin default creator_scope=mine isolates out Expert's Mock");

    const adminExpertList = await apiReq(
      "GET",
      `/api/admin/mocks?session_type=mock&creator_scope=expert&status=pending_review&search=${stamp}`,
      adminUser.token
    );
    const foundInExpert = (adminExpertList.body?.data?.mocks || []).some(
      (m: any) => m.id === expMockId
    );
    check(
      foundInExpert,
      "Admin creator_scope=expert finds Expert's Under Review Mock cleanly"
    );

    // Verify Student NEVER sees Under Review Mock in available mocks or details endpoint
    const studentAvail = await apiReq("GET", "/api/student/mocks/available", studentUser.token);
    const studentSeesPending = (studentAvail.body?.data?.mocks || []).some(
      (m: any) => m.id === expMockId
    );
    check(!studentSeesPending, "Student available mocks excludes Under Review Expert Mock");

    const studentDetailBlocked = await apiReq(
      "GET",
      `/api/student/mocks/session/${expMockId}`,
      studentUser.token
    );
    check(
      studentDetailBlocked.status === 404,
      "Student GET /session/:id for Under Review Mock returns 404"
    );

    // Verify Rejection requires reason (400), and valid Reject releases reservations!
    const rejectNoReason = await apiReq("POST", "/api/admin/mocks/approval", adminUser.token, {
      id: expMockId,
      action: "reject",
      feedback: { reason: "" },
    });
    check(rejectNoReason.status === 400, "Admin Reject without reason returns 400 Bad Request");

    const rejectOk = await apiReq("POST", "/api/admin/mocks/approval", adminUser.token, {
      id: expMockId,
      action: "reject",
      feedback: { reason: "Please refine Question 4 wording." },
    });
    check(
      rejectOk.status === 200 && rejectOk.body?.data?.newStatus === "rejected",
      "Admin Reject transitions status to rejected (200)"
    );

    const activeLocksAfterReject = await prisma.session_question_reservations.count({
      where: { session_id: expMockId, status: "active" },
    });
    check(
      activeLocksAfterReject === 0,
      "Admin Reject immediately releases all 10 question reservations (active=0)"
    );

    // Re-reserve & re-submit -> Admin approves -> Retains reservations!
    const reResv = await apiReq(
      "POST",
      `/api/expert/mocks/${expMockId}/questions/reserve`,
      expertUser.token,
      { question_ids: [q[4], q[5], q[6], q[7], q[8], q[9], q[10], q[11], expCreatedQId, q[2]] }
    );
    check(reResv.status === 200, "Rejected Mock questions can be re-reserved cleanly");

    const resubmitOk = await apiReq(
      "POST",
      `/api/expert/mocks/${expMockId}/submit`,
      expertUser.token
    );
    check(resubmitOk.status === 200, "Expert re-submits Mock cleanly (200)");

    const approveOk = await apiReq("POST", "/api/admin/mocks/approval", adminUser.token, {
      id: expMockId,
      action: "approve",
    });
    check(
      approveOk.status === 200 &&
        ["scheduled", "live", "approved"].includes(approveOk.body?.data?.newStatus),
      "Admin Approve transitions Mock to scheduled/live (200)"
    );

    const activeLocksAfterApprove = await prisma.session_question_reservations.count({
      where: { session_id: expMockId, status: "active" },
    });
    check(
      activeLocksAfterApprove === 10,
      "Admin Approve retains all 10 active question reservations"
    );

    // Ending session via Control Room releases locks!
    await ControlRoomService.executeAction(
      expMockId,
      adminUser.id,
      "end_exam",
      {},
      "admin"
    );
    const activeLocksAfterEnd = await prisma.session_question_reservations.count({
      where: { session_id: expMockId, status: "active" },
    });
    check(
      activeLocksAfterEnd === 0,
      "Ending session via Control Room releases all active reservations cleanly"
    );

    // 5. Expert Direct Quiz Publish + Quiz Entry Key Generation + Student RBAC Block
    console.log("\n5. Expert Direct Quiz Publish + Quiz Entry Key + Student RBAC");
    const freshExpQuizDraft = await apiReq("POST", "/api/expert/mocks/draft", expertUser.token, {
      session_type: "quiz",
      title: `P2 Expert Direct Quiz ${stamp}`,
      est_duration_mins: 15,
    });
    const freshExpQuizId = freshExpQuizDraft.body?.data?.mock?.id;
    if (freshExpQuizId) createdMockIds.push(freshExpQuizId);

    const quizPublishRes = await apiReq("PUT", `/api/expert/mocks/${freshExpQuizId}`, expertUser.token, {
      status: "scheduled",
      question_ids: [q[4], q[5], q[6]],
      schedule: { exam_type: "scheduled", exam_date: "2026-12-01", start_time: "18:00" },
    });
    const expQuiz = quizPublishRes.body?.data?.mock;
    check(
      quizPublishRes.status === 200 &&
        expQuiz?.status === "scheduled" &&
        typeof expQuiz?.quiz_key === "string" &&
        expQuiz.quiz_key.length === 4,
      "Expert Quiz publishes directly without Admin review + returns 4-char Quiz Entry Key",
      { status: quizPublishRes.status, quizStatus: expQuiz?.status, quizKey: expQuiz?.quiz_key }
    );

    // Student Role Blocked from creating draft or creating questions
    const studentBlockedDraft = await apiReq("POST", "/api/admin/mocks/draft", studentUser.token, {
      title: "Hack",
    });
    const studentBlockedQ = await apiReq("POST", "/api/questions", studentUser.token, {
      statement: "Hack Q",
    });
    check(
      studentBlockedDraft.status === 403 && studentBlockedQ.status === 403,
      "Student role receives 403 Forbidden on Admin Draft & Question creation endpoints"
    );
  } finally {
    // Thorough cleanup of all synthetic DB records
    console.log("\nCleaning up synthetic Phase 2 verification records...");
    if (createdMockIds.length > 0) {
      await prisma.mocks.deleteMany({ where: { id: { in: createdMockIds } } }).catch(() => {});
    }
    if (createdQuestionIds.length > 0) {
      await prisma.questions.deleteMany({ where: { id: { in: createdQuestionIds } } }).catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.mock_submission_buckets.deleteMany({ where: { expert_id: { in: createdUserIds } } }).catch(() => {});
      if (createdSessionIds.length > 0) {
        await prisma.user_sessions.deleteMany({ where: { id: { in: createdSessionIds } } }).catch(() => {});
      }
      await prisma.user_roles.deleteMany({ where: { user_id: { in: createdUserIds } } }).catch(() => {});
      await prisma.expert_profiles.deleteMany({ where: { user_id: { in: createdUserIds } } }).catch(() => {});
      await prisma.user_profiles.deleteMany({ where: { user_id: { in: createdUserIds } } }).catch(() => {});
      await prisma.public_users.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    }
    if (server) server.close();
    await prisma.$disconnect();
  }

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
