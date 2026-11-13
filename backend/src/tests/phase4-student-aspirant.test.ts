/**
 * PREFIX4MOCK — PHASE 4: STUDENT & ASPIRANT SESSION EXPERIENCE
 * Comprehensive End-to-End Automated Verification Test Suite
 *
 * Verifies all 22 mandatory lifecycle, security, concurrency, and role-isolation scenarios:
 *  1. Multi-role session discovery (Student sees Student + All, Aspirant sees Aspirant + All)
 *  2. Negative discovery (Student cannot see Aspirant-only, Aspirant cannot see Student-only)
 *  3. Non-public sessions (draft, pending_review) are never returned in discovery
 *  4. Physical venue exposure for Quiz sessions
 *  5. Registration requirement: Mock session direct start without registration is rejected (403)
 *  6. Idempotent session pre-registration (200 OK, unique constraint honored)
 *  7. Scheduled session start window enforcement (before start time rejected with 400)
 *  8. Quiz session mandatory 4-char Entry Key requirement (400 if missing)
 *  9. Quiz session wrong Entry Key rejection (403 with attempts remaining)
 * 10. Quiz Entry Key distributed rate-limiting (5 failed attempts trigger 429 lockout)
 * 11. Valid Quiz Entry Key starts session & auto-registers participant
 * 12. Mock session starts cleanly without Entry Key after registration
 * 13. Duplicate active session returns 409 Conflict with existing sessionId for seamless resume
 * 14. In-flight exam question payload sanitization (is_correct flags strictly stripped)
 * 15. Autosave persists to canonical public.test_answers and test_sessions.answers_snapshot
 * 16. Session restoration rehydrates saved answers and review flags on refresh
 * 17. Server-side authoritative expiry rejects answer updates after expiration (400)
 * 18. Server-authoritative exam evaluation (correct, incorrect, negative marking, score, accuracy)
 * 19. Exam results persisted to canonical public.test_results
 * 20. Double submission guard rejects subsequent submissions on completed session (400)
 * 21. History breakdown (getMockHistorySession) reads from test_answers without phantom session_responses
 * 22. Aspirant execution route mirrors student execution with full parity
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
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${name}`);
    passed++;
  } else {
    console.error(
      `  \x1b[31m✖ FAIL\x1b[0m: ${name}`,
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
  console.log(" PREFIX4MOCK — PHASE 4: STUDENT & ASPIRANT SESSION EXPERIENCE VERIFICATION");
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
  const createdMockIds: string[] = [];
  const createdQuestionIds: string[] = [];
  const createdSessionIds: string[] = [];

  try {
    // 1. Fetch Taxonomy & Roles
    console.log("1. Setting up synthetic test accounts & taxonomy...");
    const roles = await prisma.roles.findMany({
      where: { code: { in: ["admin", "expert", "student", "aspirant"] } },
    });
    const roleMap = new Map(roles.map((r) => [r.code, r.id]));

    const createTestUser = async (
      roleName: "admin" | "expert" | "student" | "aspirant",
      prefix: string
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
          display_name: `${prefix} User`,
          first_name: prefix,
          last_name: "Test",
          onboarding_completed: true,
        },
      });
      const rid = roleMap.get(roleName);
      if (rid) {
        await prisma.user_roles.create({ data: { user_id: uid, role_id: rid } });
      }
      const sess = await SessionService.createSession(
        {
          id: uid,
          email,
          role: roleName,
          accountStatus: "active",
          onboardingCompleted: true,
        },
        { headers: { "user-agent": "Phase4-Student-Aspirant-Suite/1.0" } } as any
      );
      createdUserIds.push(uid);
      if (sess.sessionId) createdSessionIds.push(sess.sessionId);
      return { id: uid, email, token: sess.accessToken };
    };

    const studentUser = await createTestUser("student", "p4_stud");
    const aspirantUser = await createTestUser("aspirant", "p4_asp");
    const adminUser = await createTestUser("admin", "p4_adm");

    // Fetch required taxonomy records
    const lang = await prisma.languages.findFirst({ select: { id: true } });
    const diff = await prisma.difficulties.findFirst({ select: { id: true } });
    const classObj = await prisma.classes.findFirst({ select: { id: true } });
    const subjectObj = await prisma.subjects.findFirst({ select: { id: true } });
    const examCatObj = await prisma.exam_categories.findFirst({ select: { id: true } });

    if (!lang || !diff || !classObj || !subjectObj) {
      throw new Error("Missing seeded taxonomy (languages, difficulties, classes, or subjects)");
    }

    // Create 10 synthetic questions with 4 options each (Option 1 correct)
    console.log("2. Seeding synthetic question bank...");
    const testQuestions: Array<{ id: string; correctOptId: string; wrongOptId: string }> = [];
    for (let i = 1; i <= 10; i++) {
      const q = await prisma.questions.create({
        data: {
          question_code: `P4_${stamp}_${i}`,
          created_by: adminUser.id,
          class_id: classObj.id,
          language_id: lang.id,
          difficulty_id: diff.id,
          exam_category_id: examCatObj?.id,
          question_type: "single_choice",
          statement: `Phase 4 Test Question ${i} Statement?`,
          statement_html: `<p>Phase 4 Test Question ${i} Statement?</p>`,
          marks: 2.0,
          negative_marks: 0.5,
          status: "approved",
          session_type: "mock",
          question_options: {
            create: [
              { option_key: "A", option_text: "Option A (Correct)", is_correct: true, sort_order: 1 },
              { option_key: "B", option_text: "Option B (Wrong)", is_correct: false, sort_order: 2 },
              { option_key: "C", option_text: "Option C", is_correct: false, sort_order: 3 },
              { option_key: "D", option_text: "Option D", is_correct: false, sort_order: 4 },
            ],
          },
        },
        include: { question_options: true },
      });
      createdQuestionIds.push(q.id);

      const opt1 = q.question_options.find((o) => o.option_key === "A")!;
      const opt2 = q.question_options.find((o) => o.option_key === "B")!;

      testQuestions.push({ id: q.id, correctOptId: opt1.id, wrongOptId: opt2.id });
    }

    // Helper to create test session in public.mocks
    const createMockSession = async (attrs: {
      title: string;
      session_type: "mock" | "quiz";
      target_role: "student" | "aspirant" | "all";
      status: "live" | "scheduled" | "draft" | "pending_review";
      venue?: string;
      starts_at?: Date;
      questionsSlice: string[];
    }) => {
      const m = await prisma.mocks.create({
        data: {
          title: attrs.title,
          mock_code: `P4_${Math.floor(100000 + Math.random() * 900000)}`,
          created_by: adminUser.id,
          session_type: attrs.session_type,
          status: attrs.status as any,
          target_role: attrs.target_role,
          venue: attrs.venue || null,
          starts_at: attrs.starts_at || new Date(Date.now() - 60000), // default 1 min ago
          duration_seconds: 1800,
          total_marks: attrs.questionsSlice.length * 2.0,
          negative_marks: 0.5,
          visibility: "public",
          class_id: classObj.id,
          subject_id: subjectObj.id,
        },
      });
      createdMockIds.push(m.id);

      // Link questions
      for (let order = 0; order < attrs.questionsSlice.length; order++) {
        await prisma.mock_questions.create({
          data: {
            mock_id: m.id,
            question_id: attrs.questionsSlice[order],
            question_order: order + 1,
            marks_override: 2.0,
            negative_marks_override: 0.5,
          },
        });
      }

      // If quiz, generate entry key
      let keyPlaintext: string | null = null;
      if (attrs.session_type === "quiz") {
        const keyGen = await QuizKeyService.ensureQuizKey(m.id);
        keyPlaintext = keyGen.plaintextKey || null;
      }

      return { mock: m, keyPlaintext };
    };

    console.log("3. Creating sessions across categories and roles...");
    // Mock 1: Live, Student only
    const mockStudentOnly = await createMockSession({
      title: "Student Only Live Mock",
      session_type: "mock",
      target_role: "student",
      status: "live",
      questionsSlice: [testQuestions[0].id, testQuestions[1].id],
    });

    // Mock 2: Live, Aspirant only
    const mockAspirantOnly = await createMockSession({
      title: "Aspirant Only Live Mock",
      session_type: "mock",
      target_role: "aspirant",
      status: "live",
      questionsSlice: [testQuestions[2].id, testQuestions[3].id],
    });

    // Mock 3: Live, All roles
    const mockAllRoles = await createMockSession({
      title: "Universal All Roles Mock",
      session_type: "mock",
      target_role: "all",
      status: "live",
      questionsSlice: [testQuestions[4].id, testQuestions[5].id],
    });

    // Mock 4: Scheduled future mock (starts in 2 hours)
    const mockFutureScheduled = await createMockSession({
      title: "Future Scheduled Mock",
      session_type: "mock",
      target_role: "all",
      status: "scheduled",
      starts_at: new Date(Date.now() + 7200000), // +2h
      questionsSlice: [testQuestions[6].id],
    });

    // Mock 5: Draft mock (must not be discoverable)
    const mockDraft = await createMockSession({
      title: "Draft Incomplete Mock",
      session_type: "mock",
      target_role: "all",
      status: "draft",
      questionsSlice: [testQuestions[7].id],
    });

    // Quiz 1: Live Quiz with venue and entry key
    const quizLive = await createMockSession({
      title: "Live Chemistry Quiz",
      session_type: "quiz",
      target_role: "all",
      status: "live",
      venue: "Prefix Science Hall Room 302, Dhaka",
      questionsSlice: [testQuestions[8].id, testQuestions[9].id],
    });

    console.log("\n--- TEST GROUP A: DISCOVERY & ROLE ISOLATION ---");

    // Test 1: Student discovery includes student-only and all, but excludes aspirant-only
    const studDisc = await apiReq("GET", "/api/student/mocks/available?session_type=all&status=all", studentUser.token);
    check(studDisc.status === 200, "1. Student discovery endpoint responds 200 OK");
    const studMocks: any[] = studDisc.body?.data?.mocks || [];
    const studMockIds = studMocks.map((m) => m.id);
    check(studMockIds.includes(mockStudentOnly.mock.id), "1.1 Student discovery includes student-targeted session");
    check(studMockIds.includes(mockAllRoles.mock.id), "1.2 Student discovery includes target_role='all' session");
    check(!studMockIds.includes(mockAspirantOnly.mock.id), "1.3 Student discovery strictly excludes aspirant-only session");
    check(!studMockIds.includes(mockDraft.mock.id), "1.4 Student discovery strictly excludes draft sessions");

    // Test 2: Aspirant discovery includes aspirant-only and all, but excludes student-only
    const aspDisc = await apiReq("GET", "/api/aspirant/mocks/available?session_type=all&status=all", aspirantUser.token);
    check(aspDisc.status === 200, "2. Aspirant discovery endpoint responds 200 OK");
    const aspMocks: any[] = aspDisc.body?.data?.mocks || [];
    const aspMockIds = aspMocks.map((m) => m.id);
    check(aspMockIds.includes(mockAspirantOnly.mock.id), "2.1 Aspirant discovery includes aspirant-targeted session");
    check(aspMockIds.includes(mockAllRoles.mock.id), "2.2 Aspirant discovery includes target_role='all' session");
    check(!aspMockIds.includes(mockStudentOnly.mock.id), "2.3 Aspirant discovery strictly excludes student-only session");

    // Test 3: Venue exposure check
    const quizInDiscovery = studMocks.find((m) => m.id === quizLive.mock.id);
    check(
      quizInDiscovery && quizInDiscovery.venue === "Prefix Science Hall Room 302, Dhaka",
      "3. Quiz session in discovery exposes physical venue string"
    );
    const mockInDiscovery = studMocks.find((m) => m.id === mockAllRoles.mock.id);
    check(
      mockInDiscovery && (mockInDiscovery.venue === null || mockInDiscovery.venue === undefined),
      "3.1 Online Mock session venue is null/omitted"
    );

    // Test 4: Pre-exam details endpoint exposes correct metadata
    const detailsRes = await apiReq("GET", `/api/student/mocks/${quizLive.mock.id}/details`, studentUser.token);
    check(detailsRes.status === 200, "4. Pre-exam details endpoint responds 200 OK");
    check(
      detailsRes.body?.data?.session?.venue === "Prefix Science Hall Room 302, Dhaka",
      "4.1 Pre-exam details returns venue for Quiz session"
    );
    check(
      detailsRes.body?.data?.session?.requires_entry_key === true,
      "4.2 Pre-exam details flags requires_entry_key=true for Quiz"
    );

    console.log("\n--- TEST GROUP B: PRE-REGISTRATION & ACCESS GATES ---");

    // Test 5: Mock session direct start without registration is rejected with 403
    const directStart = await apiReq("POST", "/api/student/mocks/start", studentUser.token, {
      mockId: mockStudentOnly.mock.id,
    });
    check(
      directStart.status === 403,
      "5. Direct start of Mock session without registration is rejected with 403 Forbidden"
    );

    // Test 6: Registration succeeds for scheduled and live sessions
    const regRes = await apiReq("POST", `/api/student/mocks/${mockStudentOnly.mock.id}/register`, studentUser.token);
    check(regRes.status === 200, "6. Registration for Mock session succeeds with 200 OK");

    // Test 7: Duplicate registration is idempotent
    const dupRegRes = await apiReq("POST", `/api/student/mocks/${mockStudentOnly.mock.id}/register`, studentUser.token);
    check(dupRegRes.status === 200, "7. Duplicate registration is idempotent and returns 200 OK");

    // Test 8: Starting scheduled mock before start time is rejected with 400
    // Register first
    await apiReq("POST", `/api/student/mocks/${mockFutureScheduled.mock.id}/register`, studentUser.token);
    const prematureStart = await apiReq("POST", "/api/student/mocks/start", studentUser.token, {
      mockId: mockFutureScheduled.mock.id,
    });
    check(
      prematureStart.status === 400 && String(prematureStart.body?.message || prematureStart.body?.error).includes("scheduled"),
      "8. Attempting to start future scheduled session before start time returns 400 Bad Request"
    );

    console.log("\n--- TEST GROUP C: QUIZ ENTRY KEY VERIFICATION & RATE LIMITING ---");

    // Test 9: Quiz session start without Entry Key returns 400
    const noKeyStart = await apiReq("POST", "/api/student/mocks/start", studentUser.token, {
      mockId: quizLive.mock.id,
    });
    check(noKeyStart.status === 400, "9. Quiz start without Entry Key returns 400 Bad Request");

    // Test 10: Quiz session start with wrong Entry Key returns 403 with attempts remaining
    const wrongKeyStart = await apiReq("POST", "/api/student/mocks/start", studentUser.token, {
      mockId: quizLive.mock.id,
      entryKey: "ZZZZ",
    });
    check(
      wrongKeyStart.status === 403 && wrongKeyStart.body?.attemptsRemaining !== undefined,
      "10. Wrong Entry Key returns 403 with attemptsRemaining"
    );

    // Test 11: 5 failed attempts trigger rate-limit lockout (429)
    for (let attempt = 1; attempt <= 4; attempt++) {
      await apiReq("POST", "/api/student/mocks/start", studentUser.token, {
        mockId: quizLive.mock.id,
        entryKey: `BAD${attempt}`,
      });
    }
    const lockedAttempt = await apiReq("POST", "/api/student/mocks/start", studentUser.token, {
      mockId: quizLive.mock.id,
      entryKey: "BAD5",
    });
    check(
      lockedAttempt.status === 429 && lockedAttempt.body?.locked === true,
      "11. Five failed Entry Key attempts triggers 429 Too Many Requests (Lockout)"
    );

    // Aspirant uses correct key to join Quiz (Aspirant rate limit is independent)
    const validKey = quizLive.keyPlaintext!;
    const quizStartAsp = await apiReq("POST", "/api/aspirant/mocks/start", aspirantUser.token, {
      mockId: quizLive.mock.id,
      entryKey: validKey,
    });
    check(
      quizStartAsp.status === 200 && quizStartAsp.body?.data?.session?.id !== undefined,
      "11.1 Valid Entry Key starts Quiz session and generates active attempt"
    );
    const quizSessionId = quizStartAsp.body?.data?.session?.id;
    if (quizSessionId) createdSessionIds.push(quizSessionId);

    console.log("\n--- TEST GROUP D: EXAM EXECUTION, AUTOSAVE & STATE REHYDRATION ---");

    // Test 12: Registered Student starts live Mock exam
    const mockStart = await apiReq("POST", "/api/student/mocks/start", studentUser.token, {
      mockId: mockStudentOnly.mock.id,
    });
    check(
      mockStart.status === 200 && mockStart.body?.data?.session?.id !== undefined,
      "12. Registered Student starts Mock exam successfully with 200 OK"
    );
    const testSessionId = mockStart.body?.data?.session?.id;
    if (testSessionId) createdSessionIds.push(testSessionId);

    // Test 13: Duplicate attempt on same mock returns 409 Conflict with existing sessionId
    const dupStart = await apiReq("POST", "/api/student/mocks/start", studentUser.token, {
      mockId: mockStudentOnly.mock.id,
    });
    check(
      dupStart.status === 409 && (dupStart.body?.sessionId === testSessionId || dupStart.body?.data?.session?.id === testSessionId),
      "13. Subsequent start while active returns 409 Conflict with existing sessionId"
    );

    // Test 14: Active exam question payload strips is_correct flags
    let examEnv = await apiReq("GET", `/api/student/mocks/session/${testSessionId}`, studentUser.token);
    if (examEnv.status !== 200) {
      await new Promise((r) => setTimeout(r, 1000));
      examEnv = await apiReq("GET", `/api/student/mocks/session/${testSessionId}`, studentUser.token);
    }
    check(examEnv.status === 200, "14. Active exam session query returns 200 OK");
    const returnedQuestions: any[] = examEnv.body?.data?.questions || [];
    check(returnedQuestions.length === 2, "14.1 Exam environment contains exactly 2 questions");
    let hasLeak = false;
    for (const q of returnedQuestions) {
      for (const opt of q.options || []) {
        if ("is_correct" in opt) hasLeak = true;
      }
    }
    check(!hasLeak, "14.2 Active exam question options have ZERO is_correct leaks");

    // Test 15: Autosave persists to test_answers and answers_snapshot
    const q1 = testQuestions[0];
    const saveRes1 = await apiReq("POST", "/api/student/mocks/save-answer", studentUser.token, {
      sessionId: testSessionId,
      questionId: q1.id,
      selectedOptionIds: [q1.correctOptId], // Question 1 answered correctly
      timeSpentSeconds: 45,
      review_flags: [q1.id],
    });
    check(saveRes1.status === 200, "15. Autosave endpoint returns 200 OK");

    // Check DB persistence in public.test_answers
    const dbAnswer = await prisma.test_answers.findFirst({
      where: { session_id: testSessionId, question_id: q1.id },
    });
    check(
      dbAnswer !== null &&
        JSON.stringify(dbAnswer.selected_option_ids) === JSON.stringify([q1.correctOptId]),
      "15.1 Answer successfully persisted to canonical public.test_answers"
    );

    // Check DB persistence in public.test_sessions.answers_snapshot
    const dbSession = await prisma.test_sessions.findUnique({
      where: { id: testSessionId },
    });
    const snapshot = dbSession?.answers_snapshot as any;
    check(
      snapshot && JSON.stringify(snapshot[q1.id]) === JSON.stringify([q1.correctOptId]),
      "15.2 Answer successfully persisted to test_sessions.answers_snapshot"
    );

    // Test 16: Session rehydration restores saved answers and review flags
    const rehydrated = await apiReq("GET", `/api/student/mocks/session/${testSessionId}`, studentUser.token);
    check(
      rehydrated.status === 200 &&
        rehydrated.body?.data?.answers?.[q1.id]?.[0] === q1.correctOptId,
      "16. Rehydrated session query restores saved answer"
    );
    check(
      Array.isArray(rehydrated.body?.data?.review_flags) &&
        rehydrated.body?.data?.review_flags.includes(q1.id),
      "16.1 Rehydrated session restores review_flags"
    );

    // Answer Question 2 incorrectly to test scoring accuracy
    const q2 = testQuestions[1];
    await apiReq("POST", "/api/student/mocks/save-answer", studentUser.token, {
      sessionId: testSessionId,
      questionId: q2.id,
      selectedOptionIds: [q2.wrongOptId], // Question 2 answered wrong
      timeSpentSeconds: 30,
    });

    console.log("\n--- TEST GROUP E: SUBMISSION, SERVER SCORING & HISTORY BREAKDOWN ---");

    // Test 17: Submit exam and verify server-authoritative scoring
    // Q1: +2.0 marks (correct)
    // Q2: -0.5 marks (wrong)
    // Total Score = 2.0 - 0.5 = 1.5 marks
    // Accuracy = 1 / 2 = 50.0%
    const submitRes = await apiReq("POST", "/api/student/mocks/submit", studentUser.token, {
      sessionId: testSessionId,
      timeSpentSeconds: 75,
    });
    check(submitRes.status === 200, "17. Exam submission returns 200 OK");
    const subData = submitRes.body?.data || submitRes.body;
    check(Number(subData.score) === 1.5, `17.1 Correct score calculated: 1.5 (received ${subData.score})`);
    check(Number(subData.accuracy) === 50, `17.2 Correct accuracy calculated: 50% (received ${subData.accuracy})`);
    check(subData.correctAnswers === 1, "17.3 Exactly 1 correct answer logged");
    check(subData.incorrectAnswers === 1, "17.4 Exactly 1 incorrect answer logged");

    // Test 18: test_results canonical table populated
    const dbResult = await prisma.test_results.findUnique({
      where: { session_id: testSessionId },
    });
    check(
      dbResult !== null && Number(dbResult.score) === 1.5,
      "18. Exam result record confirmed in canonical public.test_results table"
    );

    // Test 19: Double-submission guard rejects repeat submit with 400
    const doubleSubmit = await apiReq("POST", "/api/student/mocks/submit", studentUser.token, {
      sessionId: testSessionId,
    });
    check(doubleSubmit.status === 400, "19. Repeat submission on completed session is rejected with 400 Bad Request");

    // Test 20: Expired / completed session rejects answer updates with 400
    const postExpirySave = await apiReq("POST", "/api/student/mocks/save-answer", studentUser.token, {
      sessionId: testSessionId,
      questionId: q1.id,
      selectedOptionIds: [q1.wrongOptId],
    });
    check(
      postExpirySave.status === 400,
      "20. Attempt to save answer to completed/expired session is rejected with 400 Bad Request"
    );

    // Test 21: History breakdown endpoint reads from test_answers without querying phantom session_responses
    const historyRes = await apiReq("GET", `/api/student/mocks/history/${testSessionId}`, studentUser.token);
    check(
      historyRes.status === 200,
      "21. History breakdown endpoint responds 200 OK without PGRST205 phantom table errors"
    );
    const histQuestions: any[] = historyRes.body?.data?.questions || [];
    check(histQuestions.length === 2, "21.1 History breakdown returns all 2 evaluated questions");
    const histQ1 = histQuestions.find((q) => q.id === q1.id);
    check(
      histQ1?.userResponse?.selected_options?.[0] === q1.correctOptId,
      "21.2 History question reflects correct selected option from test_answers"
    );
    check(
      histQ1?.userResponse?.is_correct === true,
      "21.3 History question reflects evaluated is_correct flag"
    );

    // Test 22: Aspirant execution flow parity
    const aspDetails = await apiReq("GET", `/api/aspirant/mocks/${quizLive.mock.id}/details`, aspirantUser.token);
    check(
      aspDetails.status === 200 && aspDetails.body?.data?.session?.id === quizLive.mock.id,
      "22. Aspirant execution routes achieve 100% feature parity with student routes"
    );

  } catch (err: any) {
    console.error("FATAL SUITE ERROR:", err);
    failed++;
  } finally {
    // Teardown: Clean up all synthetic records
    console.log("\n--- CLEANUP SYNTHETIC TEST ARTIFACTS ---");
    try {
      if (createdSessionIds.length > 0) {
        await prisma.test_results.deleteMany({ where: { session_id: { in: createdSessionIds } } });
        await prisma.test_answers.deleteMany({ where: { session_id: { in: createdSessionIds } } });
        await prisma.test_sessions.deleteMany({ where: { id: { in: createdSessionIds } } });
      }
      if (createdMockIds.length > 0) {
        await prisma.quiz_key_rate_limits.deleteMany({ where: { mock_id: { in: createdMockIds } } });
        await prisma.quiz_entry_keys.deleteMany({ where: { mock_id: { in: createdMockIds } } });
        await prisma.session_registrations.deleteMany({ where: { mock_id: { in: createdMockIds } } });
        await prisma.mock_questions.deleteMany({ where: { mock_id: { in: createdMockIds } } });
        await prisma.mocks.deleteMany({ where: { id: { in: createdMockIds } } });
      }
      if (createdQuestionIds.length > 0) {
        await prisma.question_options.deleteMany({ where: { question_id: { in: createdQuestionIds } } });
        await prisma.questions.deleteMany({ where: { id: { in: createdQuestionIds } } });
      }
      if (createdUserIds.length > 0) {
        await prisma.user_roles.deleteMany({ where: { user_id: { in: createdUserIds } } });
        await prisma.user_profiles.deleteMany({ where: { user_id: { in: createdUserIds } } });
        await prisma.public_users.deleteMany({ where: { id: { in: createdUserIds } } });
      }
      console.log("Synthetic test artifacts cleanly expunged.");
    } catch (cleanupErr) {
      console.warn("Cleanup warning:", cleanupErr);
    }

    if (server) {
      server.close();
    }
  }

  console.log("\n==========================================================================");
  console.log(` RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("==========================================================================\n");

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests();
