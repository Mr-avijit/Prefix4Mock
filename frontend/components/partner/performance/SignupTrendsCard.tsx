"use client";

import React, { useMemo, useState } from "react";
import { Calendar } from "lucide-react";
import type { PartnerAnalyticsGroupBy, PartnerAnalyticsTrendBucket } from "../dashboard/types";
import { aggregateSignupTrendsBars } from "./performanceUtils";

interface SignupTrendsCardProps {
  trends: PartnerAnalyticsTrendBucket[];
  groupBy: PartnerAnalyticsGroupBy;
}

export default function SignupTrendsCard({
  trends,
  groupBy,
}: SignupTrendsCardProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const bars = useMemo(
    () => aggregateSignupTrendsBars(trends, groupBy),
    [trends, groupBy]
  );

  const maxSignups = Math.max(1, ...bars.map((b) => b.signups));
  const yCeiling = Math.max(4, Math.ceil(maxSignups / 5) * 5);

  const hoveredBar = hoveredIdx !== null ? bars[hoveredIdx] ?? null : null;

  return (
    <section
      aria-label="Signup Trends"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 flex flex-col justify-between space-y-4 shadow-xs dark:shadow-none min-h-[260px]"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <Calendar
            className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-purple-600 dark:text-[#B66BFF] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
              Signup Trends
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
              {groupBy === "month" ? "Monthly" : "Weekly"} attributed signups over time (UTC).
            </p>
          </div>
        </div>
      </div>

      {bars.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 space-y-1.5">
          <Calendar className="w-7 h-7 text-slate-400 dark:text-[#68758F]" aria-hidden="true" />
          <p className="text-xs font-bold text-slate-900 dark:text-[#F4F5FA]">
            No signup trends recorded in this UTC window
          </p>
          <p className="text-[11px] text-slate-600 dark:text-[#9AA6BF] max-w-xs">
            Attributed student registrations will group into {groupBy === "month" ? "monthly" : "weekly"} bars once recorded.
          </p>
        </div>
      ) : (
        <div className="space-y-3 flex-1 flex flex-col justify-end">
          {/* Interactive Hover Readout */}
          <div
            aria-live="polite"
            className="min-h-[26px] px-3 py-1 rounded-lg bg-slate-50 border border-slate-200 dark:bg-[#0B101D] dark:border-[rgba(148,163,184,0.14)] flex flex-wrap items-center justify-between gap-2 text-[11px]"
          >
            {hoveredBar ? (
              <>
                <span className="font-mono font-semibold text-slate-900 dark:text-[#F4F5FA]">
                  {hoveredBar.rangeDescription}
                </span>
                <span className="font-semibold text-purple-700 dark:text-[#B66BFF]">
                  {hoveredBar.signups} signup{hoveredBar.signups === 1 ? "" : "s"} ({hoveredBar.clicks} clicks)
                </span>
              </>
            ) : (
              <span className="text-slate-500 dark:text-[#68758F]">
                Hover or focus a bar to inspect period signup totals.
              </span>
            )}
          </div>

          {/* Bar Chart Container */}
          <div
            role="list"
            aria-label="Attributed signup trend bars"
            className="relative pt-4 pb-1 px-2 border-b border-slate-200 dark:border-[rgba(148,163,184,0.16)] flex items-end justify-around gap-2 sm:gap-4 h-44"
          >
            {bars.map((bar, idx) => {
              const heightPct = Math.max(8, Math.round((bar.signups / yCeiling) * 100));
              const isSelected = hoveredIdx === idx;
              return (
                <div
                  key={bar.key}
                  role="listitem"
                  className="flex-1 max-w-[78px] flex flex-col items-center justify-end h-full gap-1.5"
                >
                  <span className="text-xs font-bold text-slate-900 dark:text-[#F4F5FA] tabular-nums">
                    {bar.signups}
                  </span>
                  <button
                    type="button"
                    aria-label={`${bar.rangeDescription}: ${bar.signups} attributed signups`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onFocus={() => setHoveredIdx(idx)}
                    onBlur={() => setHoveredIdx(null)}
                    style={{ height: `${heightPct}%` }}
                    className={`w-full rounded-t-xl bg-gradient-to-t from-purple-700 to-purple-500 dark:from-[#5B21B6] dark:to-[#9333EA] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                      isSelected ? "brightness-110 ring-2 ring-purple-400/50" : "hover:brightness-105"
                    }`}
                  />
                </div>
              );
            })}
          </div>

          {/* X-Axis Labels */}
          <div className="flex items-start justify-around gap-2 sm:gap-4 px-2">
            {bars.map((bar) => (
              <span
                key={bar.key}
                className="flex-1 max-w-[78px] text-center text-[10px] sm:text-[11px] font-medium text-slate-600 dark:text-[#9AA6BF] leading-tight break-words"
              >
                {bar.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
