/**
 * PREFIX4MOCK — QUIZ & MOCK SESSION ANALYTICS REGRESSION SUITE
 *
 * Covers:
 *  - Admin & Expert resolution of both session_type = 'mock' and session_type = 'quiz'
 *  - Accurate calculation of Quiz/Mock summary metrics, question-wise stats & candidate results
 *  - Strict scoping of test_answers to the requested session's test_sessions (no cross-session leakage)
 *  - Empty Quiz session honest empty/null/zero metrics without fabrication
 *  - Invalid/missing session ID -> HTTP 404 ("Session not found.")
 *  - Authorization & Expert PII masking / cross-ownership 403 rejection
 */

import http from "http";
import crypto from "crypto";
import { createApp } from "../app";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";

let server: http.Server;
let baseUrl: string;
let passed = 0;
let failed = 0;

function check(cond: boolean, name: string, detail?: any) {
  if (cond) {
    console.log(`  \x1b[32mPASS\x1b[0m: ${name}`);
    passed++;
  } else {
    console.error(`  \x1b[31mFAIL\x1b[0m: ${name}`, detail !== undefined ? JSON.stringify(detail) : "");
    failed++;
  }
}

async function apiGet(endpoint: string, token?: string): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, baseUrl);
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const req = http.request(url, { method: "GET", headers }, (res) => {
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
    req.end();
  });
}

