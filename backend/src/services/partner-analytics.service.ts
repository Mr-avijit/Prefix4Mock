// backend/src/services/partner-analytics.service.ts
import { getDbPool } from "../config/db";
import { logger } from "../utils/logger";
import { PartnerService, PartnerValidationError } from "./partner.service";
import { PaymentAttributionService } from "./payment-attribution.service";

export type AnalyticsRangePreset = "7d" | "30d" | "90d" | "all" | "custom";
export type AnalyticsGroupBy = "day" | "month";

export interface PartnerAnalyticsQueryInput {
  range?: string;
  from?: string;
  to?: string;
  groupBy?: string;
  timezone?: string;
}

export interface ResolvedAnalyticsWindow {
  preset: AnalyticsRangePreset;
  startAt: string | null;
  endAt: string;
  timezone: "UTC";
  groupBy: AnalyticsGroupBy;
}

export interface PartnerCouponAnalyticsItem {
  couponId: string;
  couponCode: string;
  displayTitle: string | null;
  campaignName: string | null;
  status: string;
  discountType: string;
  discountValue: number;
  startsAt: string | null;
  endsAt: string | null;
  usageLimit: number | null;
  timesRedeemedLifetime: number;
  utilizationPercent: number | null;
  periodRedemptions: number;
  periodConfirmedPaidRedemptions: number;
  periodRefundedOrCancelledRedemptions: number;
}

export interface PartnerTrendBucket {
  bucket: string;
  clicks: number;
  uniqueVisitors: number;
  attributedSignups: number;
  couponRedemptions: number;
  paidAttributedOrders: number;
  refundedOrCancelledOrders: number;
}

export interface PartnerAnalyticsSummaryResponse {
  partnerId: string;
  assignedCouponsCount: number;
  totalAttributedOrders: number;
  lifetimeEarnedPaise: string | null;
  pendingEarningsPaise: string | null;
  paidEarningsPaise: string | null;
  attributionOperational: boolean;
  earningsOperational: boolean;
  dateRange: ResolvedAnalyticsWindow;
  readiness: {
    referralTrackingReady: boolean;
    couponUsageReady: boolean;
    paymentAttributionReady: boolean;
    commissionPolicyApproved: boolean;
    qualifiedConversionRuleApproved: boolean;
    missingElements: string[];
    policyBlockers: string[];
    statusReason: string;
  };
  referralFunnel: {
    totalClicks: number;
    uniqueVisitors: number | null;
    duplicateClicks: number | null;
    attributedSignups: number;
    pendingAttributions: number;
    invalidOrRevokedAttributions: number;
    clickToSignupRatePercent: number | null;
    uniqueVisitorToSignupRatePercent: number | null;
    conversionRateFormula: {
      numerator: "attributedSignups";
      denominator: "totalClicks";
    };
    qualifiedConversions: number | null;
    qualifiedConversionsUnavailableReason: string | null;
  };
  couponPerformance: {
    assignedCount: number;
    activeCount: number;
    expiredCount: number;
    pausedOrInactiveCount: number;
    totalTimesRedeemedLifetime: number;
    periodUsageCount: number;
    periodConfirmedPaidUsageCount: number;
    periodRefundedOrCancelledCount: number;
    items: PartnerCouponAnalyticsItem[];
  };
  orderActivity: {
    recordedAttributedPayments: number;
    paidOrders: number;
    refundedOrCancelledOrders: number;
    pendingOrFailedOrders: number;
    bySource: {
      partnerCoupon: number;
      referralAttribution: number;
      directAssignment: number;
    };
  };
  trends: PartnerTrendBucket[];
}

const VALID_PRESETS = new Set(["7d", "30d", "90d", "all"]);
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CUSTOM_RANGE_DAYS = 366;
const POLICY_APPROVAL_BLOCKERS = ["POL-001", "POL-006", "POL-007", "POL-008", "POL-009"];

function parseStrictUtcDateOnly(raw: string, fieldName: string): Date {
  const trimmed = raw.trim();
  if (!DATE_ONLY_REGEX.test(trimmed)) {
    throw new PartnerValidationError(
      `Invalid '${fieldName}' date format '${raw}'. Expected YYYY-MM-DD in UTC.`
    );
  }
  const [y, m, d] = trimmed.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    throw new PartnerValidationError(`Invalid calendar date for '${fieldName}': '${raw}'.`);
  }
  return parsed;
}

