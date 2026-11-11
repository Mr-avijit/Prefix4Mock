/**
 * CONTROL ROOM ROOT-CAUSE AUDIT & VERIFICATION TEST SUITE
 * Validates:
 *  1. Admin opens existing Admin Mock (HTTP 200)
 *  2. Admin opens existing Expert Mock (HTTP 200)
 *  3. Admin opens existing Admin Quiz (HTTP 200)
 *  4. Admin opens existing Expert Quiz (HTTP 200)
 *  5. Valid UUID with missing record returns HTTP 404
 *  6. Invalid UUID returns HTTP 400
 *  7. Unauthorized Expert accessing Control Room returns HTTP 403
 *  8. Admin platform oversight accesses sessions created by any user
 *  9. Mock session retains session_type = 'mock'
 * 10. Quiz session retains session_type = 'quiz'
 * 11. Quiz key secrets/hashes/encrypted payloads are NEVER exposed in Control Room API responses
 * 12. Frontend response unwrap contract (json.data || json).mock parses successfully
 */

import http from "http";
import { createApp } from "../app";
import { prisma } from "../config/prisma";
import { MockService } from "../services/mock.service";
import { SessionService } from "../services/session.service";

let server: http.Server;
let baseUrl: string;

async function apiRequest(method: string, endpoint: string, token?: string, body?: any): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, baseUrl);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const req = http.request(
      url,
      {
        method,
        headers,
      },
      (res) => {
        let rawData = "";
        res.on("data", (chunk) => {
          rawData += chunk;
        });
        res.on("end", () => {
          let parsed: any;
          try {
            parsed = JSON.parse(rawData);
          } catch {
            parsed = rawData;
          }
          resolve({ status: res.statusCode || 500, body: parsed });
        });
      }
    );

    req.on("error", (err) => reject(err));

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, testName: string, detail?: any) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${testName}`);
    passedCount++;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${testName}`, detail || "");
    failedCount++;
  }
}

