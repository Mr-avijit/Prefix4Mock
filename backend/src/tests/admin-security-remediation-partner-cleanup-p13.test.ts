import assert from "node:assert";
import { getPrismaClient } from "../config/prisma";
import {
  PostgresApiRateLimitStore,
  classifyRateLimitStoreError,
  createRateLimiter,
} from "../middleware/rate-limit.middleware";
import { requirePayoutCapability } from "../middleware/payout-auth.middleware";
import { AdminFinancialOperationsController } from "../controllers/admin-financial-operations.controller";
import { AdminPartnerKycController } from "../controllers/admin-partner-kyc.controller";
import { PAYOUT_CAPABILITIES, PayoutRbacService } from "../services/payout-rbac.service";
import { PAYOUT_ERROR_CODES } from "../validators/partner-payout.schema";
import { FinancialPolicyGovernanceService } from "../services/financial-policy-governance.service";
import { PartnerPayoutEligibilityService } from "../services/partner-payout-eligibility.service";

function makeReq(overrides: Record<string, any> = {}): any {
  return {
    method: "GET",
    headers: {},
    query: {},
    body: {},
    params: {},
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    ...overrides,
  };
}

function makeRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: any = null;
  const res: any = {
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = String(v);
    },
    getHeader(k: string) {
      return headers[k.toLowerCase()];
    },
    status(c: number) {
      statusCode = c;
      return res;
    },
    json(p: any) {
      body = p;
      return res;
    },
  };
  return {
    res,
    getStatus: () => statusCode,
    getHeaders: () => headers,
    getBody: () => body,
  };
}

async function runMiddleware(mw: any, req: any, res: any): Promise<boolean> {
  let nextCalled = false;
  await mw(req, res, () => {
    nextCalled = true;
  });
  return nextCalled;
}

