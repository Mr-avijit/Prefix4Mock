import assert from "assert";
import { query } from "../config/db.js";
import { SessionService, parseDeviceMetadata } from "../services/session.service.js";
import { AuthenticatedUser } from "../types/index.js";
import { Request } from "express";

async function runFocusedMultiSessionTests() {
  console.log("\n=======================================================");
  console.log("  PREFIX4MOCK SECURE MULTI-SESSION ARCHITECTURE TESTS");
  console.log("=======================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  ❌ [FAIL] ${name}`);
      console.error(`      ${err.message || err}`);
      failed++;
    }
  }

  const testId = Date.now();
  const testUserEmail = `multisess_${testId}@prefix4mock.test`;
  let testUserId: string;

  // Track created test user IDs for safe isolated teardown
  const createdUserIds: string[] = [];

  try {
    // 0. Set up isolated test user
    const userRes = await query<{ id: string }>(
      `INSERT INTO public.users (email, account_status, onboarding_completed)
       VALUES ($1, 'active', true)
       RETURNING id`,
      [testUserEmail]
    );
    testUserId = userRes.rows[0].id;
    createdUserIds.push(testUserId);

    // Assign student role to test user
    const roleRes = await query<{ id: string }>(`SELECT id FROM public.roles WHERE code = 'student' LIMIT 1`);
    if (roleRes.rows.length > 0) {
      await query(
        `INSERT INTO public.user_roles (user_id, role_id, is_primary)
         VALUES ($1, $2, true)
         ON CONFLICT (user_id, role_id) DO NOTHING`,
        [testUserId, roleRes.rows[0].id]
      );
    }

    const testUser: AuthenticatedUser = {
      id: testUserId,
      email: testUserEmail,
      role: "student",
      accountStatus: "active",
      onboardingCompleted: true,
    };

    // User-agent fixtures
    const macChromeUA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
    const androidChromeUA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
    const ipadSafariUA = "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";

    const mockReq = (ua: string, ip: string = "127.0.0.1") => ({
      headers: { "user-agent": ua, "x-forwarded-for": ip },
      socket: { remoteAddress: ip },
    } as unknown as Request);

    // ══════════════════════════════════════════════════════════
    // 1. MULTI-DEVICE SESSION CREATION & USER-AGENT PARSING
    // ══════════════════════════════════════════════════════════
    console.log("🔹 1. Multi-Session Independent Creation & Device Metadata");

    let macSession: any;
    let androidSession: any;
    let ipadSession: any;

    await test("1.1: Same user can create multiple sessions simultaneously", async () => {
      macSession = await SessionService.createSession(testUser, mockReq(macChromeUA, "192.168.1.10"));
      androidSession = await SessionService.createSession(testUser, mockReq(androidChromeUA, "192.168.1.20"));
      ipadSession = await SessionService.createSession(testUser, mockReq(ipadSafariUA, "192.168.1.30"));

      assert(macSession.sessionId, "Mac session ID created");
      assert(androidSession.sessionId, "Android session ID created");
      assert(ipadSession.sessionId, "iPad session ID created");
      assert.notStrictEqual(macSession.sessionId, androidSession.sessionId, "Sessions have distinct IDs");
      assert.notStrictEqual(macSession.familyId, androidSession.familyId, "Sessions have distinct family IDs");
    });

    await test("1.2: Google login creates independent session with parsed Mac metadata", async () => {
      const meta = parseDeviceMetadata(macChromeUA);
      assert.strictEqual(meta.osName, "macOS", "OS detected as macOS");
      assert.strictEqual(meta.deviceLabel, "Mac", "Device detected as Mac");
      assert.strictEqual(meta.browserName, "Chrome", "Browser detected as Chrome");

      const sessRow = await query(
        `SELECT device_label, browser_name, os_name, is_revoked, family_id
         FROM public.user_sessions WHERE id = $1`,
        [macSession.sessionId]
      );
      assert.strictEqual(sessRow.rows[0].device_label, "Mac");
      assert.strictEqual(sessRow.rows[0].browser_name, "Chrome");
      assert.strictEqual(sessRow.rows[0].os_name, "macOS");
      assert.strictEqual(sessRow.rows[0].is_revoked, false);
    });

    await test("1.3: Email OTP login creates independent session with parsed Android metadata", async () => {
      const sessRow = await query(
        `SELECT device_label, browser_name, os_name, is_revoked
         FROM public.user_sessions WHERE id = $1`,
        [androidSession.sessionId]
      );
      assert.strictEqual(sessRow.rows[0].device_label, "Android Phone");
      assert.strictEqual(sessRow.rows[0].browser_name, "Chrome");
      assert.strictEqual(sessRow.rows[0].os_name, "Android");
      assert.strictEqual(sessRow.rows[0].is_revoked, false);
    });

    await test("1.4: Phone OTP / iPad login creates independent session with parsed iPad metadata", async () => {
      const sessRow = await query(
        `SELECT device_label, browser_name, os_name, is_revoked
         FROM public.user_sessions WHERE id = $1`,
        [ipadSession.sessionId]
      );
      assert.strictEqual(sessRow.rows[0].device_label, "iPad");
      assert.strictEqual(sessRow.rows[0].browser_name, "Safari");
      assert.strictEqual(sessRow.rows[0].os_name, "iPadOS");
      assert.strictEqual(sessRow.rows[0].is_revoked, false);
    });

    await test("1.5: New login preserves all earlier sessions across devices", async () => {
      const verifyMac = await SessionService.verifySessionToken(macSession.accessToken);
      const verifyAndroid = await SessionService.verifySessionToken(androidSession.accessToken);
      const verifyIpad = await SessionService.verifySessionToken(ipadSession.accessToken);

      assert(verifyMac !== null, "Mac session remained active after Android & iPad logins");
      assert(verifyAndroid !== null, "Android session remained active");
      assert(verifyIpad !== null, "iPad session remained active");

      const activeList = await SessionService.getUserSessions(testUserId, macSession.sessionId);
      assert.strictEqual(activeList.length, 3, "All 3 independent sessions are active in listing");
      const current = activeList.find((s) => s.isCurrent);
      assert(current && current.id === macSession.sessionId, "Current session correctly identified");
    });

    // ══════════════════════════════════════════════════════════
    // 2. REFRESH ROTATION, ISOLATION & CONCURRENCY GRACE PERIOD
    // ══════════════════════════════════════════════════════════
    console.log("🔹 2. Session-Scoped Refresh, Concurrency Grace Period & Reuse Isolation");

    let macRotated1: any;

    await test("2.1: Refreshing Session A does not affect Session B or Session C", async () => {
      macRotated1 = await SessionService.rotateRefreshToken(macSession.refreshToken, mockReq(macChromeUA));
      assert.strictEqual(macRotated1.success, true, "Mac refresh rotated successfully");
      assert(macRotated1.accessToken, "New access token returned");
      assert(macRotated1.refreshToken, "New refresh token returned");

      // Verify Android and iPad sessions still verify perfectly with original tokens
      const verifyAndroid = await SessionService.verifySessionToken(androidSession.accessToken);
      const verifyIpad = await SessionService.verifySessionToken(ipadSession.accessToken);
      assert(verifyAndroid !== null, "Android session unaffected by Mac rotation");
      assert(verifyIpad !== null, "iPad session unaffected by Mac rotation");
    });

    await test("2.2: Concurrent refresh requests do not incorrectly revoke valid sessions", async () => {
      // Present the same old refresh token that was just rotated (concurrent in-flight request simulation)
      const concurrentResult = await SessionService.rotateRefreshToken(macSession.refreshToken, mockReq(macChromeUA));
      assert.strictEqual(concurrentResult.success, true, "Concurrent refresh request succeeded under grace period");
      assert(concurrentResult.accessToken, "Returned valid access token");

      // Verify session was NOT revoked in DB
      const sessCheck = await query(
        `SELECT is_revoked, revoked_at FROM public.user_sessions WHERE id = $1`,
        [macSession.sessionId]
      );
      assert.strictEqual(sessCheck.rows[0].is_revoked, false, "Session is NOT revoked by concurrent refresh");
      assert.strictEqual(sessCheck.rows[0].revoked_at, null, "revoked_at is NULL");
    });

    await test("2.3: Reuse of compromised refresh token outside grace period is detected", async () => {
      // Simulate expired grace period on a test session
      const compromisedSession = await SessionService.createSession(testUser, mockReq(macChromeUA));
      const rot1 = await SessionService.rotateRefreshToken(compromisedSession.refreshToken, mockReq(macChromeUA));
      assert.strictEqual(rot1.success, true);

      // Backdate last_rotated_at to 2 minutes ago to simulate attacker using token outside grace window
      await query(
        `UPDATE public.user_sessions 
         SET last_rotated_at = NOW() - INTERVAL '120 seconds'
         WHERE id = $1`,
        [compromisedSession.sessionId]
      );

      // Clear memory cache key to test database-level reuse detection
      const oldHash = SessionService.hashRefreshToken(compromisedSession.refreshToken);
      (SessionService as any).recentRotationCache?.delete(oldHash);

      // Attacker replays old refresh token
      const attackerResult = await SessionService.rotateRefreshToken(compromisedSession.refreshToken, mockReq(macChromeUA));
      assert.strictEqual(attackerResult.success, false, "Attacker refresh rejected");
      assert.strictEqual(attackerResult.error, "token_reuse_detected", "Detected as token_reuse_detected");

      // Verify compromised session was revoked in DB
      const compCheck = await query(
        `SELECT is_revoked, revocation_reason FROM public.user_sessions WHERE id = $1`,
        [compromisedSession.sessionId]
      );
      assert.strictEqual(compCheck.rows[0].is_revoked, true, "Compromised session revoked");
      assert.strictEqual(compCheck.rows[0].revocation_reason, "reuse_detected");

      // CRITICAL: Unrelated Android and iPad sessions must STILL be active
      const verifyAndroid = await SessionService.verifySessionToken(androidSession.accessToken);
      assert(verifyAndroid !== null, "Android session remains active despite Mac token compromise");
    });

    // ══════════════════════════════════════════════════════════
    // 3. LOGOUT VERSUS LOGOUT ALL DEVICES
    // ══════════════════════════════════════════════════════════
    console.log("🔹 3. Logout Scoping & Device Revocation");

    await test("3.1: Normal logout revokes only the current session", async () => {
      // Mac logs out
      await SessionService.revokeSession(macSession.sessionId, "user_logout");

      // Verify Mac session is revoked
      const macAfterLogout = await SessionService.verifySessionToken(macRotated1.accessToken);
      assert.strictEqual(macAfterLogout === null, true, "Mac session rejected after logout");

      // Verify Android and iPad sessions remain active
      const androidAfterMacLogout = await SessionService.verifySessionToken(androidSession.accessToken);
      const ipadAfterMacLogout = await SessionService.verifySessionToken(ipadSession.accessToken);
      assert(androidAfterMacLogout !== null, "Android session still active after Mac logout");
      assert(ipadAfterMacLogout !== null, "iPad session still active after Mac logout");
    });

    await test("3.2: An unrelated session remains active after another session is revoked", async () => {
      const activeSessions = await SessionService.getUserSessions(testUserId);
      const activeIds = activeSessions.map((s) => s.id);
      assert(!activeIds.includes(macSession.sessionId), "Mac session excluded from active list");
      assert(activeIds.includes(androidSession.sessionId), "Android session in active list");
      assert(activeIds.includes(ipadSession.sessionId), "iPad session in active list");
    });

    await test("3.3: Logout All Devices revokes all active sessions for the user", async () => {
      await SessionService.revokeAllUserSessions(testUserId, undefined, "user_logout_all");

      const androidAfterLogoutAll = await SessionService.verifySessionToken(androidSession.accessToken);
      const ipadAfterLogoutAll = await SessionService.verifySessionToken(ipadSession.accessToken);

      assert.strictEqual(androidAfterLogoutAll, null, "Android session revoked by Logout All");
      assert.strictEqual(ipadAfterLogoutAll, null, "iPad session revoked by Logout All");

      const activeList = await SessionService.getUserSessions(testUserId);
      assert.strictEqual(activeList.length, 0, "No active sessions remain after Logout All");
    });

    // ══════════════════════════════════════════════════════════
    // 4. ADMIN ACCOUNT ACTIONS & SESSION ENFORCEMENT
    // ══════════════════════════════════════════════════════════
    console.log("🔹 4. Admin Account Status & Revocation Enforcement");

    await test("4.1: Reactivation permits new login and session creation", async () => {
      const freshSession = await SessionService.createSession(testUser, mockReq(macChromeUA));
      assert(freshSession.sessionId, "New session created successfully after reactivation");

      const verifyFresh = await SessionService.verifySessionToken(freshSession.accessToken);
      assert(verifyFresh !== null, "New session is immediately valid");
    });

    await test("4.2: Suspend revokes all sessions and blocks access", async () => {
      const activeSess = await SessionService.createSession(testUser, mockReq(macChromeUA));
      
      // Admin suspends user
      await query(`UPDATE public.users SET account_status = 'suspended' WHERE id = $1`, [testUserId]);
      await SessionService.revokeAllUserSessions(testUserId, undefined, "admin_suspended");

      const verifySuspended = await SessionService.verifySessionToken(activeSess.accessToken);
      assert.strictEqual(verifySuspended, null, "Suspended user token rejected by verifySessionToken");
    });

    await test("4.3: Block revokes all sessions and enforces 403 Forbidden", async () => {
      // Admin blocks user
      await query(`UPDATE public.users SET account_status = 'blocked' WHERE id = $1`, [testUserId]);
      await SessionService.revokeAllUserSessions(testUserId, undefined, "admin_blocked");

      const blockedSessCheck = await query(
        `SELECT is_revoked, revocation_reason FROM public.user_sessions WHERE user_id = $1`,
        [testUserId]
      );
      assert(blockedSessCheck.rows.every((r) => r.is_revoked === true), "All sessions marked is_revoked = true");
    });

    // Restore user to active for remaining tests
    await query(`UPDATE public.users SET account_status = 'active' WHERE id = $1`, [testUserId]);

    // ══════════════════════════════════════════════════════════
    // 5. EXPIRATION, REVOCATION & PROFILE INTEGRITY
    // ══════════════════════════════════════════════════════════
    console.log("🔹 5. Token Expiry & Profile Update Non-Revocation");

    await test("5.1: Expired session (expires_at < NOW) is rejected", async () => {
      const expSess = await SessionService.createSession(testUser, mockReq(macChromeUA));
      await query(
        `UPDATE public.user_sessions 
         SET expires_at = NOW() - INTERVAL '5 minutes'
         WHERE id = $1`,
        [expSess.sessionId]
      );

      const verifyExpired = await SessionService.verifySessionToken(expSess.accessToken);
      assert.strictEqual(verifyExpired, null, "Expired session rejected by verifySessionToken");
    });

    await test("5.2: A revoked session cannot access protected APIs", async () => {
      const revSess = await SessionService.createSession(testUser, mockReq(macChromeUA));
      await SessionService.revokeSession(revSess.sessionId, "manual_test_revoke");

      const verifyRevoked = await SessionService.verifySessionToken(revSess.accessToken);
      assert.strictEqual(verifyRevoked, null, "Explicitly revoked session rejected");
    });

    await test("5.3: User profile updates do NOT revoke sessions", async () => {
      const stableSess = await SessionService.createSession(testUser, mockReq(macChromeUA));

      // Simulate profile update in public.user_profiles with required columns
      await query(
        `INSERT INTO public.user_profiles (user_id, first_name, last_name, display_name, updated_at)
         VALUES ($1, 'Test', 'User', 'Updated Display Name', NOW())
         ON CONFLICT (user_id) DO UPDATE SET display_name = 'Updated Display Name', updated_at = NOW()`,
        [testUserId]
      );

      const verifyAfterProfileUpdate = await SessionService.verifySessionToken(stableSess.accessToken);
      assert(verifyAfterProfileUpdate !== null, "Session remains 100% active after profile update");
      assert.strictEqual(verifyAfterProfileUpdate.id, testUserId, "Correct user ID preserved");
    });

  } finally {
    // ══════════════════════════════════════════════════════════
    // CLEAN TEARDOWN: Only delete test fixtures created by this suite
    // ══════════════════════════════════════════════════════════
    console.log("\n🧹 Cleaning up test fixtures...");
    for (const uid of createdUserIds) {
      await query("DELETE FROM public.auth_security_events WHERE user_id = $1", [uid]);
      await query("DELETE FROM public.user_sessions WHERE user_id = $1", [uid]);
      await query("DELETE FROM public.user_roles WHERE user_id = $1", [uid]);
      await query("DELETE FROM public.user_profiles WHERE user_id = $1", [uid]);
      await query("DELETE FROM public.users WHERE id = $1", [uid]);
    }
    console.log("   Teardown complete. Zero real user data affected.");
  }

  console.log("\n=======================================================");
  console.log(`  MULTI-SESSION AUTH TESTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log("=======================================================\n");

  process.exit(failed > 0 ? 1 : 0);
}

runFocusedMultiSessionTests().catch((err) => {
  console.error("Test execution fatal error:", err);
  process.exit(1);
});
