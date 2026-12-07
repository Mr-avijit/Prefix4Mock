// backend/src/tests/admin-partner-kyc-rbac-p2c4b2e.test.ts
import assert from "assert";
import { adminPartnerKycRouter, adminPartnerKycReadLimiter } from "../routes/admin-partner-kyc.routes";
import { AdminPartnerKycController } from "../controllers/admin-partner-kyc.controller";
import { verifyAdminAuthorization } from "../middleware/admin-auth.middleware";
import { PAYOUT_CAPABILITIES, PayoutRbacService } from "../services/payout-rbac.service";
import { PAYOUT_ERROR_CODES } from "../validators/partner-payout.schema";
import { getPrismaClient } from "../config/prisma";

function makeMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: any = null;
  const res: any = {
    statusCode: 200,
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = String(v);
      return res;
    },
    getHeader(k: string) {
      return headers[k.toLowerCase()];
    },
    status(code: number) {
      statusCode = code;
      res.statusCode = code;
      return res;
    },
    json(payload: any) {
      body = payload;
      return res;
    },
    getStatus: () => statusCode,
    getBody: () => body,
  };
  return res;
}

function makeMockPrisma(profileId: string, partnerId: string) {
  const row = {
    id: profileId,
    partner_id: partnerId,
    preferred_method: "bank_transfer",
    account_holder_name: "Demo Partner",
    bank_name: "HDFC Bank",
    ifsc_code: "HDFC0001234",
    account_number_last4: "5544",
    upi_id_masked: null,
    pan_last4: "678L",
    gstin: "27PQRST5678L1Z5",
    kyc_status: "pending_review",
    bank_verification_status: "pending",
    reviewed_at: new Date("2026-12-06T08:00:00Z"),
    verified_at: null,
    bank_verified_at: null,
    rejection_reason: null,
    created_at: new Date("2026-12-06T07:00:00Z"),
    updated_at: new Date("2026-12-06T10:00:00Z"),
    partners: {
      id: partnerId,
      partner_code: "PTR_RBAC_01",
      display_name: "RBAC Academy",
      status: "active",
    },
  };

  return {
    partner_payout_profiles: {
      async findMany() {
        return [row];
      },
      async count() {
        return 1;
      },
      async findFirst() {
        return row;
      },
    },
    partner_kyc_audit_logs: {
      async findMany() {
        return [];
      },
    },
  };
}

/**
 * Resolves the exact route handlers registered on `adminPartnerKycRouter` for GET `/` and GET `/:profileId`
 * and executes `[verifyAdminAuthorization, payoutCapabilityGuard, controller]` sequentially without bypassing router guards.
 */
function getRouteMiddlewarePipeline(routePath: "/" | "/:profileId") {
  const layer: any = (adminPartnerKycRouter.stack || []).find((l: any) => l.route && l.route.path === routePath);
  assert.ok(layer, `Route '${routePath}' must exist on adminPartnerKycRouter`);
  const stackHandlers = layer.route.stack.map((s: any) => s.handle);
  // Registered chain: [authenticateToken, verifyAdminAuthorization, payoutCapabilityGuard, rateLimiter, controller]
  assert.strictEqual(stackHandlers.length, 5, `Unexpected middleware count on '${routePath}'`);
  return {
    adminGuard: stackHandlers[1],
    capabilityGuard: stackHandlers[2],
    rateLimiterMiddleware: stackHandlers[3],
  };
}