export class PartnerAnalyticsService {
  /**
   * Validate and resolve deterministic UTC date bounds and grouping granularity.
   * Rejects malformed presets, inverted dates, unsupported timezones, and >366d custom windows.
   */
  static resolveAnalyticsWindow(
    input: PartnerAnalyticsQueryInput = {},
    nowInput: Date = new Date()
  ): ResolvedAnalyticsWindow {
    if (input.timezone !== undefined && input.timezone !== null && String(input.timezone).trim() !== "") {
      const tz = String(input.timezone).trim().toUpperCase();
      if (tz !== "UTC") {
        throw new PartnerValidationError(
          `Unsupported timezone '${input.timezone}'. Only 'UTC' is supported.`
        );
      }
    }

    const hasFrom = typeof input.from === "string" && input.from.trim().length > 0;
    const hasTo = typeof input.to === "string" && input.to.trim().length > 0;

    if (hasFrom !== hasTo) {
      throw new PartnerValidationError(
        "Both 'from' and 'to' parameters are required when using a custom date range."
      );
    }

    let resolvedGroupBy: AnalyticsGroupBy | null = null;
    if (input.groupBy !== undefined && input.groupBy !== null && String(input.groupBy).trim() !== "") {
      const rawGroup = String(input.groupBy).trim().toLowerCase();
      if (rawGroup !== "day" && rawGroup !== "month") {
        throw new PartnerValidationError(
          `Invalid 'groupBy' parameter '${input.groupBy}'. Expected 'day' or 'month'.`
        );
      }
      resolvedGroupBy = rawGroup;
    }

    if (hasFrom && hasTo) {
      const startDate = parseStrictUtcDateOnly(input.from!, "from");
      const toDateInclusive = parseStrictUtcDateOnly(input.to!, "to");
      if (startDate.getTime() > toDateInclusive.getTime()) {
        throw new PartnerValidationError("'from' date must not be after 'to' date.");
      }
      const endExclusive = new Date(toDateInclusive.getTime() + 24 * 60 * 60 * 1000);
      const spanDays = Math.round((endExclusive.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000));
      if (spanDays > MAX_CUSTOM_RANGE_DAYS) {
        throw new PartnerValidationError(
          `Custom date range cannot exceed ${MAX_CUSTOM_RANGE_DAYS} days.`
        );
      }

      return {
        preset: "custom",
        startAt: startDate.toISOString(),
        endAt: endExclusive.toISOString(),
        timezone: "UTC",
        groupBy: resolvedGroupBy ?? (spanDays > 90 ? "month" : "day"),
      };
    }

    const rawPreset =
      typeof input.range === "string" && input.range.trim().length > 0
        ? input.range.trim().toLowerCase()
        : "30d";

    if (!VALID_PRESETS.has(rawPreset)) {
      throw new PartnerValidationError(
        `Invalid 'range' parameter '${input.range}'. Expected one of: 7d, 30d, 90d, all.`
      );
    }

    const preset = rawPreset as Exclude<AnalyticsRangePreset, "custom">;
    const utcTodayMidnight = new Date(
      Date.UTC(nowInput.getUTCFullYear(), nowInput.getUTCMonth(), nowInput.getUTCDate(), 0, 0, 0, 0)
    );
    const endExclusive = new Date(utcTodayMidnight.getTime() + 24 * 60 * 60 * 1000);

    if (preset === "all") {
      return {
        preset: "all",
        startAt: null,
        endAt: endExclusive.toISOString(),
        timezone: "UTC",
        groupBy: resolvedGroupBy ?? "month",
      };
    }

    const daysBack = preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
    const startDate = new Date(endExclusive.getTime() - daysBack * 24 * 60 * 60 * 1000);

    return {
      preset,
      startAt: startDate.toISOString(),
      endAt: endExclusive.toISOString(),
      timezone: "UTC",
      groupBy: resolvedGroupBy ?? "day",
    };
  }

