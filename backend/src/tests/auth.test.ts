import crypto from "crypto";
import jwt from "jsonwebtoken";
import { GoogleAuthService } from "../services/google-auth.service";
import { SessionService } from "../services/session.service";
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

  console.log("\n=======================================================");
  console.log(`  TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED (TOTAL: ${totalTests})`);
  console.log("=======================================================\n");

  if (failedTests > 0) {
    process.exit(1);
  }
}

runAllTests().catch((err) => {
  console.error("Test execution fatal error:", err);
  process.exit(1);
});
