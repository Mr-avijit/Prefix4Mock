"use client";

import React from "react";
import {
  MousePointerClick,
  Users,
  Ticket,
  TrendingUp,
  Info,
  Lock,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Calendar,
  Loader2,
  ShoppingBag,
  RotateCcw,
} from "lucide-react";
import {
  PartnerAnalyticsGroupBy,
  PartnerAnalyticsRange,
  PartnerCouponData,
  PartnerPerformanceSummaryData,
  PartnerProfileData,
} from "./types";

interface PartnerPerformanceTabProps {
  partner: PartnerProfileData | null;
  coupons: PartnerCouponData[];
  performanceSummary: PartnerPerformanceSummaryData | null;
  loading?: boolean;
  error?: string | null;
  range: PartnerAnalyticsRange;
  groupBy: PartnerAnalyticsGroupBy;
  onRangeChange: (nextRange: PartnerAnalyticsRange) => void;
  onGroupByChange: (nextGroupBy: PartnerAnalyticsGroupBy) => void;
  onRetry: () => void;
}

const RANGE_OPTIONS: Array<{ value: PartnerAnalyticsRange; label: string }> = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "all", label: "All time" },
];

function formatUtcDateRangeLabel(performanceSummary: PartnerPerformanceSummaryData | null): string {
  const dr = performanceSummary?.dateRange;
  if (!dr) return "Last 30 days (UTC)";
  const endDisplay = dr.endAt ? dr.endAt.slice(0, 10) : "";
  if (!dr.startAt) return `All recorded history through ${endDisplay} (UTC)`;
  return `${dr.startAt.slice(0, 10)} to ${endDisplay} (UTC)`;
}

