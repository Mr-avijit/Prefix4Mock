import type {
  PartnerAnalyticsCouponItem,
  PartnerAnalyticsGroupBy,
  PartnerPerformanceSummaryData,
  PartnerAnalyticsTrendBucket,
} from "../dashboard/types";

export function formatUtcDateRangeLabel(
  performanceSummary: PartnerPerformanceSummaryData | null
): string {
  const dr = performanceSummary?.dateRange;
  if (!dr) return "Last 30 days (UTC)";
  const endDisplay = dr.endAt ? dr.endAt.slice(0, 10) : "";
  if (!dr.startAt) return `All recorded history through ${endDisplay} (UTC)`;
  return `${dr.startAt.slice(0, 10)} to ${endDisplay} (UTC)`;
}

export function formatLastUpdatedUtcLabel(
  performanceSummary: PartnerPerformanceSummaryData | null,
  lastUpdatedAt?: Date | null
): string | null {
  if (lastUpdatedAt && !Number.isNaN(lastUpdatedAt.getTime())) {
    return lastUpdatedAt.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  const serverEnd = performanceSummary?.dateRange?.endAt;
  if (serverEnd) {
    return `${serverEnd.slice(0, 10)} (UTC window)`;
  }
  return null;
}

export function formatBucketShortLabel(bucket: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(bucket)) {
    const [y, m, d] = bucket.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  }
  if (/^\d{4}-\d{2}$/.test(bucket)) {
    const [y, m] = bucket.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, 1));
    return dt.toLocaleDateString("en-US", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    });
  }
  return bucket;
}

export interface AggregatedSignupTrendBar {
  key: string;
  label: string;
  rangeDescription: string;
  signups: number;
  clicks: number;
}

/**
 * Groups verified daily trend buckets into non-overlapping 7-day UTC blocks
 * (anchored at Monday UTC) or preserves monthly buckets directly when groupBy === "month".
 * Never fabricates synthetic buckets when trends is empty.
 */
export function aggregateSignupTrendsBars(
  trends: PartnerAnalyticsTrendBucket[],
  groupBy: PartnerAnalyticsGroupBy
): AggregatedSignupTrendBar[] {
  if (!trends || trends.length === 0) return [];

  if (groupBy === "month") {
    return trends.map((t) => ({
      key: t.bucket,
      label: formatBucketShortLabel(t.bucket),
      rangeDescription: `${t.bucket} (UTC)`,
      signups: t.attributedSignups,
      clicks: t.clicks,
    }));
  }

  const weekMap = new Map<
    string,
    { startMs: number; minBucket: string; maxBucket: string; signups: number; clicks: number }
  >();

  for (const row of trends) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.bucket)) {
      const existing = weekMap.get(row.bucket);
      if (existing) {
        existing.signups += row.attributedSignups;
        existing.clicks += row.clicks;
      } else {
        weekMap.set(row.bucket, {
          startMs: 0,
          minBucket: row.bucket,
          maxBucket: row.bucket,
          signups: row.attributedSignups,
          clicks: row.clicks,
        });
      }
      continue;
    }

    const [y, m, d] = row.bucket.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dayOfWeek = dt.getUTCDay(); // 0 Sun .. 6 Sat
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const mondayMs = dt.getTime() + mondayOffset * 24 * 60 * 60 * 1000;
    const mondayKey = new Date(mondayMs).toISOString().slice(0, 10);

    const existing = weekMap.get(mondayKey);
    if (existing) {
      existing.signups += row.attributedSignups;
      existing.clicks += row.clicks;
      if (row.bucket < existing.minBucket) existing.minBucket = row.bucket;
      if (row.bucket > existing.maxBucket) existing.maxBucket = row.bucket;
    } else {
      weekMap.set(mondayKey, {
        startMs: mondayMs,
        minBucket: row.bucket,
        maxBucket: row.bucket,
        signups: row.attributedSignups,
        clicks: row.clicks,
      });
    }
  }

  return Array.from(weekMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, grp]) => {
      const shortStart = formatBucketShortLabel(grp.minBucket);
      const shortEnd = formatBucketShortLabel(grp.maxBucket);
      const label =
        grp.minBucket === grp.maxBucket ? shortStart : `${shortStart} – ${shortEnd}`;
      const rangeDescription =
        grp.minBucket === grp.maxBucket
          ? `${grp.minBucket} (UTC)`
          : `${grp.minBucket} to ${grp.maxBucket} (UTC)`;
      return {
        key,
        label,
        rangeDescription,
        signups: grp.signups,
        clicks: grp.clicks,
      };
    });
}

