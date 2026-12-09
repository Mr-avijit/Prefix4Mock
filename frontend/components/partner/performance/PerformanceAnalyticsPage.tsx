"use client";

import React from "react";
import { AlertCircle, Lock, RefreshCw } from "lucide-react";

import PerformanceHeader from "./PerformanceHeader";
import PerformanceKpiGrid from "./PerformanceKpiGrid";
import ReferralPerformanceChart from "./ReferralPerformanceChart";
import ConversionFunnelCard from "./ConversionFunnelCard";
import SignupTrendsCard from "./SignupTrendsCard";
import TopPerformingCouponsCard from "./TopPerformingCouponsCard";
import AttributionInsightsCard from "./AttributionInsightsCard";
import PerformanceGovernanceNotice from "./PerformanceGovernanceNotice";
import { PerformancePageSkeleton } from "./skeletons";
import { formatUtcDateRangeLabel } from "./performanceUtils";

import type {
  PartnerAnalyticsGroupBy,
  PartnerAnalyticsRange,
  PartnerCouponData,
  PartnerPerformanceSummaryData,
  PartnerProfileData,
} from "../dashboard/types";

export interface PerformanceAnalyticsPageProps {
  partner: PartnerProfileData | null;
  coupons: PartnerCouponData[];
  performanceSummary: PartnerPerformanceSummaryData | null;
  loading?: boolean;
  error?: string | null;
  range: PartnerAnalyticsRange;
  groupBy: PartnerAnalyticsGroupBy;
  lastUpdatedAt?: Date | null;
  customFrom?: string;
  customTo?: string;
  onRangeChange: (nextRange: PartnerAnalyticsRange) => void;
  onCustomRangeApply?: (from: string, to: string) => void;
  onGroupByChange: (nextGroupBy: PartnerAnalyticsGroupBy) => void;
  onRetry: () => void;
  onNavigateCoupons?: () => void;
}

export default function PerformanceAnalyticsPage({
  partner,
  coupons,
  performanceSummary,
  loading = false,
  error = null,
  range,
  groupBy,
  lastUpdatedAt = null,
  customFrom,
  customTo,
  onRangeChange,
  onCustomRangeApply,
  onGroupByChange,
  onRetry,
  onNavigateCoupons,
}: PerformanceAnalyticsPageProps) {
  if (error) {
    return (
      <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-7 py-6">
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-[#18121B] p-6 sm:p-8 text-center space-y-3"
        >
          <AlertCircle
            className="w-8 h-8 text-rose-500 dark:text-rose-400 mx-auto"
            aria-hidden="true"
          />
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
            Unable to load partner performance analytics
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#9AA6BF] max-w-md mx-auto">
            {error}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-[#F4F5FA] bg-white dark:bg-[#12182A] hover:bg-slate-100 dark:hover:bg-[#182038] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-xl transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry Analytics Request</span>
          </button>
        </div>
      </div>
    );
  }

  // Initial / full-window skeleton loading (compatible with P5 loading check)
  if (loading && !performanceSummary) {
    return (
      <div className="space-y-2">
        <span className="sr-only">
          Aggregating partner funnel, coupon, and payment telemetry...
        </span>
        <PerformancePageSkeleton />
      </div>
    );
  }

  const attributionOperational = Boolean(performanceSummary?.attributionOperational);
  const readiness = performanceSummary?.readiness;
  const trends = performanceSummary?.trends || [];
  const couponItems = performanceSummary?.couponPerformance?.items || [];
  const windowLabel = formatUtcDateRangeLabel(performanceSummary);

  return (
    <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-5">
      {/* 1. Header + Range Controls */}
      <PerformanceHeader
        performanceSummary={performanceSummary}
        range={range}
        groupBy={groupBy}
        loading={loading}
        lastUpdatedAt={lastUpdatedAt}
        customFrom={customFrom}
        customTo={customTo}
        onRangeChange={onRangeChange}
        onCustomRangeApply={onCustomRangeApply}
        onGroupByChange={onGroupByChange}
        onRefresh={onRetry}
      />

      {/* Unavailable Schema Notice */}
      {!attributionOperational && (
        <div className="rounded-2xl border border-amber-300/80 dark:border-[rgba(231,169,39,0.35)] bg-amber-50 dark:bg-[#211A10] p-4 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
          <Lock
            className="w-4 h-4 text-amber-600 dark:text-[#E7A927] shrink-0 mt-0.5"
            aria-hidden="true"
          />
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

      {/* 2. KPI Summary Cards */}
      <PerformanceKpiGrid performanceSummary={performanceSummary} coupons={coupons} />

      {/* 3. Main Charts Row: Referral Performance Line Chart + Conversion Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <div className="lg:col-span-7 min-w-0">
          <ReferralPerformanceChart
            trends={trends}
            groupBy={groupBy}
            windowLabel={windowLabel}
          />
        </div>
        <div className="lg:col-span-5 min-w-0">
          <ConversionFunnelCard performanceSummary={performanceSummary} />
        </div>
      </div>

      {/* 4. Secondary Row: Signup Trends Bar Chart + Top Performing Coupons Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <div className="lg:col-span-6 min-w-0">
          <SignupTrendsCard trends={trends} groupBy={groupBy} />
        </div>
        <div className="lg:col-span-6 min-w-0">
          <TopPerformingCouponsCard
            items={couponItems}
            onNavigateCoupons={onNavigateCoupons}
          />
        </div>
      </div>

      {/* 5. Attribution Insights */}
      <AttributionInsightsCard performanceSummary={performanceSummary} />

      {/* 6. Governance & Telemetry Boundary */}
      <PerformanceGovernanceNotice
        partner={partner}
        performanceSummary={performanceSummary}
      />
    </div>
  );
}