async function invokeRealKycRouteGuardAndController(params: {
  routePath: "/" | "/:profileId";
  req: any;
  mockPrisma: any;
}) {
  const { adminGuard, capabilityGuard } = getRouteMiddlewarePipeline(params.routePath);
  const res = makeMockRes();

  // Execute verifyAdminAuthorization (step after token auth)
  let adminOk = false;
  await adminGuard(params.req, res, () => {
    adminOk = true;
  });
  if (!adminOk) return res;

  // Execute actual route capabilityGuard (PAYOUT_KYC_VIEW)
  let capOk = false;
  await capabilityGuard(params.req, res, () => {
    capOk = true;
  });
  if (!capOk) return res;

  // Execute controller directly (rate limiter verified separately so Postgres connection isn't opened in isolated tests)
  if (params.routePath === "/") {
    await AdminPartnerKycController.listKycQueue(params.req, res, { prismaClient: params.mockPrisma });
  } else {
    await AdminPartnerKycController.getKycDetail(params.req, res, { prismaClient: params.mockPrisma });
  }
  return res;
}

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  [FAIL] ${name}:`, err?.stack || err);
  }
}

async function main() {
  console.log("=============================================================================");
  console.log("PHASE P2C.4B.2E: DEDICATED PAYOUT_KYC_VIEW RBAC ISOLATION TESTS");
  console.log("=============================================================================\n");

  const profileId = "11111111-1111-4111-8111-111111111111";
  const partnerId = "22222222-2222-4222-8222-222222222222";
  const reviewerId = "33333333-3333-4333-8333-333333333333";
  const superAdminId = "44444444-4444-4444-8444-444444444444";
  const genericAdminId = "55555555-5555-4555-8555-555555555555";
  const settlementOpId = "66666666-6666-4666-8666-666666666666";
  const readOnlyUserId = "77777777-7777-4777-8777-777777777777";
  const deniedReviewerId = "88888888-8888-4888-8888-888888888888";
  const partnerUserId = "99999999-9999-4999-8999-999999999999";

  const mockPrisma = makeMockPrisma(profileId, partnerId);
  const realPrisma: any = getPrismaClient();
  const origAdminFind = realPrisma.admin_profiles.findFirst;
  const origUserRoleFind = realPrisma.user_roles.findFirst;

  // Keep verifyAdminAuthorization completely hermetic (zero network DB attempts in isolated unit tests)
  realPrisma.admin_profiles.findFirst = async ({ where }: any) =>
    where?.user_id === superAdminId ? { id: "ap-1", admin_level: "super_admin" } : null;
  realPrisma.user_roles.findFirst = async () => null;

  try {
    PayoutRbacService.setMockStoreOverride(true);
    PayoutRbacService.setMockUserAuthorization(reviewerId, { roles: ["financial_reviewer"] });
    PayoutRbacService.setMockUserAuthorization(superAdminId, { roles: ["super_admin"] });
    PayoutRbacService.setMockUserAuthorization(genericAdminId, { roles: [] });
    PayoutRbacService.setMockUserAuthorization(settlementOpId, { roles: ["settlement_operator"] });
    PayoutRbacService.setMockUserAuthorization(readOnlyUserId, {
      roles: [],
      allowCapabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ],
    });
    PayoutRbacService.setMockUserAuthorization(deniedReviewerId, {
      roles: ["financial_reviewer"],
      denyCapabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW],
    });

    await test("1. Financial Reviewer with PAYOUT_KYC_VIEW -> ALLOWED on Queue and Detail (data minimization intact)", async () => {
      for (const routePath of ["/", "/:profileId"] as const) {
        const res = await invokeRealKycRouteGuardAndController({
          routePath,
          req: { user: { id: reviewerId, role: "admin" }, query: {}, params: { profileId } },
          mockPrisma,
        });
        assert.strictEqual(res.getStatus(), 200);
        assert.strictEqual(res.getHeader("cache-control"), "no-store, no-cache, must-revalidate, private");
        const json = JSON.stringify(res.getBody());
        assert.ok(!json.includes("27PQRST5678L1Z5"));
        assert.ok(!json.includes("HDFC0001234"));
        assert.ok(!json.includes(partnerId));
      }
    });

    await test("2. Super Admin with explicit authorized capability -> ALLOWED (Two-Actor verification preserved)", async () => {
      for (const routePath of ["/", "/:profileId"] as const) {
        const res = await invokeRealKycRouteGuardAndController({
          routePath,
          req: { user: { id: superAdminId, role: "admin" }, query: {}, params: { profileId } },
          mockPrisma,
        });
        assert.strictEqual(res.getStatus(), 200);
      }

      // Confirm Option B Two-Actor guard still denies same super_admin acting as reviewer & approver
      await assert.rejects(
        () =>
          PayoutRbacService.authorizeTwoActorVerification({
            authUserId: superAdminId,
            requiredCapability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
            persistedRecord: { reviewed_by: superAdminId },
            persistedPartner: { user_id: partnerUserId },
          }),
        (err: any) => err.code === PAYOUT_ERROR_CODES.DUAL_CONTROL_VIOLATION && err.statusCode === 409
      );
    });

    await test("3. Generic Admin without PAYOUT_KYC_VIEW -> DENIED (403, zero KYC payload)", async () => {
      for (const routePath of ["/", "/:profileId"] as const) {
        const res = await invokeRealKycRouteGuardAndController({
          routePath,
          req: { user: { id: genericAdminId, role: "admin" }, query: {}, params: { profileId } },
          mockPrisma,
        });
        assert.strictEqual(res.getStatus(), 403);
        assert.strictEqual(res.getBody().code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);
        assert.strictEqual(res.getBody().data, undefined);
      }
    });

    await test("4. Settlement Operator with PAYOUT_READ + PAYOUT_SETTLE only -> DENIED on BOTH Queue and Detail", async () => {
      const ctx = await PayoutRbacService.getUserAuthorizationContext(settlementOpId);
      assert.ok(ctx.capabilities.includes(PAYOUT_CAPABILITIES.PAYOUT_READ));
      assert.strictEqual(ctx.capabilities.includes(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW), false);

      for (const routePath of ["/", "/:profileId"] as const) {
        const res = await invokeRealKycRouteGuardAndController({
          routePath,
          req: { user: { id: settlementOpId, role: "admin" }, query: {}, params: { profileId } },
          mockPrisma,
        });
        assert.strictEqual(res.getStatus(), 403);
        assert.strictEqual(res.getBody().code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);
        assert.strictEqual(res.getBody().data, undefined);
      }
    });

    await test("5. User with explicit PAYOUT_READ grant only -> DENIED on BOTH Queue and Detail", async () => {
      for (const routePath of ["/", "/:profileId"] as const) {
        const res = await invokeRealKycRouteGuardAndController({
          routePath,
          req: { user: { id: readOnlyUserId, role: "admin" }, query: {}, params: { profileId } },
          mockPrisma,
        });
        assert.strictEqual(res.getStatus(), 403);
        assert.strictEqual(res.getBody().code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);
        assert.strictEqual(res.getBody().data, undefined);
      }
    });

    await test("6. Partner, Expert, and Student roles -> DENIED (403)", async () => {
      for (const role of ["partner", "expert", "student"]) {
        for (const routePath of ["/", "/:profileId"] as const) {
          const res = await invokeRealKycRouteGuardAndController({
            routePath,
            req: { user: { id: partnerUserId, role }, query: {}, params: { profileId } },
            mockPrisma,
          });
          assert.strictEqual(res.getStatus(), 403);
          assert.strictEqual(res.getBody().data, undefined);
        }
      }
    });

    await test("7. Missing authentication -> DENIED (401)", async () => {
      for (const routePath of ["/", "/:profileId"] as const) {
        const res = await invokeRealKycRouteGuardAndController({
          routePath,
          req: { query: {}, params: { profileId } },
          mockPrisma,
        });
        assert.strictEqual(res.getStatus(), 401);
        assert.strictEqual(res.getBody().data, undefined);
      }
    });

    await test("8. Explicit deny override blocks PAYOUT_KYC_VIEW even for financial_reviewer", async () => {
      for (const routePath of ["/", "/:profileId"] as const) {
        const res = await invokeRealKycRouteGuardAndController({
          routePath,
          req: { user: { id: deniedReviewerId, role: "admin" }, query: {}, params: { profileId } },
          mockPrisma,
        });
        assert.strictEqual(res.getStatus(), 403);
        assert.strictEqual(res.getBody().code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);
      }
    });

    await test("9. RBAC database lookup failure -> FAIL CLOSED (403)", async () => {
      PayoutRbacService.setMockStoreOverride(false);
      const prisma: any = getPrismaClient();
      const orig = prisma.admin_profiles.findFirst;
      prisma.admin_profiles.findFirst = async () => {
        throw new Error("Simulated PostgreSQL outage during RBAC lookup");
      };

      try {
        for (const routePath of ["/", "/:profileId"] as const) {
          const res = await invokeRealKycRouteGuardAndController({
            routePath,
            req: { user: { id: reviewerId, role: "admin" }, query: {}, params: { profileId } },
            mockPrisma,
          });
          assert.strictEqual(res.getStatus(), 403);
          assert.strictEqual(res.getBody().code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);
          assert.strictEqual(res.getBody().data, undefined);
        }
      } finally {
        prisma.admin_profiles.findFirst = orig;
        realPrisma.admin_profiles.findFirst = async ({ where }: any) =>
          where?.user_id === superAdminId ? { id: "ap-1", admin_level: "super_admin" } : null;
        PayoutRbacService.setMockStoreOverride(true);
        PayoutRbacService.setMockUserAuthorization(reviewerId, { roles: ["financial_reviewer"] });
        PayoutRbacService.setMockUserAuthorization(settlementOpId, { roles: ["settlement_operator"] });
        PayoutRbacService.setMockUserAuthorization(readOnlyUserId, {
          roles: [],
          allowCapabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ],
        });
      }
    });

    await test("10. Missing or malformed trusted actor context & forged PAYOUT_READ / payoutAuth overrides -> DENIED", async () => {
      // Malformed / missing controller context denied directly
      for (const badReq of [
        { user: undefined, payoutAuth: { userId: reviewerId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] } },
        { user: { id: reviewerId }, payoutAuth: undefined },
        { user: { id: reviewerId }, payoutAuth: { userId: superAdminId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] } },
        { user: { id: reviewerId }, payoutAuth: { userId: reviewerId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ] } },
        { user: { id: "not-a-uuid" }, payoutAuth: { userId: "not-a-uuid", capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] } },
      ]) {
        const resQ = makeMockRes();
        await AdminPartnerKycController.listKycQueue({ ...badReq, query: {} } as any, resQ, { prismaClient: mockPrisma });
        assert.strictEqual(resQ.getStatus(), 403);
        assert.strictEqual(resQ.getBody().code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);

        const resD = makeMockRes();
        await AdminPartnerKycController.getKycDetail({ ...badReq, params: { profileId } } as any, resD, { prismaClient: mockPrisma });
        assert.strictEqual(resD.getStatus(), 403);
        assert.strictEqual(resD.getBody().code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);
      }

      // Forged query/body/header capability + forged payoutAuth on settlement_operator cannot bypass real route guard
      for (const routePath of ["/", "/:profileId"] as const) {
        const resForged = await invokeRealKycRouteGuardAndController({
          routePath,
          req: {
            user: { id: settlementOpId, role: "admin" },
            payoutAuth: { userId: settlementOpId, capabilities: [PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW] }, // overwritten by guard
            query: { capability: "PAYOUT_KYC_VIEW", permission: "PAYOUT_READ" },
            body: { payoutAuth: { capabilities: ["PAYOUT_KYC_VIEW"] } },
            headers: { "x-payout-capability": "PAYOUT_KYC_VIEW" },
            params: { profileId },
          },
          mockPrisma,
        });
        assert.strictEqual(resForged.getStatus(), 403);
        assert.strictEqual(resForged.getBody().code, PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION);
      }
    });

    await test("11. Rate limiter configuration & no-store headers stay intact", () => {
      assert.strictEqual(adminPartnerKycReadLimiter.storeKind, "postgres");
      // Confirm verifyAdminAuthorization is wired on adminPartnerKycRouter
      const qPipeline = getRouteMiddlewarePipeline("/");
      assert.strictEqual(qPipeline.adminGuard, verifyAdminAuthorization);
    });
  } finally {
    realPrisma.admin_profiles.findFirst = origAdminFind;
    realPrisma.user_roles.findFirst = origUserRoleFind;
    PayoutRbacService.setMockStoreOverride(false);
  }

  console.log("\n=============================================================================");
  console.log(`P2C.4B.2E KYC RBAC ISOLATION TEST SUMMARY: ${passed} PASSED, ${failed} FAILED.`);
  console.log("=============================================================================");
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Fatal P2C.4B.2E test error:", err);
  process.exit(1);
});
