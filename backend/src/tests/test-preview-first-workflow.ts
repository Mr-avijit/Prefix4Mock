/**
 * PREVIEW-FIRST ASSESSMENT WORKFLOW VALIDATION TEST
 * Strictly tests the 13 workflow acceptance criteria.
 */

import http from "http";
import crypto from "crypto";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { AuthenticatedUser } from "../types";

let passed = 0;
let failed = 0;

function assert(condition: boolean, desc: string, detail?: any) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${desc}`);
    passed++;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${desc}`, detail !== undefined ? detail : "");
    failed++;
  }
}

async function apiRequest(
  urlStr: string,
  method: string,
  token?: string,
  body?: any
): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    let rawPayload: string | undefined;
    if (body !== undefined) {
      rawPayload = JSON.stringify(body);
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = String(Buffer.byteLength(rawPayload));
    } else if (method === "POST" || method === "PUT") {
      headers["Content-Length"] = "0";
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
  console.log("\n==========================================================================");
  console.log(" PREFIX4MOCK — PREVIEW-FIRST ASSESSMENT WORKFLOW VALIDATION");
  console.log("==========================================================================\n");

  const BACKEND_BASE = "http://localhost:4000";

  // 1. Setup a fresh test user
  const uid = crypto.randomUUID();
  const email = `preview.tester.${Date.now()}@prefix4mock.test`;
  await prisma.public_users.create({
    data: { id: uid, email, account_status: "active", onboarding_completed: true },
  });
  await prisma.user_profiles.create({
    data: { user_id: uid, display_name: "Preview Tester", first_name: "Preview", last_name: "User", onboarding_completed: true },
  });
  const studentRole = await prisma.roles.findFirst({ where: { code: "student" } });
  if (studentRole) {
    await prisma.user_roles.create({ data: { user_id: uid, role_id: studentRole.id, is_primary: true } });
  }

  const authUser: AuthenticatedUser = {
    id: uid,
    email,
    role: "student",
    accountStatus: "active",
    onboardingCompleted: true,
  };

  const session = await SessionService.createSession(authUser);
  const token = session.accessToken;

  // 2. Fetch available live mock
  const availRes = await apiRequest(`${BACKEND_BASE}/api/student/mocks/available?session_type=mock&status=live`, "GET", token);
  assert(availRes.status === 200, "1. Discovery API returns 200 OK for live mocks");
  const liveMocks = availRes.body.data?.mocks || availRes.body.mocks || [];
  assert(liveMocks.length > 0, "2. Found at least one live mock for testing");
  const testMock = liveMocks[0];

  // 3. Clean up any existing registration for this test user
  await prisma.session_registrations.deleteMany({ where: { user_id: uid, mock_id: testMock.id } });
  await prisma.test_sessions.deleteMany({ where: { user_id: uid, mock_id: testMock.id } });

  // 4. Test: Unregistered user registers via POST /api/student/mocks/:mockId/register
  console.log("\nTesting Registration Operation (Separate from Attempt Creation)...");
  const regRes = await apiRequest(`${BACKEND_BASE}/api/student/mocks/${testMock.id}/register`, "POST", token);
  assert(regRes.status === 200, "3. Registration API returns 200 OK");
  assert(regRes.body.success === true, "4. Registration succeeds");

  // 5. Verification: NO attempt is created during registration!
  const attemptsAfterReg = await prisma.test_sessions.count({
    where: { user_id: uid, mock_id: testMock.id },
  });
  assert(attemptsAfterReg === 0, "5. VERIFIED: Zero test_sessions exist after registration (No auto-start)");

  // 6. Test: Fetch session details (for Preview Page)
  console.log("\nTesting Assessment Preview Page Data Endpoint...");
  const detailsRes = await apiRequest(`${BACKEND_BASE}/api/student/mocks/${testMock.id}/details`, "GET", token);
  assert(detailsRes.status === 200, "6. Preview details API returns 200 OK");
  const sessionDetails = detailsRes.body.data?.session || detailsRes.body.session;
  assert(sessionDetails.is_registered === true, "7. Session details reports is_registered === true");
  assert(sessionDetails.active_session_id === null, "8. Session details reports active_session_id === null");

  // 7. Test: Explicit Start Assessment
  console.log("\nTesting Explicit Start Assessment Action...");
  const startRes = await apiRequest(`${BACKEND_BASE}/api/student/mocks/start`, "POST", token, { mockId: testMock.id });
  assert(startRes.status === 200, "9. Start Assessment returns 200 OK");
  const activeSessionId = startRes.body.sessionId || startRes.body.session?.id || startRes.body.data?.session?.id;
  assert(Boolean(activeSessionId), "10. Start Assessment returns valid active sessionId");

  // 8. Verification: Exactly 1 test_session created
  const attemptsAfterStart = await prisma.test_sessions.count({
    where: { user_id: uid, mock_id: testMock.id },
  });
  assert(attemptsAfterStart === 1, "11. VERIFIED: Exactly 1 active test_session created after explicit start");

  // 9. Test: Re-calling Start returns 409 and existing sessionId (Duplicate Attempt Prevention)
  console.log("\nTesting Duplicate Attempt Prevention...");
  const duplicateStartRes = await apiRequest(`${BACKEND_BASE}/api/student/mocks/start`, "POST", token, { mockId: testMock.id });
  assert(duplicateStartRes.status === 409, "12. Duplicate Start request returns HTTP 409 Conflict");
  assert(duplicateStartRes.body.sessionId === activeSessionId, "13. HTTP 409 returns existing active sessionId for resume");

  // Clean up test user
  await prisma.test_sessions.deleteMany({ where: { user_id: uid } });
  await prisma.session_registrations.deleteMany({ where: { user_id: uid } });
  await prisma.user_roles.deleteMany({ where: { user_id: uid } });
  await prisma.user_profiles.deleteMany({ where: { user_id: uid } });
  await prisma.public_users.deleteMany({ where: { id: uid } });

  console.log("\n--------------------------------------------------------------------------");
  console.log(` SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log("--------------------------------------------------------------------------\n");

  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error("Test error:", e);
  process.exit(1);
});

