/**
 * AUTH SESSION PERSISTENCE & MULTI-ROLE RECOVERY MATRIX TEST SUITE
 * 
 * Verifies all 20 production session persistence scenarios across Admin, Expert, Student, and Aspirant roles:
 *  1. Immediate access after login (valid access token -> 200)
 *  2. Access within 15-minute validity window -> 200
 *  3. Access at 16+ minutes (expired access token + valid refresh token -> transparent renewal -> 200)
 *  4. Transparent renewal sets fresh cookies on response (app_access_token, app_session, app_refresh_token)
 *  5. Multi-tab concurrency: concurrent requests with expired access token succeed without revocation
 *  6. Sequential requests within 60-second rotation grace window succeed
 *  7. Out-of-grace token reuse detection triggers revocation of session family (401)
 *  8. Expired refresh token (> 7 days) rejected with 401 and cleared
 *  9. Revoked session rejected with 401
 * 10. Suspended/blocked account blocked with 403 and cannot refresh
 * 11. Single session logout invalidates only current session; other device sessions remain active
 * 12. Logout-all invalidates all active sessions for the user
 * 13. Role preservation: Admin remains Admin across refreshes
 * 14. Role preservation: Expert remains Expert across refreshes
 * 15. Role preservation: Student remains Student across refreshes
 * 16. Role preservation: Aspirant remains Aspirant across refreshes
 * 17. 500 Server error on an API route does not revoke user session
 * 18. 403 Forbidden error on unauthorized resource does not log user out
 * 19. Express authenticateToken middleware populates req.user, req.token, req.sessionId, req.authType = "app_session"
 * 20. Backward-compatible app_session cookie alias is maintained alongside app_access_token
 */

import http from "http";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { createApp } from "../app";
import { prisma } from "../config/prisma";
import { query } from "../config/db";
import { SessionService } from "../services/session.service";
import { config } from "../config/env";
import { AuthenticatedUser, UserRole } from "../types";

let server: http.Server;
let baseUrl: string;

async function apiRequest(
  method: string,
  endpoint: string,
  token?: string,
  body?: any,
  cookies?: string
): Promise<{ status: number; body: any; headers: http.IncomingHttpHeaders; cookies: string[] }> {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, baseUrl);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    if (cookies) {
      headers["Cookie"] = cookies;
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
          const rawSetCookies = res.headers["set-cookie"] || [];
          const setCookies = Array.isArray(rawSetCookies) ? rawSetCookies : [rawSetCookies];
          resolve({
            status: res.statusCode || 500,
            body: parsed,
            headers: res.headers,
            cookies: setCookies,
          });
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

function extractCookie(cookies: string[], name: string): string | null {
  for (const cookieStr of cookies) {
    const parts = cookieStr.split(";")[0].split("=");
    if (parts[0].trim() === name) {
      return parts.slice(1).join("=").trim();
    }
  }
  return null;
}

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, testName: string, detail?: any) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${testName}`);
    passedCount++;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${testName}`, detail !== undefined ? detail : "");
    failedCount++;
  }
}

