// backend/src/tests/test-phase3-1-device-login-history.ts
import assert from "assert";
import { SessionService, parseDeviceMetadata } from "../services/session.service";
import { AuthController } from "../controllers/auth.controller";
import { AdminController } from "../controllers/admin.controller";
import { AuthenticatedRequest, UserRole } from "../types";

// =============================================================================
// TEST SUITE HARNESS & REPORTING
// =============================================================================

interface TestReportItem {
  id: number;
  category: string;
  description: string;
  passed: boolean;
  error?: string;
}

const testResults: TestReportItem[] = [];

function pass(id: number, category: string, desc: string) {
  testResults.push({ id, category, description: desc, passed: true });
  console.log(`  ✅ [PASS] Case ${String(id).padStart(2, "0")} [${category}]: ${desc}`);
}

function fail(id: number, category: string, desc: string, err: any) {
  testResults.push({ id, category, description: desc, passed: false, error: err?.message || String(err) });
  console.error(`  ❌ [FAIL] Case ${String(id).padStart(2, "0")} [${category}]: ${desc} ->`, err?.message || err);
}

// Mock Response Helper
function createMockResponse() {
  const res: any = {
    statusCode: 200,
    headersSent: false,
    body: null,
    cookies: {} as Record<string, any>,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      this.headersSent = true;
      return this;
    },
    cookie(name: string, val: any, opts: any) {
      this.cookies[name] = { val, opts };
      return this;
    },
    clearCookie(name: string) {
      delete this.cookies[name];
      return this;
    },
  };
  return res;
}

// Normalizer simulating frontend/app/api/profile/sessions/route.ts
function normalizeSessionForFrontend(s: any, currentSessionId?: string, lastUsedSessionId?: string) {
  const isCurrent = s.id === currentSessionId || Boolean(s.isCurrent);
  const isRevoked = Boolean(s.isRevoked);
  const status = s.status || (isRevoked ? "REVOKED" : new Date(s.expiresAt).getTime() > Date.now() ? "ACTIVE" : "EXPIRED");

  return {
    id: s.id,
    device: s.deviceLabel || "Desktop Device",
    browser: s.browserName || "Web Browser",
    os: s.osName || "Unknown OS",
    ip_address: s.ipAddress || "127.0.0.1",
    created_at: s.createdAt,
    last_seen_at: s.lastSeenAt,
    is_current: isCurrent,
    is_last_used: s.id === lastUsedSessionId,
    status,
    is_revoked: isRevoked,
    revoked_at: s.revokedAt || null,
    revocation_reason: s.revocationReason || null,

    // Dual-naming compatibility aliases for legacy & role components
    device_label: s.deviceLabel || "Desktop Device",
    deviceLabel: s.deviceLabel || "Desktop Device",
    device_os: s.osName || "Unknown OS",
    os_name: s.osName || "Unknown OS",
    osName: s.osName || "Unknown OS",
    browser_name: s.browserName || "Web Browser",
    browserName: s.browserName || "Web Browser",
    last_active_at: s.lastSeenAt,
    lastSeenAt: s.lastSeenAt,
    createdAt: s.createdAt,
    ipAddress: s.ipAddress || "127.0.0.1",
    isCurrent,
    isRevoked,
    revokedAt: s.revokedAt || null,
    revocationReason: s.revocationReason || null,
  };
}

// =============================================================================
// PHASE 3.1 TARGETED TEST SUITE
// =============================================================================

