import assert from "node:assert";
import crypto from "node:crypto";
import { PartnerService, PartnerValidationError } from "../services/partner.service";
import { PartnerAnalyticsService } from "../services/partner-analytics.service";
import { PartnerController } from "../controllers/partner.controller";
import { ReferralService, ReferralInactiveError } from "../services/referral.service";
import { PaymentAttributionService } from "../services/payment-attribution.service";
import { getDbPool } from "../config/db";

function createMockReq(overrides: Partial<any> = {}): any {
  return {
    user: { id: "11111111-1111-4111-8111-111111111111", role: "student" },
    query: {},
    params: {},
    body: {},
    headers: {},
    ...overrides,
  };
}

function createMockRes() {
  let statusCode = 200;
  let body: any = null;
  const headers: Record<string, string> = {};
  const res: any = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    setHeader(name: string, val: string) {
      headers[name.toLowerCase()] = String(val);
      return res;
    },
    json(payload: any) {
      body = payload;
      return res;
    },
  };
  return { res, getResult: () => ({ statusCode, body, headers }) };
}

async function runP5BackendTests() {
  console.log("=============================================================================");
  console.log("PHASE P5: PARTNER ANALYTICS & ATTRIBUTION INTEGRITY TESTS (MOCKED / SIMULATED)");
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

  const origPool = PartnerService.resolveDbPool();
  const dbPool = getDbPool() as any;
  const origDbPoolQuery = dbPool.query.bind(dbPool);

  try {
    // 1. Parameter Validation & UTC Date Boundaries
    await test("1. PartnerAnalyticsService.resolveAnalyticsWindow enforces UTC boundaries & strict validation", () => {
      const refNow = new Date("2026-06-15T14:22:10.000Z");

      const w7 = PartnerAnalyticsService.resolveAnalyticsWindow({ range: "7d" }, refNow);
      assert.strictEqual(w7.preset, "7d");
      assert.strictEqual(w7.timezone, "UTC");
      assert.strictEqual(w7.groupBy, "day");
      assert.strictEqual(w7.endAt, "2026-06-16T00:00:00.000Z");
      assert.strictEqual(w7.startAt, "2026-06-09T00:00:00.000Z");

      const wAll = PartnerAnalyticsService.resolveAnalyticsWindow({ range: "all" }, refNow);
      assert.strictEqual(wAll.startAt, null);
      assert.strictEqual(wAll.groupBy, "month");

      const wCustom = PartnerAnalyticsService.resolveAnalyticsWindow(
        { from: "2026-05-01", to: "2026-05-10" },
        refNow
      );
      assert.strictEqual(wCustom.preset, "custom");
      assert.strictEqual(wCustom.startAt, "2026-05-01T00:00:00.000Z");
      assert.strictEqual(wCustom.endAt, "2026-05-11T00:00:00.000Z");

      assert.throws(
        () => PartnerAnalyticsService.resolveAnalyticsWindow({ range: "365d" }, refNow),
        PartnerValidationError
      );
      assert.throws(
        () => PartnerAnalyticsService.resolveAnalyticsWindow({ from: "2026-05-10", to: "2026-05-01" }, refNow),
        PartnerValidationError
      );
      assert.throws(
        () => PartnerAnalyticsService.resolveAnalyticsWindow({ from: "2026-02-31", to: "2026-03-02" }, refNow),
        PartnerValidationError
      );
      assert.throws(
        () => PartnerAnalyticsService.resolveAnalyticsWindow({ from: "2026-01-01" }, refNow),
        PartnerValidationError
      );
      assert.throws(
        () => PartnerAnalyticsService.resolveAnalyticsWindow({ timezone: "Asia/Kolkata" }, refNow),
        PartnerValidationError
      );
      assert.throws(
        () => PartnerAnalyticsService.resolveAnalyticsWindow({ groupBy: "week" }, refNow),
        PartnerValidationError
      );
      assert.throws(
        () => PartnerAnalyticsService.resolveAnalyticsWindow({ from: "2025-01-01", to: "2026-06-01" }, refNow),
        PartnerValidationError
      );
    });

    // 2. Inactive Partner Referral Validation / Visit / Attribution Rejection + Duplicate Session Click Accounting
    await test("2. ReferralService rejects paused partner referrals & counts duplicate session clicks distinctly", async () => {
      ReferralService.setSchemaCompatibilityOverride({
        compatible: true,
        status: "compatible",
        tablesExist: true,
        missingElements: [],
      });

      const partnerA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      dbPool.query = async (sql: string, values: any[] = []) => {
        if (sql.includes("FROM public.referral_codes rc") && sql.includes("WHERE rc.code = $1")) {
          return {
            rows: [
              {
                id: "rc-paused",
                code: "REF-PAUSED1",
                status: "active",
                referrer_type: "partner",
                partner_id: partnerA,
                partner_status: "paused",
                partner_name: "Paused Partner",
              },
            ],
            rowCount: 1,
          };
        }
        if (sql.includes("FROM public.referral_codes") && sql.includes("WHERE partner_id = $1")) {
          return {
            rows: [{ code: "REF-A1", click_count: 5, signup_count: 2 }],
            rowCount: 1,
          };
        }
        if (sql.includes("FROM public.referral_visits rv")) {
          assert.strictEqual(values[0], partnerA);
          return { rows: [{ total_clicks: 5, unique_visitors: 3 }], rowCount: 1 };
        }
        if (sql.includes("FROM public.referral_attributions")) {
          assert.strictEqual(values[0], partnerA);
          return {
            rows: [
              {
                attributed_signups: 2,
                pending_attributions: 1,
                invalid_or_revoked_attributions: 1,
              },
            ],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      };

      const val = await ReferralService.validateReferralCode("REF-PAUSED1");
      assert.strictEqual(val.valid, false);
      assert.strictEqual(val.status, "paused");

      await assert.rejects(
        () =>
          ReferralService.recordReferralVisit({
            referralCode: "REF-PAUSED1",
            visitorSessionId: crypto.randomUUID(),
          }),
        ReferralInactiveError
      );

      const summary = await ReferralService.getPartnerReferralSummary(partnerA);
      assert.strictEqual(summary.totalClicks, 5);
      assert.strictEqual(summary.uniqueVisitors, 3);
      assert.strictEqual(summary.totalSignups, 2);
      assert.strictEqual(summary.pendingAttributions, 1);
      assert.strictEqual(summary.invalidOrRevokedAttributions, 1);
      assert.strictEqual(summary.conversionRatePercent, 40);
    });

    // 3. Authoritative Analytics Aggregation, Refund De-duplication & Tenant Isolation
    await test("3. PartnerAnalyticsService computes SQL metrics, prevents refund fan-out double counting & isolates Partner A vs B", async () => {
      PaymentAttributionService.resetPolicyConfig();
      const partnerA = "11111111-1111-4111-8111-111111111111";
      const partnerB = "22222222-2222-4222-8222-222222222222";

      const seenPartnerParams: string[] = [];
      const capturedSqls: string[] = [];

      const simulatedPool = {
        query: async (sql: string, values: any[] = []) => {
          capturedSqls.push(sql);

          if (sql.includes("FROM information_schema.tables")) {
            const requested: string[] = values[0] || [];
            return {
              rows: requested.map((table_name) => ({ table_name })),
              rowCount: requested.length,
            };
          }

          const queryPartnerId = values[0];
          seenPartnerParams.push(queryPartnerId);

          if (sql.includes("FROM public.referral_visits rv") && !sql.includes("visits_trend")) {
            return {
              rows:
                queryPartnerId === partnerA
                  ? [{ total_clicks: 5, unique_visitors: 3 }]
                  : [{ total_clicks: 12, unique_visitors: 10 }],
            };
          }

          if (sql.includes("FROM public.referral_attributions ra") && !sql.includes("signups_trend")) {
            return {
              rows:
                queryPartnerId === partnerA
                  ? [
                      {
                        attributed_signups: 3,
                        pending_attributions: 1,
                        invalid_or_revoked_attributions: 1,
                      },
                    ]
                  : [
                      {
                        attributed_signups: 6,
                        pending_attributions: 0,
                        invalid_or_revoked_attributions: 0,
                      },
                    ],
            };
          }

          if (sql.includes("WITH partner_coupon_rows AS")) {
            // Verify CTE pre-aggregates payment_refunds cleanly via SELECT DISTINCT payment_id
            assert(sql.includes("refunded_payments AS"), "Must pre-aggregate refunded payments in CTE");
            assert(sql.includes("SELECT DISTINCT payment_id"), "Must deduplicate payment_refunds before join");
            if (queryPartnerId === partnerA) {
              return {
                rows: [
                  {
                    coupon_id: "c-a10",
                    coupon_code: "PARTNERA10",
                    display_title: "A10 Launch",
                    campaign_name: "NEET26",
                    status: "active",
                    discount_type: "percentage",
                    discount_value: 10,
                    starts_at: "2026-06-01T00:00:00.000Z",
                    ends_at: "2026-07-31T23:59:59.000Z",
                    usage_limit: 50,
                    times_redeemed: 4,
                    period_redemptions: 3,
                    period_paid_redemptions: 1, // 1 confirmed paid (other had multi-refund or failed!)
                    period_refunded_redemptions: 1,
                  },
                  {
                    coupon_id: "c-a20",
                    coupon_code: "PARTNERA20",
                    display_title: null,
                    campaign_name: null,
                    status: "expired",
                    discount_type: "fixed",
                    discount_value: 50000,
                    starts_at: null,
                    ends_at: "2026-05-01T00:00:00.000Z",
                    usage_limit: null,
                    times_redeemed: 2,
                    period_redemptions: 0,
                    period_paid_redemptions: 0,
                    period_refunded_redemptions: 0,
                  },
                ],
              };
            }
            return { rows: [] };
          }

          if (sql.includes("FROM public.partner_payment_attributions ppa") && !sql.includes("orders_trend")) {
            assert(sql.includes("refunded_payments AS"), "Orders query must isolate payment_refunds CTE");
            return {
              rows:
                queryPartnerId === partnerA
                  ? [
                      {
                        recorded_attributed_payments: 4,
                        paid_orders: 2,
                        refunded_or_cancelled_orders: 1,
                        pending_or_failed_orders: 1,
                        source_partner_coupon: 1,
                        source_referral_attribution: 1,
                        source_direct_assignment: 0,
                      },
                    ]
                  : [
                      {
                        recorded_attributed_payments: 9,
                        paid_orders: 9,
                        refunded_or_cancelled_orders: 0,
                        pending_or_failed_orders: 0,
                        source_partner_coupon: 5,
                        source_referral_attribution: 4,
                        source_direct_assignment: 0,
                      },
                    ],
            };
          }

          if (sql.includes("WITH refunded_payments AS") && sql.includes("all_buckets AS")) {
            assert(sql.includes("AT TIME ZONE 'UTC'"), "Trend query must use deterministic UTC buckets");
            return {
              rows:
                queryPartnerId === partnerA
                  ? [
                      {
                        bucket: "2026-06-10",
                        clicks: 3,
                        unique_visitors: 2,
                        attributed_signups: 2,
                        coupon_redemptions: 2,
                        paid_attributed_orders: 1,
                        refunded_or_cancelled_orders: 1,
                      },
                      {
                        bucket: "2026-06-11",
                        clicks: 2,
                        unique_visitors: 1,
                        attributed_signups: 1,
                        coupon_redemptions: 1,
                        paid_attributed_orders: 1,
                        refunded_or_cancelled_orders: 0,
                      },
                    ]
                  : [],
            };
          }

          throw new Error(`Unexpected SQL query in mock test: ${sql.slice(0, 80)}`);
        },
      };

      PartnerService.setDbPoolOverride(simulatedPool);

      const analyticsA = await PartnerAnalyticsService.getPartnerPerformanceSummary(
        partnerA,
        { range: "30d", groupBy: "day" },
        new Date("2026-06-15T00:00:00.000Z")
      );

      assert.strictEqual(analyticsA.attributionOperational, true);
      assert.strictEqual(analyticsA.earningsOperational, false);
      assert.strictEqual(analyticsA.lifetimeEarnedPaise, null, "Must omit fake earnings when unapproved");
      assert.strictEqual(analyticsA.pendingEarningsPaise, null);
      assert.strictEqual(analyticsA.paidEarningsPaise, null);

      // Referral Funnel
      assert.strictEqual(analyticsA.referralFunnel.totalClicks, 5);
      assert.strictEqual(analyticsA.referralFunnel.uniqueVisitors, 3);
      assert.strictEqual(analyticsA.referralFunnel.duplicateClicks, 2);
      assert.strictEqual(analyticsA.referralFunnel.attributedSignups, 3);
      assert.strictEqual(analyticsA.referralFunnel.pendingAttributions, 1);
      assert.strictEqual(analyticsA.referralFunnel.invalidOrRevokedAttributions, 1);
      assert.strictEqual(analyticsA.referralFunnel.clickToSignupRatePercent, 60);
      assert.strictEqual(analyticsA.referralFunnel.uniqueVisitorToSignupRatePercent, 100);
      assert.strictEqual(analyticsA.referralFunnel.qualifiedConversions, null);

      // Coupon Analytics
      assert.strictEqual(analyticsA.couponPerformance.assignedCount, 2);
      assert.strictEqual(analyticsA.couponPerformance.activeCount, 1);
      assert.strictEqual(analyticsA.couponPerformance.expiredCount, 1);
      assert.strictEqual(analyticsA.couponPerformance.totalTimesRedeemedLifetime, 6);
      assert.strictEqual(analyticsA.couponPerformance.periodUsageCount, 3);
      assert.strictEqual(analyticsA.couponPerformance.periodConfirmedPaidUsageCount, 1);
      assert.strictEqual(analyticsA.couponPerformance.periodRefundedOrCancelledCount, 1);
      assert.strictEqual(analyticsA.couponPerformance.items[0].utilizationPercent, 8);

      // Factual Order Activity (non-commission)
      assert.strictEqual(analyticsA.orderActivity.recordedAttributedPayments, 4);
      assert.strictEqual(analyticsA.orderActivity.paidOrders, 2);
      assert.strictEqual(analyticsA.orderActivity.refundedOrCancelledOrders, 1);
      assert.strictEqual(analyticsA.orderActivity.pendingOrFailedOrders, 1);
      assert.strictEqual(analyticsA.totalAttributedOrders, 2);

      // Trends
      assert.strictEqual(analyticsA.trends.length, 2);
      assert.strictEqual(analyticsA.trends[0].bucket, "2026-06-10");

      // Tenant Isolation for Partner B
      seenPartnerParams.length = 0;
      const analyticsB = await PartnerAnalyticsService.getPartnerPerformanceSummary(
        partnerB,
        { range: "30d" },
        new Date("2026-06-15T00:00:00.000Z")
      );
      assert(seenPartnerParams.every((p) => p === partnerB), "Every query must bind Partner B ID");
      assert.strictEqual(analyticsB.referralFunnel.totalClicks, 12);
      assert.strictEqual(analyticsB.referralFunnel.attributedSignups, 6);
      assert.strictEqual(analyticsB.totalAttributedOrders, 9);
    });

    // 4. Unmigrated / Partial DB fails truthfully (attributionOperational = false)
    await test("4. Partial database schema keeps attributionOperational = false & reports exact missingElements", async () => {
      PartnerService.setDbPoolOverride({
        query: async () => ({
          rows: [{ table_name: "partners" }, { table_name: "partner_coupons" }, { table_name: "coupons" }],
        }),
      });

      const partial = await PartnerAnalyticsService.getPartnerPerformanceSummary(
        "11111111-1111-4111-8111-111111111111"
      );
      assert.strictEqual(partial.attributionOperational, false);
      assert.strictEqual(partial.earningsOperational, false);
      assert.strictEqual(partial.lifetimeEarnedPaise, null);
      assert(partial.readiness.missingElements.includes("table public.referral_visits"));
      assert(partial.readiness.missingElements.includes("table public.partner_payment_attributions"));
    });

    // 5. Controller & Security Isolation: Ignores client partnerId, rejects invalid query with 400, fail-closed 403
    await test("5. PartnerController.getPerformanceSummary enforces Cache-Control, rejects invalid params & ignores tampered partnerId", async () => {
      let queryPartnerSeen = "";
      PartnerService.setDbPoolOverride({
        query: async (sql: string, values: any[] = []) => {
          if (sql.includes("FROM information_schema.tables")) {
            return {
              rows: (values[0] || []).map((t: string) => ({ table_name: t })),
            };
          }
          queryPartnerSeen = values[0];
          return { rows: [{}] };
        },
      });

      // Missing req.partner -> 403
      const noPartnerRes = createMockRes();
      await PartnerController.getPerformanceSummary(createMockReq(), noPartnerRes.res);
      assert.strictEqual(noPartnerRes.getResult().statusCode, 403);
      assert.strictEqual(noPartnerRes.getResult().headers["cache-control"], "no-store, private");

      // Invalid range -> 400
      const badRangeRes = createMockRes();
      await PartnerController.getPerformanceSummary(
        createMockReq({
          partner: { id: "partner-owner-id" },
          query: { range: "999d" },
        }),
        badRangeRes.res
      );
      assert.strictEqual(badRangeRes.getResult().statusCode, 400);

      // Tampered partnerId in query & body ignored completely
      const validRes = createMockRes();
      await PartnerController.getPerformanceSummary(
        createMockReq({
          partner: { id: "partner-owner-id" },
          query: { partnerId: "foreign-victim-id", range: "7d" },
          body: { partnerId: "foreign-victim-id" },
        }),
        validRes.res
      );
      assert.strictEqual(validRes.getResult().statusCode, 200);
      assert.strictEqual(validRes.getResult().headers["cache-control"], "no-store, private");
      assert.strictEqual(validRes.getResult().headers["pragma"], "no-cache");
      assert.strictEqual(queryPartnerSeen, "partner-owner-id");
    });

    // 6. BigInt Paise String Precision when Commission Policy Approved
    await test("6. Approved policy preserves PostgreSQL SUM::text BigInt string precision without float truncation", async () => {
      PaymentAttributionService.setPolicyConfig({ approvalStatus: "approved" });

      PartnerService.setDbPoolOverride({
        query: async (sql: string, values: any[] = []) => {
          if (sql.includes("FROM information_schema.tables")) {
            return { rows: (values[0] || []).map((t: string) => ({ table_name: t })) };
          }
          if (sql.includes("FROM public.partner_earnings")) {
            return {
              rows: [
                {
                  lifetime_earned_paise: "9007199254740993", // > Number.MAX_SAFE_INTEGER
                  pending_earnings_paise: "50000",
                  paid_earnings_paise: "9007199254690993",
                },
              ],
            };
          }
          return { rows: [] };
        },
      });

      const res = await PartnerAnalyticsService.getPartnerPerformanceSummary(
        "partner-approved-test"
      );
      assert.strictEqual(res.earningsOperational, true);
      assert.strictEqual(res.lifetimeEarnedPaise, "9007199254740993");
      assert.strictEqual(res.paidEarningsPaise, "9007199254690993");
    });
  } finally {
    PaymentAttributionService.resetPolicyConfig();
    ReferralService.setSchemaCompatibilityOverride(null);
    PartnerService.setDbPoolOverride(origPool === getDbPool() ? null : origPool);
    dbPool.query = origDbPoolQuery;
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runP5BackendTests().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