export interface VerifiedAttributionInsight {
  id: string;
  kind: "source" | "peak" | "repeat";
  title: string;
  summary: string;
}

/**
 * Derives insights strictly from verified backend fields.
 * Omits any insight category whose underlying evidence does not exist.
 */
export function buildAttributionInsights(
  summary: PartnerPerformanceSummaryData | null
): VerifiedAttributionInsight[] {
  if (!summary || !summary.attributionOperational) return [];

  const insights: VerifiedAttributionInsight[] = [];
  const orders = summary.orderActivity;
  const trends = summary.trends || [];
  const funnel = summary.referralFunnel;

  // 1. Verified Payment Attribution Source (only when attributed payments exist)
  if (orders && orders.recordedAttributedPayments > 0 && orders.bySource) {
    const candidates: Array<{ label: string; count: number }> = [
      { label: "Partner Coupon Checkout", count: orders.bySource.partnerCoupon },
      { label: "Referral Signup Attribution", count: orders.bySource.referralAttribution },
      { label: "Direct Assignment", count: orders.bySource.directAssignment },
    ].sort((a, b) => b.count - a.count);

    const top = candidates[0];
    if (top && top.count > 0) {
      const sharePct = Math.round((top.count / orders.recordedAttributedPayments) * 100);
      insights.push({
        id: "payment-source",
        kind: "source",
        title: "Top payment attribution channel",
        summary: `${top.label} (${sharePct}% of ${orders.recordedAttributedPayments} recorded orders)`,
      });
    }
  }

  // 2. Peak Signup Bucket (only when at least 1 signup exists in trend buckets)
  const peakSignupBucket = trends
    .filter((t) => t.attributedSignups > 0)
    .sort((a, b) => b.attributedSignups - a.attributedSignups)[0];

  if (peakSignupBucket) {
    const bucketRate =
      peakSignupBucket.clicks > 0
        ? `${((peakSignupBucket.attributedSignups / peakSignupBucket.clicks) * 100).toFixed(2)}% — `
        : "";
    insights.push({
      id: "peak-conversion",
      kind: "peak",
      title: "Highest signup bucket (UTC)",
      summary: `${formatBucketShortLabel(peakSignupBucket.bucket)} — ${bucketRate}${peakSignupBucket.attributedSignups} signup${peakSignupBucket.attributedSignups === 1 ? "" : "s"}`,
    });
  }

  // 3. Repeat-Session Click Share (from duplicateClicks = totalClicks - uniqueVisitors)
  if (
    funnel &&
    funnel.totalClicks > 0 &&
    funnel.duplicateClicks !== null &&
    funnel.duplicateClicks !== undefined
  ) {
    const repeatPct = ((funnel.duplicateClicks / funnel.totalClicks) * 100).toFixed(1);
    insights.push({
      id: "repeat-clicks",
      kind: "repeat",
      title: "Repeat-session click share",
      summary: `${repeatPct}% of clicks (${funnel.duplicateClicks} repeat out of ${funnel.totalClicks} total)`,
    });
  }

  return insights;
}

export function formatAnalyticsCouponDiscount(item: PartnerAnalyticsCouponItem): string {
  if (item.discountType === "percentage") {
    return `${item.discountValue}% OFF`;
  }
  if (item.discountValue > 0) {
    return `₹${(item.discountValue / 100).toFixed(0)} OFF`;
  }
  return "PROMO";
}
