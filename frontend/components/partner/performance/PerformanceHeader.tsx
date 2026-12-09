"use client";

import React, { useState } from "react";
import { Calendar, RefreshCw, Clock } from "lucide-react";
import type {
  PartnerAnalyticsGroupBy,
  PartnerAnalyticsRange,
  PartnerPerformanceSummaryData,
} from "../dashboard/types";
import {
  formatLastUpdatedUtcLabel,
  formatUtcDateRangeLabel,
} from "./performanceUtils";

interface PerformanceHeaderProps {
  performanceSummary: PartnerPerformanceSummaryData | null;
  range: PartnerAnalyticsRange;
  groupBy: PartnerAnalyticsGroupBy;
  loading?: boolean;
  lastUpdatedAt?: Date | null;
  customFrom?: string;
  customTo?: string;
  onRangeChange: (nextRange: PartnerAnalyticsRange) => void;
  onCustomRangeApply?: (from: string, to: string) => void;
  onGroupByChange: (nextGroupBy: PartnerAnalyticsGroupBy) => void;
  onRefresh: () => void;
}

const PRESET_OPTIONS: Array<{ value: PartnerAnalyticsRange; label: string }> = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "all", label: "All time" },
];

function getDefaultCustomDates(): { from: string; to: string } {
  const today = new Date();
  const to = today.toISOString().slice(0, 10);
  const fromDate = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000);
  return { from: fromDate.toISOString().slice(0, 10), to };
}

export default function PerformanceHeader({
  performanceSummary,
  range,
  groupBy,
  loading = false,
  lastUpdatedAt = null,
  customFrom,
  customTo,
  onRangeChange,
  onCustomRangeApply,
  onGroupByChange,
  onRefresh,
}: PerformanceHeaderProps) {
  const isCustomActive = performanceSummary?.dateRange?.preset === "custom";
  const [showCustomPicker, setShowCustomPicker] = useState(isCustomActive);
  const defaults = getDefaultCustomDates();
  const [fromInput, setFromInput] = useState(customFrom || defaults.from);
  const [toInput, setToInput] = useState(customTo || defaults.to);
  const [customError, setCustomError] = useState<string | null>(null);

  const lastUpdatedText = formatLastUpdatedUtcLabel(performanceSummary, lastUpdatedAt);
  const activeUtcWindow = formatUtcDateRangeLabel(performanceSummary);

  const handleApplyCustom = () => {
    if (!fromInput || !toInput) {
      setCustomError("Select both start and end UTC dates.");
      return;
    }
    if (fromInput > toInput) {
      setCustomError("Start date cannot be after end date.");
      return;
    }
    setCustomError(null);
    onCustomRangeApply?.(fromInput, toInput);
  };

  return (
    <section
      aria-label="Performance Analytics Header"
      className="space-y-3.5"
    >
      {/* Top Row: Heading + Last Updated */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-stretch gap-3 sm:gap-3.5 min-w-0">
          <div
            aria-hidden="true"
            className="w-1 rounded-full bg-purple-600 dark:bg-[#8B35F5] shrink-0 self-stretch"
          />
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl lg:text-[26px] font-bold tracking-tight text-slate-900 dark:text-[#F4F5FA] leading-tight">
              Performance Analytics
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-[#9AA6BF] mt-0.5">
              Understand your referral reach, conversions and partner activity.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:items-end gap-1 pl-4 sm:pl-0 shrink-0">
          {lastUpdatedText && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 bg-slate-50 text-slate-700 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#101626] dark:text-[#9AA6BF] text-[11px] font-medium w-fit">
              <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-[#9AA6BF]" aria-hidden="true" />
              <span>Last updated: {lastUpdatedText}</span>
            </div>
          )}
          <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#68758F]">
            <Calendar className="w-3 h-3" aria-hidden="true" />
            <span>{activeUtcWindow}</span>
          </div>
        </div>
      </div>

      {/* Controls Bar: Preset Range Pills + Custom Trigger + Granularity + Refresh */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Analytics date range">
          {PRESET_OPTIONS.map((opt) => {
            const active = !isCustomActive && !showCustomPicker && range === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={loading}
                onClick={() => {
                  setShowCustomPicker(false);
                  setCustomError(null);
                  onRangeChange(opt.value);
                }}
                aria-pressed={active}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                  active
                    ? "border-purple-300 bg-purple-50 text-purple-700 dark:border-[rgba(139,53,245,0.45)] dark:bg-[rgba(139,53,245,0.18)] dark:text-[#F4F5FA]"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[rgba(148,163,184,0.16)] dark:bg-[#101626] dark:text-[#9AA6BF] dark:hover:text-[#F4F5FA]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}

          {onCustomRangeApply && (
            <button
              type="button"
              disabled={loading}
              onClick={() => setShowCustomPicker((prev) => !prev)}
              aria-expanded={showCustomPicker}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                showCustomPicker || isCustomActive
                  ? "border-purple-300 bg-purple-50 text-purple-700 dark:border-[rgba(139,53,245,0.45)] dark:bg-[rgba(139,53,245,0.18)] dark:text-[#F4F5FA]"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[rgba(148,163,184,0.16)] dark:bg-[#101626] dark:text-[#9AA6BF] dark:hover:text-[#F4F5FA]"
              }`}
            >
              Custom range
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Trend grouping granularity"
            className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-[rgba(148,163,184,0.16)] dark:bg-[#0D1322]"
          >
            {(["day", "month"] as const).map((g) => (
              <button
                key={g}
                type="button"
                disabled={loading}
                onClick={() => onGroupByChange(g)}
                aria-pressed={groupBy === g}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                  groupBy === g
                    ? "bg-white text-purple-700 shadow-xs dark:bg-[rgba(139,53,245,0.22)] dark:text-[#B66BFF]"
                    : "text-slate-600 hover:text-slate-900 dark:text-[#9AA6BF] dark:hover:text-[#F4F5FA]"
                }`}
              >
                {g === "day" ? "Daily" : "Monthly"}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            aria-label="Refresh analytics"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#12182A] dark:text-[#F4F5FA] dark:hover:bg-[#182038] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Custom UTC Date Picker Drawer */}
      {showCustomPicker && onCustomRangeApply && (
        <div className="rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.16)] bg-white dark:bg-[#101626] p-3.5 flex flex-col sm:flex-row sm:items-end gap-3 text-xs">
          <div className="flex-1 space-y-1">
            <label htmlFor="analytics-from-date" className="block font-semibold text-slate-700 dark:text-[#9AA6BF]">
              From (UTC)
            </label>
            <input
              id="analytics-from-date"
              type="date"
              value={fromInput}
              onChange={(e) => setFromInput(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 dark:border-[rgba(148,163,184,0.2)] dark:bg-[#090D19] dark:text-[#F4F5FA]"
            />
          </div>
          <div className="flex-1 space-y-1">
            <label htmlFor="analytics-to-date" className="block font-semibold text-slate-700 dark:text-[#9AA6BF]">
              To (UTC)
            </label>
            <input
              id="analytics-to-date"
              type="date"
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 dark:border-[rgba(148,163,184,0.2)] dark:bg-[#090D19] dark:text-[#F4F5FA]"
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={handleApplyCustom}
            className="h-9 px-4 rounded-lg text-xs font-semibold text-white bg-[#8B35F5] hover:bg-[#7A28E2] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            Apply Range
          </button>
          {customError && <p className="text-rose-600 dark:text-rose-400 font-medium">{customError}</p>}
        </div>
      )}
    </section>
  );
}