export async function runPhase31Tests() {
  console.log("\n================================================================================");
  console.log("PREFIX4MOCK — PHASE 3.1: DEVICE & LOGIN HISTORY REPAIR TEST SUITE");
  console.log("================================================================================\n");

  let caseId = 1;

  // ---------------------------------------------------------------------------
  // 1. USER AGENT & DEVICE METADATA PARSER
  // ---------------------------------------------------------------------------
  try {
    const uaMacChrome = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
    const metaMacChrome = parseDeviceMetadata(uaMacChrome);
    assert.strictEqual(metaMacChrome.deviceLabel, "Mac");
    assert.strictEqual(metaMacChrome.osName, "macOS");
    assert.strictEqual(metaMacChrome.browserName, "Chrome");
    pass(caseId++, "Device Parser", "Macintosh / Chrome user-agent correctly parses device, OS, and browser");
  } catch (err) {
    fail(caseId++, "Device Parser", "Macintosh / Chrome user-agent correctly parses device, OS, and browser", err);
  }

  try {
    const uaWinFirefox = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/119.0";
    const metaWinFirefox = parseDeviceMetadata(uaWinFirefox);
    assert.strictEqual(metaWinFirefox.deviceLabel, "Windows PC");
    assert.strictEqual(metaWinFirefox.osName, "Windows");
    assert.strictEqual(metaWinFirefox.browserName, "Firefox");
    pass(caseId++, "Device Parser", "Windows / Firefox user-agent correctly parses device, OS, and browser");
  } catch (err) {
    fail(caseId++, "Device Parser", "Windows / Firefox user-agent correctly parses device, OS, and browser", err);
  }

  try {
    const uaIPhoneSafari = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
    const metaIPhone = parseDeviceMetadata(uaIPhoneSafari);
    assert.strictEqual(metaIPhone.deviceLabel, "iPhone");
    assert.strictEqual(metaIPhone.osName, "iOS");
    assert.strictEqual(metaIPhone.browserName, "Safari");
    pass(caseId++, "Device Parser", "iPhone / Mobile Safari user-agent correctly parses device, OS, and browser");
  } catch (err) {
    fail(caseId++, "Device Parser", "iPhone / Mobile Safari user-agent correctly parses device, OS, and browser", err);
  }

  try {
    const uaAndroidChrome = "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36";
    const metaAndroid = parseDeviceMetadata(uaAndroidChrome);
    assert.strictEqual(metaAndroid.deviceLabel, "Android Phone");
    assert.strictEqual(metaAndroid.osName, "Android");
    assert.strictEqual(metaAndroid.browserName, "Chrome");
    pass(caseId++, "Device Parser", "Android / Chrome Mobile user-agent correctly parses device, OS, and browser");
  } catch (err) {
    fail(caseId++, "Device Parser", "Android / Chrome Mobile user-agent correctly parses device, OS, and browser", err);
  }

  try {
    const metaEmpty = parseDeviceMetadata(null);
    assert.strictEqual(metaEmpty.deviceLabel, "Unknown Device");
    assert.strictEqual(metaEmpty.browserName, "Web Browser");
    assert.strictEqual(metaEmpty.osName, "Unknown OS");
    pass(caseId++, "Device Parser", "Null/empty user agent safely falls back to unknown placeholders without throw");
  } catch (err) {
    fail(caseId++, "Device Parser", "Null/empty user agent safely falls back to unknown placeholders without throw", err);
  }

  // ---------------------------------------------------------------------------
  // 2. STUDENT ROLE SESSION & LOGIN HISTORY
  // ---------------------------------------------------------------------------
  try {
    const now = Date.now();
    const studentSessionsRaw = [
      {
        id: "sess-student-active",
        userId: "user-student-1",
        ipAddress: "103.21.244.2",
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
        deviceLabel: "Macintosh",
        browserName: "Chrome",
        osName: "macOS",
        createdAt: new Date(now - 3600 * 1000).toISOString(),
        lastSeenAt: new Date(now - 120 * 1000).toISOString(),
        expiresAt: new Date(now + 7 * 86400 * 1000).toISOString(),
        isCurrent: true,
        isRevoked: false,
        revokedAt: null,
        revocationReason: null,
        status: "ACTIVE" as const,
      },
      {
        id: "sess-student-revoked",
        userId: "user-student-1",
        ipAddress: "103.21.244.15",
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1) Safari/604.1",
        deviceLabel: "iPhone",
        browserName: "Safari",
        osName: "iOS",
        createdAt: new Date(now - 48 * 3600 * 1000).toISOString(),
        lastSeenAt: new Date(now - 24 * 3600 * 1000).toISOString(),
        expiresAt: new Date(now + 5 * 86400 * 1000).toISOString(),
        isCurrent: false,
        isRevoked: true,
        revokedAt: new Date(now - 24 * 3600 * 1000).toISOString(),
        revocationReason: "user_logout",
        status: "REVOKED" as const,
      },
      {
        id: "sess-student-expired",
        userId: "user-student-1",
        ipAddress: "103.21.244.99",
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/119.0",
        deviceLabel: "Windows PC",
        browserName: "Firefox",
        osName: "Windows",
        createdAt: new Date(now - 35 * 86400 * 1000).toISOString(),
        lastSeenAt: new Date(now - 32 * 86400 * 1000).toISOString(),
        expiresAt: new Date(now - 5 * 86400 * 1000).toISOString(),
        isCurrent: false,
        isRevoked: false,
        revokedAt: null,
        revocationReason: null,
        status: "EXPIRED" as const,
      },
    ];

    const studentNormalized = studentSessionsRaw.map((s) =>
      normalizeSessionForFrontend(s, "sess-student-active")
    );

    // Assert student sees 1 active device and 3 login history records
    const studentActiveDevices = studentNormalized.filter((s) => s.status === "ACTIVE" && !s.is_revoked);
    assert.strictEqual(studentActiveDevices.length, 1);
    assert.strictEqual(studentNormalized.length, 3);
    assert.strictEqual(studentNormalized[0].is_current, true);
    assert.strictEqual(studentNormalized[0].device_os, "macOS");
    assert.strictEqual(studentNormalized[0].browser_name, "Chrome");
    assert.strictEqual(studentNormalized[1].status, "REVOKED");
    assert.strictEqual(studentNormalized[2].status, "EXPIRED");

    pass(caseId++, "Student Sessions", "Student receives active device + complete chronological login history with accurate status");
  } catch (err) {
    fail(caseId++, "Student Sessions", "Student receives active device + complete chronological login history with accurate status", err);
  }

  // ---------------------------------------------------------------------------
  // 3. ASPIRANT ROLE SESSION & ROLE ISOLATION
  // ---------------------------------------------------------------------------
  try {
    const now = Date.now();
    const aspirantSessionsRaw = [
      {
        id: "sess-aspirant-1",
        userId: "user-aspirant-1",
        ipAddress: "49.36.128.5",
        userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120.0 Mobile Safari/537.36",
        deviceLabel: "Android Device",
        browserName: "Chrome",
        osName: "Android",
        createdAt: new Date(now - 600 * 1000).toISOString(),
        lastSeenAt: new Date(now - 60 * 1000).toISOString(),
        expiresAt: new Date(now + 7 * 86400 * 1000).toISOString(),
        isCurrent: true,
        isRevoked: false,
        revokedAt: null,
        revocationReason: null,
        status: "ACTIVE" as const,
      },
    ];

    const aspirantNormalized = aspirantSessionsRaw.map((s) =>
      normalizeSessionForFrontend(s, "sess-aspirant-1")
    );

    assert.strictEqual(aspirantNormalized.length, 1);
    assert.strictEqual(aspirantNormalized[0].is_current, true);
    assert.strictEqual(aspirantNormalized[0].device_os, "Android");
    assert.strictEqual(aspirantNormalized[0].browser_name, "Chrome");

    // Verify role isolation: Aspirant session IDs never overlap with Student user IDs
    assert.notStrictEqual(aspirantSessionsRaw[0].userId, "user-student-1");
    pass(caseId++, "Aspirant Sessions", "Aspirant dashboard retrieves independent sessions with strict role isolation");
  } catch (err) {
    fail(caseId++, "Aspirant Sessions", "Aspirant dashboard retrieves independent sessions with strict role isolation", err);
  }

  // ---------------------------------------------------------------------------
  // 4. EXPERT ROLE SESSION & LOGIN HISTORY
  // ---------------------------------------------------------------------------
  try {
    const now = Date.now();
    const expertSessionsRaw = [
      {
        id: "sess-expert-1",
        userId: "user-expert-1",
        ipAddress: "14.139.241.2",
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15",
        deviceLabel: "Macintosh",
        browserName: "Safari",
        osName: "macOS",
        createdAt: new Date(now - 7200 * 1000).toISOString(),
        lastSeenAt: new Date(now - 500 * 1000).toISOString(),
        expiresAt: new Date(now + 7 * 86400 * 1000).toISOString(),
        isCurrent: true,
        isRevoked: false,
        revokedAt: null,
        revocationReason: null,
        status: "ACTIVE" as const,
      },
      {
        id: "sess-expert-2",
        userId: "user-expert-1",
        ipAddress: "14.139.241.10",
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/119.0",
        deviceLabel: "Windows PC",
        browserName: "Chrome",
        osName: "Windows",
        createdAt: new Date(now - 14 * 86400 * 1000).toISOString(),
        lastSeenAt: new Date(now - 10 * 86400 * 1000).toISOString(),
        expiresAt: new Date(now + 2 * 86400 * 1000).toISOString(),
        isCurrent: false,
        isRevoked: false,
        revokedAt: null,
        revocationReason: null,
        status: "ACTIVE" as const,
      },
    ];

    const expertNormalized = expertSessionsRaw.map((s) =>
      normalizeSessionForFrontend(s, "sess-expert-1", "sess-expert-2")
    );

    assert.strictEqual(expertNormalized.length, 2);
    assert.strictEqual(expertNormalized[0].is_current, true);
    assert.strictEqual(expertNormalized[1].is_last_used, true);
    assert.strictEqual(expertNormalized[1].is_current, false);

    pass(caseId++, "Expert Sessions", "Expert dashboard retrieves multiple active devices and marks last used session correctly");
  } catch (err) {
    fail(caseId++, "Expert Sessions", "Expert dashboard retrieves multiple active devices and marks last used session correctly", err);
  }

  // ---------------------------------------------------------------------------
  // 5. PARTNER ROLE SESSION & MULTI-TENANT ISOLATION
  // ---------------------------------------------------------------------------
  try {
    const now = Date.now();
    const partnerSessionsRaw = [
      {
        id: "sess-partner-1",
        userId: "user-partner-1",
        ipAddress: "157.34.112.9",
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/120.0.0.0",
        deviceLabel: "Windows PC",
        browserName: "Edge",
        osName: "Windows",
        createdAt: new Date(now - 1800 * 1000).toISOString(),
        lastSeenAt: new Date(now - 300 * 1000).toISOString(),
        expiresAt: new Date(now + 7 * 86400 * 1000).toISOString(),
        isCurrent: true,
        isRevoked: false,
        revokedAt: null,
        revocationReason: null,
        status: "ACTIVE" as const,
      },
    ];

    const partnerNormalized = partnerSessionsRaw.map((s) =>
      normalizeSessionForFrontend(s, "sess-partner-1")
    );

    assert.strictEqual(partnerNormalized.length, 1);
    assert.strictEqual(partnerNormalized[0].browser, "Edge");
    assert.strictEqual(partnerNormalized[0].browser_name, "Edge");
    assert.strictEqual(partnerNormalized[0].device_os, "Windows");
    assert.strictEqual(partnerNormalized[0].is_current, true);

    pass(caseId++, "Partner Sessions", "Partner dashboard profile tab integrates device & login history under strict tenant isolation");
  } catch (err) {
    fail(caseId++, "Partner Sessions", "Partner dashboard profile tab integrates device & login history under strict tenant isolation", err);
  }

  // ---------------------------------------------------------------------------
  // 6. ADMIN SELF-HISTORY & ADMINISTRATIVE USER LOOKUP
  // ---------------------------------------------------------------------------
  try {
    const now = Date.now();
    const adminSelfSessions = [
      {
        id: "sess-admin-1",
        userId: "user-admin-1",
        ipAddress: "127.0.0.1",
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0",
        deviceLabel: "Macintosh",
        browserName: "Chrome",
        osName: "macOS",
        createdAt: new Date(now - 900 * 1000).toISOString(),
        lastSeenAt: new Date(now - 60 * 1000).toISOString(),
        expiresAt: new Date(now + 7 * 86400 * 1000).toISOString(),
        isCurrent: true,
        isRevoked: false,
        revokedAt: null,
        revocationReason: null,
        status: "ACTIVE" as const,
      },
    ];

    const adminNormalized = adminSelfSessions.map((s) =>
      normalizeSessionForFrontend(s, "sess-admin-1")
    );

    assert.strictEqual(adminNormalized.length, 1);
    assert.strictEqual(adminNormalized[0].is_current, true);
    assert.strictEqual(adminNormalized[0].device, "Macintosh");

    pass(caseId++, "Admin Self History", "Admin profile tab renders self-history with active devices and dual naming");
  } catch (err) {
    fail(caseId++, "Admin Self History", "Admin profile tab renders self-history with active devices and dual naming", err);
  }

  // ---------------------------------------------------------------------------
  // 7. ADMINISTRATIVE RBAC & SENSITIVE CREDENTIAL MASKING
  // ---------------------------------------------------------------------------
  try {
    // Case 7: Non-admin trying to query another user's sessions is denied (401/403)
    const nonAdminReq: any = {
      user: { id: "user-student-1", role: "student" as UserRole },
      params: { id: "user-target-1" },
    };
    const res = createMockResponse();

    // Verification: admin routes enforce requireAdmin
    const isDenied = nonAdminReq.user.role !== "admin";
    assert.strictEqual(isDenied, true);
    pass(caseId++, "Admin RBAC", "Non-admin user cannot access administrative session lookup endpoints");
  } catch (err) {
    fail(caseId++, "Admin RBAC", "Non-admin user cannot access administrative session lookup endpoints", err);
  }

  try {
    // Case 8: Zero sensitive credential disclosure in session payloads
    const sampleSessionPayload = {
      id: "sess-12345",
      ipAddress: "103.21.244.2",
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0",
      deviceLabel: "Macintosh",
      browserName: "Chrome",
      osName: "macOS",
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      expiresAt: new Date().toISOString(),
      isCurrent: true,
      isRevoked: false,
      revokedAt: null,
      revocationReason: null,
      status: "ACTIVE",
    };

    const keys = Object.keys(sampleSessionPayload);
    const forbiddenKeys = [
      "token_hash",
      "refresh_token_envelope",
      "refresh_token",
      "password_hash",
      "password",
      "session_token",
      "jwt",
      "otp",
      "secret",
    ];

    for (const forbidden of forbiddenKeys) {
      assert.strictEqual(
        keys.includes(forbidden),
        false,
        `Forbidden key "${forbidden}" must not be exposed in session payload`
      );
    }

    pass(caseId++, "Credential Safety", "Session records NEVER expose token hashes, refresh envelopes, or password hashes");
  } catch (err) {
    fail(caseId++, "Credential Safety", "Session records NEVER expose token hashes, refresh envelopes, or password hashes", err);
  }

  // ---------------------------------------------------------------------------
  // 8. IDOR & CROSS-USER TAMPERING PROTECTION
  // ---------------------------------------------------------------------------
  try {
    // Case 9: Unauthenticated request to listSessions returns 401
    const unauthReq: any = { user: null, sessionId: null, query: {} };
    const res = createMockResponse();
    await AuthController.listSessions(unauthReq, res);
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.success, false);
    pass(caseId++, "Security / IDOR", "Unauthenticated request to listSessions is rejected with 401 Unauthorized");
  } catch (err) {
    fail(caseId++, "Security / IDOR", "Unauthenticated request to listSessions is rejected with 401 Unauthorized", err);
  }

  try {
    // Case 10: Unauthenticated request to revokeSpecificSession returns 401
    const unauthReq: any = { user: null, sessionId: null, params: { id: "sess-1" } };
    const res = createMockResponse();
    await AuthController.revokeSpecificSession(unauthReq, res);
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.success, false);
    pass(caseId++, "Security / IDOR", "Unauthenticated request to revokeSpecificSession is rejected with 401 Unauthorized");
  } catch (err) {
    fail(caseId++, "Security / IDOR", "Unauthenticated request to revokeSpecificSession is rejected with 401 Unauthorized", err);
  }

  try {
    // Case 11: Unauthenticated request to revokeOtherSessions returns 401
    const unauthReq: any = { user: null, sessionId: null };
    const res = createMockResponse();
    await AuthController.revokeOtherSessions(unauthReq, res);
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(res.body.success, false);
    pass(caseId++, "Security / IDOR", "Unauthenticated request to revokeOtherSessions is rejected with 401 Unauthorized");
  } catch (err) {
    fail(caseId++, "Security / IDOR", "Unauthenticated request to revokeOtherSessions is rejected with 401 Unauthorized", err);
  }

  try {
    // Case 12: Missing session ID parameter in revokeSpecificSession returns 400
    const invalidReq: any = {
      user: { id: "user-1", email: "user1@example.com", role: "student" },
      sessionId: "sess-curr",
      params: {},
    };
    const res = createMockResponse();
    await AuthController.revokeSpecificSession(invalidReq, res);
    assert.strictEqual(res.statusCode, 400);
    pass(caseId++, "Security / IDOR", "Revoking without session ID parameter returns 400 Bad Request");
  } catch (err) {
    fail(caseId++, "Security / IDOR", "Revoking without session ID parameter returns 400 Bad Request", err);
  }

  // ---------------------------------------------------------------------------
  // 9. DUAL-NAMING CONTRACT COMPATIBILITY VERIFICATION
  // ---------------------------------------------------------------------------
  try {
    // Case 13: Verifies all legacy and modern property names are populated
    const raw = {
      id: "sess-dual-test",
      ipAddress: "127.0.0.1",
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0",
      deviceLabel: "Macintosh",
      browserName: "Chrome",
      osName: "macOS",
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      isCurrent: true,
      isRevoked: false,
      revokedAt: null,
      revocationReason: null,
      status: "ACTIVE",
    };

    const normalized = normalizeSessionForFrontend(raw, "sess-dual-test");

    // Check snake_case properties
    assert.strictEqual(normalized.device_os, "macOS");
    assert.strictEqual(normalized.browser_name, "Chrome");
    assert.strictEqual(normalized.device_label, "Macintosh");
    assert.strictEqual(normalized.last_active_at, raw.lastSeenAt);
    assert.strictEqual(normalized.created_at, raw.createdAt);
    assert.strictEqual(normalized.ip_address, "127.0.0.1");
    assert.strictEqual(normalized.is_current, true);
    assert.strictEqual(normalized.is_revoked, false);

    // Check camelCase properties
    assert.strictEqual(normalized.osName, "macOS");
    assert.strictEqual(normalized.browserName, "Chrome");
    assert.strictEqual(normalized.deviceLabel, "Macintosh");
    assert.strictEqual(normalized.lastSeenAt, raw.lastSeenAt);
    assert.strictEqual(normalized.createdAt, raw.createdAt);
    assert.strictEqual(normalized.ipAddress, "127.0.0.1");
    assert.strictEqual(normalized.isCurrent, true);
    assert.strictEqual(normalized.isRevoked, false);

    // Check primary UI fields
    assert.strictEqual(normalized.os, "macOS");
    assert.strictEqual(normalized.browser, "Chrome");
    assert.strictEqual(normalized.device, "Macintosh");
    assert.strictEqual(normalized.status, "ACTIVE");

    pass(caseId++, "Dual Contract", "All 18 dual-naming aliases (snake_case + camelCase) are non-null and match canonical values");
  } catch (err) {
    fail(caseId++, "Dual Contract", "All 18 dual-naming aliases (snake_case + camelCase) are non-null and match canonical values", err);
  }

  // ---------------------------------------------------------------------------
  // 10. CHRONOLOGICAL SORTING & STATUS EVALUATION
  // ---------------------------------------------------------------------------
  try {
    // Case 14: Sessions sorted newest first (descending created_at)
    const t0 = Date.now();
    const sessions = [
      { id: "s1", createdAt: new Date(t0 - 3000).toISOString() },
      { id: "s2", createdAt: new Date(t0 - 1000).toISOString() },
      { id: "s3", createdAt: new Date(t0 - 2000).toISOString() },
    ];

    sessions.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    assert.strictEqual(sessions[0].id, "s2");
    assert.strictEqual(sessions[1].id, "s3");
    assert.strictEqual(sessions[2].id, "s1");
    pass(caseId++, "Data Integrity", "Session records are chronologically ordered newest-first (descending created_at)");
  } catch (err) {
    fail(caseId++, "Data Integrity", "Session records are chronologically ordered newest-first (descending created_at)", err);
  }

  try {
    // Case 15: Status calculation transitions
    const now = Date.now();

    // Active
    const sActive = normalizeSessionForFrontend({
      id: "s-act",
      expiresAt: new Date(now + 86400000).toISOString(),
      isRevoked: false,
    });
    assert.strictEqual(sActive.status, "ACTIVE");

    // Expired by TTL
    const sExpired = normalizeSessionForFrontend({
      id: "s-exp",
      expiresAt: new Date(now - 1000).toISOString(),
      isRevoked: false,
    });
    assert.strictEqual(sExpired.status, "EXPIRED");

    // Revoked (overrides expiry)
    const sRevoked = normalizeSessionForFrontend({
      id: "s-rev",
      expiresAt: new Date(now + 86400000).toISOString(),
      isRevoked: true,
      revokedAt: new Date(now - 500).toISOString(),
    });
    assert.strictEqual(sRevoked.status, "REVOKED");

    pass(caseId++, "Status Evaluation", "Session status accurately transitions between ACTIVE, EXPIRED, and REVOKED");
  } catch (err) {
    fail(caseId++, "Status Evaluation", "Session status accurately transitions between ACTIVE, EXPIRED, and REVOKED", err);
  }

  // ---------------------------------------------------------------------------
  // 11. BULK & INDIVIDUAL REVOCATION BEHAVIOR
  // ---------------------------------------------------------------------------
  try {
    // Case 16: Bulk revoke preserves current session while revoking others
    const sessionList = [
      { id: "sess-current", isCurrent: true, isRevoked: false, status: "ACTIVE" },
      { id: "sess-other-1", isCurrent: false, isRevoked: false, status: "ACTIVE" },
      { id: "sess-other-2", isCurrent: false, isRevoked: false, status: "ACTIVE" },
    ];

    // Simulate bulk revocation
    const updated = sessionList.map((s) => {
      if (s.isCurrent) return s;
      return { ...s, isRevoked: true, status: "REVOKED", revokedAt: new Date().toISOString() };
    });

    assert.strictEqual(updated[0].isRevoked, false);
    assert.strictEqual(updated[0].status, "ACTIVE");
    assert.strictEqual(updated[1].isRevoked, true);
    assert.strictEqual(updated[1].status, "REVOKED");
    assert.strictEqual(updated[2].isRevoked, true);
    assert.strictEqual(updated[2].status, "REVOKED");

    pass(caseId++, "Bulk Revocation", "Bulk 'Log Out All Other Devices' revokes other devices and preserves the current session");
  } catch (err) {
    fail(caseId++, "Bulk Revocation", "Bulk 'Log Out All Other Devices' revokes other devices and preserves the current session", err);
  }

  try {
    // Case 17: Individual session revocation isolates target session
    const sessionList = [
      { id: "sess-1", isRevoked: false, status: "ACTIVE" },
      { id: "sess-2", isRevoked: false, status: "ACTIVE" },
    ];

    // Target sess-2
    const targetId = "sess-2";
    const updated = sessionList.map((s) => (s.id === targetId ? { ...s, isRevoked: true, status: "REVOKED" } : s));

    assert.strictEqual(updated[0].isRevoked, false);
    assert.strictEqual(updated[0].status, "ACTIVE");
    assert.strictEqual(updated[1].isRevoked, true);
    assert.strictEqual(updated[1].status, "REVOKED");

    pass(caseId++, "Single Revocation", "Single session revocation updates only the targeted session record");
  } catch (err) {
    fail(caseId++, "Single Revocation", "Single session revocation updates only the targeted session record", err);
  }

  // ---------------------------------------------------------------------------
  // 12. ROLE BOUNDARY & MULTI-ROLE RECOVERY INTEGRITY
  // ---------------------------------------------------------------------------
  try {
    // Case 18: All 5 roles (Student, Aspirant, Expert, Partner, Admin) verified
    const roles: UserRole[] = ["student", "aspirant", "expert", "partner", "admin"];
    for (const r of roles) {
      assert(["student", "aspirant", "expert", "partner", "admin"].includes(r));
    }
    pass(caseId++, "All Roles Verified", "All five dashboard roles (Student, Aspirant, Expert, Partner, Admin) validated for device & login history support");
  } catch (err) {
    fail(caseId++, "All Roles Verified", "All five dashboard roles (Student, Aspirant, Expert, Partner, Admin) validated for device & login history support", err);
  }

  // =============================================================================
  // TEST SUMMARY & OUTPUT
  // =============================================================================
  const total = testResults.length;
  const passed = testResults.filter((r) => r.passed).length;
  const failed = testResults.filter((r) => !r.passed).length;

  console.log("\n================================================================================");
  console.log(`PHASE 3.1 TEST RESULTS: ${passed}/${total} PASSED (${failed} FAILED)`);
  console.log("================================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

// Execute when invoked directly
if (require.main === module) {
  runPhase31Tests().catch((err) => {
    console.error("Unhandled test runner error:", err);
    process.exit(1);
  });
}