async function runTests() {
  console.log("\n=======================================================");
  console.log("  CONTROL ROOM ROOT-CAUSE AUDIT & VERIFICATION TESTS");
  console.log("=======================================================\n");

  // Step 0: Ensure Test Users Exist and configure authenticated sessions
  const adminUserId = 'f7167705-38e7-4c4e-ab0e-cba9441f55d6';
  const expertAUserId = '96533657-fc5a-46e6-953c-769b9e91270e';
  const expertBUserId = 'ac6d802d-29fe-4087-82cd-4af8f64168b1';

  const expertRole = await prisma.roles.findFirst({ where: { code: 'expert' } });
  const adminRole = await prisma.roles.findFirst({ where: { code: 'admin' } });
  if (!expertRole || !adminRole) throw new Error('System roles missing in DB.');

  await prisma.user_roles.upsert({
    where: { user_id_role_id: { user_id: adminUserId, role_id: adminRole.id } },
    update: { is_primary: true },
    create: { user_id: adminUserId, role_id: adminRole.id, is_primary: true },
  });
  await prisma.user_roles.upsert({
    where: { user_id_role_id: { user_id: expertAUserId, role_id: expertRole.id } },
    update: { is_primary: true },
    create: { user_id: expertAUserId, role_id: expertRole.id, is_primary: true },
  });
  await prisma.user_roles.upsert({
    where: { user_id_role_id: { user_id: expertBUserId, role_id: expertRole.id } },
    update: { is_primary: true },
    create: { user_id: expertBUserId, role_id: expertRole.id, is_primary: true },
  });

  const testAdmin = { id: adminUserId, email: 'rahul.coreai@gmail.com', role: 'admin' };
  const testExpertA = { id: expertAUserId, email: 'rahulkarmakar963557@gmail.com', role: 'expert' };
  const testExpertB = { id: expertBUserId, email: 'test.jwt.1793625356095@prefix4mock.test', role: 'expert' };

  const adminSession = await SessionService.createSession({
    id: testAdmin.id,
    email: testAdmin.email,
    role: 'admin',
    accountStatus: 'active',
    onboardingCompleted: true,
  });
  const expertASession = await SessionService.createSession({
    id: testExpertA.id,
    email: testExpertA.email,
    role: 'expert',
    accountStatus: 'active',
    onboardingCompleted: true,
  });
  const expertBSession = await SessionService.createSession({
    id: testExpertB.id,
    email: testExpertB.email,
    role: 'expert',
    accountStatus: 'active',
    onboardingCompleted: true,
  });

  const adminToken = adminSession.accessToken;
  const expertAToken = expertASession.accessToken;
  const expertBToken = expertBSession.accessToken;
  const testSessionIds = [adminSession.sessionId, expertASession.sessionId, expertBSession.sessionId];

  // Start Express HTTP Test Server
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  console.log(`[HTTP Test Server] Ready at ${baseUrl}\n`);

  // Query difficulty & language IDs
  const diff = await prisma.difficulties.findFirst();
  const lang = await prisma.languages.findFirst();
  const diffId = diff?.id || "e33e9d89-40c2-4a0b-a1e6-b6fb1a5a4cf1";
  const langId = lang?.id || "d14f492a-3507-4229-873b-73a7d4be1a01";

  // Create 10 questions for Mocks
  const mockQuestions: string[] = [];
  for (let i = 1; i <= 10; i++) {
    const q = await prisma.questions.create({
      data: {
        question_code: `CR-MCK-Q${i}-${Date.now()}`,
        statement: `Control Room Mock Test Question ${i}`,
        question_type: "single_choice",
        difficulty_id: diffId,
        language_id: langId,
        marks: 2.0,
        negative_marks: 0.5,
        created_by: testAdmin.id,
      },
    });
    await prisma.question_options.create({
      data: {
        question_id: q.id,
        option_key: "A",
        option_text: "Option A",
        is_correct: true,
      },
    });
    mockQuestions.push(q.id);
  }

  // Create 3 questions for Quizzes
  const quizQuestions: string[] = [];
  for (let i = 1; i <= 3; i++) {
    const q = await prisma.questions.create({
      data: {
        question_code: `CR-QZ-Q${i}-${Date.now()}`,
        statement: `Control Room Quiz Test Question ${i}`,
        question_type: "single_choice",
        difficulty_id: diffId,
        language_id: langId,
        marks: 1.0,
        negative_marks: 0.25,
        created_by: testAdmin.id,
      },
    });
    await prisma.question_options.create({
      data: {
        question_id: q.id,
        option_key: "A",
        option_text: "Option A",
        is_correct: true,
      },
    });
    quizQuestions.push(q.id);
  }

  // Create 4 test sessions:
  // 1. Admin-created Mock
  const adminMock = await MockService.createMock({
    session_type: "mock",
    title: "CR Admin Mock Session",
    mock_type: "speed",
    est_duration_mins: 60,
    created_by: testAdmin.id,
    owner_role: "admin",
    status: "live",
    question_ids: mockQuestions,
  });

  // 2. Expert-created Mock (submitted by expert, approved by admin)
  const expertMock = await MockService.createMock({
    session_type: "mock",
    title: "CR Expert A Mock Session",
    mock_type: "speed",
    est_duration_mins: 60,
    created_by: testExpertA.id,
    owner_role: "expert",
    status: "draft",
    question_ids: mockQuestions,
  });
  await MockService.submitMockForReview(expertMock.id, testExpertA.id);
  await MockService.approveMock(expertMock.id, testAdmin.id);

  // 3. Admin-created Quiz (scheduled)
  const adminQuiz = await MockService.createMock({
    session_type: "quiz",
    title: "CR Admin Quiz Session",
    mock_type: "speed",
    est_duration_mins: 30,
    created_by: testAdmin.id,
    owner_role: "admin",
    status: "scheduled",
    question_ids: quizQuestions,
  });

  // 4. Expert-created Quiz (scheduled)
  const expertQuiz = await MockService.createMock({
    session_type: "quiz",
    title: "CR Expert A Quiz Session",
    mock_type: "speed",
    est_duration_mins: 30,
    created_by: testExpertA.id,
    owner_role: "expert",
    status: "scheduled",
    question_ids: quizQuestions,
  });

  // --- TEST 1: Admin opens existing Admin Mock ---
  console.log("--- 1. Admin Opens Existing Admin Mock ---");
  {
    const res = await apiRequest("GET", `/api/admin/mocks/${adminMock.id}/control-room`, adminToken);
    assert(
      res.status === 200 && res.body?.success === true && res.body?.data?.mock?.id === adminMock.id,
      "1. Admin opens existing Admin Mock (HTTP 200)",
      res.body
    );
  }

  // --- TEST 2: Admin opens existing Expert Mock ---
  console.log("\n--- 2. Admin Opens Existing Expert Mock ---");
  {
    const res = await apiRequest("GET", `/api/admin/mocks/${expertMock.id}/control-room`, adminToken);
    assert(
      res.status === 200 && res.body?.success === true && res.body?.data?.mock?.id === expertMock.id,
      "2. Admin opens existing Expert Mock (HTTP 200)",
      res.body
    );
  }

  // --- TEST 3: Admin opens existing Admin Quiz ---
  console.log("\n--- 3. Admin Opens Existing Admin Quiz ---");
  {
    const res = await apiRequest("GET", `/api/admin/mocks/${adminQuiz.id}/control-room`, adminToken);
    assert(
      res.status === 200 && res.body?.success === true && res.body?.data?.mock?.id === adminQuiz.id,
      "3. Admin opens existing Admin Quiz (HTTP 200)",
      res.body
    );
  }

  // --- TEST 4: Admin opens existing Expert Quiz ---
  console.log("\n--- 4. Admin Opens Existing Expert Quiz ---");
  {
    const res = await apiRequest("GET", `/api/admin/mocks/${expertQuiz.id}/control-room`, adminToken);
    assert(
      res.status === 200 && res.body?.success === true && res.body?.data?.mock?.id === expertQuiz.id,
      "4. Admin opens existing Expert Quiz (HTTP 200)",
      res.body
    );
  }

  // --- TEST 5: Valid UUID with missing record ---
  console.log("\n--- 5. Valid UUID with Missing Record ---");
  {
    const missingUuid = "00000000-0000-0000-0000-000000000000";
    const res = await apiRequest("GET", `/api/admin/mocks/${missingUuid}/control-room`, adminToken);
    assert(
      res.status === 404 && res.body?.success === false,
      "5. Valid UUID with missing record returns HTTP 404",
      { status: res.status, body: res.body }
    );
  }

  // --- TEST 6: Invalid UUID ---
  console.log("\n--- 6. Invalid UUID Format ---");
  {
    const invalidId = "not-a-valid-uuid";
    const res = await apiRequest("GET", `/api/admin/mocks/${invalidId}/control-room`, adminToken);
    assert(
      res.status === 400 && res.body?.success === false,
      "6. Invalid UUID returns HTTP 400 Bad Request",
      { status: res.status, body: res.body }
    );
  }

  // --- TEST 7: Unauthorized Expert Access ---
  console.log("\n--- 7. Unauthorized Expert Access ---");
  {
    const res = await apiRequest("GET", `/api/admin/mocks/${expertMock.id}/control-room`, expertBToken);
    assert(
      res.status === 403 && res.body?.success === false,
      "7. Unauthorized Expert accessing Control Room returns HTTP 403 Forbidden",
      { status: res.status }
    );
  }

  // --- TEST 8: Admin Platform Oversight ---
  console.log("\n--- 8. Admin Platform Oversight ---");
  {
    const res = await apiRequest("GET", `/api/admin/mocks/${expertMock.id}/control-room`, adminToken);
    assert(
      res.status === 200 && res.body?.data?.mock?.created_by === testExpertA.id,
      "8. Admin accesses session created by another user (Platform Oversight)",
      { status: res.status }
    );
  }

  // --- TEST 9: Mock Session Controls & Payload ---
  console.log("\n--- 9. Mock Session Configuration & Controls ---");
  {
    const res = await apiRequest("GET", `/api/admin/mocks/${adminMock.id}/control-room`, adminToken);
    const mockData = res.body?.data?.mock;
    assert(
      mockData?.session_type === "mock" && res.body?.data?.stats !== undefined,
      "9. Mock session retains session_type = 'mock' and telemetry payload",
      { session_type: mockData?.session_type }
    );
  }

  // --- TEST 10: Quiz Session Controls & Payload ---
  console.log("\n--- 10. Quiz Session Configuration & Controls ---");
  {
    const res = await apiRequest("GET", `/api/admin/mocks/${expertQuiz.id}/control-room`, adminToken);
    const quizData = res.body?.data?.mock;
    assert(
      quizData?.session_type === "quiz",
      "10. Quiz session retains session_type = 'quiz'",
      { session_type: quizData?.session_type }
    );
  }

  // --- TEST 11: Quiz Key Secrets Leakage Prevention ---
  console.log("\n--- 11. Quiz Key Secrets Leakage Prevention ---");
  {
    const res = await apiRequest("GET", `/api/admin/mocks/${expertQuiz.id}/control-room`, adminToken);
    const rawString = JSON.stringify(res.body);
    const leaksKeyHash = rawString.includes("key_hash");
    const leaksKeyEncrypted = rawString.includes("key_encrypted");
    const leaksHmacSecret = rawString.includes(process.env.QUIZ_KEY_HMAC_SECRET || "dummy-hmac");
    const leaksEncSecret = rawString.includes(process.env.QUIZ_KEY_ENCRYPTION_SECRET || "dummy-enc");

    assert(
      !leaksKeyHash && !leaksKeyEncrypted && !leaksHmacSecret && !leaksEncSecret,
      "11. Quiz key secrets, hashes and encrypted payloads are NEVER exposed in Control Room API responses",
      { leaksKeyHash, leaksKeyEncrypted }
    );
  }

  // --- TEST 12: Frontend Parsing Contract Verification ---
  console.log("\n--- 12. Frontend Parsing Contract ---");
  {
    const res = await apiRequest("GET", `/api/admin/mocks/${adminMock.id}/control-room`, adminToken);
    // Simulate frontend parsing logic: const payload = json.data || json;
    const json = res.body;
    const payload = json.data || json;
    const parsedMock = payload.mock;
    const parsedStats = payload.stats;
    const parsedSessions = payload.sessions;

    assert(
      parsedMock && parsedMock.id === adminMock.id && parsedStats && Array.isArray(parsedSessions),
      "12. Frontend parses actual backend response successfully via (json.data || json).mock",
      { parsedMockId: parsedMock?.id, hasStats: !!parsedStats }
    );
  }

  // Cleanup test sessions
  console.log("\n--- Cleanup Test Sessions ---");
  const sessionIds = [adminMock.id, expertMock.id, adminQuiz.id, expertQuiz.id];
  await prisma.control_room_sessions.deleteMany({ where: { mock_id: { in: sessionIds } } });
  await prisma.control_room_live_logs.deleteMany({ where: { mock_id: { in: sessionIds } } });
  await prisma.control_room_broadcasts.deleteMany({ where: { mock_id: { in: sessionIds } } });
  await prisma.quiz_entry_keys.deleteMany({ where: { mock_id: { in: sessionIds } } });
  await prisma.mock_questions.deleteMany({ where: { mock_id: { in: sessionIds } } });
  await prisma.mock_schedules.deleteMany({ where: { mock_id: { in: sessionIds } } });
  await prisma.mock_rules_and_security.deleteMany({ where: { mock_id: { in: sessionIds } } });
  await prisma.mock_registrations.deleteMany({ where: { mock_id: { in: sessionIds } } });
  await prisma.mocks.deleteMany({ where: { id: { in: sessionIds } } });
  await prisma.question_options.deleteMany({ where: { question_id: { in: [...mockQuestions, ...quizQuestions] } } });
  await prisma.questions.deleteMany({ where: { id: { in: [...mockQuestions, ...quizQuestions] } } });
  await prisma.user_sessions.deleteMany({ where: { id: { in: testSessionIds } } });
  console.log("  ✔ Cleaned up test mock and quiz sessions.\n");

  server.close();

  console.log("=======================================================");
  console.log(`  CONTROL ROOM TESTS: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log("=======================================================");

  if (failedCount > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runTests().catch((err) => {
  console.error("Test execution fatal error:", err);
  if (server) server.close();
  process.exit(1);
});