async function main() {
  console.log("\n=======================================================");
  console.log("  QUIZ & MOCK SESSION ANALYTICS REGRESSION TESTS");
  console.log("=======================================================\n");

  const createdUserIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdMockIds: string[] = [];
  const createdQuestionIds: string[] = [];

  try {
    const roles = await prisma.roles.findMany({
      where: { code: { in: ["admin", "expert", "student"] } },
    });
    const roleMap = new Map(roles.map((r) => [r.code, r.id]));
    const stamp = Date.now();

    const createTestUser = async (
      roleName: "admin" | "expert" | "student",
      emailPrefix: string,
      displayName: string
    ) => {
      const uid = crypto.randomUUID();
      const email = `${emailPrefix}.${stamp}@prefix4mock.test`;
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
      if (!rid) throw new Error(`Role code not found: ${roleName}`);
      await prisma.user_roles.create({
        data: { user_id: uid, role_id: rid, is_primary: true },
      });
      createdUserIds.push(uid);

      const auth = await SessionService.createSession({
        id: uid,
        email,
        role: roleName,
        accountStatus: "ACTIVE",
        onboardingCompleted: true,
      });
      createdSessionIds.push(auth.sessionId);
      return { id: uid, email, token: auth.accessToken };
    };

    const admin = await createTestUser("admin", "qa.admin", "QA Admin");
    const expertA = await createTestUser("expert", "qa.experta", "QA ExpertA");
    const expertB = await createTestUser("expert", "qa.expertb", "QA ExpertB");
    const cand1 = await createTestUser("student", "qa.cand1", "Aarav Candidate");
    const cand2 = await createTestUser("student", "qa.cand2", "Bina Candidate");
    const cand3 = await createTestUser("student", "qa.cand3", "Chirag RegisteredOnly");

    // Start isolated HTTP app
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    // Shared questions (reused across quiz & mock to test cross-session answer isolation!)
    const difficulty = await prisma.difficulties.findFirst();
    const language = await prisma.languages.findFirst();
    for (let i = 1; i <= 2; i++) {
      const qid = crypto.randomUUID();
      await prisma.questions.create({
        data: {
          id: qid,
          question_code: `QAN-${stamp}-${i}`,
          statement: `Analytics Test Question ${i}`,
          question_type: "single_choice",
          marks: 5,
          negative_marks: 1,
          difficulty_id: difficulty!.id,
          language_id: language!.id,
          created_by: admin.id,
        },
      });
      createdQuestionIds.push(qid);
    }

    const attachQuestions = async (mockId: string) => {
      for (let i = 0; i < createdQuestionIds.length; i++) {
        await prisma.mock_questions.create({
          data: {
            mock_id: mockId,
            question_id: createdQuestionIds[i],
            question_order: i + 1,
            marks_override: 5,
            negative_marks_override: 1,
          },
        });
      }
    };

    // 1. Populated Quiz owned by Expert A
    const populatedQuiz = await prisma.mocks.create({
      data: {
        mock_code: `LQZ-AN-${stamp % 100000}`,
        title: "Regression Analytics Populated Quiz",
        session_type: "quiz",
        status: "completed",
        owner_role: "expert",
        created_by: expertA.id,
        total_marks: 10,
        passing_percentage: 40,
        est_duration_mins: 20,
      },
    });
    createdMockIds.push(populatedQuiz.id);
    await attachQuestions(populatedQuiz.id);

    // 3 registered, 2 started, 1 completed + 1 active pending
    for (const u of [cand1, cand2, cand3]) {
      await prisma.session_registrations.create({
        data: { mock_id: populatedQuiz.id, user_id: u.id, status: "registered" },
      });
    }

    const qTs1 = await prisma.test_sessions.create({
      data: {
        mock_id: populatedQuiz.id,
        user_id: cand1.id,
        status: "submitted",
        score: 9,
        accuracy: 100,
        time_spent_seconds: 120,
        started_at: new Date(Date.now() - 10 * 60_000),
        submitted_at: new Date(Date.now() - 8 * 60_000),
      },
    });
    await prisma.test_results.create({
      data: {
        session_id: qTs1.id,
        total_questions: 2,
        attempted_questions: 2,
        correct_answers: 2,
        incorrect_answers: 0,
        unanswered_questions: 0,
        total_marks: 10,
        score: 9,
        percentage: 90,
        accuracy: 100,
      },
    });
    await prisma.test_answers.createMany({
      data: [
        {
          session_id: qTs1.id,
          question_id: createdQuestionIds[0],
          selected_option_ids: ["A"],
          is_correct: true,
          marks_awarded: 5,
          time_spent_seconds: 40,
        },
        {
          session_id: qTs1.id,
          question_id: createdQuestionIds[1],
          selected_option_ids: ["B"],
          is_correct: true,
          marks_awarded: 4,
          time_spent_seconds: 80,
        },
      ],
    });

    await prisma.test_sessions.create({
      data: {
        mock_id: populatedQuiz.id,
        user_id: cand2.id,
        status: "active",
        started_at: new Date(Date.now() - 3 * 60_000),
      },
    });

    // 2. Empty Quiz owned by Admin
    const emptyQuiz = await prisma.mocks.create({
      data: {
        mock_code: `LQZ-EM-${stamp % 100000}`,
        title: "Regression Analytics Empty Quiz",
        session_type: "quiz",
        status: "scheduled",
        owner_role: "admin",
        created_by: admin.id,
        total_marks: 10,
        passing_percentage: 33,
      },
    });
    createdMockIds.push(emptyQuiz.id);
    await attachQuestions(emptyQuiz.id);

    // 3. Quiz owned by Expert B (cross-ownership check)
    const expertBQuiz = await prisma.mocks.create({
      data: {
        mock_code: `LQZ-EB-${stamp % 100000}`,
        title: "Expert B Private Quiz",
        session_type: "quiz",
        status: "completed",
        owner_role: "expert",
        created_by: expertB.id,
        total_marks: 10,
      },
    });
    createdMockIds.push(expertBQuiz.id);

    // 4. Populated Mock sharing the SAME questions as populatedQuiz (must stay isolated!)
    const populatedMock = await prisma.mocks.create({
      data: {
        mock_code: `LMCK-AN-${stamp % 100000}`,
        title: "Regression Analytics Populated Mock",
        session_type: "mock",
        status: "completed",
        owner_role: "admin",
        created_by: admin.id,
        total_marks: 10,
        passing_percentage: 50,
      },
    });
    createdMockIds.push(populatedMock.id);
    await attachQuestions(populatedMock.id);

    const mTs1 = await prisma.test_sessions.create({
      data: {
        mock_id: populatedMock.id,
        user_id: cand2.id,
        status: "submitted",
        score: 2,
        accuracy: 50,
        time_spent_seconds: 180,
        started_at: new Date(Date.now() - 20 * 60_000),
        submitted_at: new Date(Date.now() - 17 * 60_000),
      },
    });
    await prisma.test_answers.create({
      data: {
        session_id: mTs1.id,
        question_id: createdQuestionIds[0],
        selected_option_ids: ["C"],
        is_correct: false,
        marks_awarded: -1,
        time_spent_seconds: 55,
      },
    });

    // --- Assertions ---
    const adminQuizRes = await apiGet(`/api/admin/mocks/${populatedQuiz.id}/analytics`, admin.token);
    const aq = adminQuizRes.body?.data;
    check(
      adminQuizRes.status === 200 && aq?.sessionType === "quiz" && aq?.mock?.id === populatedQuiz.id,
      "Admin resolves existing Quiz session analytics (HTTP 200, sessionType = quiz)",
      adminQuizRes.status
    );
    check(
      aq?.summary?.totalRegistered === 3 &&
        aq?.summary?.totalParticipants === 2 &&
        aq?.summary?.startedAttempts === 2 &&
        aq?.summary?.completedParticipants === 1 &&
        aq?.summary?.pendingAttempts === 1 &&
        aq?.summary?.completionRate === 50 &&
        aq?.summary?.avgScore === 9 &&
        aq?.summary?.highestScore === 9 &&
        aq?.summary?.passPercentage === 100,
      "Quiz summary metrics match canonical PostgreSQL records",
      aq?.summary
    );
    check(
      aq?.questionAnalytics?.length === 2 &&
        aq.questionAnalytics[0].attempt_count === 1 &&
        aq.questionAnalytics[0].correct_count === 1 &&
        aq.questionAnalytics[0].incorrect_count === 0,
      "Quiz question analytics strictly scoped to Quiz session (no bleed from Mock wrong answer)",
      aq?.questionAnalytics?.[0]
    );
    check(
      Array.isArray(aq?.candidateResults) &&
        aq.candidateResults.length === 2 &&
        aq.candidateResults.some((c: any) => c.name === "Aarav Candidate" && c.score === 9),
      "Admin sees unmasked candidate-wise Quiz results"
    );

    const adminMockRes = await apiGet(`/api/admin/mocks/${populatedMock.id}/analytics`, admin.token);
    const am = adminMockRes.body?.data;
    check(
      adminMockRes.status === 200 &&
        am?.sessionType === "mock" &&
        am?.summary?.avgScore === 2 &&
        am?.questionAnalytics?.[0]?.incorrect_count === 1 &&
        am?.questionAnalytics?.[0]?.correct_count === 0,
      "Mock analytics unaffected and isolates shared Question Bank item counts to Mock attempts",
      am?.questionAnalytics?.[0]
    );

    const emptyQuizRes = await apiGet(`/api/admin/mocks/${emptyQuiz.id}/analytics`, admin.token);
    const eq = emptyQuizRes.body?.data;
    check(
      emptyQuizRes.status === 200 &&
        eq?.summary?.totalParticipants === 0 &&
        eq?.summary?.avgScore === null &&
        eq?.summary?.highestScore === null &&
        eq?.questionAnalytics?.[0]?.attempt_count === 0 &&
        eq?.questionAnalytics?.[0]?.skipped_pct === 0,
      "Empty Quiz session returns honest null/zero states without fabricated data",
      eq?.summary
    );

    const missingUuidRes = await apiGet(`/api/admin/mocks/00000000-0000-0000-0000-000000000000/analytics`, admin.token);
    const invalidStrRes = await apiGet(`/api/admin/mocks/not-a-valid-session-id/analytics`, admin.token);
    check(
      missingUuidRes.status === 404 && invalidStrRes.status === 404,
      "Invalid and non-existent session IDs return HTTP 404 (not 500)",
      { missing: missingUuidRes.status, invalid: invalidStrRes.status }
    );

    const expertOwnRes = await apiGet(`/api/expert/mocks/${populatedQuiz.id}/analytics`, expertA.token);
    const eo = expertOwnRes.body?.data;
    const serializedExpert = JSON.stringify(eo || {});
    check(
      expertOwnRes.status === 200 &&
        eo?.sessionType === "quiz" &&
        !serializedExpert.includes("Aarav Candidate") &&
        !serializedExpert.includes(cand1.email) &&
        serializedExpert.includes("qa***"),
      "Expert A accesses own Quiz analytics (HTTP 200) with candidate PII masked",
      { status: expertOwnRes.status, sampleName: eo?.candidateResults?.[0]?.name }
    );

    const expertOtherRes = await apiGet(`/api/expert/mocks/${expertBQuiz.id}/analytics`, expertA.token);
    const expertAdminRes = await apiGet(`/api/expert/mocks/${emptyQuiz.id}/analytics`, expertA.token);
    check(
      expertOtherRes.status === 403 &&
        expertAdminRes.status === 403 &&
        String(expertOtherRes.body?.error || expertOtherRes.body?.message || "").includes("own sessions"),
      "Expert A blocked (HTTP 403) from Expert B's Quiz and Admin's Quiz",
      { other: expertOtherRes.status, adminOwned: expertAdminRes.status, body: expertOtherRes.body }
    );

    const studentAdminRes = await apiGet(`/api/admin/mocks/${populatedQuiz.id}/analytics`, cand1.token);
    const studentExpertRes = await apiGet(`/api/expert/mocks/${populatedQuiz.id}/analytics`, cand1.token);
    check(
      studentAdminRes.status === 403 && studentExpertRes.status === 403,
      "Student role blocked (HTTP 403) from Admin & Expert analytics endpoints",
      { admin: studentAdminRes.status, expert: studentExpertRes.status }
    );

    console.log(`\n=======================================================`);
    console.log(`  QUIZ ANALYTICS TESTS SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log(`=======================================================\n`);
  } finally {
    if (server) server.close();
    for (const mid of createdMockIds) {
      await prisma.test_answers.deleteMany({ where: { test_sessions: { mock_id: mid } } }).catch(() => {});
      await prisma.test_results.deleteMany({ where: { test_sessions: { mock_id: mid } } }).catch(() => {});
      await prisma.test_sessions.deleteMany({ where: { mock_id: mid } }).catch(() => {});
      await prisma.session_registrations.deleteMany({ where: { mock_id: mid } }).catch(() => {});
      await prisma.mock_questions.deleteMany({ where: { mock_id: mid } }).catch(() => {});
      await prisma.mocks.deleteMany({ where: { id: mid } }).catch(() => {});
    }
    for (const qid of createdQuestionIds) {
      await prisma.questions.deleteMany({ where: { id: qid } }).catch(() => {});
    }
    for (const sid of createdSessionIds) {
      await prisma.user_sessions.deleteMany({ where: { id: sid } }).catch(() => {});
    }
    for (const uid of createdUserIds) {
      await prisma.user_roles.deleteMany({ where: { user_id: uid } }).catch(() => {});
      await prisma.user_profiles.deleteMany({ where: { user_id: uid } }).catch(() => {});
      await prisma.public_users.deleteMany({ where: { id: uid } }).catch(() => {});
    }
    await prisma.$disconnect().catch(() => {});
  }

  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