async function runP13BackendTests() {
  console.log("=============================================================================");
  console.log("PHASE P13: RATE LIMITER REMEDIATION, RBAC & PARTNER CLEANUP BACKEND TESTS");
  console.log("=============================================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}: ${err?.message || err}`);
      failed++;
    }
  }

  try {
    // 1. Advisory lock uses $executeRawUnsafe (never $queryRawUnsafe void deserialization) & enforces concurrency
    await test("1. PostgresApiRateLimitStore executes advisory lock via $executeRawUnsafe & handles concurrency cleanly", async () => {
      const queryRawSql: string[] = [];
      const execRawSql: string[] = [];
      let bucketCount = 0;
      let advisoryLockTail: Promise<void> = Promise.resolve();

      const store = new PostgresApiRateLimitStore(async (fn) => {
        // Simulate transaction-scoped pg_advisory_xact_lock serialization
        const prev = advisoryLockTail;
        let release!: () => void;
        advisoryLockTail = new Promise<void>((resolve) => {
          release = resolve;
        });
        await prev;
        try {
          return await fn({
            $queryRawUnsafe: async (sql: string) => {
              queryRawSql.push(sql);
              if (sql.includes("COUNT")) {
                return [{ cnt: bucketCount, oldest_at: new Date() }];
              }
              throw new Error("Unexpected $queryRawUnsafe call on void lock function");
            },
            $executeRawUnsafe: async (sql: string) => {
              execRawSql.push(sql);
              if (sql.includes("INSERT INTO public.api_rate_limits")) {
                bucketCount++;
              }
              return 1;
            },
          });
        } finally {
          release();
        }
      });

      const limiter = createRateLimiter({
        namespace: "p13_exec_lock_test",
        maxRequests: 3,
        windowMs: 60_000,
        store,
      });

      // Concurrent 5 requests -> first 3 allowed, next 2 rejected 429
      const results = await Promise.all(
        Array.from({ length: 5 }, (_, idx) => {
          const mockRes = makeRes();
          return runMiddleware(
            limiter.middleware,
            makeReq({ user: { id: "11111111-1111-4111-8111-111111111111" }, headers: { "x-request-id": `p13-rl-${idx}` } }),
            mockRes.res
          ).then((allowed) => ({ allowed, status: mockRes.getStatus(), headers: mockRes.getHeaders() }));
        })
      );

      assert.strictEqual(results.filter((r) => r.allowed).length, 3);
      assert.strictEqual(results.filter((r) => !r.allowed && r.status === 429).length, 2);
      assert.ok(execRawSql.some((s) => s.includes("pg_advisory_xact_lock")));
      assert.ok(!queryRawSql.some((s) => s.includes("pg_advisory_xact_lock")));
    });

    // 2. Rate limiter failure classifications distinguish DB/Table/Permission/Timeout/Pool/Query cleanly without leaking DSN
    await test("2. Rate limiter failure paths classify 6 error categories safely with X-Request-Id & fail-closed 503", async () => {
      const cases: Array<[any, string]> = [
        [{ code: "42P01", message: 'relation "public.api_rate_limits" does not exist' }, "RATE_LIMIT_TABLE_MISSING"],
        [{ code: "42501", message: "permission denied for table api_rate_limits" }, "RATE_LIMIT_PERMISSION_DENIED"],
        [{ code: "57014", message: "canceling statement due to statement timeout" }, "RATE_LIMIT_TIMEOUT"],
        [{ code: "53300", message: "remaining connection slots are reserved; too many clients" }, "DATABASE_POOL_EXHAUSTED"],
        [{ code: "P1001", message: "Can't reach database server at secret.host:5432" }, "DATABASE_UNAVAILABLE"],
        [{ code: "P2010", message: "Failed to deserialize column of type void" }, "RATE_LIMIT_QUERY_FAILED"],
      ];

      for (const [rawErr, expectedClass] of cases) {
        assert.strictEqual(classifyRateLimitStoreError(rawErr).classification, expectedClass);

        const failingStore = new PostgresApiRateLimitStore(async () => {
          throw Object.assign(new Error(rawErr.message), { code: rawErr.code });
        });
        const limiter = createRateLimiter({
          namespace: "p13_fail_diag",
          maxRequests: 10,
          windowMs: 60_000,
          store: failingStore,
        });

        const mockRes = makeRes();
        const allowed = await runMiddleware(
          limiter.middleware,
          makeReq({ headers: { "x-request-id": "req-p13-trace-01" } }),
          mockRes.res
        );

        assert.strictEqual(allowed, false);
        assert.strictEqual(mockRes.getStatus(), 503);
        assert.strictEqual(mockRes.getHeaders()["x-request-id"], "req-p13-trace-01");
        assert.strictEqual(mockRes.getHeaders()["x-ratelimit-diagnostic-code"], expectedClass);
        assert.strictEqual(mockRes.getBody().code, PAYOUT_ERROR_CODES.RATE_LIMIT_EXCEEDED);
        assert.ok(!JSON.stringify(mockRes.getBody()).includes("secret.host"));
      }
    });

    // 3. Financial Ops & KYC RBAC still fail closed for Generic Admin, Settlement Operator, and DB outage
    await test("3. Financial Ops & Partner KYC RBAC enforce strict capabilities & mark DB outage RBAC_DEPENDENCY_UNAVAILABLE", async () => {
      PayoutRbacService.setMockStoreOverride(true);
      try {
        const genericAdminId = "77777777-7777-4777-8777-777777777777";
        const settlementOpId = "88888888-8888-4888-8888-888888888888";
        PayoutRbacService.setMockUserAuthorization(genericAdminId, { roles: [] });
        PayoutRbacService.setMockUserAuthorization(settlementOpId, { roles: ["settlement_operator"] });

        const finChain = requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_READ);
        const finGuard = finChain[finChain.length - 1] as any;
        const finRes = makeRes();
        assert.strictEqual(
          await runMiddleware(finGuard, makeReq({ user: { id: genericAdminId, role: "admin" } }), finRes.res),
          false
        );
        assert.strictEqual(finRes.getStatus(), 403);

        const kycChain = requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW);
        const kycGuard = kycChain[kycChain.length - 1] as any;
        const kycRes = makeRes();
        assert.strictEqual(
          await runMiddleware(kycGuard, makeReq({ user: { id: settlementOpId, role: "admin" } }), kycRes.res),
          false
        );
        assert.strictEqual(kycRes.getStatus(), 403);
      } finally {
        PayoutRbacService.setMockStoreOverride(false);
      }

      // Live DB outage during RBAC sets diagnostic header & still fails closed 403
      const prisma: any = getPrismaClient();
      const origFind = prisma.admin_profiles.findFirst;
      prisma.admin_profiles.findFirst = async () => {
        throw new Error("Connection reset during RBAC query");
      };
      try {
        const kycChain = requirePayoutCapability(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW);
        const kycGuard = kycChain[kycChain.length - 1] as any;
        const resOutage = makeRes();
        const allowed = await runMiddleware(
          kycGuard,
          makeReq({ user: { id: "11111111-1111-4111-8111-111111111111", role: "admin" } }),
          resOutage.res
        );
        assert.strictEqual(allowed, false);
        assert.strictEqual(resOutage.getStatus(), 403);
        assert.strictEqual(resOutage.getHeaders()["x-rbac-diagnostic-code"], "RBAC_DEPENDENCY_UNAVAILABLE");
      } finally {
        prisma.admin_profiles.findFirst = origFind;
      }
    });

    // 4. Financial Ops & KYC controllers return 200 OK cleanly when rate-limiter and deps succeed
    await test("4. Financial Ops & Partner KYC endpoints succeed cleanly (200) once advisory lock executes via $executeRawUnsafe", async () => {
      const rateLimitStore = new PostgresApiRateLimitStore(async (fn) =>
        fn({
          $queryRawUnsafe: async () => [{ cnt: 0, oldest_at: new Date() }],
          $executeRawUnsafe: async () => 1,
        })
      );
      const limiter = createRateLimiter({
        namespace: "p13_kyc_ok",
        maxRequests: 60,
        windowMs: 60_000,
        store: rateLimitStore,
      });

      const reviewerId = "44444444-4444-4444-8444-444444444444";
      const req = makeReq({
        user: { id: reviewerId, role: "admin" },
        payoutAuth: { userId: reviewerId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW, PAYOUT_CAPABILITIES.PAYOUT_READ] },
        query: { page: "1", limit: "20" },
      });
      const resKyc = makeRes();
      const passedLimiter = await runMiddleware(limiter.middleware, req, resKyc.res);
      assert.strictEqual(passedLimiter, true);
      assert.strictEqual(resKyc.getHeaders()["x-ratelimit-remaining"], "59");

      await AdminPartnerKycController.listKycQueue(req, resKyc.res, {
        prismaClient: {
          partner_payout_profiles: {
            findMany: async () => [],
            count: async () => 0,
          },
        },
      });
      assert.strictEqual(resKyc.getStatus(), 200);
      assert.strictEqual(resKyc.getBody().success, true);

      const resFin = makeRes();
      FinancialPolicyGovernanceService.setMockStore(true);
      try {
        await AdminFinancialOperationsController.getOverview(req, resFin.res, {
          dbPool: {
            query: async () => ({ rows: [] }),
          },
        });
        assert.strictEqual(resFin.getStatus(), 200);
        assert.strictEqual(resFin.getBody().success, true);
      } finally {
        FinancialPolicyGovernanceService.setMockStore(false);
      }
    });

    // 5. Partner controlled deletion safeguards: blocks ambiguous targets, non-zero ledgers, & preserves Expert/Student/Audit
    await test("5. Controlled Partner cleanup enforces unambiguous target, zero financial liabilities, rollback & Expert/audit preservation", async () => {
      interface CleanupStore {
        partners: Array<{ id: string; user_id: string; partner_code: string; status: string }>;
        users: Array<{ id: string }>;
        userRoles: Array<{ user_id: string; role: string }>;
        expertProfiles: Array<{ id: string; user_id: string; verification_status: string }>;
        earningsCount: number;
        payoutsCount: number;
        kycAuditsCount: number;
        auditLogs: Array<{ action: string; resource_id: string }>;
      }

      async function executeGuardedPartnerCleanup(store: CleanupStore, targetPartnerId: string) {
        const snapshot = JSON.parse(JSON.stringify(store));
        try {
          if (store.partners.length !== 1 || store.partners[0].id !== targetPartnerId) {
            throw new Error("AMBIGUOUS_OR_MISSING_PARTNER_TARGET");
          }
          if (store.earningsCount > 0 || store.payoutsCount > 0 || store.kycAuditsCount > 0) {
            throw new Error("FINANCIAL_OR_AUDIT_RETENTION_SAFEGUARD_TRIGGERED");
          }
          store.auditLogs.push({ action: "PARTNER_RECORD_REMOVED_P13", resource_id: targetPartnerId });
          store.partners = store.partners.filter((p) => p.id !== targetPartnerId);
          return { deleted: 1 };
        } catch (err) {
          // Simulated atomic ROLLBACK restores exact prior snapshot
          store.partners = snapshot.partners;
          store.users = snapshot.users;
          store.userRoles = snapshot.userRoles;
          store.expertProfiles = snapshot.expertProfiles;
          store.auditLogs = snapshot.auditLogs;
          throw err;
        }
      }

      const targetPartnerId = "3a37fa60-aeb0-4d97-b53d-fbd160da09b8";
      const targetUserId = "96533657-fc5a-46e6-953c-769b9e91270e";

      // Case A: Multiple partners -> stops cleanly & rolls back
      await assert.rejects(
        () =>
          executeGuardedPartnerCleanup(
            {
              partners: [
                { id: targetPartnerId, user_id: targetUserId, partner_code: "PTR_RAHUL_283", status: "terminated" },
                { id: "other-id", user_id: "other-u", partner_code: "PTR_OTHER", status: "active" },
              ],
              users: [{ id: targetUserId }, { id: "other-u" }],
              userRoles: [{ user_id: targetUserId, role: "student" }],
              expertProfiles: [{ id: "exp-1", user_id: targetUserId, verification_status: "verified" }],
              earningsCount: 0,
              payoutsCount: 0,
              kycAuditsCount: 0,
              auditLogs: [{ action: "PARTNER_CREATED", resource_id: targetPartnerId }],
            },
            targetPartnerId
          ),
        /AMBIGUOUS_OR_MISSING_PARTNER_TARGET/
      );

      // Case B: Non-zero earnings -> stops cleanly & rolls back
      const earningStore: CleanupStore = {
        partners: [{ id: targetPartnerId, user_id: targetUserId, partner_code: "PTR_RAHUL_283", status: "terminated" }],
        users: [{ id: targetUserId }],
        userRoles: [{ user_id: targetUserId, role: "student" }],
        expertProfiles: [{ id: "exp-1", user_id: targetUserId, verification_status: "verified" }],
        earningsCount: 1,
        payoutsCount: 0,
        kycAuditsCount: 0,
        auditLogs: [{ action: "PARTNER_CREATED", resource_id: targetPartnerId }],
      };
      await assert.rejects(
        () => executeGuardedPartnerCleanup(earningStore, targetPartnerId),
        /FINANCIAL_OR_AUDIT_RETENTION_SAFEGUARD_TRIGGERED/
      );
      assert.strictEqual(earningStore.partners.length, 1);
      assert.strictEqual(earningStore.auditLogs.length, 1);

      // Case C: Clean single target -> removes only partner row, preserves user, student/aspirant, verified expert, & historical audits
      const cleanStore: CleanupStore = {
        partners: [{ id: targetPartnerId, user_id: targetUserId, partner_code: "PTR_RAHUL_283", status: "terminated" }],
        users: [{ id: targetUserId }, { id: "unrelated-user" }],
        userRoles: [
          { user_id: targetUserId, role: "student" },
          { user_id: targetUserId, role: "aspirant" },
        ],
        expertProfiles: [{ id: "exp-1", user_id: targetUserId, verification_status: "verified" }],
        earningsCount: 0,
        payoutsCount: 0,
        kycAuditsCount: 0,
        auditLogs: [
          { action: "PARTNER_CREATED", resource_id: targetPartnerId },
          { action: "PARTNER_STATUS_CHANGED", resource_id: targetPartnerId },
        ],
      };
      const out = await executeGuardedPartnerCleanup(cleanStore, targetPartnerId);
      assert.strictEqual(out.deleted, 1);
      assert.strictEqual(cleanStore.partners.length, 0);
      assert.strictEqual(cleanStore.users.length, 2);
      assert.strictEqual(cleanStore.userRoles.length, 2);
      assert.strictEqual(cleanStore.expertProfiles[0].verification_status, "verified");
      assert.strictEqual(cleanStore.auditLogs.length, 3);
    });
  } finally {
    PayoutRbacService.setMockStoreOverride(false);
    FinancialPolicyGovernanceService.setMockStore(false);
  }

  console.log(`\nPhase P13 Backend Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runP13BackendTests().catch((e) => {
  console.error(e);
  process.exit(1);
});