export default function PartnerPerformanceTab({
  partner,
  coupons,
  performanceSummary,
  loading = false,
  error = null,
  range,
  groupBy,
  onRangeChange,
  onGroupByChange,
  onRetry,
}: PartnerPerformanceTabProps) {
  if (error) {
    return (
      <div className="p-8 text-center border border-destructive/20 rounded-2xl bg-destructive/5 space-y-3">
        <AlertCircle className="w-8 h-8 text-destructive mx-auto" />
        <h3 className="text-sm font-bold text-destructive">
          Unable to load partner performance analytics
        </h3>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-foreground bg-secondary hover:bg-muted rounded-xl border border-border cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Analytics Request</span>
        </button>
      </div>
    );
  }

  const funnel = performanceSummary?.referralFunnel;
  const couponStats = performanceSummary?.couponPerformance;
  const orderStats = performanceSummary?.orderActivity;
  const readiness = performanceSummary?.readiness;
  const trends = performanceSummary?.trends || [];
  const attributionOperational = Boolean(performanceSummary?.attributionOperational);

  const maxTrendActivity = Math.max(
    1,
    ...trends.map((t) =>
      Math.max(t.clicks, t.attributedSignups, t.couponRedemptions, t.paidAttributedOrders)
    )
  );

  return (
    <div className="space-y-6">
      {/* Toolbar: Date Range, Granularity & UTC Context */}
      <div className="p-4 rounded-2xl border border-border bg-card shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-purple-600" />
            <h2 className="text-sm font-bold text-foreground">
              Referral, Coupon &amp; Attribution Analytics
            </h2>
          </div>
          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
            <span>{formatUtcDateRangeLabel(performanceSummary)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Preset Range Selector */}
          <div
            role="group"
            aria-label="Analytics date range"
            className="inline-flex items-center rounded-xl border border-border bg-muted/40 p-0.5"
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={loading}
                onClick={() => onRangeChange(opt.value)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                  range === opt.value
                    ? "bg-background text-purple-600 dark:text-purple-400 shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* GroupBy Selector */}
          <div
            role="group"
            aria-label="Trend grouping granularity"
            className="inline-flex items-center rounded-xl border border-border bg-muted/40 p-0.5"
          >
            {(["day", "month"] as const).map((g) => (
              <button
                key={g}
                type="button"
                disabled={loading}
                onClick={() => onGroupByChange(g)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer capitalize disabled:opacity-50 ${
                  groupBy === g
                    ? "bg-background text-purple-600 dark:text-purple-400 shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {g}ly
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onRetry}
            aria-label="Refresh analytics"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-secondary hover:bg-muted text-foreground cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Loading State */}
      {loading && !performanceSummary ? (
        <div className="py-16 text-center border border-border rounded-2xl bg-card space-y-3">
          <Loader2 className="w-7 h-7 text-purple-600 animate-spin mx-auto" />
          <p className="text-xs text-muted-foreground">
            Aggregating partner funnel, coupon, and payment telemetry...
          </p>
        </div>
      ) : (
        <>
          {/* Unavailable Schema Notice */}
          {!attributionOperational && (
            <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold uppercase tracking-wider">
                  Attribution Pipeline Not Operational in Current Environment
                </div>
                <p className="leading-relaxed opacity-90">
                  {readiness?.statusReason ||
                    "Required database tables or schema readiness checks failed. Metrics are omitted rather than fabricated."}
                </p>
              </div>
            </div>
          )}

          {/* 1. Referral Funnel Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Total Clicks */}
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Total Referral Clicks</span>
                <MousePointerClick className="w-4 h-4 text-sky-600" />
              </div>
              <div className="text-2xl font-black text-foreground">
                {attributionOperational ? funnel?.totalClicks ?? 0 : "—"}
              </div>
              <p className="text-[11px] text-muted-foreground">
                {funnel?.duplicateClicks !== null && funnel?.duplicateClicks !== undefined
                  ? `${funnel.duplicateClicks} repeat session clicks in window`
                  : "Authoritative click event log"}
              </p>
            </div>

            {/* Unique Visitors */}
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Unique Visitors (Sessions)</span>
                <Users className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-2xl font-black text-foreground">
                {attributionOperational && funnel?.uniqueVisitors !== null
                  ? funnel?.uniqueVisitors
                  : "—"}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Distinct tracking sessions (COUNT DISTINCT visitor_session_id)
              </p>
            </div>

            {/* Attributed Signups */}
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Attributed Signups</span>
                <Users className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-black text-foreground">
                {attributionOperational ? funnel?.attributedSignups ?? 0 : "—"}
              </div>
              <div className="text-[11px] text-muted-foreground space-y-0.5">
                <div>
                  Click-to-Signup Rate:{" "}
                  <strong className="text-foreground">
                    {funnel?.clickToSignupRatePercent !== null &&
                    funnel?.clickToSignupRatePercent !== undefined
                      ? `${funnel.clickToSignupRatePercent}%`
                      : "—"}
                  </strong>
                </div>
                <div className="text-[10px]">
                  Formula: attributedSignups &divide; totalClicks
                </div>
                {((funnel?.pendingAttributions ?? 0) > 0 ||
                  (funnel?.invalidOrRevokedAttributions ?? 0) > 0) && (
                  <div className="text-[10px] text-amber-600 dark:text-amber-400">
                    Pending: {funnel?.pendingAttributions ?? 0} &bull; Invalid/Revoked:{" "}
                    {funnel?.invalidOrRevokedAttributions ?? 0}
                  </div>
                )}
              </div>
            </div>

            {/* Qualified Conversions (Policy Gated) */}
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Qualified Conversions</span>
                <Lock className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-lg font-black text-foreground">
                {funnel?.qualifiedConversions !== null &&
                funnel?.qualifiedConversions !== undefined
                  ? funnel.qualifiedConversions
                  : "Pending Policy"}
              </div>
              <p className="text-[11px] text-muted-foreground leading-snug">
                {funnel?.qualifiedConversionsUnavailableReason ||
                  "Qualified conversion count active under approved attribution policy."}
              </p>
            </div>
          </div>

          {/* 2. Factual Payment & Coupon Utilization Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Order & Refund Telemetry */}
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-purple-600" />
                  <span>Recorded Payment Attribution Telemetry</span>
                </h3>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-muted border border-border text-muted-foreground">
                  Non-Commission Facts
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">Paid Orders</span>
                  <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                    {orderStats?.paidOrders ?? 0}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">Refunded / Cancel</span>
                  <span className="text-lg font-black text-amber-600 dark:text-amber-400">
                    {orderStats?.refundedOrCancelledOrders ?? 0}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">Pending / Failed</span>
                  <span className="text-lg font-black text-muted-foreground">
                    {orderStats?.pendingOrFailedOrders ?? 0}
                  </span>
                </div>
              </div>

              <div className="text-[11px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 pt-1 border-t border-border/60">
                <span>
                  Coupon Attributed:{" "}
                  <strong className="text-foreground">
                    {orderStats?.bySource?.partnerCoupon ?? 0}
                  </strong>
                </span>
                <span>
                  Referral Attributed:{" "}
                  <strong className="text-foreground">
                    {orderStats?.bySource?.referralAttribution ?? 0}
                  </strong>
                </span>
                <span>
                  Direct Assignment:{" "}
                  <strong className="text-foreground">
                    {orderStats?.bySource?.directAssignment ?? 0}
                  </strong>
                </span>
              </div>
            </div>

            {/* Portfolio Coupon Summary */}
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-indigo-600" />
                  <span>Coupon Portfolio Summary</span>
                </h3>
                <span className="text-[10px] font-semibold text-muted-foreground">
                  {couponStats?.assignedCount ?? coupons.length} assigned
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">Active / Expired</span>
                  <span className="text-lg font-black text-foreground">
                    {couponStats?.activeCount ??
                      coupons.filter((c) => (c.coupon_status || "active") === "active").length}{" "}
                    <span className="text-xs font-semibold text-muted-foreground">
                      / {couponStats?.expiredCount ?? 0}
                    </span>
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">Period Paid Uses</span>
                  <span className="text-lg font-black text-foreground">
                    {couponStats?.periodConfirmedPaidUsageCount ?? 0}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">Lifetime Uses</span>
                  <span className="text-lg font-black text-purple-600 dark:text-purple-400">
                    {couponStats?.totalTimesRedeemedLifetime ??
                      coupons.reduce((s, c) => s + (Number(c.times_redeemed) || 0), 0)}
                  </span>
                </div>
              </div>

              {(couponStats?.periodRefundedOrCancelledCount ?? 0) > 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {couponStats?.periodRefundedOrCancelledCount} period coupon redemptions had a refunded or cancelled payment and are excluded from confirmed paid uses.
                  </span>
                </p>
              )}
            </div>
          </div>

          {/* 3. Trend Breakdown (Accessible CSS Bar Indicators + Structured Table; zero <svg> charts) */}
          <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  {groupBy === "month" ? "Monthly" : "Daily"} Activity Trend (UTC)
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Aggregated by UTC calendar buckets without cross-join duplication.
                </p>
              </div>
              <span className="text-[11px] font-mono text-muted-foreground">
                {trends.length} active bucket{trends.length === 1 ? "" : "s"}
              </span>
            </div>

            {trends.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <TrendingUp className="w-8 h-8 text-muted-foreground/40 mx-auto" />
                <p className="text-xs font-semibold text-foreground">
                  No activity recorded in this UTC window
                </p>
                <p className="text-[11px] text-muted-foreground max-w-md mx-auto">
                  Switch to a wider range such as Last 90 days or All time, or share your referral link and coupons to start capturing activity.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/40 border-b border-border text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Period (UTC)</th>
                      <th className="px-4 py-3">Clicks</th>
                      <th className="px-4 py-3">Unique Visitors</th>
                      <th className="px-4 py-3">Signups</th>
                      <th className="px-4 py-3">Coupon Uses</th>
                      <th className="px-4 py-3">Paid Orders</th>
                      <th className="px-4 py-3">Refunded</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {trends.map((row) => {
                      const clickPct = Math.round((row.clicks / maxTrendActivity) * 100);
                      return (
                        <tr key={row.bucket} className="hover:bg-muted/20">
                          <td className="px-4 py-2.5 font-mono font-semibold text-foreground">
                            {row.bucket}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className="w-8 font-semibold text-foreground">{row.clicks}</span>
                              <div className="w-20 h-1.5 rounded-full bg-muted overflow-hidden hidden sm:block">
                                <div
                                  className="h-full bg-sky-500 rounded-full"
                                  style={{ width: `${clickPct}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-muted-foreground">
                            {row.uniqueVisitors}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-emerald-600 dark:text-emerald-400">
                            {row.attributedSignups}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-purple-600 dark:text-purple-400">
                            {row.couponRedemptions}
                          </td>
                          <td className="px-4 py-2.5 text-foreground">{row.paidAttributedOrders}</td>
                          <td className="px-4 py-2.5 text-muted-foreground">
                            {row.refundedOrCancelledOrders}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 4. Per-Coupon Breakdown Table */}
          <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  Coupon Utilization &amp; Limit Breakdown
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Assigned coupons scoped strictly to {partner?.displayName || "your partner profile"}.
                </p>
              </div>
            </div>

            {!couponStats || couponStats.items.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No coupons assigned to your Partner account.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/40 border-b border-border text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Coupon</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Campaign</th>
                      <th className="px-4 py-3">Validity (UTC)</th>
                      <th className="px-4 py-3">Lifetime / Limit</th>
                      <th className="px-4 py-3">Period Paid</th>
                      <th className="px-4 py-3">Refunded</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {couponStats.items.map((item) => (
                      <tr key={item.couponId} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-mono font-bold text-foreground">
                          {item.couponCode}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                              item.status === "active"
                                ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                : "bg-muted text-muted-foreground border-border"
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {item.displayTitle || item.campaignName || "—"}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {item.startsAt || item.endsAt
                            ? `${item.startsAt ? item.startsAt.slice(0, 10) : "—"} to ${
                                item.endsAt ? item.endsAt.slice(0, 10) : "—"
                              }`
                            : "Standard"}
                        </td>
                        <td className="px-4 py-3 text-foreground font-medium">
                          {item.timesRedeemedLifetime}
                          {item.usageLimit ? ` / ${item.usageLimit}` : " / ∞"}
                          {item.utilizationPercent !== null
                            ? ` (${item.utilizationPercent}%)`
                            : ""}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-600 dark:text-emerald-400">
                          {item.periodConfirmedPaidRedemptions}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {item.periodRefundedOrCancelledRedemptions}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 5. Attribution Readiness & Earnings Separation Boundary (POL-019 / POL-025) */}
          <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Info className="w-4 h-4 text-purple-600" />
                <span>Attribution Readiness &amp; Commission Governance Boundary</span>
              </h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-muted text-muted-foreground border border-border">
                {attributionOperational ? (
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Lock className="w-3 h-3" />
                )}
                <span>
                  {attributionOperational ? "Telemetry Active" : "Schema Incomplete"}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-lg bg-muted/40 border border-border">
                Referral Tracking:{" "}
                <strong>{readiness?.referralTrackingReady ? "Ready" : "Unavailable"}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-muted/40 border border-border">
                Coupon Redemptions:{" "}
                <strong>{readiness?.couponUsageReady ? "Ready" : "Unavailable"}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-muted/40 border border-border">
                Payment Attribution:{" "}
                <strong>{readiness?.paymentAttributionReady ? "Ready" : "Unavailable"}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-200">
                Commission Policy:{" "}
                <strong>
                  {readiness?.commissionPolicyApproved ? "Approved" : "Pending Governance"}
                </strong>
              </span>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              Configured Share Rate:{" "}
              <strong className="text-foreground">
                {partner?.sharePercentage !== undefined
                  ? `${Number(partner.sharePercentage).toFixed(2)}%`
                  : "Configured"}
              </strong>
              .{" "}
              {readiness?.statusReason ||
                "Financial commission totals and payout eligibility remain locked until formal business policy approval (POL-001, POL-006, POL-007, POL-008, POL-009). Per POL-019 / POL-025, Partner commissions are strictly segregated from user_wallets."}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
