"use client";

import React from "react";
import { MousePointerClick, Users, TrendingUp, Ticket } from "lucide-react";
import type { PartnerCouponData, PartnerPerformanceSummaryData } from "../dashboard/types";

interface PerformanceKpiGridProps {
  performanceSummary: PartnerPerformanceSummaryData | null;
  coupons: PartnerCouponData[];
}

export default function PerformanceKpiGrid({
  performanceSummary,
  coupons,
}: PerformanceKpiGridProps) {
  const attributionOperational = Boolean(performanceSummary?.attributionOperational);
  const funnel = performanceSummary?.referralFunnel;
  const couponStats = performanceSummary?.couponPerformance;

  const totalClicksDisplay: string | number = attributionOperational
    ? funnel?.totalClicks ?? 0
    : "—";

  const attributedSignupsDisplay: string | number = attributionOperational
    ? funnel?.attributedSignups ?? 0
    : "—";

  const conversionRateDisplay =
    attributionOperational &&
    funnel?.clickToSignupRatePercent !== null &&
    funnel?.clickToSignupRatePercent !== undefined
      ? `${funnel.clickToSignupRatePercent}%`
      : "—";

  const activeCouponsCount =
    couponStats?.activeCount ??
    coupons.filter((c) => (c.coupon_status || "active").toLowerCase() === "active").length;

  const totalCouponRedemptions =
    couponStats?.totalTimesRedeemedLifetime ??
    coupons.reduce((sum, c) => sum + (Number(c.times_redeemed) || 0), 0);

  return (
    <section
      aria-label="Performance KPI Summary"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
    >
      {/* 1. Referral Clicks */}
      <div className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-5 space-y-2.5 shadow-xs dark:shadow-none">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              aria-hidden="true"
              className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF] flex items-center justify-center shrink-0"
            >
              <MousePointerClick className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-medium text-slate-600 dark:text-[#9AA6BF] leading-tight">
                Referral Clicks
              </span>
              <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F4F5FA] leading-tight mt-0.5 tabular-nums">
                {totalClicksDisplay}
              </div>
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-[#68758F] leading-snug">
          {attributionOperational && funnel?.duplicateClicks !== null && funnel?.duplicateClicks !== undefined
            ? `${funnel.duplicateClicks} repeat session clicks in window`
            : "Authoritative click event log"}
        </p>
      </div>

      {/* 2. Attributed Signups */}
      <div className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-5 space-y-2.5 shadow-xs dark:shadow-none">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              aria-hidden="true"
              className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 dark:bg-[rgba(16,201,151,0.12)] dark:border-[rgba(16,201,151,0.28)] dark:text-[#10C997] flex items-center justify-center shrink-0"
            >
              <Users className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-medium text-slate-600 dark:text-[#9AA6BF] leading-tight">
                Attributed Signups
              </span>
              <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F4F5FA] leading-tight mt-0.5 tabular-nums">
                {attributedSignupsDisplay}
              </div>
            </div>
          </div>
        </div>
        <div className="text-[11px] text-slate-500 dark:text-[#68758F] leading-snug space-y-0.5">
          <div>
            Unique Visitors:{" "}
            <strong className="text-slate-800 dark:text-[#9AA6BF]">
              {attributionOperational && funnel?.uniqueVisitors !== null && funnel?.uniqueVisitors !== undefined
                ? funnel.uniqueVisitors
                : "—"}
            </strong>
          </div>
          {((funnel?.pendingAttributions ?? 0) > 0 || (funnel?.invalidOrRevokedAttributions ?? 0) > 0) && (
            <div className="text-[10px] text-amber-700 dark:text-[#E7A927]">
              Pending: {funnel?.pendingAttributions ?? 0} • Invalid/Revoked:{" "}
              {funnel?.invalidOrRevokedAttributions ?? 0}
            </div>
          )}
        </div>
      </div>

      {/* 3. Conversion Rate */}
      <div className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-5 space-y-2.5 shadow-xs dark:shadow-none">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              aria-hidden="true"
              className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 text-sky-600 dark:bg-[rgba(22,199,232,0.12)] dark:border-[rgba(22,199,232,0.28)] dark:text-[#16C7E8] flex items-center justify-center shrink-0"
            >
              <TrendingUp className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-medium text-slate-600 dark:text-[#9AA6BF] leading-tight">
                Conversion Rate
              </span>
              <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F4F5FA] leading-tight mt-0.5 tabular-nums">
                {conversionRateDisplay}
              </div>
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-[#68758F] leading-snug">
          Formula: attributedSignups ÷ totalClicks
        </p>
      </div>

      {/* 4. Active Coupons */}
      <div className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-5 space-y-2.5 shadow-xs dark:shadow-none">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              aria-hidden="true"
              className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF] flex items-center justify-center shrink-0"
            >
              <Ticket className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-medium text-slate-600 dark:text-[#9AA6BF] leading-tight">
                Active Coupons
              </span>
              <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F4F5FA] leading-tight mt-0.5 tabular-nums">
                {activeCouponsCount}
              </div>
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-[#68758F] leading-snug">
          {totalCouponRedemptions} redemptions (total)
        </p>
      </div>
    </section>
  );
}