  /**
   * Compute authoritative, tenant-isolated Partner Analytics across referrals, coupons,
   * payment attributions, refunds, and time-series trends without fabricating metrics.
   */
  static async getPartnerPerformanceSummary(
    partnerId: string,
    queryInput: PartnerAnalyticsQueryInput = {},
    nowInput?: Date
  ): Promise<PartnerAnalyticsSummaryResponse> {
    if (!partnerId || typeof partnerId !== "string" || !partnerId.trim()) {
      throw new PartnerValidationError("Verified partner ID is required.");
    }

    const dateRange = PartnerAnalyticsService.resolveAnalyticsWindow(queryInput, nowInput);
    const policy = PaymentAttributionService.getPolicyConfig();
    const commissionPolicyApproved = policy.approvalStatus === "approved";
    const qualifiedConversionRuleApproved = commissionPolicyApproved;

    // Preserve deterministic fail-safe contract under test MockStoreOverride
    if ((PartnerService as any).mockStoreOverride) {
      const coupons = await PartnerService.getSelfCoupons(partnerId);
      const couponItems: PartnerCouponAnalyticsItem[] = coupons.map((c) => {
        const redeemed = Number(c.times_redeemed || 0);
        const limit = c.usage_limit ?? null;
        return {
          couponId: c.coupon_id,
          couponCode: c.coupon_code || c.coupon_id,
          displayTitle: c.display_title ?? null,
          campaignName: c.campaign_name ?? null,
          status: c.coupon_status || "active",
          discountType: c.discount_type || "percentage",
          discountValue: Number(c.discount_value || 0),
          startsAt: c.starts_at ? new Date(c.starts_at).toISOString() : null,
          endsAt: c.ends_at ? new Date(c.ends_at).toISOString() : null,
          usageLimit: limit,
          timesRedeemedLifetime: redeemed,
          utilizationPercent:
            limit && limit > 0 ? Math.round((redeemed / limit) * 10000) / 100 : null,
          periodRedemptions: 0,
          periodConfirmedPaidRedemptions: 0,
          periodRefundedOrCancelledRedemptions: 0,
        };
      });

      return {
        partnerId,
        assignedCouponsCount: coupons.length,
        totalAttributedOrders: 0,
        lifetimeEarnedPaise: "0",
        pendingEarningsPaise: "0",
        paidEarningsPaise: "0",
        attributionOperational: false,
        earningsOperational: false,
        dateRange,
        readiness: {
          referralTrackingReady: false,
          couponUsageReady: false,
          paymentAttributionReady: false,
          commissionPolicyApproved,
          qualifiedConversionRuleApproved,
          missingElements: ["live_postgresql_tables"],
          policyBlockers: commissionPolicyApproved ? [] : [...POLICY_APPROVAL_BLOCKERS],
          statusReason:
            "Operating in in-memory mock store mode; live PostgreSQL attribution telemetry is disabled.",
        },
        referralFunnel: {
          totalClicks: 0,
          uniqueVisitors: null,
          duplicateClicks: null,
          attributedSignups: 0,
          pendingAttributions: 0,
          invalidOrRevokedAttributions: 0,
          clickToSignupRatePercent: null,
          uniqueVisitorToSignupRatePercent: null,
          conversionRateFormula: {
            numerator: "attributedSignups",
            denominator: "totalClicks",
          },
          qualifiedConversions: null,
          qualifiedConversionsUnavailableReason:
            "Requires live attribution tables and approved conversion policies (POL-006..POL-009).",
        },
        couponPerformance: {
          assignedCount: coupons.length,
          activeCount: couponItems.filter((c) => c.status === "active").length,
          expiredCount: couponItems.filter((c) => c.status === "expired").length,
          pausedOrInactiveCount: couponItems.filter(
            (c) => c.status !== "active" && c.status !== "expired"
          ).length,
          totalTimesRedeemedLifetime: couponItems.reduce(
            (acc, c) => acc + c.timesRedeemedLifetime,
            0
          ),
          periodUsageCount: 0,
          periodConfirmedPaidUsageCount: 0,
          periodRefundedOrCancelledCount: 0,
          items: couponItems,
        },
        orderActivity: {
          recordedAttributedPayments: 0,
          paidOrders: 0,
          refundedOrCancelledOrders: 0,
          pendingOrFailedOrders: 0,
          bySource: {
            partnerCoupon: 0,
            referralAttribution: 0,
            directAssignment: 0,
          },
        },
        trends: [],
      };
    }

    const pool =
      typeof (PartnerService as any).resolveDbPool === "function"
        ? (PartnerService as any).resolveDbPool()
        : getDbPool();

    const requiredTables = [
      "partners",
      "partner_coupons",
      "coupons",
      "coupon_usages",
      "payments",
      "payment_refunds",
      "referral_codes",
      "referral_visits",
      "referral_attributions",
      "partner_payment_attributions",
      "partner_earnings",
    ];

    let foundTables = new Set<string>();
    try {
      const schemaRes = await pool.query(
        `
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = ANY($1)
        `,
        [requiredTables]
      );
      foundTables = new Set(
        (schemaRes.rows || []).map((r: any) => String(r.table_name).toLowerCase())
      );
    } catch (schemaErr: any) {
      logger.error(
        "[PartnerAnalyticsService] Schema inspection failed (failing closed):",
        schemaErr?.message || schemaErr
      );
      return PartnerAnalyticsService.buildUnavailableSummary({
        partnerId,
        assignedCouponsCount: 0,
        dateRange,
        referralTrackingReady: false,
        couponUsageReady: false,
        paymentAttributionReady: false,
        commissionPolicyApproved,
        qualifiedConversionRuleApproved,
        missingElements: requiredTables.map((t) => `table public.${t}`),
        statusReason: "Analytics database readiness check failed safely.",
      });
    }

    const referralTrackingReady =
      foundTables.has("referral_codes") &&
      foundTables.has("referral_visits") &&
      foundTables.has("referral_attributions");

    const couponUsageReady =
      foundTables.has("partner_coupons") &&
      foundTables.has("coupons") &&
      foundTables.has("coupon_usages") &&
      foundTables.has("payments") &&
      foundTables.has("payment_refunds");

    const paymentAttributionReady =
      foundTables.has("partner_payment_attributions") &&
      foundTables.has("payments") &&
      foundTables.has("payment_refunds");

    const earningsTableReady = foundTables.has("partner_earnings");

    const attributionTables = [
      "partners",
      "partner_coupons",
      "coupons",
      "coupon_usages",
      "payments",
      "payment_refunds",
      "referral_codes",
      "referral_visits",
      "referral_attributions",
      "partner_payment_attributions",
    ];
    const missingElements = attributionTables
      .filter((t) => !foundTables.has(t))
      .map((t) => `table public.${t}`);

    const attributionOperational =
      foundTables.has("partners") &&
      referralTrackingReady &&
      couponUsageReady &&
      paymentAttributionReady;

    const earningsOperational =
      attributionOperational && earningsTableReady && commissionPolicyApproved;

    if (!attributionOperational) {
      return PartnerAnalyticsService.buildUnavailableSummary({
        partnerId,
        assignedCouponsCount: 0,
        dateRange,
        referralTrackingReady,
        couponUsageReady,
        paymentAttributionReady,
        commissionPolicyApproved,
        qualifiedConversionRuleApproved,
        missingElements,
        statusReason:
          "Attribution analytics tables are partially unmigrated in this database environment.",
      });
    }

    const startParam = dateRange.startAt;
    const endParam = dateRange.endAt;
    const truncUnit = dateRange.groupBy === "month" ? "month" : "day";
    const bucketFmt = dateRange.groupBy === "month" ? "YYYY-MM" : "YYYY-MM-DD";

    // Run 4 focused single-pass tenant-scoped SQL queries concurrently
    const [visitsRes, signupsRes, couponsRes, ordersRes, trendsRes, earningsRes] = await Promise.all([
      pool.query(
        `
        SELECT
          COUNT(rv.id)::int AS total_clicks,
          COUNT(DISTINCT rv.visitor_session_id)::int AS unique_visitors
        FROM public.referral_visits rv
        JOIN public.referral_codes rc ON rc.id = rv.referral_code_id
        WHERE rc.partner_id = $1
          AND ($2::timestamptz IS NULL OR rv.created_at >= $2::timestamptz)
          AND rv.created_at < $3::timestamptz
        `,
        [partnerId, startParam, endParam]
      ),
      pool.query(
        `
        SELECT
          COUNT(*) FILTER (WHERE ra.attribution_status = 'attributed')::int AS attributed_signups,
          COUNT(*) FILTER (WHERE ra.attribution_status = 'pending_verification')::int AS pending_attributions,
          COUNT(*) FILTER (WHERE ra.attribution_status IN ('invalid', 'revoked'))::int AS invalid_or_revoked_attributions
        FROM public.referral_attributions ra
        WHERE ra.partner_id = $1
          AND ($2::timestamptz IS NULL OR ra.attributed_at >= $2::timestamptz)
          AND ra.attributed_at < $3::timestamptz
        `,
        [partnerId, startParam, endParam]
      ),
      pool.query(
        `
        WITH partner_coupon_rows AS (
          SELECT
            c.id AS coupon_id,
            c.code AS coupon_code,
            c.display_title,
            c.campaign_name,
            c.status::text AS status,
            c.discount_type::text AS discount_type,
            c.discount_value,
            c.starts_at,
            c.ends_at,
            c.usage_limit,
            c.times_redeemed
          FROM public.partner_coupons pc
          JOIN public.coupons c ON c.id = pc.coupon_id
          WHERE pc.partner_id = $1
            AND COALESCE(c.is_deleted, FALSE) = FALSE
        ),
        refunded_payments AS (
          SELECT DISTINCT payment_id
          FROM public.payment_refunds
          WHERE status IN ('processed', 'completed', 'succeeded')
        ),
        period_coupon_usages AS (
          SELECT
            cu.coupon_id,
            COUNT(cu.id)::int AS period_redemptions,
            COUNT(cu.id) FILTER (
              WHERE p.status = 'paid' AND rp.payment_id IS NULL
            )::int AS period_paid_redemptions,
            COUNT(cu.id) FILTER (
              WHERE p.status IN ('refunded', 'partially_refunded', 'cancelled') OR rp.payment_id IS NOT NULL
            )::int AS period_refunded_redemptions
          FROM public.coupon_usages cu
          JOIN partner_coupon_rows pcr ON pcr.coupon_id = cu.coupon_id
          LEFT JOIN public.payments p ON p.id = cu.payment_id
          LEFT JOIN refunded_payments rp ON rp.payment_id = cu.payment_id
          WHERE ($2::timestamptz IS NULL OR cu.used_at >= $2::timestamptz)
            AND cu.used_at < $3::timestamptz
          GROUP BY cu.coupon_id
        )
        SELECT
          pcr.coupon_id,
          pcr.coupon_code,
          pcr.display_title,
          pcr.campaign_name,
          pcr.status,
          pcr.discount_type,
          pcr.discount_value,
          pcr.starts_at,
          pcr.ends_at,
          pcr.usage_limit,
          pcr.times_redeemed,
          COALESCE(pcu.period_redemptions, 0)::int AS period_redemptions,
          COALESCE(pcu.period_paid_redemptions, 0)::int AS period_paid_redemptions,
          COALESCE(pcu.period_refunded_redemptions, 0)::int AS period_refunded_redemptions
        FROM partner_coupon_rows pcr
        LEFT JOIN period_coupon_usages pcu ON pcu.coupon_id = pcr.coupon_id
        ORDER BY pcr.times_redeemed DESC, pcr.coupon_code ASC
        `,
        [partnerId, startParam, endParam]
      ),
      pool.query(
        `
        WITH refunded_payments AS (
          SELECT DISTINCT payment_id
          FROM public.payment_refunds
          WHERE status IN ('processed', 'completed', 'succeeded')
        )
        SELECT
          COUNT(ppa.id)::int AS recorded_attributed_payments,
          COUNT(ppa.id) FILTER (
            WHERE p.status = 'paid' AND rp.payment_id IS NULL
          )::int AS paid_orders,
          COUNT(ppa.id) FILTER (
            WHERE p.status IN ('refunded', 'partially_refunded', 'cancelled') OR rp.payment_id IS NOT NULL
          )::int AS refunded_or_cancelled_orders,
          COUNT(ppa.id) FILTER (
            WHERE (p.id IS NULL OR p.status IN ('created', 'pending', 'authorized', 'failed')) AND rp.payment_id IS NULL
          )::int AS pending_or_failed_orders,
          COUNT(ppa.id) FILTER (
            WHERE p.status = 'paid' AND rp.payment_id IS NULL AND ppa.attribution_source = 'partner_coupon'
          )::int AS source_partner_coupon,
          COUNT(ppa.id) FILTER (
            WHERE p.status = 'paid' AND rp.payment_id IS NULL AND ppa.attribution_source = 'referral_attribution'
          )::int AS source_referral_attribution,
          COUNT(ppa.id) FILTER (
            WHERE p.status = 'paid' AND rp.payment_id IS NULL AND ppa.attribution_source = 'direct_assignment'
          )::int AS source_direct_assignment
        FROM public.partner_payment_attributions ppa
        LEFT JOIN public.payments p ON p.id = ppa.payment_id
        LEFT JOIN refunded_payments rp ON rp.payment_id = ppa.payment_id
        WHERE ppa.partner_id = $1
          AND ($2::timestamptz IS NULL OR ppa.attributed_at >= $2::timestamptz)
          AND ppa.attributed_at < $3::timestamptz
        `,
        [partnerId, startParam, endParam]
      ),
      pool.query(
        `
        WITH refunded_payments AS (
          SELECT DISTINCT payment_id
          FROM public.payment_refunds
          WHERE status IN ('processed', 'completed', 'succeeded')
        ),
        visits_trend AS (
          SELECT
            to_char(DATE_TRUNC('${truncUnit}', rv.created_at AT TIME ZONE 'UTC'), '${bucketFmt}') AS bucket,
            COUNT(rv.id)::int AS clicks,
            COUNT(DISTINCT rv.visitor_session_id)::int AS unique_visitors
          FROM public.referral_visits rv
          JOIN public.referral_codes rc ON rc.id = rv.referral_code_id
          WHERE rc.partner_id = $1
            AND ($2::timestamptz IS NULL OR rv.created_at >= $2::timestamptz)
            AND rv.created_at < $3::timestamptz
          GROUP BY 1
        ),
        signups_trend AS (
          SELECT
            to_char(DATE_TRUNC('${truncUnit}', ra.attributed_at AT TIME ZONE 'UTC'), '${bucketFmt}') AS bucket,
            COUNT(*) FILTER (WHERE ra.attribution_status = 'attributed')::int AS attributed_signups
          FROM public.referral_attributions ra
          WHERE ra.partner_id = $1
            AND ($2::timestamptz IS NULL OR ra.attributed_at >= $2::timestamptz)
            AND ra.attributed_at < $3::timestamptz
          GROUP BY 1
        ),
        coupons_trend AS (
          SELECT
            to_char(DATE_TRUNC('${truncUnit}', cu.used_at AT TIME ZONE 'UTC'), '${bucketFmt}') AS bucket,
            COUNT(cu.id)::int AS coupon_redemptions
          FROM public.coupon_usages cu
          JOIN public.partner_coupons pc ON pc.coupon_id = cu.coupon_id
          JOIN public.coupons c ON c.id = pc.coupon_id AND COALESCE(c.is_deleted, FALSE) = FALSE
          WHERE pc.partner_id = $1
            AND ($2::timestamptz IS NULL OR cu.used_at >= $2::timestamptz)
            AND cu.used_at < $3::timestamptz
          GROUP BY 1
        ),
        orders_trend AS (
          SELECT
            to_char(DATE_TRUNC('${truncUnit}', ppa.attributed_at AT TIME ZONE 'UTC'), '${bucketFmt}') AS bucket,
            COUNT(ppa.id) FILTER (WHERE p.status = 'paid' AND rp.payment_id IS NULL)::int AS paid_attributed_orders,
            COUNT(ppa.id) FILTER (
              WHERE p.status IN ('refunded', 'partially_refunded', 'cancelled') OR rp.payment_id IS NOT NULL
            )::int AS refunded_or_cancelled_orders
          FROM public.partner_payment_attributions ppa
          LEFT JOIN public.payments p ON p.id = ppa.payment_id
          LEFT JOIN refunded_payments rp ON rp.payment_id = ppa.payment_id
          WHERE ppa.partner_id = $1
            AND ($2::timestamptz IS NULL OR ppa.attributed_at >= $2::timestamptz)
            AND ppa.attributed_at < $3::timestamptz
          GROUP BY 1
        ),
        all_buckets AS (
          SELECT bucket FROM visits_trend
          UNION
          SELECT bucket FROM signups_trend
          UNION
          SELECT bucket FROM coupons_trend
          UNION
          SELECT bucket FROM orders_trend
        )
        SELECT
          ab.bucket,
          COALESCE(vt.clicks, 0)::int AS clicks,
          COALESCE(vt.unique_visitors, 0)::int AS unique_visitors,
          COALESCE(st.attributed_signups, 0)::int AS attributed_signups,
          COALESCE(ct.coupon_redemptions, 0)::int AS coupon_redemptions,
          COALESCE(ot.paid_attributed_orders, 0)::int AS paid_attributed_orders,
          COALESCE(ot.refunded_or_cancelled_orders, 0)::int AS refunded_or_cancelled_orders
        FROM all_buckets ab
        LEFT JOIN visits_trend vt ON vt.bucket = ab.bucket
        LEFT JOIN signups_trend st ON st.bucket = ab.bucket
        LEFT JOIN coupons_trend ct ON ct.bucket = ab.bucket
        LEFT JOIN orders_trend ot ON ot.bucket = ab.bucket
        ORDER BY ab.bucket ASC
        `,
        [partnerId, startParam, endParam]
      ),
      earningsOperational
        ? pool.query(
            `
            SELECT
              COALESCE(SUM(earned_amount_paise), 0)::text AS lifetime_earned_paise,
              COALESCE(SUM(CASE WHEN status IN ('pending', 'available') THEN earned_amount_paise ELSE 0 END), 0)::text AS pending_earnings_paise,
              COALESCE(SUM(CASE WHEN status = 'paid' THEN earned_amount_paise ELSE 0 END), 0)::text AS paid_earnings_paise
            FROM public.partner_earnings
            WHERE partner_id = $1
            `,
            [partnerId]
          )
        : Promise.resolve({ rows: [] }),
    ]);

    const visitsRow = visitsRes.rows[0] || {};
    const signupsRow = signupsRes.rows[0] || {};
    const ordersRow = ordersRes.rows[0] || {};
    const earningsRow = earningsRes.rows[0] || null;

    const totalClicks = Number(visitsRow.total_clicks || 0);
    const uniqueVisitors = Number(visitsRow.unique_visitors || 0);
    const duplicateClicks = Math.max(0, totalClicks - uniqueVisitors);
    const attributedSignups = Number(signupsRow.attributed_signups || 0);
    const pendingAttributions = Number(signupsRow.pending_attributions || 0);
    const invalidOrRevokedAttributions = Number(
      signupsRow.invalid_or_revoked_attributions || 0
    );

    const clickToSignupRatePercent =
      totalClicks > 0 ? Math.round((attributedSignups / totalClicks) * 10000) / 100 : 0;
    const uniqueVisitorToSignupRatePercent =
      uniqueVisitors > 0
        ? Math.round((attributedSignups / uniqueVisitors) * 10000) / 100
        : 0;

    const couponItems: PartnerCouponAnalyticsItem[] = (couponsRes.rows || []).map((row: any) => {
      const redeemedLifetime = Number(row.times_redeemed || 0);
      const usageLimit = row.usage_limit !== null && row.usage_limit !== undefined ? Number(row.usage_limit) : null;
      return {
        couponId: row.coupon_id,
        couponCode: row.coupon_code,
        displayTitle: row.display_title ?? null,
        campaignName: row.campaign_name ?? null,
        status: row.status || "active",
        discountType: row.discount_type || "percentage",
        discountValue: Number(row.discount_value || 0),
        startsAt: row.starts_at ? new Date(row.starts_at).toISOString() : null,
        endsAt: row.ends_at ? new Date(row.ends_at).toISOString() : null,
        usageLimit,
        timesRedeemedLifetime: redeemedLifetime,
        utilizationPercent:
          usageLimit && usageLimit > 0
            ? Math.round((redeemedLifetime / usageLimit) * 10000) / 100
            : null,
        periodRedemptions: Number(row.period_redemptions || 0),
        periodConfirmedPaidRedemptions: Number(row.period_paid_redemptions || 0),
        periodRefundedOrCancelledRedemptions: Number(row.period_refunded_redemptions || 0),
      };
    });

    const paidOrders = Number(ordersRow.paid_orders || 0);

    return {
      partnerId,
      assignedCouponsCount: couponItems.length,
      totalAttributedOrders: paidOrders,
      lifetimeEarnedPaise: earningsOperational
        ? String(earningsRow?.lifetime_earned_paise ?? "0")
        : null,
      pendingEarningsPaise: earningsOperational
        ? String(earningsRow?.pending_earnings_paise ?? "0")
        : null,
      paidEarningsPaise: earningsOperational
        ? String(earningsRow?.paid_earnings_paise ?? "0")
        : null,
      attributionOperational: true,
      earningsOperational,
      dateRange,
      readiness: {
        referralTrackingReady,
        couponUsageReady,
        paymentAttributionReady,
        commissionPolicyApproved,
        qualifiedConversionRuleApproved,
        missingElements,
        policyBlockers: commissionPolicyApproved ? [] : [...POLICY_APPROVAL_BLOCKERS],
        statusReason: commissionPolicyApproved
          ? "Referral tracking, coupon utilization, payment attribution, and commission ledger are operational."
          : "Referral tracking, coupon utilization, and factual payment telemetry are operational; commission earnings and qualified conversion rules remain locked pending business policy approval.",
      },
      referralFunnel: {
        totalClicks,
        uniqueVisitors,
        duplicateClicks,
        attributedSignups,
        pendingAttributions,
        invalidOrRevokedAttributions,
        clickToSignupRatePercent,
        uniqueVisitorToSignupRatePercent,
        conversionRateFormula: {
          numerator: "attributedSignups",
          denominator: "totalClicks",
        },
        qualifiedConversions: qualifiedConversionRuleApproved ? paidOrders : null,
        qualifiedConversionsUnavailableReason: qualifiedConversionRuleApproved
          ? null
          : "Qualified paid conversions require formal approval of attribution priority, lookback window, and renewal policies (POL-006..POL-009).",
      },
      couponPerformance: {
        assignedCount: couponItems.length,
        activeCount: couponItems.filter((c) => c.status === "active").length,
        expiredCount: couponItems.filter((c) => c.status === "expired").length,
        pausedOrInactiveCount: couponItems.filter(
          (c) => c.status !== "active" && c.status !== "expired"
        ).length,
        totalTimesRedeemedLifetime: couponItems.reduce(
          (sum, c) => sum + c.timesRedeemedLifetime,
          0
        ),
        periodUsageCount: couponItems.reduce((sum, c) => sum + c.periodRedemptions, 0),
        periodConfirmedPaidUsageCount: couponItems.reduce(
          (sum, c) => sum + c.periodConfirmedPaidRedemptions,
          0
        ),
        periodRefundedOrCancelledCount: couponItems.reduce(
          (sum, c) => sum + c.periodRefundedOrCancelledRedemptions,
          0
        ),
        items: couponItems,
      },
      orderActivity: {
        recordedAttributedPayments: Number(ordersRow.recorded_attributed_payments || 0),
        paidOrders,
        refundedOrCancelledOrders: Number(ordersRow.refunded_or_cancelled_orders || 0),
        pendingOrFailedOrders: Number(ordersRow.pending_or_failed_orders || 0),
        bySource: {
          partnerCoupon: Number(ordersRow.source_partner_coupon || 0),
          referralAttribution: Number(ordersRow.source_referral_attribution || 0),
          directAssignment: Number(ordersRow.source_direct_assignment || 0),
        },
      },
      trends: (trendsRes.rows || []).map((row: any) => ({
        bucket: String(row.bucket),
        clicks: Number(row.clicks || 0),
        uniqueVisitors: Number(row.unique_visitors || 0),
        attributedSignups: Number(row.attributed_signups || 0),
        couponRedemptions: Number(row.coupon_redemptions || 0),
        paidAttributedOrders: Number(row.paid_attributed_orders || 0),
        refundedOrCancelledOrders: Number(row.refunded_or_cancelled_orders || 0),
      })),
    };
  }