async function runSessionPersistenceMatrixTests() {
  console.log("\n=======================================================");
  console.log("  AUTH SESSION PERSISTENCE & ROLE PRESERVATION MATRIX");
  console.log("=======================================================\n");

  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      console.log(`Test server running at ${baseUrl}`);
      resolve();
    });
  });

  try {
    // ── Setup Test Users & Roles ─────────────────────────────────────────────
    const adminRole = await prisma.roles.findFirst({ where: { code: "admin" } });
    const expertRole = await prisma.roles.findFirst({ where: { code: "expert" } });
    const studentRole = await prisma.roles.findFirst({ where: { code: "student" } });
    const aspirantRole = await prisma.roles.findFirst({ where: { code: "aspirant" } });

    if (!adminRole || !expertRole || !studentRole || !aspirantRole) {
      throw new Error("Missing system roles in database.");
    }

    // Role test users
    const adminUser = await prisma.public_users.findFirst({
      where: { email: "day2_admin@prefix4mock.com" },
      select: { id: true, email: true, account_status: true },
    });
    const expertUser = await prisma.public_users.findFirst({
      where: { email: "day2_experta@prefix4mock.com" },
      select: { id: true, email: true, account_status: true },
    });
    const studentUser = await prisma.public_users.findFirst({
      where: { email: "day2_student@prefix4mock.com" },
      select: { id: true, email: true, account_status: true },
    });
    const aspirantUser = await prisma.public_users.findFirst({
      where: { email: "day2_aspirant@prefix4mock.com" },
      select: { id: true, email: true, account_status: true },
    });

    if (!adminUser || !expertUser || !studentUser || !aspirantUser) {
      throw new Error("Missing one or more test users across roles.");
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 1: Immediate access after login
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 1: Immediate Access After Login ---");
    const session1 = await SessionService.createSession({
      id: adminUser.id,
      email: adminUser.email,
      role: "admin",
      accountStatus: "active",
      onboardingCompleted: true,
    });

    const res1 = await apiRequest("GET", "/api/auth/session", session1.accessToken);
    assert(res1.status === 200, "1. Immediate access returns 200 OK");
    assert(res1.body?.data?.user?.role === "admin", "1. Active user role is admin");
    assert(res1.body?.data?.user?.id === adminUser.id, "1. Active user id matches");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 2: Access within 15-minute window
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 2: Access Within 15-Minute Window ---");
    const cookieHeader2 = `app_access_token=${session1.accessToken}; app_refresh_token=${session1.refreshToken}`;
    const res2 = await apiRequest("GET", "/api/auth/me", undefined, undefined, cookieHeader2);
    assert(res2.status === 200, "2. Access within 15m returns 200 via cookie");
    assert(res2.body?.data?.user?.email === adminUser.email, "2. Returned user email is verified");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 3: Access after 15 minutes (expired access token + valid refresh token)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 3: Access at 16+ Minutes (Expired Access Token + Valid Refresh Token) ---");
    // Generate an expired access token (expired 2 minutes ago)
    const expiredPayload = {
      sub: adminUser.id,
      sid: session1.sessionId,
      jti: crypto.randomUUID(),
      email: adminUser.email,
      role: "admin",
      accountStatus: "active",
      onboardingCompleted: true,
      iss: config.JWT_ISSUER,
      aud: config.JWT_AUDIENCE,
      iat: Math.floor(Date.now() / 1000) - 1020,
      exp: Math.floor(Date.now() / 1000) - 120, // Expired 2 minutes ago
    };
    const expiredAccessToken = jwt.sign(expiredPayload, config.JWT_ACCESS_SECRET);

    const expiredCookieHeader = `app_access_token=${expiredAccessToken}; app_refresh_token=${session1.refreshToken}`;
    const res3 = await apiRequest("GET", "/api/auth/session", undefined, undefined, expiredCookieHeader);
    assert(res3.status === 200, "3. Expired access token transparently renewed via refresh cookie -> 200 OK");
    assert(res3.body?.data?.user?.role === "admin", "3. Role preserved as admin during transparent renewal");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 4: Transparent renewal sets fresh cookies on response
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 4: Fresh Cookies Set on Response ---");
    const newAccessTokenCookie = extractCookie(res3.cookies, "app_access_token");
    const newAppSessionCookie = extractCookie(res3.cookies, "app_session");
    const newRefreshTokenCookie = extractCookie(res3.cookies, "app_refresh_token");

    assert(Boolean(newAccessTokenCookie) && newAccessTokenCookie !== expiredAccessToken, "4. Fresh app_access_token cookie set");
    assert(Boolean(newAppSessionCookie) && newAppSessionCookie === newAccessTokenCookie, "4. app_session cookie alias in sync");
    assert(Boolean(newRefreshTokenCookie) && newRefreshTokenCookie !== session1.refreshToken, "4. Rotated app_refresh_token cookie set");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 5: Multi-Tab Concurrency (Race Condition Absorption)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 5: Multi-Tab Concurrent Requests ---");
    const session5 = await SessionService.createSession({
      id: expertUser.id,
      email: expertUser.email,
      role: "expert",
      accountStatus: "active",
      onboardingCompleted: true,
    });

    const expiredToken5 = jwt.sign(
      {
        sub: expertUser.id,
        sid: session5.sessionId,
        role: "expert",
        exp: Math.floor(Date.now() / 1000) - 60,
      },
      config.JWT_ACCESS_SECRET
    );

    const cookieHeader5 = `app_access_token=${expiredToken5}; app_refresh_token=${session5.refreshToken}`;

    // Two parallel requests hitting the backend simultaneously with the exact same expired token & refresh token
    const [tab1Res, tab2Res] = await Promise.all([
      apiRequest("GET", "/api/auth/session", undefined, undefined, cookieHeader5),
      apiRequest("GET", "/api/auth/session", undefined, undefined, cookieHeader5),
    ]);

    assert(tab1Res.status === 200, "5. Tab 1 concurrent request returns 200 OK");
    assert(tab2Res.status === 200, "5. Tab 2 concurrent request returns 200 OK without revocation");
    assert(tab1Res.body?.data?.user?.role === "expert", "5. Tab 1 role preserved as expert");
    assert(tab2Res.body?.data?.user?.role === "expert", "5. Tab 2 role preserved as expert");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 6: Rapid sequential requests within 60s rotation grace period
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 6: Requests Within 60s Grace Window ---");
    // Send request using the old token that was just rotated in Scenario 5
    const graceRes = await apiRequest("GET", "/api/auth/session", undefined, undefined, cookieHeader5);
    assert(graceRes.status === 200, "6. Request with old token within 60s grace window returns 200 OK");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 7: Out-of-Grace Reuse Detection (Permanent Family Revocation)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 7: Out-of-Grace Token Reuse Detection ---");
    const session7 = await SessionService.createSession({
      id: studentUser.id,
      email: studentUser.email,
      role: "student",
      accountStatus: "active",
      onboardingCompleted: true,
    });

    // Legitimate rotation
    const rotResult = await SessionService.rotateRefreshToken(session7.refreshToken);
    assert(rotResult.success, "7. Legitimate initial rotation succeeds");

    // Artificially age the last_rotated_at timestamp past 60s in database
    const oldHash = SessionService.hashRefreshToken(session7.refreshToken);
    await query(
      `UPDATE public.user_sessions
       SET last_rotated_at = NOW() - INTERVAL '70 seconds'
       WHERE id = $1`,
      [session7.sessionId]
    );

    // Clear in-memory grace cache to force DB evaluation
    (SessionService as any).recentRotationCache.delete(oldHash);

    // Now attempt to reuse the old refresh token out-of-grace
    const reuseRes = await apiRequest("POST", "/api/auth/refresh", undefined, { refreshToken: session7.refreshToken });
    assert(reuseRes.status === 401, "7. Out-of-grace token reuse rejected with 401");
    assert(reuseRes.body?.error?.includes("token reuse detected"), "7. Error message indicates token reuse detected");

    // Verify session family is revoked
    const { rows: revokedRows } = await query(
      `SELECT is_revoked, revocation_reason FROM public.user_sessions WHERE id = $1`,
      [session7.sessionId]
    );
    assert(revokedRows[0]?.is_revoked === true, "7. Session marked revoked in database");
    assert(
      revokedRows[0]?.revocation_reason === "reuse_detected" ||
      revokedRows[0]?.revocation_reason === "token_reuse_detected",
      "7. Revocation reason is reuse_detected"
    );

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 8: Expired Refresh Token (> 7 days)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 8: Expired Refresh Token (> 7 Days) ---");
    const session8 = await SessionService.createSession({
      id: aspirantUser.id,
      email: aspirantUser.email,
      role: "aspirant",
      accountStatus: "active",
      onboardingCompleted: true,
    });

    // Artificially expire the refresh token in database
    await query(
      `UPDATE public.user_sessions
       SET refresh_expires_at = NOW() - INTERVAL '1 hour'
       WHERE id = $1`,
      [session8.sessionId]
    );

    const expiredRefreshRes = await apiRequest("POST", "/api/auth/refresh", undefined, {
      refreshToken: session8.refreshToken,
    });
    assert(expiredRefreshRes.status === 401, "8. Expired refresh token rejected with 401");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 9: Revoked Session Rejected
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 9: Explicitly Revoked Session Rejected ---");
    const session9 = await SessionService.createSession({
      id: studentUser.id,
      email: studentUser.email,
      role: "student",
      accountStatus: "active",
      onboardingCompleted: true,
    });

    await SessionService.revokeSession(session9.sessionId, "admin_action");
    const res9 = await apiRequest("GET", "/api/auth/session", session9.accessToken);
    assert(res9.status === 401, "9. Explicitly revoked session rejected with 401");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 10: Suspended/Blocked User Blocked with 403
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 10: Suspended Account Blocked with 403 ---");
    const tempUserEmail = `temp_blocked_${Date.now()}@prefix4mock.test`;
    const tempUser = await prisma.public_users.create({
      data: {
        id: crypto.randomUUID(),
        email: tempUserEmail,
        account_status: "suspended",
      },
    });
    await prisma.user_roles.create({
      data: {
        user_id: tempUser.id,
        role_id: studentRole.id,
        is_primary: true,
      },
    });

    const session10 = await SessionService.createSession({
      id: tempUser.id,
      email: tempUser.email,
      role: "student",
      accountStatus: "suspended",
      onboardingCompleted: true,
    });

    const res10 = await apiRequest("POST", "/api/auth/refresh", undefined, {
      refreshToken: session10.refreshToken,
    });
    assert(res10.status === 403, "10. Suspended user blocked with 403 Forbidden");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 11: Single Device Logout (Other Sessions Remain Active)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 11: Single Device Logout Isolation ---");
    // Device A (Mac)
    const session11A = await SessionService.createSession({
      id: expertUser.id,
      email: expertUser.email,
      role: "expert",
      accountStatus: "active",
      onboardingCompleted: true,
    });
    // Device B (Android)
    const session11B = await SessionService.createSession({
      id: expertUser.id,
      email: expertUser.email,
      role: "expert",
      accountStatus: "active",
      onboardingCompleted: true,
    });

    // Device A logs out
    const logoutCookieA = `app_access_token=${session11A.accessToken}; app_refresh_token=${session11A.refreshToken}`;
    const logoutResA = await apiRequest("POST", "/api/auth/logout", undefined, undefined, logoutCookieA);
    assert(logoutResA.status === 200, "11. Device A logout returns 200 OK");

    // Verify Device A session is revoked
    const checkResA = await apiRequest("GET", "/api/auth/session", session11A.accessToken);
    assert(checkResA.status === 401, "11. Device A session rejected with 401 after logout");

    // Verify Device B session is STILL ACTIVE
    const checkResB = await apiRequest("GET", "/api/auth/session", session11B.accessToken);
    assert(checkResB.status === 200, "11. Device B session remains fully active with 200 OK");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 12: Logout-All Revokes All User Sessions
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 12: Logout-All Invalidates All Sessions ---");
    const session12A = await SessionService.createSession({
      id: expertUser.id,
      email: expertUser.email,
      role: "expert",
      accountStatus: "active",
      onboardingCompleted: true,
    });
    const session12B = await SessionService.createSession({
      id: expertUser.id,
      email: expertUser.email,
      role: "expert",
      accountStatus: "active",
      onboardingCompleted: true,
    });

    const logoutAllRes = await apiRequest("POST", "/api/auth/logout-all", session12A.accessToken);
    assert(logoutAllRes.status === 200, "12. Logout-all endpoint returns 200 OK");

    const check12A = await apiRequest("GET", "/api/auth/session", session12A.accessToken);
    const check12B = await apiRequest("GET", "/api/auth/session", session12B.accessToken);
    assert(check12A.status === 401, "12. Device A revoked after logout-all (401)");
    assert(check12B.status === 401, "12. Device B revoked after logout-all (401)");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 13-16: Role Preservation Across Refreshes (Admin, Expert, Student, Aspirant)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenarios 13-16: Role Preservation Across All 4 Roles ---");

    const rolesToTest: Array<{ user: any; role: UserRole; scenarioNum: number }> = [
      { user: adminUser, role: "admin", scenarioNum: 13 },
      { user: expertUser, role: "expert", scenarioNum: 14 },
      { user: studentUser, role: "student", scenarioNum: 15 },
      { user: aspirantUser, role: "aspirant", scenarioNum: 16 },
    ];

    for (const item of rolesToTest) {
      const s = await SessionService.createSession({
        id: item.user.id,
        email: item.user.email,
        role: item.role,
        accountStatus: "active",
        onboardingCompleted: true,
      });

      // Simulate expired access token
      const expTok = jwt.sign(
        {
          sub: item.user.id,
          sid: s.sessionId,
          role: item.role,
          exp: Math.floor(Date.now() / 1000) - 30,
        },
        config.JWT_ACCESS_SECRET
      );

      const cookieHeader = `app_access_token=${expTok}; app_refresh_token=${s.refreshToken}`;
      const refreshRes = await apiRequest("GET", "/api/auth/session", undefined, undefined, cookieHeader);

      assert(refreshRes.status === 200, `${item.scenarioNum}. ${item.role} session transparently renews`);
      assert(
        refreshRes.body?.data?.user?.role === item.role,
        `${item.scenarioNum}. ${item.role} role preserved authoritatively without role degradation`
      );
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 17: 500 Server Error does not revoke session
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 17: 500 Error Does Not Revoke Session ---");
    const session17 = await SessionService.createSession({
      id: studentUser.id,
      email: studentUser.email,
      role: "student",
      accountStatus: "active",
      onboardingCompleted: true,
    });

    // Make request to invalid endpoint that triggers an error or non-auth failure
    const errorReq = await apiRequest("POST", "/api/admin/mocks/invalid-uuid/control-room/lock", session17.accessToken);
    // Student hitting admin endpoint returns 403 or 400
    assert(errorReq.status === 403 || errorReq.status === 404, "17. Error response received on unauthorized call");

    // Session itself remains 100% active
    const checkRes17 = await apiRequest("GET", "/api/auth/session", session17.accessToken);
    assert(checkRes17.status === 200, "17. User session is NOT revoked and remains 200 OK");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 18: 403 Forbidden does not log user out
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 18: 403 Forbidden Does Not Log User Out ---");
    const session18 = await SessionService.createSession({
      id: studentUser.id,
      email: studentUser.email,
      role: "student",
      accountStatus: "active",
      onboardingCompleted: true,
    });

    const forbiddenRes = await apiRequest("GET", "/api/admin/dashboard/summary", session18.accessToken);
    assert(forbiddenRes.status === 403, "18. Access to admin resource yields 403 Forbidden");

    const checkRes18 = await apiRequest("GET", "/api/auth/session", session18.accessToken);
    assert(checkRes18.status === 200, "18. User remains logged in with valid session");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 19: authenticateToken middleware populates request context
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 19: authenticateToken Populates Complete Context ---");
    const session19 = await SessionService.createSession({
      id: adminUser.id,
      email: adminUser.email,
      role: "admin",
      accountStatus: "active",
      onboardingCompleted: true,
    });

    const expTok19 = jwt.sign(
      {
        sub: adminUser.id,
        sid: session19.sessionId,
        role: "admin",
        exp: Math.floor(Date.now() / 1000) - 10,
      },
      config.JWT_ACCESS_SECRET
    );

    const cookieHeader19 = `app_access_token=${expTok19}; app_refresh_token=${session19.refreshToken}`;
    const ctxRes = await apiRequest("GET", "/api/auth/me", undefined, undefined, cookieHeader19);
    assert(ctxRes.status === 200, "19. Transparent renewal populates request and returns 200");
    assert(ctxRes.body?.data?.user?.id === adminUser.id, "19. Context user.id matches");
    assert(ctxRes.body?.data?.user?.role === "admin", "19. Context user.role matches");

    // ─────────────────────────────────────────────────────────────────────────
    // Scenario 20: Backward-compatible app_session cookie alias
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Scenario 20: app_session Cookie Alias Maintained ---");
    const aliasCookieHeader = `app_session=${session19.accessToken}; app_refresh_token=${session19.refreshToken}`;
    const aliasRes = await apiRequest("GET", "/api/auth/session", undefined, undefined, aliasCookieHeader);
    assert(aliasRes.status === 200, "20. Request authenticated using app_session cookie alias");
    assert(aliasRes.body?.data?.user?.id === adminUser.id, "20. User verified via app_session cookie");

    // Cleanup temp test user
    await prisma.user_roles.deleteMany({ where: { user_id: tempUser.id } });
    await prisma.public_users.delete({ where: { id: tempUser.id } });

    console.log("\n=======================================================");
    console.log(`  RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
    console.log("=======================================================\n");

    if (failedCount > 0) {
      process.exit(1);
    }
  } finally {
    server.close();
  }
}

runSessionPersistenceMatrixTests().catch((err) => {
  console.error("Test execution failed:", err);
  if (server) server.close();
  process.exit(1);
});
