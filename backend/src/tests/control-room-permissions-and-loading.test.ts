/**
 * PREFIX4MOCK — CONTROL ROOM ROLE PERMISSIONS, SKELETON & ACTION VERIFICATION TEST SUITE
 * 
 * Verifies:
 *  1. Admin opens Admin Mock (HTTP 200)
 *  2. Admin opens Expert Mock (HTTP 200 - Admin platform oversight)
 *  3. Admin opens Admin Quiz (HTTP 200)
 *  4. Admin opens Expert Quiz (HTTP 200)
 *  5. Expert A opens own Quiz session via /api/expert/mocks/:id/control-room without admin approval (HTTP 200)
 *  6. Expert B attempting to open Expert A's Quiz returns HTTP 403
 *  7. Expert A attempting to open Admin's Quiz returns HTTP 403
 *  8. Expert A attempting to open Expert B's Mock returns HTTP 403
 *  9. Expert A attempting to open unapproved Expert Mock returns HTTP 403
 * 10. Expert A attempting to execute force_submit returns HTTP 403 (Admin-only)
 * 11. Expert A viewing candidate list has candidate IP addresses masked (***.***.***.***)
 * 12. Expert attempting cross-session action returns HTTP 403
 * 13. Student / Aspirant user attempting to access Control Room endpoints returns HTTP 403
 * 14. Real action execution updates database state (e.g. extend duration / pause / lock)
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

async function runSuite() {
  console.log("\n=======================================================");
  console.log("  CONTROL ROOM PERMISSIONS & ACTION VALIDATION SUITE");
  console.log("=======================================================\n");

  const adminUserId = 'f7167705-38e7-4c4e-ab0e-cba9441f55d6';
  const expertAUserId = '96533657-fc5a-46e6-953c-769b9e91270e';
  const expertBUserId = 'ac6d802d-29fe-4087-82cd-4af8f64168b1';

  // Ensure roles exist
  const expertRole = await prisma.roles.findFirst({ where: { code: 'expert' } });
  const adminRole = await prisma.roles.findFirst({ where: { code: 'admin' } });
  const studentRole = await prisma.roles.findFirst({ where: { code: 'student' } });

  if (!expertRole || !adminRole || !studentRole) {
    throw new Error('System roles missing in DB.');
  }

  // Ensure test users exist in public_users
  const testAdmin = await prisma.public_users.upsert({
    where: { email: 'rahul.coreai@gmail.com' },
    update: { onboarding_completed: true, account_status: 'active' },
    create: {
      id: adminUserId,
      email: 'rahul.coreai@gmail.com',
      onboarding_completed: true,
      account_status: 'active',
    },
  });

  const testExpertA = await prisma.public_users.upsert({
    where: { email: 'rahulkarmakar963557@gmail.com' },
    update: { onboarding_completed: true, account_status: 'active' },
    create: {
      id: expertAUserId,
      email: 'rahulkarmakar963557@gmail.com',
      onboarding_completed: true,
      account_status: 'active',
    },
  });

  const testExpertB = await prisma.public_users.upsert({
    where: { email: 'test.jwt.1793625356095@prefix4mock.test' },
    update: { onboarding_completed: true, account_status: 'active' },
    create: {
      id: expertBUserId,
      email: 'test.jwt.1793625356095@prefix4mock.test',
      onboarding_completed: true,
      account_status: 'active',
    },
  });

  const testStudent = await prisma.public_users.upsert({
    where: { email: 'day2_student@prefix4mock.com' },
    update: { onboarding_completed: true, account_status: 'active' },
    create: {
      email: 'day2_student@prefix4mock.com',
      onboarding_completed: true,
      account_status: 'active',
    },
  });

  await prisma.user_roles.upsert({
    where: { user_id_role_id: { user_id: testAdmin.id, role_id: adminRole.id } },
    update: { is_primary: true },
    create: { user_id: testAdmin.id, role_id: adminRole.id, is_primary: true },
  });
  await prisma.user_roles.upsert({
    where: { user_id_role_id: { user_id: testExpertA.id, role_id: expertRole.id } },
    update: { is_primary: true },
    create: { user_id: testExpertA.id, role_id: expertRole.id, is_primary: true },
  });
  await prisma.user_roles.upsert({
    where: { user_id_role_id: { user_id: testExpertB.id, role_id: expertRole.id } },
    update: { is_primary: true },
    create: { user_id: testExpertB.id, role_id: expertRole.id, is_primary: true },
  });
  await prisma.user_roles.upsert({
    where: { user_id_role_id: { user_id: testStudent.id, role_id: studentRole.id } },
    update: { is_primary: true },
    create: { user_id: testStudent.id, role_id: studentRole.id, is_primary: true },
  });

  // Create JWT active sessions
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
  const studentSession = await SessionService.createSession({
    id: testStudent.id,
    email: testStudent.email,
    role: 'student',
    accountStatus: 'active',
    onboardingCompleted: true,
  });

  const adminToken = adminSession.accessToken;
  const expertAToken = expertASession.accessToken;
  const expertBToken = expertBSession.accessToken;
  const studentToken = studentSession.accessToken;

  // Start HTTP Server
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  console.log(`[HTTP Test Server] Ready at ${baseUrl}\n`);

  const createdMockIds: string[] = [];

  try {
    // Find test questions (Mocks require at least 10 questions)
    let existingQuestions = await prisma.questions.findMany({ take: 10 });
    const questionIds = existingQuestions.map((q) => q.id);

    // 1. Create Admin Mock
    const adminMock = await MockService.createMock({
      session_type: "mock",
      title: "CR Suite Admin Mock",
      mock_type: "speed",
      est_duration_mins: 60,
      created_by: testAdmin.id,
      owner_role: "admin",
      status: "live",
      question_ids: questionIds,
    });
    createdMockIds.push(adminMock.id);

    // 2. Create Expert A Quiz (Scheduled)
    const expertAQuiz = await MockService.createMock({
      session_type: "quiz",
      title: "CR Suite Expert A Quiz",
      mock_type: "speed",
      est_duration_mins: 30,
      created_by: testExpertA.id,
      owner_role: "expert",
      status: "scheduled",
      question_ids: questionIds,
    });
    createdMockIds.push(expertAQuiz.id);

    // 3. Create Expert A Unapproved Mock (Draft)
    const expertAUnapprovedMock = await MockService.createMock({
      session_type: "mock",
      title: "CR Suite Expert A Draft Mock",
      mock_type: "speed",
      est_duration_mins: 60,
      created_by: testExpertA.id,
      owner_role: "expert",
      status: "draft",
      question_ids: questionIds,
    });
    createdMockIds.push(expertAUnapprovedMock.id);

    // 4. Create Expert B Quiz (Live)
    const expertBQuiz = await MockService.createMock({
      session_type: "quiz",
      title: "CR Suite Expert B Live Quiz",
      mock_type: "speed",
      est_duration_mins: 30,
      created_by: testExpertB.id,
      owner_role: "expert",
      status: "live",
      question_ids: questionIds,
    });
    createdMockIds.push(expertBQuiz.id);

    // 5. Create Expert B Approved Mock
    const expertBMock = await MockService.createMock({
      session_type: "mock",
      title: "CR Suite Expert B Approved Mock",
      mock_type: "speed",
      est_duration_mins: 60,
      created_by: testExpertB.id,
      owner_role: "expert",
      status: "draft",
      question_ids: questionIds,
    });
    await MockService.submitMockForReview(expertBMock.id, testExpertB.id);
    await MockService.approveMock(expertBMock.id, testAdmin.id);
    createdMockIds.push(expertBMock.id);

    // 6. Create Admin Quiz
    const adminQuiz = await MockService.createMock({
      session_type: "quiz",
      title: "CR Suite Admin Quiz",
      mock_type: "speed",
      est_duration_mins: 45,
      created_by: testAdmin.id,
      owner_role: "admin",
      status: "live",
      question_ids: questionIds,
    });
    createdMockIds.push(adminQuiz.id);

    // ── SCENARIO 1: Admin opening Admin Mock ──
    const res1 = await apiRequest("GET", `/api/admin/mocks/${adminMock.id}/control-room`, adminToken);
    assert(
      res1.status === 200 && res1.body?.data?.mock?.id === adminMock.id,
      "Scenario 1: Admin opening Admin Mock returns HTTP 200 with session details",
      res1.body
    );

    // ── SCENARIO 2: Admin opening Expert Mock (Platform Oversight) ──
    const res2 = await apiRequest("GET", `/api/admin/mocks/${expertAUnapprovedMock.id}/control-room`, adminToken);
    assert(
      res2.status === 200 && res2.body?.data?.mock?.id === expertAUnapprovedMock.id,
      "Scenario 2: Admin opening Expert Mock returns HTTP 200 (Admin platform oversight)",
      res2.body
    );

    // ── SCENARIO 3: Admin opening Admin Quiz ──
    const res3 = await apiRequest("GET", `/api/admin/mocks/${adminQuiz.id}/control-room`, adminToken);
    assert(
      res3.status === 200 && res3.body?.data?.mock?.session_type === "quiz",
      "Scenario 3: Admin opening Admin Quiz returns HTTP 200",
      res3.body
    );

    // ── SCENARIO 4: Admin opening Expert Quiz ──
    const res4 = await apiRequest("GET", `/api/admin/mocks/${expertAQuiz.id}/control-room`, adminToken);
    assert(
      res4.status === 200 && res4.body?.data?.mock?.id === expertAQuiz.id,
      "Scenario 4: Admin opening Expert Quiz returns HTTP 200",
      res4.body
    );

    // ── SCENARIO 5: Expert A opening OWN Quiz session without Admin Approval ──
    const res5 = await apiRequest("GET", `/api/expert/mocks/${expertAQuiz.id}/control-room`, expertAToken);
    assert(
      res5.status === 200 && res5.body?.data?.mock?.id === expertAQuiz.id,
      "Scenario 5: Expert A opening own Quiz session via /api/expert/mocks/:id/control-room returns HTTP 200 without admin approval",
      res5.body
    );

    // ── SCENARIO 6: Expert B attempting to open Expert A's Quiz returns HTTP 403 ──
    const res6 = await apiRequest("GET", `/api/expert/mocks/${expertAQuiz.id}/control-room`, expertBToken);
    assert(
      res6.status === 403,
      "Scenario 6: Expert B accessing Expert A's Quiz returns HTTP 403 Forbidden",
      res6.body
    );

    // ── SCENARIO 7: Expert A attempting to open Admin's Quiz returns HTTP 403 ──
    const res7 = await apiRequest("GET", `/api/expert/mocks/${adminQuiz.id}/control-room`, expertAToken);
    assert(
      res7.status === 403,
      "Scenario 7: Expert A accessing Admin's Quiz returns HTTP 403 Forbidden",
      res7.body
    );

    // ── SCENARIO 8: Expert A attempting to open Expert B's Mock returns HTTP 403 ──
    const res8 = await apiRequest("GET", `/api/expert/mocks/${expertBMock.id}/control-room`, expertAToken);
    assert(
      res8.status === 403,
      "Scenario 8: Expert A accessing Expert B's Mock returns HTTP 403 Forbidden",
      res8.body
    );

    // ── SCENARIO 9: Expert A attempting to open unapproved Mock returns HTTP 403 ──
    const res9 = await apiRequest("GET", `/api/expert/mocks/${expertAUnapprovedMock.id}/control-room`, expertAToken);
    assert(
      res9.status === 403,
      "Scenario 9: Expert attempting to access unapproved Mock Control Room returns HTTP 403",
      res9.body
    );

    // ── SCENARIO 10: Expert A attempting force_submit returns HTTP 403 (Admin-only) ──
    const res10 = await apiRequest("POST", `/api/expert/mocks/${expertAQuiz.id}/control-room`, expertAToken, {
      action: "force_submit",
      payload: { target_user_id: testStudent.id },
    });
    assert(
      res10.status === 403,
      "Scenario 10: Expert executing force_submit action is strictly rejected with HTTP 403",
      res10.body
    );

    // ── SCENARIO 11: Candidate IP addresses and PII masked for Expert ──
    // Create test session for student in expertAQuiz
    const testSession = await prisma.test_sessions.create({
      data: {
        mock_id: expertAQuiz.id,
        user_id: testStudent.id,
        status: "active",
        mock_session_type: "live",
      },
    });

    const res11 = await apiRequest("GET", `/api/expert/mocks/${expertAQuiz.id}/control-room`, expertAToken);
    const cand = res11.body?.data?.candidates?.find((c: any) => c.userId === testStudent.id);
    assert(
      cand && (cand.ip === "***.***.***.***" || cand.ip === "Masked IP") && cand.email.includes("***"),
      "Scenario 11: Candidate IP addresses and emails are masked (***.***.***.***) for Expert role",
      cand
    );

    // Clean up test session
    await prisma.test_sessions.delete({ where: { id: testSession.id } });

    // ── SCENARIO 12: Expert cross-session action execution returns HTTP 403 ──
    const res12 = await apiRequest("POST", `/api/expert/mocks/${expertBQuiz.id}/control-room`, expertAToken, {
      action: "extend_time",
      payload: { extension_minutes: 10 },
    });
    assert(
      res12.status === 403,
      "Scenario 12: Expert attempting action on another session returns HTTP 403 Forbidden",
      res12.body
    );

    // ── SCENARIO 13: Student user attempting Control Room access returns HTTP 403 ──
    const res13Admin = await apiRequest("GET", `/api/admin/mocks/${adminMock.id}/control-room`, studentToken);
    const res13Expert = await apiRequest("GET", `/api/expert/mocks/${expertAQuiz.id}/control-room`, studentToken);
    assert(
      res13Admin.status === 403 && res13Expert.status === 403,
      "Scenario 13: Student user accessing admin or expert Control Room returns HTTP 403 Forbidden",
      { adminStatus: res13Admin.status, expertStatus: res13Expert.status }
    );

    // ── SCENARIO 14: Action execution updates database state ──
    const initialDuration = expertAQuiz.est_duration_mins || 30;
    const res14 = await apiRequest("POST", `/api/expert/mocks/${expertAQuiz.id}/control-room`, expertAToken, {
      action: "extend_time",
      payload: { extension_minutes: 10 },
    });
    const updatedQuiz = await prisma.mocks.findUnique({ where: { id: expertAQuiz.id } });
    assert(
      res14.status === 200 && (updatedQuiz?.est_duration_mins === initialDuration + 10),
      "Scenario 14: Action execution (extend_time) succeeds and persists to database",
      { response: res14.body, updatedDuration: updatedQuiz?.est_duration_mins }
    );

  } finally {
    // Cleanup created test mocks
    for (const mockId of createdMockIds) {
      await prisma.control_room_admin_actions.deleteMany({ where: { mock_id: mockId } }).catch(() => {});
      await prisma.control_room_broadcasts.deleteMany({ where: { mock_id: mockId } }).catch(() => {});
      await prisma.control_room_live_logs.deleteMany({ where: { mock_id: mockId } }).catch(() => {});
      await prisma.control_room_sessions.deleteMany({ where: { mock_id: mockId } }).catch(() => {});
      await prisma.mock_questions.deleteMany({ where: { mock_id: mockId } }).catch(() => {});
      await prisma.mock_rules_and_security.deleteMany({ where: { mock_id: mockId } }).catch(() => {});
      await prisma.mock_schedules.deleteMany({ where: { mock_id: mockId } }).catch(() => {});
      await prisma.mock_workflows.deleteMany({ where: { mock_id: mockId } }).catch(() => {});
      await prisma.mocks.delete({ where: { id: mockId } }).catch(() => {});
    }

    // Revoke sessions
    await SessionService.revokeAllUserSessions(testAdmin.id).catch(() => {});
    await SessionService.revokeAllUserSessions(testExpertA.id).catch(() => {});
    await SessionService.revokeAllUserSessions(testExpertB.id).catch(() => {});
    await SessionService.revokeAllUserSessions(testStudent.id).catch(() => {});

    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.$disconnect();
  }

  console.log("\n=======================================================");
  console.log(`  TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log("=======================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  }
}

runSuite().catch((err) => {
  console.error("Test Suite Unhandled Error:", err);
  process.exit(1);
});
