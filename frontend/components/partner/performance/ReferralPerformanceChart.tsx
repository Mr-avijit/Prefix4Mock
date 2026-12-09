"use client";

import React, { useState } from "react";
import { BarChart3 } from "lucide-react";
import type { PartnerAnalyticsGroupBy, PartnerAnalyticsTrendBucket } from "../dashboard/types";
import { formatBucketShortLabel } from "./performanceUtils";

interface ReferralPerformanceChartProps {
  trends: PartnerAnalyticsTrendBucket[];
  groupBy: PartnerAnalyticsGroupBy;
  windowLabel: string;
}

export default function ReferralPerformanceChart({
  trends,
  groupBy,
  windowLabel,
}: ReferralPerformanceChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const rawMax = Math.max(
    1,
    ...trends.map((t) => Math.max(t.clicks, t.attributedSignups))
  );
  const yCeiling = Math.max(4, Math.ceil(rawMax / 5) * 5);
  const yTicks = [yCeiling, Math.round(yCeiling * 0.75), Math.round(yCeiling * 0.5), Math.round(yCeiling * 0.25), 0];

  const svgWidth = 680;
  const svgHeight = 220;
  const padLeft = 40;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 32;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;

  const getX = (idx: number) => {
    if (trends.length <= 1) return padLeft + plotWidth / 2;
    return padLeft + (idx / (trends.length - 1)) * plotWidth;
  };
  const getY = (val: number) => padTop + plotHeight - (val / yCeiling) * plotHeight;

  const clickPoints = trends.map((t, i) => `${getX(i).toFixed(1)},${getY(t.clicks).toFixed(1)}`);
  const signupPoints = trends.map((t, i) => `${getX(i).toFixed(1)},${getY(t.attributedSignups).toFixed(1)}`);

  const clickLinePath =
    clickPoints.length > 0 ? `M ${clickPoints.join(" L ")}` : "";
  const signupLinePath =
    signupPoints.length > 0 ? `M ${signupPoints.join(" L ")}` : "";

  const clickAreaPath =
    trends.length > 1
      ? `${clickLinePath} L ${getX(trends.length - 1).toFixed(1)},${(padTop + plotHeight).toFixed(1)} L ${getX(0).toFixed(1)},${(padTop + plotHeight).toFixed(1)} Z`
      : "";

  const activePoint = activeIndex !== null ? trends[activeIndex] ?? null : null;

  return (
    <section
      aria-label="Referral Performance Chart"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 flex flex-col justify-between shadow-xs dark:shadow-none min-h-[320px]"
    >
      {/* Header & Legend */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <BarChart3
            className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-purple-600 dark:text-[#B66BFF] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
              Referral Performance
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
              {groupBy === "month" ? "Monthly" : "Daily"} referral clicks and attributed signups ({windowLabel}).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-[#9AA6BF] pl-6 sm:pl-0 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#8B35F5]" aria-hidden="true" />
            <span>Clicks</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#16C7E8]" aria-hidden="true" />
            <span>Signups</span>
          </span>
        </div>
      </div>

      {/* Chart Area or Honest Empty State */}
      {trends.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 space-y-2">
          <BarChart3 className="w-8 h-8 text-slate-400 dark:text-[#68758F]" aria-hidden="true" />
          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-[#F4F5FA]">
            No activity recorded in this UTC window
          </p>
          <p className="text-xs text-slate-600 dark:text-[#9AA6BF] max-w-md">
            Switch to a wider range such as Last 90 days or All time, or share your referral link and
            coupons to start capturing activity.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {/* Interactive Hover Readout */}
          <div
            aria-live="polite"
            className="min-h-[28px] px-3 py-1 rounded-lg bg-slate-50 border border-slate-200 dark:bg-[#0B101D] dark:border-[rgba(148,163,184,0.14)] flex flex-wrap items-center justify-between gap-2 text-[11px]"
          >
            {activePoint ? (
              <>
                <span className="font-mono font-bold text-slate-900 dark:text-[#F4F5FA]">
                  {activePoint.bucket} (UTC)
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-purple-700 dark:text-[#B66BFF] font-semibold">
                    Clicks: {activePoint.clicks}
                  </span>
                  <span className="text-sky-700 dark:text-[#16C7E8] font-semibold">
                    Signups: {activePoint.attributedSignups}
                  </span>
                  <span className="text-slate-600 dark:text-[#9AA6BF]">
                    Unique Visitors: {activePoint.uniqueVisitors}
                  </span>
                </div>
              </>
            ) : (
              <span className="text-slate-500 dark:text-[#68758F]">
                Hover or focus a point below to inspect UTC bucket telemetry ({trends.length} active bucket{trends.length === 1 ? "" : "s"}).
              </span>
            )}
          </div>

          <div className="w-full overflow-hidden">
            <svg
              role="img"
              aria-label={`Referral clicks and attributed signups line chart across ${trends.length} UTC buckets`}
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-auto select-none overflow-visible"
            >
              <defs>
                <linearGradient id="partnerClicksGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8B35F5" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="#8B35F5" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid Lines + Y-Axis Labels */}
              {yTicks.map((tickVal) => {
                const y = getY(tickVal);
                return (
                  <g key={tickVal}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke="currentColor"
                      strokeDasharray="3 4"
                      className="text-slate-200 dark:text-[rgba(148,163,184,0.14)]"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="10"
                      className="fill-slate-500 dark:fill-[#68758F]"
                    >
                      {tickVal}
                    </text>
                  </g>
                );
              })}

              {/* Area + Lines */}
              {clickAreaPath && (
                <path d={clickAreaPath} fill="url(#partnerClicksGradient)" />
              )}
              {clickLinePath && (
                <path
                  d={clickLinePath}
                  fill="none"
                  stroke="#8B35F5"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {signupLinePath && (
                <path
                  d={signupLinePath}
                  fill="none"
                  stroke="#16C7E8"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Data Points + Interactive Hit Targets */}
              {trends.map((t, i) => {
                const cx = getX(i);
                const cyClick = getY(t.clicks);
                const cySignup = getY(t.attributedSignups);
                const isSelected = activeIndex === i;

                const showXTick =
                  trends.length <= 7 ||
                  i === 0 ||
                  i === trends.length - 1 ||
                  i % Math.ceil(trends.length / 6) === 0;

                return (
                  <g key={t.bucket}>
                    {showXTick && (
                      <text
                        x={cx}
                        y={svgHeight - 8}
                        textAnchor="middle"
                        fontSize="10"
                        className="fill-slate-500 dark:fill-[#68758F]"
                      >
                        {formatBucketShortLabel(t.bucket)}
                      </text>
                    )}

                    <circle
                      cx={cx}
                      cy={cyClick}
                      r={isSelected ? 5 : 3.5}
                      fill="#8B35F5"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx={cx}
                      cy={cySignup}
                      r={isSelected ? 5 : 3.5}
                      fill="#16C7E8"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />

                    {/* Invisible accessible hit circle */}
                    <circle
                      cx={cx}
                      cy={padTop + plotHeight / 2}
                      r="16"
                      fill="transparent"
                      tabIndex={0}
                      role="button"
                      aria-label={`${t.bucket}: ${t.clicks} clicks, ${t.attributedSignups} signups`}
                      onMouseEnter={() => setActiveIndex(i)}
                      onMouseLeave={() => setActiveIndex(null)}
                      onFocus={() => setActiveIndex(i)}
                      onBlur={() => setActiveIndex(null)}
                      className="cursor-pointer outline-none"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </section>
  );
}
