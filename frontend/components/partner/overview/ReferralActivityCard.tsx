"use client";

import React from "react";
import { BarChart3, Calendar, AlertCircle, RefreshCw } from "lucide-react";
import ReferralActivityEmptyState from "./ReferralActivityEmptyState";
import {
  PartnerAnalyticsRange,
  PartnerAnalyticsTrendBucket,
} from "../dashboard/types";

interface ReferralActivityCardProps {
  trends?: PartnerAnalyticsTrendBucket[];
  range: PartnerAnalyticsRange;
  onRangeChange: (nextRange: PartnerAnalyticsRange) => void;
  analyticsLoading?: boolean;
  analyticsError?: string | null;
  onRetry?: () => void;
}

const RANGE_OPTIONS: Array<{ value: PartnerAnalyticsRange; label: string }> = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "all", label: "All time" },
];

export default function ReferralActivityCard({
  trends = [],
  range,
  onRangeChange,
  analyticsLoading = false,
  analyticsError = null,
  onRetry,
}: ReferralActivityCardProps) {
  const hasRealActivity = trends.some(
    (b) => (b.clicks || 0) > 0 || (b.attributedSignups || 0) > 0
  );

  const rawMax = Math.max(
    4,
    ...trends.map((t) => Math.max(t.clicks || 0, t.attributedSignups || 0))
  );
  const maxStep = Math.ceil(rawMax / 4) * 4;
  const yTicks = [maxStep, (maxStep * 3) / 4, maxStep / 2, maxStep / 4, 0];

  const displayBuckets = trends.slice(-14);

  return (
    <section
      aria-label="Referral Activity"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] hover:border-purple-400/60 dark:hover:border-[rgba(139,53,245,0.28)] bg-white dark:bg-[#101626] p-4 sm:p-6 flex flex-col justify-between min-h-[320px] shadow-xs dark:shadow-none transition-colors duration-200 motion-reduce:transition-none"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            aria-hidden="true"
            className="w-8 h-8 rounded-lg bg-purple-50 border border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF] flex items-center justify-center shrink-0 mt-0.5"
          >
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA] leading-snug">
              Referral Activity
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
              Track your referral clicks and attributed signups over time.
            </p>
          </div>
        </div>

        {/* Date Range Selector matching compact dropdown appearance */}
        <div className="relative inline-flex items-center shrink-0 self-start sm:self-auto">
          <Calendar
            aria-hidden="true"
            className="w-3.5 h-3.5 text-slate-500 dark:text-[#9AA6BF] absolute left-3 pointer-events-none"
          />
          <select
            aria-label="Referral activity date range"
            disabled={analyticsLoading}
            value={range}
            onChange={(e) => onRangeChange(e.target.value as PartnerAnalyticsRange)}
            className="appearance-none h-9 pl-8 pr-8 rounded-xl bg-slate-50 border border-slate-200 hover:border-purple-400/60 text-slate-800 dark:bg-[#12182A] dark:border-[rgba(148,163,184,0.18)] dark:hover:border-[rgba(139,53,245,0.35)] text-xs font-medium dark:text-[#F4F5FA] outline-none focus:ring-2 focus:ring-[#8B35F5]/40 transition-colors cursor-pointer disabled:opacity-50"
          >
            {RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-white text-slate-900 dark:bg-[#101626] dark:text-[#F4F5FA]">
                {opt.label}
              </option>
            ))}
          </select>
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="w-4 h-4 text-slate-500 dark:text-[#9AA6BF] absolute right-2.5 pointer-events-none"
          >
            <path
              fillRule="evenodd"
              d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
              clipRule="evenodd"
            />
          </svg>
        </div>
      </div>

      {/* Body: Error | Real Data Bars | Honest Empty State */}
      <div className="mt-5 flex-1 flex flex-col">
        {analyticsError ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 space-y-2.5">
            <AlertCircle className="w-6 h-6 text-rose-500 dark:text-rose-400" />
            <p className="text-xs text-slate-600 dark:text-[#9AA6BF] max-w-xs">{analyticsError}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800 hover:border-purple-400 dark:bg-[#12182A] dark:border-[rgba(148,163,184,0.18)] dark:text-[#F4F5FA] dark:hover:border-[#8B35F5]/40 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            )}
          </div>
        ) : !hasRealActivity ? (
          <ReferralActivityEmptyState />
        ) : (
          <div className="flex-1 flex flex-col justify-between pt-2 space-y-3">
            {/* Legend */}
            <div className="flex items-center justify-end gap-4 text-[11px] text-slate-600 dark:text-[#9AA6BF]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#8B35F5]" aria-hidden="true" />
                <span>Clicks</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#10C997]" aria-hidden="true" />
                <span>Signups</span>
              </span>
            </div>

            {/* Real Activity Plot */}
            <div className="relative h-[190px] flex">
              {/* Y-Axis Labels */}
              <div className="flex flex-col justify-between pr-3 py-0.5 text-[11px] font-medium text-slate-400 dark:text-[#68758F] tabular-nums text-right shrink-0">
                {yTicks.map((tick) => (
                  <span key={tick}>{tick}</span>
                ))}
              </div>

              {/* Grid + Bars */}
              <div className="relative flex-1 min-w-0 flex items-end gap-1.5 sm:gap-2 pb-1">
                {/* Horizontal gridlines */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 flex flex-col justify-between pointer-events-none"
                >
                  {yTicks.map((tick) => (
                    <div
                      key={tick}
                      className="border-b border-dashed border-slate-200 dark:border-[rgba(148,163,184,0.12)] w-full"
                    />
                  ))}
                </div>

                {displayBuckets.map((item) => {
                  const clickH = Math.max(
                    item.clicks > 0 ? 6 : 0,
                    Math.round((item.clicks / maxStep) * 100)
                  );
                  const signupH = Math.max(
                    item.attributedSignups > 0 ? 6 : 0,
                    Math.round((item.attributedSignups / maxStep) * 100)
                  );

                  return (
                    <div
                      key={item.bucket}
                      className="relative z-10 flex-1 min-w-0 h-full flex flex-col justify-end items-center group"
                      title={`${item.bucket}: ${item.clicks} clicks, ${item.attributedSignups} signups`}
                    >
                      <div className="w-full max-w-[26px] h-full flex items-end justify-center gap-1">
                        <div
                          style={{ height: `${clickH}%` }}
                          className="w-2.5 rounded-t bg-[#8B35F5] group-hover:bg-[#7A28E2] dark:group-hover:bg-[#B66BFF] transition-all duration-200 motion-reduce:transition-none"
                        />
                        <div
                          style={{ height: `${signupH}%` }}
                          className="w-2.5 rounded-t bg-[#10C997] group-hover:opacity-90 transition-all duration-200 motion-reduce:transition-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* X-Axis Labels */}
            <div className="flex justify-between pl-7 text-[10px] text-slate-500 dark:text-[#68758F] tabular-nums">
              <span>{displayBuckets[0]?.bucket || ""}</span>
              {displayBuckets.length > 2 && (
                <span>{displayBuckets[Math.floor(displayBuckets.length / 2)]?.bucket}</span>
              )}
              <span>{displayBuckets[displayBuckets.length - 1]?.bucket || ""}</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