  private static buildUnavailableSummary(params: {
    partnerId: string;
    assignedCouponsCount: number;
    dateRange: ResolvedAnalyticsWindow;
    referralTrackingReady: boolean;
    couponUsageReady: boolean;
    paymentAttributionReady: boolean;
    commissionPolicyApproved: boolean;
    qualifiedConversionRuleApproved: boolean;
    missingElements: string[];
    statusReason: string;
  }): PartnerAnalyticsSummaryResponse {
    return {
      partnerId: params.partnerId,
      assignedCouponsCount: params.assignedCouponsCount,
      totalAttributedOrders: 0,
      lifetimeEarnedPaise: null,
      pendingEarningsPaise: null,
      paidEarningsPaise: null,
      attributionOperational: false,
      earningsOperational: false,
      dateRange: params.dateRange,
      readiness: {
        referralTrackingReady: params.referralTrackingReady,
        couponUsageReady: params.couponUsageReady,
        paymentAttributionReady: params.paymentAttributionReady,
        commissionPolicyApproved: params.commissionPolicyApproved,
        qualifiedConversionRuleApproved: params.qualifiedConversionRuleApproved,
        missingElements: params.missingElements,
        policyBlockers: params.commissionPolicyApproved ? [] : [...POLICY_APPROVAL_BLOCKERS],
        statusReason: params.statusReason,
      },
      referralFunnel: {
        totalClicks: 0,
        uniqueVisitors: null,
        duplicateClicks: null,
        attributedSignups: 0,
        pendingAttributions: 0,
        invalidOrRevokedAttributions: 0,
        clickToSignupRatePercent: null,
        uniqueVisitorToSignupRatePercent: null,
        conversionRateFormula: {
          numerator: "attributedSignups",
          denominator: "totalClicks",
        },
        qualifiedConversions: null,
        qualifiedConversionsUnavailableReason:
          "Attribution database schema or policies are incomplete in this environment.",
      },
      couponPerformance: {
        assignedCount: 0,
        activeCount: 0,
        expiredCount: 0,
        pausedOrInactiveCount: 0,
        totalTimesRedeemedLifetime: 0,
        periodUsageCount: 0,
        periodConfirmedPaidUsageCount: 0,
        periodRefundedOrCancelledCount: 0,
        items: [],
      },
      orderActivity: {
        recordedAttributedPayments: 0,
        paidOrders: 0,
        refundedOrCancelledOrders: 0,
        pendingOrFailedOrders: 0,
        bySource: {
          partnerCoupon: 0,
          referralAttribution: 0,
          directAssignment: 0,
        },
      },
      trends: [],
    };
  }
}
