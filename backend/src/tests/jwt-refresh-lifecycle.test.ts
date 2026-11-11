import crypto from "crypto";
import jwt from "jsonwebtoken";
import http from "http";
import { AddressInfo } from "net";
import { createApp } from "../app";
import { SessionService } from "../services/session.service";
import { config } from "../config/env";
import { getAdminClient } from "../config/supabase";
import { AuthenticatedUser } from "../types";

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ [PASS] ${testName}`);
  } else {
    failedTests++;
    console.error(`  ❌ [FAIL] ${testName}`);
  }
}

async function runJwtRefreshLifecycleTests() {
  console.log("\n=======================================================");
  console.log("  JWT ACCESS & REFRESH TOKEN LIFECYCLE + REUSE DETECTION");
  console.log("=======================================================\n");

  const adminClient = getAdminClient();

  // ─────────────────────────────────────────────────────────────
  // 1. Pure Cryptographic JWT Access Token Tests (Isolated)
  // ─────────────────────────────────────────────────────────────
  console.log("🔹 Test Suite 1: Pure JWT Access Token Cryptography & Claims");

  const testUser: AuthenticatedUser = {
    id: "00000000-0000-4000-8000-000000000001",
    email: "test.student@prefix4mock.test",
    role: "student",
    accountStatus: "active",
    onboardingCompleted: true,
  };
  const testSid = "00000000-0000-4000-8000-000000000002";

  const { token: accessToken, expiresAt } = SessionService.createAccessToken(testUser, testSid);
  assert(typeof accessToken === "string" && accessToken.split(".").length === 3, "Access token issued as valid 3-part JWT");

  const decodedHeader = jwt.decode(accessToken, { complete: true })?.header;
  assert(decodedHeader?.alg === "HS256", "Token signed using HS256 algorithm");
  assert(decodedHeader?.typ === "JWT", "Token header typ is JWT");

  const decodedPayload = jwt.decode(accessToken) as Record<string, any>;
  assert(decodedPayload.sub === testUser.id, "Subject claim (sub) matches user ID");
  assert(decodedPayload.sid === testSid, "Session claim (sid) matches session ID");
  assert(decodedPayload.email === testUser.email, "Email claim matches");
  assert(decodedPayload.role === "student", "Role claim matches");
  assert(decodedPayload.accountStatus === "active", "Account status claim matches");
  assert(decodedPayload.onboardingCompleted === true, "Onboarding status claim matches");
  assert(decodedPayload.iss === "prefix4mock-api", "Issuer claim (iss) is 'prefix4mock-api'");
  assert(decodedPayload.aud === "prefix4mock-client", "Audience claim (aud) is 'prefix4mock-client'");
  assert(typeof decodedPayload.jti === "string" && decodedPayload.jti.length > 0, "Unique token identifier (jti) present");

  // Check TTL is ~15 minutes
  const ttlSeconds = decodedPayload.exp - decodedPayload.iat;
  assert(ttlSeconds === 15 * 60, "Access token expiration exactly 15 minutes (900 seconds)");

  // Verify signature verification
  const verified = jwt.verify(accessToken, config.JWT_ACCESS_SECRET) as Record<string, any>;
  assert(verified.sub === testUser.id, "Access token successfully verified with JWT_ACCESS_SECRET");

  // Tampered signature test
  const [h, p, s] = accessToken.split(".");
  const tamperedSig = s.slice(0, -4) + "XXXX";
  let tamperedCaught = false;
  try {
    jwt.verify(`${h}.${p}.${tamperedSig}`, config.JWT_ACCESS_SECRET);
  } catch {
    tamperedCaught = true;
  }
  assert(tamperedCaught, "Tampered signature rejected by cryptographic verification");

  // Expired token rejection
  const expiredToken = jwt.sign(
    {
      sub: testUser.id,
      sid: testSid,
      email: testUser.email,
      role: testUser.role,
      accountStatus: testUser.accountStatus,
      onboardingCompleted: testUser.onboardingCompleted,
      iss: "prefix4mock-api",
      aud: "prefix4mock-client",
    },
    config.JWT_ACCESS_SECRET,
    { expiresIn: "-5s" }
  );
  let expiredCaught = false;
  try {
    jwt.verify(expiredToken, config.JWT_ACCESS_SECRET);
  } catch {
    expiredCaught = true;
  }
  assert(expiredCaught, "Expired access token rejected by verification");

  // ─────────────────────────────────────────────────────────────
  // 2. Refresh Token Cryptography & Peppered Hashing
  // ─────────────────────────────────────────────────────────────
  console.log("\n🔹 Test Suite 2: Refresh Token Entropy & Peppered Hash Security");

  const rawToken1 = crypto.randomBytes(32).toString("hex");
  const rawToken2 = crypto.randomBytes(32).toString("hex");
  assert(rawToken1.length === 64, "Raw refresh token is 256 bits (64 hex chars)");
  assert(rawToken1 !== rawToken2, "Successive refresh tokens are cryptographically unique");

  const hash1 = SessionService.hashRefreshToken(rawToken1);
  const hash1Repeat = SessionService.hashRefreshToken(rawToken1);
  const hash2 = SessionService.hashRefreshToken(rawToken2);
  assert(hash1.length === 64, "Peppered refresh token hash is 256-bit SHA-256");
  assert(hash1 === hash1Repeat, "Refresh token hashing is strictly deterministic for identical token + pepper");
  assert(hash1 !== hash2, "Distinct refresh tokens produce distinct HMAC hashes");
  assert(hash1 !== rawToken1, "Raw refresh token is never stored in plaintext");

  // ─────────────────────────────────────────────────────────────
  // 3. Database Session Lifecycle & Atomic Refresh Rotation
  // ─────────────────────────────────────────────────────────────
  console.log("\n🔹 Test Suite 3: Database Session Lifecycle & Atomic Token Rotation");

  const testEmail = `test.jwt.${Date.now()}@prefix4mock.test`;
  // Clean up
  await adminClient.from("users").delete().eq("email", testEmail);

  // Create a real test user in DB via link_or_create_email_user
  const { data: rpcUser, error: createErr } = await adminClient.rpc("link_or_create_email_user", {
    p_email: testEmail,
    p_purpose: "signin",
  });

  const createdUser = rpcUser && rpcUser.length > 0 ? {
    id: rpcUser[0].out_user_id,
    email: rpcUser[0].out_email,
    account_status: rpcUser[0].out_account_status,
  } : null;

  assert(!createErr && !!createdUser, "Created test user in database for session lifecycle");

  if (createdUser) {
    const sessionUser: AuthenticatedUser = {
      id: createdUser.id,
      email: createdUser.email,
      role: "student",
      accountStatus: createdUser.account_status,
      onboardingCompleted: true,
    };

    // Step A: Issue Session (Access Token + Refresh Token)
    const session1 = await SessionService.createSession(sessionUser, {
      ip: "127.0.0.1",
      headers: { "user-agent": "Prefix4Mock-Security-Test/1.0" },
    } as any);

    assert(!!session1.accessToken && !!session1.refreshToken, "createSession issued both accessToken and refreshToken");
    assert(!!session1.sessionId, "createSession returned active sessionId");

    // Verify session stored with family_id and hashed refresh token in database
    const { data: dbSession } = await adminClient
      .from("user_sessions")
      .select("id, family_id, refresh_token_hash, is_revoked")
      .eq("id", session1.sessionId)
      .single();

    assert(!!dbSession, "Session record found in public.user_sessions");
    assert(!!dbSession?.family_id, "Session record has valid UUID family_id");
    assert(dbSession?.refresh_token_hash === SessionService.hashRefreshToken(session1.refreshToken), "DB refresh_token_hash matches HMAC-SHA256 of raw refresh token");
    assert(dbSession?.is_revoked === false, "Newly created session is active (is_revoked = false)");

    // Step B: Atomic Refresh Rotation (R1 -> R2)
    const rotation1 = await SessionService.rotateRefreshToken(session1.refreshToken, {
      ip: "127.0.0.1",
      headers: { "user-agent": "Prefix4Mock-Security-Test/1.0" },
    } as any);

    assert(rotation1.success === true, "rotateRefreshToken succeeded with status 'success'");
    assert(!!rotation1.accessToken, "Rotated session returned fresh 15-minute access token");
    assert(!!rotation1.refreshToken, "Rotated session returned fresh refresh token (R2)");
    assert(rotation1.refreshToken !== session1.refreshToken, "Rotated refresh token R2 differs from original R1");

    // Inspect DB record after rotation
    const { data: rotatedDbSession } = await adminClient
      .from("user_sessions")
      .select("id, family_id, refresh_token_hash, rotated_from_hash, is_revoked")
      .eq("id", session1.sessionId)
      .single();

    assert(rotatedDbSession?.refresh_token_hash === SessionService.hashRefreshToken(rotation1.refreshToken!), "DB hash updated to hash(R2)");
    assert(rotatedDbSession?.rotated_from_hash === SessionService.hashRefreshToken(session1.refreshToken), "DB rotated_from_hash tracks previous hash(R1) for reuse detection");

    // ─────────────────────────────────────────────────────────────
    // 4. Critical Security Test: REFRESH TOKEN REUSE DETECTION
    // ─────────────────────────────────────────────────────────────
    console.log("\n🔹 Test Suite 4: Refresh Token Reuse Detection & Family Revocation (RFC 6749 / 6819)");

    // Attacker attempts to replay R1 (outside the 60s concurrent grace window)
    console.log("  ⚠️ Replaying previously rotated refresh token R1 outside 60s grace window to simulate token theft...");
    await adminClient
      .from("user_sessions")
      .update({ last_rotated_at: new Date(Date.now() - 75_000).toISOString() })
      .eq("id", session1.sessionId);
    (SessionService as any).recentRotationCache?.clear();

    const reuseAttempt = await SessionService.rotateRefreshToken(session1.refreshToken, {
      ip: "203.0.113.195", // Malicious external IP
      headers: { "user-agent": "Attacker-Agent/1.0" },
    } as any);

    assert(reuseAttempt.error === "token_reuse_detected", "Replayed token immediately detected with error 'token_reuse_detected'");
    assert(!reuseAttempt.accessToken && !reuseAttempt.refreshToken, "No tokens issued on reuse attempt");

    // Verify entire family is revoked
    const { data: revokedDbSession } = await adminClient
      .from("user_sessions")
      .select("id, family_id, is_revoked")
      .eq("id", session1.sessionId)
      .single();

    assert(revokedDbSession?.is_revoked === true, "Entire session flagged as is_revoked = true immediately upon reuse detection");

    // Verify even the legitimate client's R2 token is now revoked to prevent attacker exploitation
    const legitimateWithR2 = await SessionService.rotateRefreshToken(rotation1.refreshToken!, {
      ip: "127.0.0.1",
      headers: { "user-agent": "Prefix4Mock-Security-Test/1.0" },
    } as any);

    assert(
      legitimateWithR2.error === "token_reuse_detected" || legitimateWithR2.error === "revoked_or_invalid",
      "Legitimate R2 token blocked because entire compromised family was revoked"
    );

    // ─────────────────────────────────────────────────────────────
    // 5. Logout and Logout-All Device Revocation
    // ─────────────────────────────────────────────────────────────
    console.log("\n🔹 Test Suite 5: Logout & Logout-All Revocation");

    // Create Device A session
    const devASession = await SessionService.createSession(sessionUser, {
      ip: "10.0.0.1",
      headers: { "user-agent": "DeviceA/1.0" },
    } as any);

    // Create Device B session
    const devBSession = await SessionService.createSession(sessionUser, {
      ip: "10.0.0.2",
      headers: { "DeviceB/1.0": "DeviceB/1.0" },
    } as any);

    assert(!!devASession.sessionId && !!devBSession.sessionId, "Two active sessions created for multi-device test");

    // Revoke Device A (Single Device Logout)
    await SessionService.revokeSession(devASession.sessionId);
    const verifyDevA = await SessionService.verifySessionToken(devASession.accessToken);
    assert(verifyDevA === null, "Device A access token rejected following single-device logout");

    // Device B should still be active
    const verifyDevB = await SessionService.verifySessionToken(devBSession.accessToken);
    assert(verifyDevB !== null && verifyDevB.id === createdUser.id, "Device B remains active after single-device logout of Device A");

    // Logout All Devices
    await SessionService.revokeAllUserSessions(createdUser.id);
    const verifyDevBAfterAll = await SessionService.verifySessionToken(devBSession.accessToken);
    assert(verifyDevBAfterAll === null, "Device B revoked after revokeAllUserSessions");

    // Clean up
    await adminClient.from("users").delete().eq("id", createdUser.id);
  }

  // ─────────────────────────────────────────────────────────────
  // 6. HTTP API Endpoint Verification (POST /api/auth/refresh)
  // ─────────────────────────────────────────────────────────────
  console.log("\n🔹 Test Suite 6: HTTP /api/auth/refresh Endpoint & Cookie Headers");

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://localhost:${address.port}`;

  try {
    // Test 1: Refresh without token fails with 401
    const noTokenRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert(noTokenRes.status === 401, `POST /api/auth/refresh without token returns 401 (got ${noTokenRes.status})`);

    // Test 2: Refresh with invalid random token fails with 401
    const invalidTokenRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: crypto.randomBytes(32).toString("hex") }),
    });
    assert(invalidTokenRes.status === 401, `POST /api/auth/refresh with bogus token returns 401 (got ${invalidTokenRes.status})`);

    // Test 3: Logout endpoint clears all cookies
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
    });
    assert(logoutRes.status === 200, `POST /api/auth/logout returns 200 (got ${logoutRes.status})`);

    const setCookies = logoutRes.headers.getSetCookie ? logoutRes.headers.getSetCookie() : [logoutRes.headers.get("set-cookie") || ""];
    const allCookies = setCookies.join("; ");
    assert(allCookies.includes("app_access_token="), "Logout clears app_access_token cookie");
    assert(allCookies.includes("app_refresh_token="), "Logout clears app_refresh_token cookie");
    assert(allCookies.includes("app_session="), "Logout clears app_session cookie");

  } finally {
    server.close();
  }

  console.log("\n=======================================================");
  console.log(`  JWT & REFRESH TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED (TOTAL: ${totalTests})`);
  console.log("=======================================================\n");

  if (failedTests > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runJwtRefreshLifecycleTests().catch((err) => {
  console.error("Test execution fatal error:", err);
  process.exit(1);
});
