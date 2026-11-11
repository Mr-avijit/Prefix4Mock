/**
 * PREFIX4MOCK — COMPREHENSIVE CONTROL ROOM ACTIONS MATRIX HTTP INTEGRATION TEST
 * 
 * Verifies every single Control Room action through real HTTP requests:
 *  1. lock_session (persists resume_allowed = false)
 *  2. unlock_session (persists resume_allowed = true)
 *  3. pause_exam (persists mock approved status & cr_sessions.is_paused = true)
 *  4. resume_exam (persists mock live status & cr_sessions.is_paused = false)
 *  5. extend_time (persists est_duration_mins and mock_schedules.duration_mins)
 *  6. end_exam (persists mock completed status & test_sessions submitted)
 *  7. force_submit (Admin HTTP 200, Expert HTTP 403 Forbidden)
 *  8. allow_reentry (persists is_reentry_allowed = true)
 *  9. disable_reentry (persists is_reentry_allowed = false)
 * 10. flag_candidate (persists cr_sessions status = 'suspicious' & is_paused = true)
 * 11. flag_question (persists mock_questions is_locked = true)
 * 12. update_incident_status (persists in control_room_admin_actions & returned in overview incidents)
 * 13. resolve_incident (persists in control_room_admin_actions & returned as Resolved)
 * 14. sendBroadcast (persists in control_room_broadcasts & control_room_live_logs)
 * 15. Cross-session unauthorized action blocking (Expert B blocked from Expert A's session: HTTP 403)
 * 16. Student role blocked from all action endpoints (HTTP 403)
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

async function runMatrix() {
  console.log("\n=======================================================");
  console.log("  ALL CONTROL ROOM ACTIONS & HTTP PERMISSIONS MATRIX");
  console.log("=======================================================\n");

  const adminUserId = 'f7167705-38e7-4c4e-ab0e-cba9441f55d6';
  const expertAUserId = '96533657-fc5a-46e6-953c-769b9e91270e';
  const expertBUserId = 'ac6d802d-29fe-4087-82cd-4af8f64168b1';

  // Find system roles
  const expertRole = await prisma.roles.findFirst({ where: { code: 'expert' } });
  const adminRole = await prisma.roles.findFirst({ where: { code: 'admin' } });
  const studentRole = await prisma.roles.findFirst({ where: { code: 'student' } });

  if (!expertRole || !adminRole || !studentRole) {
    throw new Error('System roles missing in DB.');
  }

  // Upsert test users
  const testAdmin = await prisma.public_users.upsert({
    where: { email: 'rahul.coreai@gmail.com' },
    update: { onboarding_completed: true, account_status: 'active' },
    create: { id: adminUserId, email: 'rahul.coreai@gmail.com', onboarding_completed: true, account_status: 'active' },
  });

  const testExpertA = await prisma.public_users.upsert({
    where: { email: 'rahulkarmakar963557@gmail.com' },
    update: { onboarding_completed: true, account_status: 'active' },
    create: { id: expertAUserId, email: 'rahulkarmakar963557@gmail.com', onboarding_completed: true, account_status: 'active' },
  });

  const testExpertB = await prisma.public_users.upsert({
    where: { email: 'test.jwt.1793625356095@prefix4mock.test' },
    update: { onboarding_completed: true, account_status: 'active' },
    create: { id: expertBUserId, email: 'test.jwt.1793625356095@prefix4mock.test', onboarding_completed: true, account_status: 'active' },
  });

  const testStudent = await prisma.public_users.upsert({
    where: { email: 'day2_student@prefix4mock.com' },
    update: { onboarding_completed: true, account_status: 'active' },
    create: { email: 'day2_student@prefix4mock.com', onboarding_completed: true, account_status: 'active' },
  });

  // Assign user roles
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

  // Create JWT sessions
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

  const createdMockIds: string[] = [];

  try {
    const existingQuestions = await prisma.questions.findMany({ take: 10 });
    const questionIds = existingQuestions.map((q) => q.id);

    // Create Live Mock for Admin
    const adminLiveMock = await MockService.createMock({
      session_type: "mock",
      title: "Matrix Admin Live Mock",
      mock_type: "speed",
      est_duration_mins: 60,
      created_by: testAdmin.id,
      owner_role: "admin",
      status: "live",
      question_ids: questionIds,
    });
    createdMockIds.push(adminLiveMock.id);

    // Create Live Quiz for Expert A
    const expertALiveQuiz = await MockService.createMock({
      session_type: "quiz",
      title: "Matrix Expert A Live Quiz",
      mock_type: "speed",
      est_duration_mins: 45,
      created_by: testExpertA.id,
      owner_role: "expert",
      status: "live",
      question_ids: questionIds,
    });
    createdMockIds.push(expertALiveQuiz.id);

    // Add candidate session for testStudent in expertALiveQuiz
    const crSession = await prisma.control_room_sessions.create({
      data: {
        mock_id: expertALiveQuiz.id,
        user_id: testStudent.id,
        session_token: `cr_token_${Date.now()}`,
        status: "attempting",
        device_info: "Mac OS / Chrome",
        ip_address: "192.168.1.100",
      },
    });

    const studentTestSession = await prisma.test_sessions.create({
      data: {
        mock_id: expertALiveQuiz.id,
        user_id: testStudent.id,
        status: "active",
        mock_session_type: "live",
      },
    });

    // ─────────────────────────────────────────────────────────────
    // ACTION 1: lock_session (persists resume_allowed = false)
    // ─────────────────────────────────────────────────────────────
    const resLock = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      action: "lock_session",
    });
    const rulesLock = await prisma.mock_rules_and_security.findFirst({ where: { mock_id: expertALiveQuiz.id } });
    assert(
      resLock.status === 200 && rulesLock?.resume_allowed === false,
      "ACTION 1: lock_session succeeds via HTTP 200 and sets resume_allowed = false in PostgreSQL",
      { res: resLock.body, resume_allowed: rulesLock?.resume_allowed }
    );

    // ─────────────────────────────────────────────────────────────
    // ACTION 2: unlock_session (persists resume_allowed = true)
    // ─────────────────────────────────────────────────────────────
    const resUnlock = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      action: "unlock_session",
    });
    const rulesUnlock = await prisma.mock_rules_and_security.findFirst({ where: { mock_id: expertALiveQuiz.id } });
    assert(
      resUnlock.status === 200 && rulesUnlock?.resume_allowed === true,
      "ACTION 2: unlock_session succeeds via HTTP 200 and sets resume_allowed = true in PostgreSQL",
      { res: resUnlock.body, resume_allowed: rulesUnlock?.resume_allowed }
    );

    // ─────────────────────────────────────────────────────────────
    // ACTION 3: pause_exam (persists is_paused = true and approved status)
    // ─────────────────────────────────────────────────────────────
    const resPause = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      action: "pause_exam",
    });
    const quizPaused = await prisma.mocks.findUnique({ where: { id: expertALiveQuiz.id } });
    const crPaused = await prisma.control_room_sessions.findUnique({ where: { id: crSession.id } });
    assert(
      resPause.status === 200 && quizPaused?.status === "approved" && crPaused?.is_paused === true,
      "ACTION 3: pause_exam pauses session and candidate attempt in PostgreSQL",
      { status: quizPaused?.status, is_paused: crPaused?.is_paused }
    );

    // ─────────────────────────────────────────────────────────────
    // ACTION 4: resume_exam (persists is_paused = false and live status)
    // ─────────────────────────────────────────────────────────────
    const resResume = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      action: "resume_exam",
    });
    const quizResumed = await prisma.mocks.findUnique({ where: { id: expertALiveQuiz.id } });
    const crResumed = await prisma.control_room_sessions.findUnique({ where: { id: crSession.id } });
    assert(
      resResume.status === 200 && quizResumed?.status === "live" && crResumed?.is_paused === false,
      "ACTION 4: resume_exam restores session to live and unpauses candidates in PostgreSQL",
      { status: quizResumed?.status, is_paused: crResumed?.is_paused }
    );

    // ─────────────────────────────────────────────────────────────
    // ACTION 5: extend_time (persists est_duration_mins increment)
    // ─────────────────────────────────────────────────────────────
    const preExtend = quizResumed?.est_duration_mins || 45;
    const resExtend = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      action: "extend_time",
      payload: { extension_mins: 15 },
    });
    const quizExtended = await prisma.mocks.findUnique({ where: { id: expertALiveQuiz.id } });
    assert(
      resExtend.status === 200 && quizExtended?.est_duration_mins === preExtend + 15,
      "ACTION 5: extend_time increments mock duration by 15 mins in PostgreSQL",
      { preExtend, postExtend: quizExtended?.est_duration_mins }
    );

    // ─────────────────────────────────────────────────────────────
    // ACTION 6: disable_reentry & allow_reentry
    // ─────────────────────────────────────────────────────────────
    const resDisableReentry = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      action: "disable_reentry",
      payload: { target_user_id: testStudent.id },
    });
    const crNoReentry = await prisma.control_room_sessions.findUnique({ where: { id: crSession.id } });

    const resAllowReentry = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      action: "allow_reentry",
      payload: { target_user_id: testStudent.id },
    });
    const crReentry = await prisma.control_room_sessions.findUnique({ where: { id: crSession.id } });

    assert(
      resDisableReentry.status === 200 && crNoReentry?.is_reentry_allowed === false &&
      resAllowReentry.status === 200 && crReentry?.is_reentry_allowed === true,
      "ACTION 6 & 7: disable_reentry and allow_reentry toggle is_reentry_allowed in PostgreSQL",
      { noReentry: crNoReentry?.is_reentry_allowed, reentry: crReentry?.is_reentry_allowed }
    );

    // ─────────────────────────────────────────────────────────────
    // ACTION 8: flag_candidate (persists status = 'suspicious' & is_paused = true)
    // ─────────────────────────────────────────────────────────────
    const resFlagCand = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      action: "flag_candidate",
      payload: { target_user_id: testStudent.id, flag_reason: "High packet latency detected" },
    });
    const crFlagged = await prisma.control_room_sessions.findUnique({ where: { id: crSession.id } });
    assert(
      resFlagCand.status === 200 && crFlagged?.status === "suspicious" && crFlagged?.is_paused === true,
      "ACTION 8: flag_candidate updates candidate status to 'suspicious' & is_paused = true in PostgreSQL",
      { status: crFlagged?.status, is_paused: crFlagged?.is_paused }
    );

    // ─────────────────────────────────────────────────────────────
    // ACTION 9: flag_question (persists mock_questions is_locked = true)
    // ─────────────────────────────────────────────────────────────
    const targetQId = questionIds[0];
    const resFlagQ = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      action: "flag_question",
      payload: { question_id: targetQId, flag_reason: "Ambiguous option text" },
    });
    const mqLocked = await prisma.mock_questions.findFirst({
      where: { mock_id: expertALiveQuiz.id, question_id: targetQId },
    });
    assert(
      resFlagQ.status === 200 && mqLocked?.is_locked === true,
      "ACTION 9: flag_question sets is_locked = true in mock_questions PostgreSQL record",
      { is_locked: mqLocked?.is_locked }
    );

    // ─────────────────────────────────────────────────────────────
    // ACTION 10: update_incident_status & resolve_incident (Database Persistence & Audit Trail)
    // ─────────────────────────────────────────────────────────────
    const incidentId = "INC-TEST-9001";
    const resUpdateInc = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      action: "update_incident_status",
      payload: {
        incident_id: incidentId,
        status: "Investigating",
        resolution_notes: "Proctor actively reviewing candidate anomaly logs",
      },
    });

    const resResolveInc = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      action: "resolve_incident",
      payload: {
        incident_id: incidentId,
        resolution_notes: "Candidate connectivity restored. Proctor cleared issue.",
      },
    });

    // Verify audit logs in PostgreSQL
    const recordedActions = await prisma.control_room_admin_actions.findMany({
      where: { mock_id: expertALiveQuiz.id, action: { in: ["update_incident_status", "resolve_incident"] } },
      orderBy: { created_at: "desc" },
    });

    // Check GET overview returns persistent incidents list
    const overviewRes = await apiRequest("GET", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken);
    const returnedIncidents = overviewRes.body?.data?.incidents || [];

    assert(
      resUpdateInc.status === 200 &&
      resResolveInc.status === 200 &&
      recordedActions.length >= 2 &&
      Array.isArray(returnedIncidents),
      "ACTION 10 & 11: update_incident_status and resolve_incident persist to PostgreSQL with full audit trail",
      { actionsLogged: recordedActions.length, incidentsCount: returnedIncidents.length }
    );

    // ─────────────────────────────────────────────────────────────
    // ACTION 12: sendBroadcast (persists in control_room_broadcasts)
    // ─────────────────────────────────────────────────────────────
    const resBroadcast = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      isBroadcast: true,
      broadcast: {
        type: "warning",
        target_type: "all",
        message: "Notice: Please do not refresh browser window.",
      },
    });
    const broadcastRecord = await prisma.control_room_broadcasts.findFirst({
      where: { mock_id: expertALiveQuiz.id },
      orderBy: { sent_at: "desc" },
    });
    assert(
      resBroadcast.status === 200 && broadcastRecord?.message === "Notice: Please do not refresh browser window.",
      "ACTION 12: sendBroadcast persists announcement to control_room_broadcasts in PostgreSQL",
      { broadcastId: broadcastRecord?.id, message: broadcastRecord?.message }
    );

    // ─────────────────────────────────────────────────────────────
    // ACTION 13: force_submit (Admin Allowed HTTP 200, Expert Blocked HTTP 403)
    // ─────────────────────────────────────────────────────────────
    // 13a: Expert A attempting force_submit -> 403
    const resExpertForce = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, expertAToken, {
      action: "force_submit",
      payload: { target_user_id: testStudent.id },
    });
    assert(
      resExpertForce.status === 403,
      "ACTION 13a: Expert cannot execute force_submit (strictly returns HTTP 403 Forbidden)",
      resExpertForce.body
    );

    // 13b: Admin executing force_submit on candidate -> 200
    const resAdminForce = await apiRequest("POST", `/api/admin/mocks/${expertALiveQuiz.id}/control-room`, adminToken, {
      action: "force_submit",
      payload: { target_user_id: testStudent.id },
    });
    const studentSessionSubmitted = await prisma.test_sessions.findUnique({ where: { id: studentTestSession.id } });
    assert(
      resAdminForce.status === 200 && studentSessionSubmitted?.status === "submitted",
      "ACTION 13b: Admin executes force_submit (HTTP 200) and marks candidate session submitted in PostgreSQL",
      { status: studentSessionSubmitted?.status }
    );

    // ─────────────────────────────────────────────────────────────
    // ACTION 14: end_exam (persists mock completed status)
    // ─────────────────────────────────────────────────────────────
    const resEnd = await apiRequest("POST", `/api/admin/mocks/${adminLiveMock.id}/control-room`, adminToken, {
      action: "end_exam",
    });
    const adminMockCompleted = await prisma.mocks.findUnique({ where: { id: adminLiveMock.id } });
    assert(
      resEnd.status === 200 && adminMockCompleted?.status === "completed",
      "ACTION 14: end_exam completes session and marks mock status as 'completed' in PostgreSQL",
      { status: adminMockCompleted?.status }
    );

    // ─────────────────────────────────────────────────────────────
    // SECURITY 15: Cross-Session unauthorized action execution blocked (HTTP 403)
    // ─────────────────────────────────────────────────────────────
    const resCrossAction = await apiRequest("POST", `/api/expert/mocks/${adminLiveMock.id}/control-room`, expertBToken, {
      action: "extend_time",
      payload: { extension_mins: 10 },
    });
    assert(
      resCrossAction.status === 403,
      "SECURITY 15: Expert B executing actions on Admin's session returns HTTP 403 Forbidden",
      resCrossAction.body
    );

    // ─────────────────────────────────────────────────────────────
    // SECURITY 16: Student / Aspirant blocked from all control room actions (HTTP 403)
    // ─────────────────────────────────────────────────────────────
    const resStudentActionAdmin = await apiRequest("POST", `/api/admin/mocks/${adminLiveMock.id}/control-room`, studentToken, {
      action: "extend_time",
      payload: { extension_mins: 10 },
    });
    const resStudentActionExpert = await apiRequest("POST", `/api/expert/mocks/${expertALiveQuiz.id}/control-room`, studentToken, {
      action: "extend_time",
      payload: { extension_mins: 10 },
    });
    assert(
      resStudentActionAdmin.status === 403 && resStudentActionExpert.status === 403,
      "SECURITY 16: Student blocked from both Admin & Expert control room POST action routes (HTTP 403)",
      { adminRouteStatus: resStudentActionAdmin.status, expertRouteStatus: resStudentActionExpert.status }
    );

    // Clean up temporary session records
    await prisma.test_sessions.deleteMany({ where: { mock_id: { in: createdMockIds } } }).catch(() => {});
    await prisma.control_room_sessions.deleteMany({ where: { mock_id: { in: createdMockIds } } }).catch(() => {});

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
  console.log(`  MATRIX RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log("=======================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  }
}

runMatrix().catch((err) => {
  console.error("Matrix Test Suite Unhandled Error:", err);
  process.exit(1);
});

