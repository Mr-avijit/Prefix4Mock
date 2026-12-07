import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { getDbPool } from "../config/db";
import { PartnerService } from "../services/partner.service";
import { PartnerController } from "../controllers/partner.controller";
import { ReferralService } from "../services/referral.service";
import { ReferralController } from "../controllers/referral.controller";
import { verifyPartnerAuthorization } from "../middleware/partner-auth.middleware";
import { resolveAuthDashboardContext } from "../controllers/auth.controller";

function createMockReq(overrides: Partial<any> = {}): any {
  return {
    user: {
      id: "11111111-1111-4111-8111-111111111111",
      email: "partner@prefix4mock.com",
      role: "student",
    },
    query: {},
    params: {},
    body: {},
    headers: {},
    ...overrides,
  };
}

function createMockRes(): {
  res: any;
  getResult: () => { statusCode: number; body: any; headers: Record<string, string> };
} {
  let statusCode = 200;
  let body: any = null;
  const headers: Record<string, string> = {};
  const res: any = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = String(value);
      return res;
    },
    json(data: any) {
      body = data;
      return res;
    },
  };
  return { res, getResult: () => ({ statusCode, body, headers }) };
}

async function runTests() {
  console.log("=============================================================================");
  console.log("PHASE P4: PARTNER WORKSPACE BACKEND & SECURITY TESTS (MOCKED DB)");
  console.log("=============================================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => void | Promise<void>) {
    try {
      await fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err: any) {
      failed++;
      console.error(`  [FAIL] ${name}: ${err?.message || err}`);
    }
  }

  const pool = getDbPool() as any;
  const originalQuery = pool.query.bind(pool);
  const originalCheckSchema = PartnerService.checkSchemaCompatibility;

  try {
    // 1. Partner Authorization Guard: active Mode A & Mode B vs paused/suspended/terminated/DB error
    await test("1. verifyPartnerAuthorization enforces active-only fail-closed status checks", async () => {
      PartnerService.checkSchemaCompatibility = async () => ({
        compatible: true,
        status: "compatible",
        missingElements: [],
      });

      const setPartnerRow = (partnerRow: any | null, shouldThrow = false) => {
        pool.query = async (sql: string) => {
          if (shouldThrow) throw new Error("Simulated DB connection failure");
          if (sql.includes("FROM public.partners")) {
            const rows = partnerRow ? [partnerRow] : [];
            return { rows, rowCount: rows.length };
          }
          return { rows: [], rowCount: 0 };
        };
      };

      setPartnerRow({
        id: "partner-uuid-1",
        user_id: "user-1",
        partner_code: "PTRMODEA",
        display_name: "Mode A Partner",
        contact_email: "modea@prefix4mock.com",
        contact_phone: null,
        share_percentage: 10,
        status: "active",
        created_at: new Date().toISOString(),
      });

      const reqA = createMockReq({ user: { id: "user-1", role: "student" } });
      const resA = createMockRes();
      let nextCalledA = false;
      await verifyPartnerAuthorization(reqA, resA.res, () => {
        nextCalledA = true;
      });
      assert.strictEqual(nextCalledA, true, "Active Mode A partner must pass guard");
      assert.strictEqual(reqA.partner?.id, "partner-uuid-1");

      for (const blockedStatus of ["paused", "suspended", "terminated"] as const) {
        setPartnerRow({
          id: "partner-uuid-2",
          user_id: "user-2",
          partner_code: "PTRBLOCKED",
          display_name: "Blocked Partner",
          contact_email: "blocked@prefix4mock.com",
          contact_phone: null,
          share_percentage: 10,
          status: blockedStatus,
          created_at: new Date().toISOString(),
        });
        const reqB = createMockReq({ user: { id: "user-2", role: "expert" } });
        const resB = createMockRes();
        let nextB = false;
        await verifyPartnerAuthorization(reqB, resB.res, () => {
          nextB = true;
        });
        assert.strictEqual(nextB, false, `${blockedStatus} partner must not proceed`);
        assert.strictEqual(resB.getResult().statusCode, 403);
      }

      setPartnerRow(null);
      const reqNone = createMockReq({ user: { id: "user-none", role: "student" } });
      const resNone = createMockRes();
      await verifyPartnerAuthorization(reqNone, resNone.res, () => {});
      assert.strictEqual(resNone.getResult().statusCode, 403);

      setPartnerRow(null, true);
      const reqErr = createMockReq({ user: { id: "user-err", role: "student" } });
      const resErr = createMockRes();
      await verifyPartnerAuthorization(reqErr, resErr.res, () => {});
      assert.strictEqual(resErr.getResult().statusCode, 500);
    });

    // 2. PartnerController sets no-store headers & ignores tampered partnerId
    await test("2. PartnerController sets Cache-Control no-store, private & ignores tampered partnerId", async () => {
      const seenPartnerIds: string[] = [];
      const origGetProfile = PartnerService.getSelfProfile;
      const origGetCoupons = PartnerService.getSelfCoupons;
      const origGetCtx = PartnerService.getSelfDashboardContext;
      const origGetPerf = PartnerService.getSelfPerformanceSummary;

      PartnerService.getSelfProfile = async (partnerId: string) => {
        seenPartnerIds.push(partnerId);
        return {
          id: partnerId,
          partnerCode: "PTROWNER",
          displayName: "Owner Partner",
          contactEmail: "owner@prefix4mock.com",
          contactPhone: null,
          sharePercentage: 12.5,
          status: "active",
          createdAt: "2026-01-01T00:00:00.000Z",
        };
      };
      PartnerService.getSelfCoupons = async (partnerId: string) => {
        seenPartnerIds.push(partnerId);
        return [];
      };
      PartnerService.getSelfDashboardContext = async (partnerId: string) => {
        seenPartnerIds.push(partnerId);
        return {
          partner: {
            id: partnerId,
            partnerCode: "PTROWNER",
            displayName: "Owner Partner",
            contactEmail: "owner@prefix4mock.com",
            contactPhone: null,
            sharePercentage: 12.5,
            status: "active",
            createdAt: "2026-01-01T00:00:00.000Z",
          },
          assignedCouponsCount: 0,
          dashboardEligible: true,
          status: "active",
          capabilities: { canViewCoupons: true, canViewEarnings: false },
        };
      };
      PartnerService.getSelfPerformanceSummary = async (partnerId: string) => {
        seenPartnerIds.push(partnerId);
        return {
          partnerId,
          assignedCouponsCount: 0,
          totalAttributedOrders: 0,
          lifetimeEarnedPaise: "0",
          pendingEarningsPaise: "0",
          paidEarningsPaise: "0",
          attributionOperational: false,
        };
      };

      try {
        const req = createMockReq({
          partner: { id: "partner-session-owner", partnerCode: "PTROWNER" },
          query: { partnerId: "foreign-partner-tamper" },
          body: { partnerId: "foreign-partner-tamper" },
        });

        for (const method of [
          PartnerController.getProfile,
          PartnerController.getCoupons,
          PartnerController.getDashboardContext,
          PartnerController.getPerformanceSummary,
        ]) {
          const mock = createMockRes();
          await method(req, mock.res);
          const result = mock.getResult();
          assert.strictEqual(result.statusCode, 200);
          assert.strictEqual(result.headers["cache-control"], "no-store, private");
          assert.strictEqual(result.headers["pragma"], "no-cache");
        }

        assert(seenPartnerIds.every((id) => id === "partner-session-owner"));
      } finally {
        PartnerService.getSelfProfile = origGetProfile;
        PartnerService.getSelfCoupons = origGetCoupons;
        PartnerService.getSelfDashboardContext = origGetCtx;
        PartnerService.getSelfPerformanceSummary = origGetPerf;
      }
    });

    // 3. PartnerService.getPartnerCoupons returns extended validity & redemption fields
    await test("3. PartnerService.getPartnerCoupons selects & returns coupon validity, limits & redemptions", async () => {
      let capturedSql = "";
      pool.query = async (sql: string) => {
        capturedSql = sql;
        return {
          rows: [
            {
              id: "assign-1",
              partner_id: "partner-1",
              coupon_id: "coupon-1",
              assigned_at: "2026-06-01T00:00:00.000Z",
              coupon_code: "PARTNER15",
              discount_type: "percentage",
              discount_value: 15,
              coupon_status: "active",
              usage_limit: 200,
              per_user_limit: 1,
              starts_at: "2026-06-01T00:00:00.000Z",
              ends_at: "2026-12-31T23:59:59.000Z",
              times_redeemed: 14,
              max_discount: "500.00",
              minimum_order_value: "999.00",
              display_title: "Summer NEET Cohort",
              campaign_name: "NEET2026",
            },
          ],
        };
      };

      const coupons = await PartnerService.getPartnerCoupons("partner-1");
      assert(capturedSql.includes("c.starts_at"), "Query selects starts_at");
      assert(capturedSql.includes("c.ends_at"), "Query selects ends_at");
      assert(capturedSql.includes("c.times_redeemed"), "Query selects times_redeemed");
      assert.strictEqual(coupons.length, 1);
      assert.strictEqual(coupons[0].times_redeemed, 14);
      assert.strictEqual(coupons[0].display_title, "Summer NEET Cohort");
    });

    // 4. ReferralService.getReferralIdentityForUser requires active Partner status
    await test("4. ReferralService.getReferralIdentityForUser enforces status = 'active' on public.partners", async () => {
      ReferralService.setSchemaCompatibilityOverride({
        compatible: true,
        status: "compatible",
        tablesExist: true,
        missingElements: [],
      });
      let partnerSql = "";
      pool.query = async (sql: string) => {
        if (sql.includes("FROM public.partners")) {
          partnerSql = sql;
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes("FROM public.referral_codes")) {
          return { rows: [], rowCount: 0 };
        }
        return { rows: [], rowCount: 0 };
      };

      const res = await ReferralService.getReferralIdentityForUser("paused-partner-user");
      assert(
        partnerSql.includes("status = 'active'"),
        "Partner lookup for referral code must enforce status = 'active'"
      );
      assert.strictEqual(res.hasReferralCode, false);
    });

    // 5. ReferralService.listAttributionsForPartner joins public.user_profiles.display_name & masks PII
    await test("5. ReferralService.listAttributionsForPartner joins user_profiles.display_name (no u.display_name crash) & masks PII", async () => {
      ReferralService.setSchemaCompatibilityOverride({
        compatible: true,
        status: "compatible",
        tablesExist: true,
        missingElements: [],
      });
      let attributionSql = "";
      pool.query = async (sql: string) => {
        if (sql.includes("FROM public.referral_codes")) {
          return {
            rows: [{ id: "ref-code-1", code: "REF-ACTIVE", click_count: 40, signup_count: 4 }],
            rowCount: 1,
          };
        }
        if (sql.includes("COUNT(*)::int AS total")) {
          return { rows: [{ total: 2 }], rowCount: 1 };
        }
        if (sql.includes("FROM public.referral_attributions ra")) {
          attributionSql = sql;
          const rows = [
            {
              id: "attr-1",
              referral_code: "REF-ACTIVE",
              status: "attributed",
              captured_at: "2026-06-10T10:00:00.000Z",
              attributed_at: "2026-06-10T10:05:00.000Z",
              email: "ananya.sharma@example.com",
              display_name: "Ananya Sharma",
            },
            {
              id: "attr-2",
              referral_code: "REF-ACTIVE",
              status: "attributed",
              captured_at: "2026-06-11T10:00:00.000Z",
              attributed_at: "2026-06-11T10:05:00.000Z",
              email: null,
              display_name: "Rohan Verma",
            },
          ];
          return { rows, rowCount: rows.length };
        }
        return { rows: [], rowCount: 0 };
      };

      const controllerReq = createMockReq({
        partner: { id: "partner-1", partnerCode: "PTROWNER" },
        query: { page: "1", limit: "15" },
      });
      const controllerRes = createMockRes();
      await ReferralController.getPartnerReferrals(controllerReq, controllerRes.res);
      const bodyData = controllerRes.getResult().body?.data;

      assert(
        attributionSql.includes("LEFT JOIN public.user_profiles up ON up.user_id = ra.referred_user_id"),
        "Must join user_profiles for display_name"
      );
      assert(
        !attributionSql.includes("u.display_name"),
        "Must NOT reference nonexistent u.display_name column on public.users"
      );
      assert(Array.isArray(bodyData?.attributions), "Must return attributions array");
      assert.strictEqual(bodyData.attributions.length, 2);
      assert.strictEqual(bodyData.attributions[0].maskedUser, "an***@example.com");
      assert.strictEqual(bodyData.attributions[1].maskedUser, "Ro***");
    });

    // 6. ReferralController.getPartnerReferrals sets no-store & rejects foreign partnerId tampering
    await test("6. ReferralController.getPartnerReferrals enforces no-store headers & session partner scope", async () => {
      const origList = ReferralService.listAttributionsForPartner;
      let scopedPartnerId = "";
      ReferralService.listAttributionsForPartner = async (partnerId: string) => {
        scopedPartnerId = partnerId;
        return {
          summary: {
            referralCode: "REF-ME",
            totalClicks: 5,
            totalSignups: 1,
            conversionRatePercent: 20,
          },
          attributions: [],
          total: 0,
          page: 1,
          limit: 15,
        };
      };

      try {
        const req = createMockReq({
          partner: { id: "partner-owner-only", partnerCode: "PTRME" },
          query: { partnerId: "partner-victim", page: "1", limit: "15" },
        });
        const mock = createMockRes();
        await ReferralController.getPartnerReferrals(req, mock.res);
        const result = mock.getResult();
        assert.strictEqual(result.statusCode, 200);
        assert.strictEqual(scopedPartnerId, "partner-owner-only");
        assert.strictEqual(result.headers["cache-control"], "no-store, private");
      } finally {
        ReferralService.listAttributionsForPartner = origList;
      }
    });

    // 7. Auth dashboard context distinguishes Mode A (Partner-Only) vs Mode B (Expert + Partner)
    await test("7. resolveAuthDashboardContext separates Mode A vs Mode B cleanly", () => {
      const modeA = resolveAuthDashboardContext({
        sessionRole: "student",
        isPartnerOnly: true,
        roleCodes: [],
        isPartner: true,
        partnerStatus: "active",
      });
      assert.strictEqual(modeA.activeRole, "partner");
      assert.strictEqual(modeA.defaultDashboard, "partner");
      assert.deepStrictEqual(modeA.availableDashboards, ["partner"]);

      const modeB = resolveAuthDashboardContext({
        sessionRole: "expert",
        isPartnerOnly: false,
        roleCodes: ["expert"],
        isPartner: true,
        partnerStatus: "active",
      });
      assert.strictEqual(modeB.activeRole, "expert");
      assert.strictEqual(modeB.defaultDashboard, "expert");
      assert.deepStrictEqual(modeB.availableDashboards, ["expert", "partner"]);
    });

    // 8. Negative check: No self-service financial payout/wallet merge routes introduced
    await test("8. Partner routes remain read-only without wallet/payout mutation endpoints", () => {
      const routesSource = fs.readFileSync(
        path.resolve(__dirname, "../routes/partner.routes.ts"),
        "utf8"
      );
      assert(!routesSource.includes("router.post("), "partner.routes must remain GET read-only");
      assert(!routesSource.includes("user_wallets"), "partner.routes must not reference user_wallets");
    });
  } finally {
    pool.query = originalQuery;
    PartnerService.checkSchemaCompatibility = originalCheckSchema;
    ReferralService.setSchemaCompatibilityOverride(null);
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
