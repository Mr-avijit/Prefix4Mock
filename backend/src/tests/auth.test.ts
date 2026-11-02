import crypto from "crypto";
import jwt from "jsonwebtoken";
import { GoogleAuthService } from "../services/google-auth.service";
import { SessionService } from "../services/session.service";
import { OtpService } from "../services/otp.service";
import { authenticateToken } from "../middleware/auth.middleware";
import { requireRole } from "../middleware/role.middleware";
import { config } from "../config/env";
import { AuthenticatedUser, AuthenticatedRequest } from "../types";
import { getAdminClient } from "../config/supabase";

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

async function runAllTests() {
  console.log("\n=======================================================");
  console.log("  PREFIX4MOCK DIRECT GOOGLE OAUTH & SECURITY TEST SUITE");
  console.log("=======================================================\n");

  // ─────────────────────────────────────────────────────────────
  // 1. Google OAuth State & PKCE Security Tests
  // ─────────────────────────────────────────────────────────────
  console.log("🔹 Test Suite 1: Google OAuth Cryptographic Security & PKCE");

  const safeNext = "/student/dashboard";
  const state = GoogleAuthService.generateState(safeNext);
  assert(typeof state === "string" && state.includes("."), "State parameter generated with HMAC signature");

  const verifiedState = GoogleAuthService.verifyState(state);
  assert(verifiedState !== null && verifiedState.next === safeNext, "Valid state HMAC signature verified successfully");

  // Tampered state test
  const [b64, hmac] = state.split(".");
  const tamperedPayload = Buffer.from(JSON.stringify({ nonce: "evil", timestamp: Date.now(), next: "/evil" })).toString("base64url");
  const tamperedState = `${tamperedPayload}.${hmac}`;
  const verifyTampered = GoogleAuthService.verifyState(tamperedState);
  assert(verifyTampered === null, "Tampered state payload rejected by HMAC timing-safe validation");

  // Expired state test (timestamp 15 minutes ago)
  const expiredPayload = Buffer.from(
    JSON.stringify({ nonce: "test", timestamp: Date.now() - 15 * 60 * 1000, next: "/" })
  ).toString("base64url");
  const expiredHmac = crypto
    .createHmac("sha256", config.APP_SESSION_SECRET)
    .update(expiredPayload)
    .digest("base64url");
  const expiredState = `${expiredPayload}.${expiredHmac}`;
  const verifyExpired = GoogleAuthService.verifyState(expiredState);
  assert(verifyExpired === null, "Expired state (>10 minutes) rejected");

  // PKCE verification test
  const { codeVerifier, codeChallenge } = GoogleAuthService.generatePKCE();
  assert(codeVerifier.length >= 43, "PKCE code_verifier generated with >= 43 characters");
  const computedChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
  assert(codeChallenge === computedChallenge, "PKCE S256 code_challenge matches SHA-256 hash of code_verifier");

  // Open-redirect protection tests
  assert(GoogleAuthService.isSafeRedirect("/student/dashboard") === true, "Safe internal relative path allowed");
  assert(GoogleAuthService.isSafeRedirect("//evil.com") === false, "Protocol-relative URL (//evil.com) rejected");
  assert(GoogleAuthService.isSafeRedirect("http://evil-attacker.com") === false, "External domain redirect rejected");
  assert(GoogleAuthService.isSafeRedirect("javascript:alert(1)") === false, "JavaScript URI redirect rejected");
  assert(GoogleAuthService.isSafeRedirect("/\\evil.com") === false, "Backslash open-redirect bypass rejected");

  // ─────────────────────────────────────────────────────────────
  // 2. Application Session Lifecycle & Revocation Tests
  // ─────────────────────────────────────────────────────────────
  console.log("\n🔹 Test Suite 2: Application Session Lifecycle & Revocation");

  // Get a real user ID from the database for testing session storage
  const adminClient = getAdminClient();
  const { data: realUser } = await adminClient.from("users").select("id, email, account_status").limit(1).single();
  assert(!!realUser, "Connected to Supabase PostgreSQL database for session tests");

  if (realUser) {
    const testUser: AuthenticatedUser = {
      id: realUser.id,
      email: realUser.email,
      role: "student",
      accountStatus: realUser.account_status,
      onboardingCompleted: true,
    };

    const sessionRes = await SessionService.createSession(testUser);
    assert(!!sessionRes.token && !!sessionRes.sessionId, "Application session token and database record created");

    // Verify valid session
    const verifiedUser = await SessionService.verifySessionToken(sessionRes.token);
    assert(verifiedUser !== null && verifiedUser.id === realUser.id, "Valid session token verified and user resolved from DB");

    // Verify tampered JWT signature is rejected
    const tamperedToken = sessionRes.token.slice(0, -5) + "abcde";
    const tamperedResult = await SessionService.verifySessionToken(tamperedToken);
    assert(tamperedResult === null, "Tampered JWT token rejected");

    // Verify expired JWT is rejected
    const expiredJwt = jwt.sign(
      {
        sub: realUser.id,
        sid: sessionRes.sessionId,
        email: realUser.email,
        role: "student",
        accountStatus: "active",
        onboardingCompleted: true,
        iss: "prefix4mock-backend",
        aud: "prefix4mock-app",
      },
      config.APP_SESSION_SECRET,
      { expiresIn: "-1s" }
    );
    const expiredResult = await SessionService.verifySessionToken(expiredJwt);
    assert(expiredResult === null, "Expired application session token rejected");

    // Verify session revocation
    await SessionService.revokeSession(sessionRes.sessionId);
    const revokedResult = await SessionService.verifySessionToken(sessionRes.token);
    assert(revokedResult === null, "Revoked session rejected immediately by database lookup");
  }

  // ─────────────────────────────────────────────────────────────
  // 3. Hybrid Authentication Middleware Tests
  // ─────────────────────────────────────────────────────────────
  console.log("\n🔹 Test Suite 3: Hybrid Authentication Middleware");

  // Create a fresh valid session for middleware test
  if (realUser) {
    const middlewareTestUser: AuthenticatedUser = {
      id: realUser.id,
      email: realUser.email,
      role: "student",
      accountStatus: realUser.account_status,
      onboardingCompleted: true,
    };
    const freshSession = await SessionService.createSession(middlewareTestUser);

    // Test A: Authorization Bearer header
    let nextCalled: boolean = false;
    const reqHeader: any = {
      headers: { authorization: `Bearer ${freshSession.token}` },
      cookies: {},
    };
    const resHeader: any = {
      status: (code: number) => ({ json: (body: any) => {} }),
    };

    await authenticateToken(reqHeader, resHeader, () => {
      nextCalled = true;
    });

    assert(Boolean(nextCalled), "Hybrid middleware successfully authenticated Bearer application token");
    assert(reqHeader.authType === "app_session", "Middleware identified authType as app_session");
    assert(reqHeader.user?.id === realUser.id, "Middleware attached verified user to req.user");

    // Test B: Cookie-based authentication (app_session)
    nextCalled = false;
    const reqCookie: any = {
      headers: {},
      cookies: { app_session: freshSession.token },
    };
    await authenticateToken(reqCookie, resHeader, () => {
      nextCalled = true;
    });

    assert(Boolean(nextCalled), "Hybrid middleware successfully authenticated HttpOnly app_session cookie");

    // Test C: Missing authentication credentials
    let errorStatus = 0;
    let errorMessage = "";
    const reqMissing: any = { headers: {}, cookies: {} };
    const resMissing: any = {
      status: (code: number) => {
        errorStatus = code;
        return {
          json: (body: any) => {
            errorMessage = body.message;
          },
        };
      },
    };

    await authenticateToken(reqMissing, resMissing, () => {});
    assert(errorStatus === 401, "Missing token rejected with 401 Unauthorized");

    // Clean up test session
    await SessionService.revokeSession(freshSession.sessionId);
  }

  // ─────────────────────────────────────────────────────────────
  // 4. Role-Based Access Control (RBAC) Guard Tests
  // ─────────────────────────────────────────────────────────────
  console.log("\n🔹 Test Suite 4: Role-Based Access Control (RBAC)");

  // Test student trying to access admin endpoint
  let rbacStatus = 0;
  const studentReq: any = {
    user: { id: "123", email: "student@test.com", role: "student" as const },
  };
  const mockRes: any = {
    status: (code: number) => {
      rbacStatus = code;
      return { json: () => {} };
    },
  };

  const adminGuard = requireRole(["admin"]);
  adminGuard(studentReq, mockRes, () => {});
  assert(rbacStatus === 403, "Student attempting admin operation blocked with 403 Forbidden");

  // Test admin accessing admin endpoint
  let adminPassed: boolean = false;
  const adminReq: any = {
    user: { id: "456", email: "admin@test.com", role: "admin" as const },
  };
  adminGuard(adminReq, mockRes, () => {
    adminPassed = true;
  });
  assert(Boolean(adminPassed), "Admin user allowed access to admin route");

  // Test student accessing student endpoint
  let studentPassed: boolean = false;
  const studentGuard = requireRole(["student"]);
  studentGuard(studentReq, mockRes, () => {
    studentPassed = true;
  });
  assert(Boolean(studentPassed), "Student user allowed access to student route");

  // ─────────────────────────────────────────────────────────────
  // 5. Database link_or_create_google_user RPC Security Tests
  // ─────────────────────────────────────────────────────────────
  console.log("\n🔹 Test Suite 5: Database Atomic Google User Link & Provisioning");

  // Test 1: Brand new Google user
  const { data: newGoogleData, error: newGoogleError } = await adminClient.rpc("link_or_create_google_user", {
    p_google_sub: "test-google-sub-verify-1",
    p_email: "test.automated.google@example.com",
    p_email_verified: true,
    p_name: "Automated Google Test",
    p_given_name: "Automated",
    p_family_name: "Google",
    p_picture: "https://example.com/photo.png",
  });

  assert(!newGoogleError && newGoogleData && newGoogleData.length > 0, "Brand new Google user created via atomic RPC");
  if (newGoogleData && newGoogleData.length > 0) {
    const row = newGoogleData[0];
    assert(row.out_is_new_user === true, "Flagged as is_new_user = true on initial creation");
    assert(row.out_role === "student", "Brand new Google user assigned student role (never admin)");
    assert(row.out_account_status === "pending", "Initial account status set to pending for review");

    // Clean up created test user
    await adminClient.from("users").delete().eq("id", row.out_user_id);
  }

  // Test 2: Unverified Google email rejection
  const { error: unverifiedError } = await adminClient.rpc("link_or_create_google_user", {
    p_google_sub: "test-google-sub-unverified",
    p_email: "unverified@example.com",
    p_email_verified: false,
    p_name: "Unverified User",
    p_given_name: "Unverified",
    p_family_name: "User",
    p_picture: null,
  });

  assert(
    !!unverifiedError && unverifiedError.message.includes("Unverified Google email cannot be linked"),
    "Unverified Google email rejected with expected exception"
  );

  // ─────────────────────────────────────────────────────────────
  // 6. CSRF Origin Protection & Cron Fail-Closed Security Tests
  // ─────────────────────────────────────────────────────────────
  console.log("\n🔹 Test Suite 6: CSRF Origin Protection & Cron Fail-Closed Security");

  if (realUser) {
    const csrfTestUser: AuthenticatedUser = {
      id: realUser.id,
      email: realUser.email,
      role: "student",
      accountStatus: realUser.account_status,
      onboardingCompleted: true,
    };
    const csrfSession = await SessionService.createSession(csrfTestUser);

    // Test 1: Untrusted origin on POST with cookie auth blocked with 403
    let csrfBlockStatus = 0;
    const reqUntrustedOrigin: any = {
      method: "POST",
      headers: { origin: "https://malicious-attacker.com" },
      cookies: { app_session: csrfSession.token },
    };
    const resUntrusted: any = {
      status: (code: number) => {
        csrfBlockStatus = code;
        return { json: () => {} };
      },
    };

    await authenticateToken(reqUntrustedOrigin, resUntrusted, () => {});
    assert(csrfBlockStatus === 403, "Untrusted cross-origin POST using cookie blocked with 403 Forbidden (CSRF)");

    // Test 2: Trusted origin on POST with cookie auth allowed
    let csrfAllowed: boolean = false;
    const reqTrustedOrigin: any = {
      method: "POST",
      headers: { origin: "http://localhost:3000" },
      cookies: { app_session: csrfSession.token },
    };
    await authenticateToken(reqTrustedOrigin, resUntrusted, () => {
      csrfAllowed = true;
    });
    assert(Boolean(csrfAllowed), "Trusted origin POST using cookie allowed to proceed");

    // Test 3: Bearer token POST unaffected by external origin
    let bearerAllowed: boolean = false;
    const reqBearer: any = {
      method: "POST",
      headers: {
        authorization: `Bearer ${csrfSession.token}`,
        origin: "https://external-client.com",
      },
      cookies: {},
    };
    await authenticateToken(reqBearer, resUntrusted, () => {
      bearerAllowed = true;
    });
    assert(Boolean(bearerAllowed), "Bearer token POST allowed regardless of origin (standard API pattern)");

    // Clean up
    await SessionService.revokeSession(csrfSession.sessionId);
  }

  // Test 4: Cron endpoint fails closed when secret is invalid
  const { CronController } = await import("../controllers/cron.controller");
  let cronFailStatus = 0;
  const cronReqBad: any = { headers: { authorization: "Bearer invalid-secret" } };
  const cronResBad: any = {
    status: (code: number) => {
      cronFailStatus = code;
      return { json: () => {} };
    },
  };
  await CronController.runSubscriptionExpiry(cronReqBad, cronResBad);
  assert(cronFailStatus === 401, "Cron trigger with invalid secret rejected with 401 (fail-closed)");

  // Test 5: Cron endpoint fails closed when secret header is completely missing
  let cronMissingStatus = 0;
  const cronReqMissing: any = { headers: {} };
  const cronResMissing: any = {
    status: (code: number) => {
      cronMissingStatus = code;
      return { json: () => {} };
    },
  };
  await CronController.runSubscriptionExpiry(cronReqMissing, cronResMissing);
  assert(cronMissingStatus === 401, "Cron trigger with missing authorization rejected with 401 (fail-closed)");

  // ─────────────────────────────────────────────────────────────
  // 7. Native Email OTP Cryptography & Challenge Lifecycle Tests
  // ─────────────────────────────────────────────────────────────
  console.log("\n🔹 Test Suite 7: Native Email OTP Cryptography & Challenge Lifecycle");

  // A. Crypto utilities unit tests
  const otpCode = OtpService.generateOtpCode();
  assert(/^\d{6}$/.test(otpCode), "OTP generated as 6-digit numeric string");

  const salt1 = OtpService.generateSalt();
  const salt2 = OtpService.generateSalt();
  assert(salt1.length === 32 && salt1 !== salt2, "Cryptographic salt is 32-character hex and random");

  const hashA = OtpService.hashOtp("123456", salt1);
  const hashB = OtpService.hashOtp("123456", salt1);
  const hashC = OtpService.hashOtp("123456", salt2);
  assert(hashA === hashB, "HMAC-SHA256 OTP hashing is deterministic for identical secret + salt");
  assert(hashA !== hashC, "HMAC-SHA256 OTP hash varies per unique salt");

  const { ipHash, uaHash } = OtpService.hashClientContext("192.168.1.100", "Mozilla/5.0 TestBrowser");
  assert(typeof ipHash === "string" && ipHash.length === 64, "Client IP hashed with SHA-256 for privacy");
  assert(typeof uaHash === "string" && uaHash.length === 64, "User-Agent hashed with SHA-256 for privacy");

  // B. Challenge issuance & database lifecycle
  const testOtpEmail = "test.otp.suite@prefix4mock.test";
  // Clean up any stale records before starting
  await adminClient.from("auth_otps").delete().eq("email", testOtpEmail);

  const issueResult1 = await OtpService.issueOtpChallenge({
    email: testOtpEmail,
    purpose: "signin",
    ip: "127.0.0.1",
    userAgent: "AutomatedTestRunner/1.0",
  });
  assert(issueResult1.success === true && !!issueResult1.otp, "First OTP challenge successfully issued");
  assert(/^\d{6}$/.test(issueResult1.otp || ""), "Issued challenge returned valid 6-digit OTP code");

  // C. Resend cooldown test (immediate second request must be rejected)
  const issueResultCooldown = await OtpService.issueOtpChallenge({
    email: testOtpEmail,
    purpose: "signin",
    ip: "127.0.0.1",
    userAgent: "AutomatedTestRunner/1.0",
  });
  assert(
    issueResultCooldown.success === false && issueResultCooldown.error === "cooldown",
    "Immediate second OTP request blocked by 60-second resend cooldown"
  );

  // D. Incorrect OTP verification & attempt decrement
  const wrongVerify = await OtpService.verifyOtpChallenge({
    email: testOtpEmail,
    purpose: "signin",
    token: "000000",
  });
  assert(
    wrongVerify.success === false && wrongVerify.error === "incorrect_otp",
    "Incorrect OTP code rejected with incorrect_otp error"
  );
  assert(wrongVerify.attemptsRemaining === 4, "Attempts remaining accurately decremented to 4");

  // Exhaust remaining 4 attempts to trigger lockout
  await OtpService.verifyOtpChallenge({ email: testOtpEmail, purpose: "signin", token: "000001" });
  await OtpService.verifyOtpChallenge({ email: testOtpEmail, purpose: "signin", token: "000002" });
  await OtpService.verifyOtpChallenge({ email: testOtpEmail, purpose: "signin", token: "000003" });
  const lockoutVerify = await OtpService.verifyOtpChallenge({
    email: testOtpEmail,
    purpose: "signin",
    token: "000004",
  });
  assert(
    lockoutVerify.success === false && lockoutVerify.error === "max_attempts_exceeded",
    "OTP challenge locked out with max_attempts_exceeded after 5 incorrect attempts"
  );

  // Even the correct code is now rejected after lockout
  const postLockoutVerify = await OtpService.verifyOtpChallenge({
    email: testOtpEmail,
    purpose: "signin",
    token: issueResult1.otp!,
  });
  assert(postLockoutVerify.success === false, "Correct code rejected once max attempts exceeded");

  // E. Single-use consumption test
  // Invalidate previous challenges and issue a fresh one
  await adminClient.from("auth_otps").update({ invalidated_at: new Date().toISOString() }).eq("email", testOtpEmail);

  const issueResult2 = await OtpService.issueOtpChallenge({
    email: testOtpEmail,
    purpose: "signup",
    ip: "127.0.0.1",
    userAgent: "AutomatedTestRunner/1.0",
  });
  assert(issueResult2.success === true && !!issueResult2.otp, "Fresh OTP challenge issued for single-use verification test");

  const validVerify = await OtpService.verifyOtpChallenge({
    email: testOtpEmail,
    purpose: "signup",
    token: issueResult2.otp!,
  });
  assert(validVerify.success === true, "Valid OTP verified and consumed successfully");

  // Attempt replay of the consumed OTP
  const replayVerify = await OtpService.verifyOtpChallenge({
    email: testOtpEmail,
    purpose: "signup",
    token: issueResult2.otp!,
  });
  assert(
    replayVerify.success === false && replayVerify.error === "invalid_or_expired",
    "Replay attack prevented: Consumed OTP cannot be reused (atomic single-use)"
  );

  // Clean up test OTPs
  await adminClient.from("auth_otps").delete().eq("email", testOtpEmail);

  // ─────────────────────────────────────────────────────────────
  // 8. Session Rotation & Multi-Device Session Management Tests
  // ─────────────────────────────────────────────────────────────
  console.log("\n🔹 Test Suite 8: Session Rotation & Device Session Management");

  if (realUser) {
    const sessionUser: AuthenticatedUser = {
      id: realUser.id,
      email: realUser.email,
      role: "student",
      accountStatus: realUser.account_status,
      onboardingCompleted: true,
    };

    // Create Device 1 session
    const dev1Session = await SessionService.createSession(sessionUser, {
      ip: "192.168.1.10",
      headers: { "user-agent": "Prefix4Mock-MobileApp/1.0" },
    } as any);

    // Create Device 2 session
    const dev2Session = await SessionService.createSession(sessionUser, {
      ip: "192.168.1.20",
      headers: { "user-agent": "Prefix4Mock-DesktopChrome/1.0" },
    } as any);

    assert(!!dev1Session.sessionId && !!dev2Session.sessionId, "Two distinct device sessions created");

    // List user sessions
    const activeSessions = await SessionService.getUserSessions(realUser.id, dev1Session.sessionId);
    assert(activeSessions.length >= 2, "getUserSessions returned all active user sessions");

    const currentFound = activeSessions.find((s) => s.id === dev1Session.sessionId);
    const otherFound = activeSessions.find((s) => s.id === dev2Session.sessionId);
    assert(currentFound?.isCurrent === true, "Current session correctly flagged as isCurrent = true");
    assert(otherFound?.isCurrent === false, "Other device session correctly flagged as isCurrent = false");

    // Test Session Rotation (prevent session fixation)
    const rotated = await SessionService.rotateSession(dev1Session.token);
    assert(rotated !== null && rotated.sessionId !== dev1Session.sessionId, "Session rotated to new session ID");

    // Old token should now be invalid
    const oldVerify = await SessionService.verifySessionToken(dev1Session.token);
    assert(oldVerify === null, "Old session token revoked upon rotation");

    // New token should be valid
    const newVerify = await SessionService.verifySessionToken(rotated!.token);
    assert(newVerify !== null && newVerify.id === realUser.id, "New rotated session token is valid");

    // Test Revoke All Other Sessions (Logout All Devices)
    await SessionService.revokeAllUserSessions(realUser.id, rotated!.sessionId);

    // Device 2 session must now be revoked
    const dev2Verify = await SessionService.verifySessionToken(dev2Session.token);
    assert(dev2Verify === null, "Device 2 session revoked via revokeAllUserSessions");

    // Current rotated session must still be active
    const currentStillActive = await SessionService.verifySessionToken(rotated!.token);
    assert(currentStillActive !== null, "Current active session preserved after revokeAllUserSessions");

    // Clean up
    await SessionService.revokeSession(rotated!.sessionId);
  }

  // ─────────────────────────────────────────────────────────────
  // 9. Database link_or_create_email_user Atomic RPC & Idempotency
  // ─────────────────────────────────────────────────────────────
  console.log("\n🔹 Test Suite 9: Database link_or_create_email_user Atomic RPC & Idempotency");

  const testNativeEmail = "test.native.user@prefix4mock.test";
  // Clean up any stale user from previous runs
  await adminClient.from("users").delete().eq("email", testNativeEmail);

  // A. Create new native email user
  const { data: newEmailUserData, error: newEmailUserError } = await adminClient.rpc("link_or_create_email_user", {
    p_email: testNativeEmail,
    p_purpose: "signup",
  });

  if (newEmailUserError) {
    console.error("  [DEBUG] newEmailUserError:", newEmailUserError);
  }

  assert(!newEmailUserError && newEmailUserData && newEmailUserData.length > 0, "Native email user created via atomic RPC");
  if (newEmailUserData && newEmailUserData.length > 0) {
    const userRow = newEmailUserData[0];
    assert(userRow.out_is_new_user === true, "New email user flagged as is_new_user = true");
    assert(userRow.out_role === "student", "Default role assigned as student");
    assert(userRow.out_account_status === "pending", "Initial account status set to pending for review");

    // B. Call again with same email (Idempotency test)
    const { data: repeatData, error: repeatError } = await adminClient.rpc("link_or_create_email_user", {
      p_email: testNativeEmail,
      p_purpose: "signin",
    });

    assert(!repeatError && repeatData && repeatData.length > 0, "Idempotent RPC call succeeded for existing email user");
    if (repeatData && repeatData.length > 0) {
      assert(repeatData[0].out_user_id === userRow.out_user_id, "Returned same user ID for existing email");
      assert(repeatData[0].out_is_new_user === false, "Flagged is_new_user = false on subsequent call");
    }

    // Clean up
    await adminClient.from("users").delete().eq("id", userRow.out_user_id);
  }

  console.log("\n=======================================================");
  console.log(`  TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED (TOTAL: ${totalTests})`);
  console.log("=======================================================\n");

  if (failedTests > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runAllTests().catch((err) => {
  console.error("Test execution fatal error:", err);
  process.exit(1);
});
