// backend/src/tests/partner-payout-security-hardening-p2c4a2.test.ts
import assert from "assert";
import crypto from "crypto";
import {
  loadPayoutPiiCryptoConfigFromEnv,
  validatePayoutPiiCryptoConfig,
  PayoutPiiCryptoService,
} from "../services/payout-pii-crypto.service";
import { createFinancialCsrfGuard } from "../middleware/financial-csrf.middleware";
import { corsMiddleware } from "../middleware/cors.middleware";
import { authenticateToken } from "../middleware/auth.middleware";
import { SessionService } from "../services/session.service";
import {
  InMemoryRateLimitStore,
  PostgresApiRateLimitStore,
  createRateLimiter,
  getTrustedClientIp,
  buildSafeRateLimitKey,
  isProductionSharedRateLimitReady,
} from "../middleware/rate-limit.middleware";
import {
  PAYOUT_ERROR_CODES,
  PartnerPayoutDomainError,
  PanNumberSchema,
  UpiVpaSchema,
  createSafeZodValidationError,
} from "../validators/partner-payout.schema";
import { errorHandler } from "../middleware/error.middleware";
import { sendError, sendSuccess } from "../utils/response";
import { redactSensitiveData, sanitizeString } from "../utils/redactor";

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  [FAIL] ${name}:`, err?.stack || err);
  }
}

function makeMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let jsonBody: any = null;
  const res: any = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(code: number) {
      statusCode = code;
    },
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = String(v);
      return res;
    },
    getHeader(k: string) {
      return headers[k.toLowerCase()];
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(body: any) {
      jsonBody = body;
      return res;
    },
    end() {
      return res;
    },
    getStatus: () => statusCode,
    getBody: () => jsonBody,
    getHeaders: () => headers,
  };
  return res;
}

async function main() {
  console.log("=============================================================================");
  console.log("PHASE P2C.4A.2: PARTNER PAYOUT SECURITY HARDENING TEST SUITE");
  console.log("=============================================================================\n");

  // ---------------------------------------------------------------------------
  // SUITE A: Encryption Keyring Environment Loader & Validation
  // ---------------------------------------------------------------------------
  console.log("--- SUITE A: Encryption Keyring Loader & Key Rotation Compatibility ---");

  await runTest("A.1. Supports legacy V1-only (PAYOUT_PII_ENCRYPTION_KEY) and explicit _V1", () => {
    const encV1 = crypto.randomBytes(32).toString("hex");
    const hmac = crypto.randomBytes(32).toString("hex");

    const svcLegacy = PayoutPiiCryptoService.fromEnv({
      PAYOUT_PII_ENCRYPTION_KEY: encV1,
      PAYOUT_PII_HMAC_KEY: hmac,
      NODE_ENV: "development",
    });
    assert.strictEqual(svcLegacy.getCurrentKeyVersion(), 1);
    const cipher = svcLegacy.encryptField("ABCDE1234F", { partnerId: "p-1", fieldName: "pan" });
    assert.strictEqual(cipher.keyVersion, 1);
    assert.strictEqual(
      svcLegacy.decryptField(cipher.encryptedPayload, { partnerId: "p-1", fieldName: "pan", keyVersion: 1 }),
      "ABCDE1234F"
    );

    const svcV1 = PayoutPiiCryptoService.fromEnv({
      PAYOUT_PII_ENCRYPTION_KEY_V1: encV1,
      PAYOUT_PII_HMAC_KEY: hmac,
      PAYOUT_PII_KEY_VERSION: "1",
    });
    assert.strictEqual(svcV1.getCurrentKeyVersion(), 1);
  });

  await runTest("A.2. Supports V1+V2 and active V2 retaining V1 (and V3) for decryption", () => {
    const k1 = crypto.randomBytes(32).toString("hex");
    const k2 = crypto.randomBytes(32).toString("hex");
    const k3 = crypto.randomBytes(32).toString("hex");
    const hmac = crypto.randomBytes(32).toString("hex");

    const svc1 = PayoutPiiCryptoService.fromEnv({
      PAYOUT_PII_ENCRYPTION_KEY_V1: k1,
      PAYOUT_PII_ENCRYPTION_KEY_V2: k2,
      PAYOUT_PII_HMAC_KEY: hmac,
      PAYOUT_PII_KEY_VERSION: "1",
    });
    assert.strictEqual(svc1.getCurrentKeyVersion(), 1);
    const oldCipher = svc1.encryptField("123456789012", { partnerId: "p-rot", fieldName: "account_number" });
    assert.strictEqual(oldCipher.keyVersion, 1);

    const svc2 = PayoutPiiCryptoService.fromEnv({
      PAYOUT_PII_ENCRYPTION_KEY_V1: k1,
      PAYOUT_PII_ENCRYPTION_KEY_V2: k2,
      PAYOUT_PII_ENCRYPTION_KEY_V3: k3,
      PAYOUT_PII_HMAC_KEY: hmac,
      PAYOUT_PII_KEY_VERSION: "2",
    });
    assert.strictEqual(svc2.getCurrentKeyVersion(), 2);
    assert.strictEqual(
      svc2.decryptField(oldCipher.encryptedPayload, { partnerId: "p-rot", fieldName: "account_number", keyVersion: 1 }),
      "123456789012"
    );
    const newCipher = svc2.encryptField("rahul@okaxis", { partnerId: "p-rot", fieldName: "upi_id" });
    assert.strictEqual(newCipher.keyVersion, 2);
    assert.strictEqual(
      svc2.decryptField(newCipher.encryptedPayload, { partnerId: "p-rot", fieldName: "upi_id", keyVersion: 2 }),
      "rahul@okaxis"
    );
  });

  await runTest("A.3. Never falls back to older key when active version is missing", () => {
    const k1 = crypto.randomBytes(32).toString("hex");
    const hmac = crypto.randomBytes(32).toString("hex");

    // V1 exists + active version bumped to 2 without _V2
    assert.throws(
      () =>
        PayoutPiiCryptoService.fromEnv({
          PAYOUT_PII_ENCRYPTION_KEY_V1: k1,
          PAYOUT_PII_HMAC_KEY: hmac,
          PAYOUT_PII_KEY_VERSION: "2",
        }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED && err.statusCode === 503
    );

    // Unversioned PAYOUT_PII_ENCRYPTION_KEY cannot silently impersonate V2
    assert.throws(
      () =>
        PayoutPiiCryptoService.fromEnv({
          PAYOUT_PII_ENCRYPTION_KEY: k1,
          PAYOUT_PII_HMAC_KEY: hmac,
          PAYOUT_PII_KEY_VERSION: "2",
        }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );
  });

  await runTest("A.4. Rejects invalid, malformed, conflicting, and duplicate versions", () => {
    const k1 = crypto.randomBytes(32).toString("hex");
    const k2 = crypto.randomBytes(32).toString("hex");
    const hmac = crypto.randomBytes(32).toString("hex");

    for (const badVersion of ["", "0", "-1", "abc", "01", "1.5"]) {
      assert.throws(
        () =>
          PayoutPiiCryptoService.fromEnv({
            PAYOUT_PII_ENCRYPTION_KEY_V1: k1,
            PAYOUT_PII_HMAC_KEY: hmac,
            PAYOUT_PII_KEY_VERSION: badVersion,
          }),
        (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }

    for (const badEnvVar of ["PAYOUT_PII_ENCRYPTION_KEY_V0", "PAYOUT_PII_ENCRYPTION_KEY_V01", "PAYOUT_PII_ENCRYPTION_KEY_Vabc"]) {
      assert.throws(
        () =>
          loadPayoutPiiCryptoConfigFromEnv({
            PAYOUT_PII_ENCRYPTION_KEY_V1: k1,
            [badEnvVar]: k2,
            PAYOUT_PII_HMAC_KEY: hmac,
            PAYOUT_PII_KEY_VERSION: "1",
          }),
        (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }

    // Conflicting unversioned PAYOUT_PII_ENCRYPTION_KEY vs _V1
    assert.throws(
      () =>
        PayoutPiiCryptoService.fromEnv({
          PAYOUT_PII_ENCRYPTION_KEY: k1,
          PAYOUT_PII_ENCRYPTION_KEY_V1: k2,
          PAYOUT_PII_HMAC_KEY: hmac,
          PAYOUT_PII_KEY_VERSION: "1",
        }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );

    // Duplicate key material reused across V1 and V2
    assert.throws(
      () =>
        PayoutPiiCryptoService.fromEnv({
          PAYOUT_PII_ENCRYPTION_KEY_V1: k1,
          PAYOUT_PII_ENCRYPTION_KEY_V2: k1,
          PAYOUT_PII_HMAC_KEY: hmac,
          PAYOUT_PII_KEY_VERSION: "2",
        }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );

    // Malformed ring key string "01"
    assert.throws(
      () =>
        validatePayoutPiiCryptoConfig({
          encryptionKeyRing: { "1": k1, "01": k2 },
          currentKeyVersion: 1,
          hmacKey: hmac,
        }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );
  });

  await runTest("A.5. Rejects missing HMAC, enc/HMAC reuse, ring/peer reuse, and invalid formats", () => {
    const k1 = crypto.randomBytes(32).toString("hex");
    const k2 = crypto.randomBytes(32).toString("hex");
    const hmac = crypto.randomBytes(32).toString("hex");
    const peerSecret = crypto.randomBytes(32).toString("hex");

    // Missing HMAC
    assert.throws(
      () => PayoutPiiCryptoService.fromEnv({ PAYOUT_PII_ENCRYPTION_KEY_V1: k1 }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );

    // Ring entry V2 equals HMAC
    assert.throws(
      () =>
        validatePayoutPiiCryptoConfig({
          encryptionKeyRing: { "1": k1, "2": hmac },
          currentKeyVersion: 1,
          hmacKey: hmac,
        }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );

    // Non-primary ring entry V2 collides with peer secret (JWT/Session/OTP/Quiz)
    assert.throws(
      () =>
        validatePayoutPiiCryptoConfig({
          encryptionKeyRing: { "1": k1, "2": peerSecret },
          currentKeyVersion: 1,
          hmacKey: hmac,
          peerSecrets: { JWT_ACCESS_SECRET: peerSecret },
        }),
      (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
    );

    // Invalid key lengths & formats (short, non-hex 64, all-zero hex, whitespace, low entropy)
    for (const badKey of [
      "too-short-secret",
      "z".repeat(64),
      "0".repeat(64),
      `${k1.slice(0, 10)} ${k1.slice(11)}`,
      "abababababababababababababababab",
    ]) {
      assert.throws(
        () =>
          validatePayoutPiiCryptoConfig({
            encryptionKeyRing: { "1": badKey },
            currentKeyVersion: 1,
            hmacKey: hmac,
          }),
        (err: any) => err.code === PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED
      );
    }
  });

  // ---------------------------------------------------------------------------
  // SUITE B: Fail-Closed Financial CSRF Guard & CORS Verification
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE B: Fail-Closed CSRF Guard, Bearer vs Cookie & CORS ---");

  const csrfGuard = createFinancialCsrfGuard({
    allowedOrigins: ["https://app.prefix4mock.com", "http://localhost:3000"],
    nodeEnv: "production",
  });

  await runTest("B.1. Allows trusted Origin & valid Referer fallback for cookie-authenticated mutations", () => {
    let called = 0;
    const res1 = makeMockRes();
    csrfGuard(
      {
        method: "POST",
        headers: { origin: "https://app.prefix4mock.com" },
        cookies: { app_session: "sess" },
        authTransport: "cookie",
      } as any,
      res1,
      () => called++
    );
    assert.strictEqual(called, 1);

    const res2 = makeMockRes();
    csrfGuard(
      {
        method: "PUT",
        headers: { referer: "https://app.prefix4mock.com/partner/kyc" },
        cookies: { app_session: "sess" },
        authTransport: "cookie",
      } as any,
      res2,
      () => called++
    );
    assert.strictEqual(called, 2);
  });

  await runTest("B.2. Rejects missing Origin+Referer, Origin: null, untrusted Origin/Referer, & forwarded spoofs", () => {
    const badRequests: any[] = [
      { method: "POST", headers: {}, cookies: { app_session: "s" }, authTransport: "cookie" },
      { method: "PUT", headers: { origin: "null" }, cookies: { app_session: "s" }, authTransport: "cookie" },
      { method: "POST", headers: { origin: "https://evil.example" }, cookies: { app_session: "s" }, authTransport: "cookie" },
      { method: "POST", headers: { origin: "http://localhost:3000.evil.com" }, cookies: { app_session: "s" }, authTransport: "cookie" },
      { method: "PATCH", headers: { referer: "https://evil.example/form" }, cookies: { app_session: "s" }, authTransport: "cookie" },
      {
        method: "POST",
        headers: { "x-forwarded-origin": "https://app.prefix4mock.com", "x-forwarded-host": "app.prefix4mock.com" },
        cookies: { app_session: "s" },
        authTransport: "cookie",
      },
    ];

    for (const req of badRequests) {
      let allowed = false;
      const res = makeMockRes();
      csrfGuard(req, res, () => {
        allowed = true;
      });
      assert.strictEqual(allowed, false, "Malicious or header-less cookie mutation must be blocked");
      assert.strictEqual(res.getStatus(), 403);
    }
  });

  await runTest("B.3. Preserves verified Bearer auth & blocks empty/malformed/invalid Bearer + cookie bypass", async () => {
    let allowed = 0;
    const fakeJwt = `${Buffer.from("{}").toString("base64url")}.${Buffer.from("{}").toString("base64url")}.sig`;

    // Verified Bearer succeeds even with cross-origin client
    const resBearer = makeMockRes();
    csrfGuard(
      {
        method: "POST",
        headers: { authorization: `Bearer ${fakeJwt}`, origin: "https://mobile-client.example" },
        cookies: {},
        authTransport: "bearer",
      } as any,
      resBearer,
      () => allowed++
    );
    assert.strictEqual(allowed, 1);

    // Cookie + empty Authorization: "Bearer " MUST NOT bypass CSRF
    for (const badAuthHeader of ["Bearer ", "Bearer", "Basic dXNlcjpwYXNz", "Bearer invalid-token"]) {
      let bypass = false;
      const resBypass = makeMockRes();
      csrfGuard(
        {
          method: "POST",
          headers: { authorization: badAuthHeader },
          cookies: { app_session: "victim-cookie" },
        } as any,
        resBypass,
        () => {
          bypass = true;
        }
      );
      assert.strictEqual(bypass, false, `Must block bypass attempt using '${badAuthHeader}'`);
      assert.strictEqual(resBypass.getStatus(), 403);
    }

    // Real authenticateToken integration regression: invalid Bearer + refresh cookie marks authTransport='cookie' -> CSRF blocks missing Origin
    const originalRotate = SessionService.rotateRefreshToken;
    const originalVerify = SessionService.verifySessionToken;
    const originalSetCookies = SessionService.setAuthCookies;
    try {
      (SessionService as any).verifySessionToken = async () => null;
      (SessionService as any).rotateRefreshToken = async () => ({
        success: true,
        accessToken: fakeJwt,
        refreshToken: "new-ref",
        sessionId: "sid-1",
        expiresAt: new Date(Date.now() + 60000),
        refreshExpiresAt: new Date(Date.now() + 3600000),
        user: { id: "u-1", email: "u@test.com", role: "expert", accountStatus: "active", onboardingCompleted: true },
      });
      (SessionService as any).setAuthCookies = () => {};

      const reqHybrid: any = {
        method: "POST",
        headers: { authorization: "Bearer expired-or-forged-token" },
        cookies: { app_refresh_token: "victim-refresh-cookie" },
      };
      const resAuth = makeMockRes();
      let passedAuth = false;
      await authenticateToken(reqHybrid, resAuth, () => {
        passedAuth = true;
      });
      assert.strictEqual(passedAuth, true);
      assert.strictEqual(reqHybrid.authTransport, "cookie");

      let passedCsrf = false;
      const resCsrf = makeMockRes();
      csrfGuard(reqHybrid, resCsrf, () => {
        passedCsrf = true;
      });
      assert.strictEqual(passedCsrf, false);
      assert.strictEqual(resCsrf.getStatus(), 403);
    } finally {
      (SessionService as any).rotateRefreshToken = originalRotate;
      (SessionService as any).verifySessionToken = originalVerify;
      (SessionService as any).setAuthCookies = originalSetCookies;
    }
  });

  await runTest("B.4. Verifies safe HTTP methods pass & CORS middleware omits wildcards / unapproved headers", async () => {
    let getAllowed = false;
    csrfGuard(
      { method: "GET", headers: {}, cookies: { app_session: "s" }, authTransport: "cookie" } as any,
      makeMockRes(),
      () => {
        getAllowed = true;
      }
    );
    assert.strictEqual(getAllowed, true);

    // Trigger CORS middleware preflight options check
    const resPreflight = makeMockRes();
    let corsNext = false;
    corsMiddleware(
      {
        method: "OPTIONS",
        headers: { origin: "http://localhost:3000", "access-control-request-method": "POST" },
      } as any,
      resPreflight,
      () => {
        corsNext = true;
      }
    );
    const allowHeaders = resPreflight.getHeader("access-control-allow-headers") || "";
    const allowOrigin = resPreflight.getHeader("access-control-allow-origin") || "";
    assert.ok(!allowHeaders.includes("*"), "CORS must never set wildcard Access-Control-Allow-Headers");
    assert.ok(allowHeaders.includes("Authorization") && allowHeaders.includes("Content-Type"));
    assert.ok(!allowHeaders.toLowerCase().includes("x-forwarded-origin"));
    assert.notStrictEqual(allowOrigin, "*", "CORS must never return wildcard Access-Control-Allow-Origin");
    assert.ok(corsNext || resPreflight.getStatus() === 204);
  });

  await runTest("B.5. Preserves existing non-payout authenticateToken regression semantics", async () => {
    const originalVerify = SessionService.verifySessionToken;
    try {
      (SessionService as any).verifySessionToken = async () => ({
        id: "user-nonpayout-1",
        email: "user@test.com",
        role: "student",
        accountStatus: "active",
        onboardingCompleted: true,
      });

      let unauthStatus = 0;
      const resNoCreds = {
        status: (code: number) => {
          unauthStatus = code;
          return { json: () => {} };
        },
      };
      await authenticateToken({ method: "GET", headers: {}, cookies: {} } as any, resNoCreds as any, () => {});
      assert.strictEqual(unauthStatus, 401);

      let untrustedCookieStatus = 0;
      const resBadOrigin = {
        status: (code: number) => {
          untrustedCookieStatus = code;
          return { json: () => {} };
        },
      };
      await authenticateToken(
        {
          method: "POST",
          headers: { origin: "https://evil.example" },
          cookies: { app_session: "sess-1" },
        } as any,
        resBadOrigin as any,
        () => {}
      );
      assert.strictEqual(untrustedCookieStatus, 403);

      let bearerOk = false;
      const reqBearer: any = {
        method: "POST",
        headers: { authorization: "Bearer valid.jwt.token", origin: "https://external.example" },
        cookies: {},
      };
      await authenticateToken(reqBearer, makeMockRes(), () => {
        bearerOk = true;
      });
      assert.strictEqual(bearerOk, true);
      assert.strictEqual(reqBearer.authTransport, "bearer");
    } finally {
      (SessionService as any).verifySessionToken = originalVerify;
    }
  });

  // ---------------------------------------------------------------------------
  // SUITE C: Reusable Rate Limiting Infrastructure
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE C: Rate Limiter Isolation, Expiry, Concurrency, IP & Store Readiness ---");

  await runTest("C.1. Isolates namespaces, keys without PII leakage, and expires sliding window cleanly", async () => {
    const store = new InMemoryRateLimitStore(100);
    const limiterA = createRateLimiter({
      namespace: "payout_profile_update",
      maxRequests: 2,
      windowMs: 5000,
      keyStrategy: "user",
      store,
    });
    const limiterB = createRateLimiter({
      namespace: "payout_kyc_reveal",
      maxRequests: 2,
      windowMs: 5000,
      keyStrategy: "user",
      store,
    });

    const key = buildSafeRateLimitKey("payout_kyc_reveal", "user_and_ip", {
      userId: "user-123",
      ipAddress: "10.0.0.1",
    });
    assert.ok(!key.includes("user-123") && !key.includes("10.0.0.1"), "Bucket key must hash identifiers cleanly");

    const reqU1: any = { user: { id: "user-1" }, socket: { remoteAddress: "10.1.1.1" }, headers: {} };
    const t0 = 1_000_000;
    assert.strictEqual((await limiterA.evaluateRequest(reqU1, t0)).allowed, true);
    assert.strictEqual((await limiterA.evaluateRequest(reqU1, t0 + 100)).allowed, true);
    const blocked = await limiterA.evaluateRequest(reqU1, t0 + 200);
    assert.strictEqual(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);

    // Different namespace for same user unaffected
    assert.strictEqual((await limiterB.evaluateRequest(reqU1, t0 + 200)).allowed, true);

    // After sliding window passes (>5000ms), requests succeed again
    assert.strictEqual((await limiterA.evaluateRequest(reqU1, t0 + 5200)).allowed, true);
  });

  await runTest("C.2. Handles concurrent bursts accurately, bounds memory, and respects trust proxy IP", async () => {
    const store = new InMemoryRateLimitStore(5);
    const limiter = createRateLimiter({
      namespace: "concurrent_burst",
      maxRequests: 5,
      windowMs: 60_000,
      keyStrategy: "ip",
      store,
    });

    // Spoofed X-Forwarded-For ignored when trust proxy is disabled
    const reqUntrustedProxy: any = {
      app: { get: () => false },
      ip: "9.9.9.9",
      headers: { "x-forwarded-for": "1.2.3.4" },
      socket: { remoteAddress: "203.0.113.5" },
    };
    assert.strictEqual(getTrustedClientIp(reqUntrustedProxy), "203.0.113.5");

    const reqTrustedProxy: any = {
      app: { get: (k: string) => (k === "trust proxy" ? 1 : undefined) },
      ip: "198.51.100.7",
      headers: { "x-forwarded-for": "198.51.100.7" },
      socket: { remoteAddress: "127.0.0.1" },
    };
    assert.strictEqual(getTrustedClientIp(reqTrustedProxy), "198.51.100.7");

    // 15 concurrent hits against limit=5 -> strictly 5 allowed, 10 blocked
    const burst = await Promise.all(
      Array.from({ length: 15 }, () => limiter.evaluateRequest(reqUntrustedProxy))
    );
    assert.strictEqual(burst.filter((r) => r.allowed).length, 5);
    assert.strictEqual(burst.filter((r) => !r.allowed).length, 10);

    // Middleware returns 429 RATE_LIMIT_EXCEEDED + Retry-After
    const res429 = makeMockRes();
    let passedLimit = false;
    await limiter.middleware(reqUntrustedProxy, res429, () => {
      passedLimit = true;
    });
    assert.strictEqual(passedLimit, false);
    assert.strictEqual(res429.getStatus(), 429);
    assert.strictEqual(res429.getBody().code, PAYOUT_ERROR_CODES.RATE_LIMIT_EXCEEDED);
    assert.ok(Number(res429.getHeader("Retry-After")) >= 1);

    // Bounded memory eviction (maxBuckets = 5)
    for (let i = 0; i < 20; i++) {
      await store.consume({ endpointKey: `b-${i}`, limit: 5, windowMs: 60000 });
    }
    assert.ok(store.getBucketCount() <= 5, "InMemoryRateLimitStore must enforce maxBuckets cap");
  });

  await runTest("C.3. Blocks memory store in production & verifies PostgresApiRateLimitStore endpoint isolation", async () => {
    const memStore = new InMemoryRateLimitStore(10);
    assert.strictEqual(isProductionSharedRateLimitReady(memStore), false);

    assert.throws(
      () =>
        createRateLimiter({
          namespace: "prod_memory_blocked",
          maxRequests: 5,
          windowMs: 60_000,
          store: memStore,
          nodeEnv: "production",
        }),
      (err: any) => err.statusCode === 503 && err.code === PAYOUT_ERROR_CODES.RATE_LIMIT_EXCEEDED
    );

    // Verify PostgresApiRateLimitStore queries use advisory lock + endpoint-scoped cleanup (no staging DB mutation)
    const executedSql: string[] = [];
    const pgStore = new PostgresApiRateLimitStore(async (fn) =>
      fn({
        $queryRawUnsafe: async (sql: string) => {
          executedSql.push(sql);
          if (sql.includes("COUNT")) return [{ cnt: 1, oldest_at: new Date() }] as any;
          return [] as any;
        },
        $executeRawUnsafe: async (sql: string) => {
          executedSql.push(sql);
          return 1;
        },
      })
    );
    assert.strictEqual(isProductionSharedRateLimitReady(pgStore), true);
    const pgRes = await pgStore.consume({
      endpointKey: "rl:payout_kyc_reveal:abcd",
      ipAddress: "203.0.113.1",
      limit: 5,
      windowMs: 60_000,
    });
    assert.strictEqual(pgRes.allowed, true);
    assert.strictEqual(pgRes.remaining, 3);
    assert.ok(executedSql.some((s) => s.includes("pg_advisory_xact_lock")));
    assert.ok(executedSql.some((s) => s.includes("DELETE FROM public.api_rate_limits WHERE endpoint = $1")));
  });

  // ---------------------------------------------------------------------------
  // SUITE D: Safe Error Handling, Code Preservation & PII Scrubbing
  // ---------------------------------------------------------------------------
  console.log("\n--- SUITE D: Safe Error Handling, Domain Codes & PII Redaction ---");

  await runTest("D.1. Preserves PartnerPayoutDomainError.code and status codes via errorHandler", () => {
    const cases: Array<[PartnerPayoutDomainError, number, string]> = [
      [new PartnerPayoutDomainError("Dual control required", 409, PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION), 409, "DUAL_CONTROL_VIOLATION"],
      [new PartnerPayoutDomainError("Rate limit hit", 429, PAYOUT_ERROR_CODES.RATE_LIMIT_EXCEEDED), 429, "RATE_LIMIT_EXCEEDED"],
      [new PartnerPayoutDomainError("Crypto not ready", 503, PAYOUT_ERROR_CODES.PII_CRYPTO_NOT_CONFIGURED), 503, "PII_CRYPTO_NOT_CONFIGURED"],
    ];

    for (const [domainErr, expStatus, expCode] of cases) {
      const res = makeMockRes();
      errorHandler(domainErr, { method: "POST", originalUrl: "/api/test" } as any, res, () => {});
      assert.strictEqual(res.getStatus(), expStatus);
      assert.strictEqual(res.getBody().success, false);
      assert.strictEqual(res.getBody().code, expCode);
    }
  });

  await runTest("D.2. Scrubs PII, ciphertext, DB errors, and internal 500 stacks cleanly while preserving safe UX", () => {
    // Generic 500 strips sensitive details completely
    const res500 = makeMockRes();
    errorHandler(
      new Error("prisma failed at postgres://admin:supersecret@db.host:5432/postgres"),
      { method: "GET", originalUrl: "/api/partner/x" } as any,
      res500,
      () => {}
    );
    assert.strictEqual(res500.getStatus(), 500);
    assert.strictEqual(res500.getBody().error, "Internal server error");

    // 4xx error leaking DB constraint or PAN/ciphertext/UPI/key is sanitized cleanly
    const res400Db = makeMockRes();
    sendError(res400Db, 'relation "partner_payout_profiles" does not exist in prisma', 400);
    assert.strictEqual(res400Db.getStatus(), 400);
    assert.strictEqual(res400Db.getBody().error, "Request could not be processed");

    const iv = "a1b2c3d4e5f6a1b2c3d4e5f6";
    const tag = "00112233445566778899aabbccddeeff";
    const ct = "deadbeefcafebabe";
    const leakyMsg = `Failed for pan=ABCDE1234F gstin=27ABCDE1234F1Z5 cipher=${iv}:${tag}:${ct} PAYOUT_PII_HMAC_KEY=secret123`;
    const res422 = makeMockRes();
    sendError(res422, leakyMsg, 422, PAYOUT_ERROR_CODES.VALIDATION_ERROR);
    const serialized = JSON.stringify(res422.getBody());
    assert.ok(!serialized.includes("ABCDE1234F"));
    assert.ok(!serialized.includes("27ABCDE1234F1Z5"));
    assert.ok(!serialized.includes(ct));
    assert.ok(!serialized.includes("secret123"));
    assert.strictEqual(res422.getBody().code, PAYOUT_ERROR_CODES.VALIDATION_ERROR);

    // Safe 4xx validation message untouched & Zod helper does not reflect raw user values
    const badPan = "invalid_pan_input_xyz";
    const zodRes = PanNumberSchema.safeParse(badPan);
    assert.strictEqual(zodRes.success, false);
    if (!zodRes.success) {
      const zodErr = createSafeZodValidationError(zodRes.error);
      assert.strictEqual(zodErr.statusCode, 400);
      assert.strictEqual(zodErr.code, PAYOUT_ERROR_CODES.VALIDATION_ERROR);
      assert.ok(!zodErr.message.includes(badPan));
    }

    const badUpi = "bad upi value@bank";
    const upiRes = UpiVpaSchema.safeParse(badUpi);
    assert.strictEqual(upiRes.success, false);
    if (!upiRes.success) {
      assert.ok(!createSafeZodValidationError(upiRes.error).message.includes(badUpi));
    }

    // Existing redactor & non-payout compatibility preserved
    const redacted = redactSensitiveData({ company: "Acme", pan_last4: "234F", pan: "ABCDE1234F" });
    assert.strictEqual(redacted.company, "Acme");
    assert.strictEqual(redacted.pan_last4, "234F");
    assert.strictEqual(redacted.pan, "[REDACTED]");
    assert.strictEqual(sanitizeString("Coupon code RAHUL10 applied"), "Coupon code RAHUL10 applied");

    const resOk = makeMockRes();
    sendSuccess(resOk, { count: BigInt(42) }, "OK", 200);
    assert.strictEqual(resOk.getStatus(), 200);
    assert.strictEqual(JSON.stringify(resOk.getBody()), '{"success":true,"message":"OK","data":{"count":42}}');
  });

  console.log("\n=============================================================================");
  console.log(`P2C.4A.2 TEST SUMMARY: ${passed} PASSED, ${failed} FAILED.`);
  console.log("=============================================================================");
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Fatal P2C.4A.2 test error:", err);
  process.exit(1);
});
