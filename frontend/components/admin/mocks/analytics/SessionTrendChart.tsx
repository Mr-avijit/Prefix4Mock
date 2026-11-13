"use client";

import React, { useId, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertCircle, RotateCcw, TrendingUp } from "lucide-react";
import { SessionTrendPoint } from "@/types/mock";

export type TrendSessionType = "mock" | "quiz";

interface SessionTrendChartProps {
  trend: SessionTrendPoint[] | null;
  selectedType: TrendSessionType;
  onTypeChange: (type: TrendSessionType) => void;
  rangeLabel: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onResetToAllTime?: () => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

// Smooth Catmull-Rom cubic bezier spline clamped strictly within chart Y bounds
function getSplinePath(
  points: { x: number; y: number }[],
  minY: number,
  maxY: number
): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clamp(p1.y + (p2.y - p0.y) / 6, minY, maxY);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clamp(p2.y - (p3.y - p1.y) / 6, minY, maxY);

    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return path;
}

function computeNiceScale(highest: number): { maxVal: number; yTicks: number[] } {
  if (highest <= 4) {
    return { maxVal: 4, yTicks: [0, 1, 2, 3, 4] };
  }
  if (highest <= 8) {
    return { maxVal: 8, yTicks: [0, 2, 4, 6, 8] };
  }
  if (highest <= 12) {
    return { maxVal: 12, yTicks: [0, 3, 6, 9, 12] };
  }
  if (highest <= 20) {
    return { maxVal: 20, yTicks: [0, 5, 10, 15, 20] };
  }
  const rawStep = Math.ceil(highest / 4 / 5) * 5;
  const step = Math.max(5, rawStep);
  const computedMax = step * 4;
  return {
    maxVal: computedMax,
    yTicks: [0, step, step * 2, step * 3, computedMax],
  };
}

export default function SessionTrendChart({
  trend,
  selectedType,
  onTypeChange,
  rangeLabel,
  loading = false,
  error = null,
  onRetry,
  onResetToAllTime,
}: SessionTrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const clipId = useId();
  const areaFillId = useId();

  const chartData = useMemo(() => (Array.isArray(trend) ? trend : []), [trend]);

  const seriesValues = useMemo(
    () => chartData.map((d) => (selectedType === "mock" ? d.mock : d.quiz)),
    [chartData, selectedType]
  );

  const activeSeriesTotal = useMemo(
    () => seriesValues.reduce((acc, v) => acc + v, 0),
    [seriesValues]
  );

  // SVG layout geometry
  const width = 680;
  const height = 215;
  const paddingTop = 14;
  const paddingBottom = 30;
  const paddingLeft = 36;
  const paddingRight = 18;

  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeight = height - paddingTop - paddingBottom;
  const bottomY = height - paddingBottom;

  const { maxVal, yTicks } = useMemo(() => {
    const highest = Math.max(0, ...seriesValues);
    return computeNiceScale(highest);
  }, [seriesValues]);

  const getX = (index: number) =>
    chartData.length <= 1
      ? paddingLeft + chartWidth / 2
      : paddingLeft + (index / (chartData.length - 1)) * chartWidth;

  const getY = (val: number) =>
    bottomY - (clamp(val, 0, maxVal) / maxVal) * chartHeight;

  const points = chartData.map((_, i) => ({
    x: getX(i),
    y: getY(seriesValues[i] ?? 0),
  }));

  const linePath = getSplinePath(points, paddingTop, bottomY);
  const lastX = getX(Math.max(0, chartData.length - 1));
  const firstX = getX(0);

  const areaPath =
    points.length > 0
      ? `${linePath} L ${lastX.toFixed(1)} ${bottomY} L ${firstX.toFixed(1)} ${bottomY} Z`
      : "";

  const isMock = selectedType === "mock";
  const seriesColor = isMock ? "#3B82F6" : "#06B6D4";
  const seriesLabel = isMock ? "Mock Sessions" : "Quiz Sessions";
  const seriesSingularLabel = isMock ? "Mocks" : "Quizzes";

  // Animation key depends strictly on active type & serialized series values (never on hover)
  const seriesSignature = useMemo(
    () =>
      `${selectedType}|${chartData.map((d, i) => `${d.key}:${seriesValues[i] ?? 0}`).join(",")}`,
    [selectedType, chartData, seriesValues]
  );

  // Thin dense X-axis labels cleanly when many buckets exist (e.g., 24h, 30d, 90d)
  const labelStep =
    chartData.length <= 10 ? 1 : Math.ceil(chartData.length / 7);
  const densePoints = chartData.length > 35;

  const safeHoveredIdx =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < chartData.length
      ? hoveredIdx
      : null;

  const tooltipLeftPct =
    safeHoveredIdx !== null
      ? clamp((getX(safeHoveredIdx) / width) * 100, 14, 86)
      : 50;

  const isSkeleton = loading && chartData.length === 0 && !error;
  const isErrorState = Boolean(error) && !loading;

  return (
    <div
      data-testid="session-trend-chart"
      data-active-series={selectedType}
      className="rounded-xl p-4 bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between min-h-[248px] lg:min-h-[268px] transition-colors relative"
    >
      {/* ── CARD HEADER, ACTIVE LEGEND & MOCK/QUIZ SEGMENTED TOGGLE ── */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-[#13294B] border border-blue-200/80 dark:border-blue-500/25 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white tracking-tight truncate">
              Session Trend
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {seriesLabel} over time · {rangeLabel}
            </p>
          </div>
        </div>

        {/* Active Series Legend + Segmented Toggle Controls */}
        <div className="flex items-center flex-wrap gap-2.5 sm:gap-3">
          {!isSkeleton && !isErrorState && (
            <div
              data-testid="trend-active-legend"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: seriesColor }}
              />
              <span className="whitespace-nowrap">{seriesLabel}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/90 text-[11px] font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                {activeSeriesTotal}
              </span>
            </div>
          )}

          <div
            role="group"
            aria-label="Select session trend category"
            className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B1222] border border-slate-200/80 dark:border-slate-800"
          >
            <button
              type="button"
              data-testid="trend-toggle-mock"
              aria-pressed={selectedType === "mock"}
              onClick={() => {
                if (selectedType !== "mock") {
                  setHoveredIdx(null);
                  onTypeChange("mock");
                }
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${selectedType === "mock"
                  ? "bg-blue-600 text-white shadow-xs dark:bg-blue-500/20 dark:text-blue-300 dark:border dark:border-blue-500/40"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
            >
              Mock Sessions
            </button>
            <button
              type="button"
              data-testid="trend-toggle-quiz"
              aria-pressed={selectedType === "quiz"}
              onClick={() => {
                if (selectedType !== "quiz") {
                  setHoveredIdx(null);
                  onTypeChange("quiz");
                }
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${selectedType === "quiz"
                  ? "bg-cyan-600 text-white shadow-xs dark:bg-cyan-500/20 dark:text-cyan-300 dark:border dark:border-cyan-500/40"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
            >
              Quiz Sessions
            </button>
          </div>
        </div>
      </div>

      {/* ── CHART BODY ── */}
      {isSkeleton ? (
        <div
          data-testid="trend-loading-skeleton"
          className="flex-1 flex flex-col justify-end gap-3 pt-4 pb-2"
        >
          <div className="h-36 w-full rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
        </div>
      ) : isErrorState ? (
        <div
          data-testid="trend-error-state"
          className="flex-1 min-h-[185px] flex flex-col items-center justify-center text-center gap-2.5 py-4 px-3"
        >
          <div className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 flex items-center justify-center text-rose-600 dark:text-rose-400">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="space-y-0.5 max-w-[300px]">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              Unable to load session trend
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
              {error}
            </p>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry
            </button>
          )}
        </div>
      ) : (
        <div className="relative w-full flex-1 min-h-[185px]">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="w-full h-full overflow-visible select-none"
            role="img"
            aria-label={`${seriesLabel} trend line chart for ${rangeLabel}`}
          >
            <defs>
              <linearGradient id={areaFillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={seriesColor} stopOpacity="0.28" />
                <stop offset="100%" stopColor={seriesColor} stopOpacity="0.0" />
              </linearGradient>
              <clipPath id={clipId}>
                <motion.rect
                  key={`clip-${seriesSignature}`}
                  x={0}
                  y={0}
                  height={height}
                  initial={shouldReduceMotion ? { width } : { width: paddingLeft }}
                  animate={{ width }}
                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                />
              </clipPath>
            </defs>

            {/* Horizontal dashed grid lines & Y-axis labels */}
            {yTicks.map((val) => {
              const yPos = getY(val);
              return (
                <g key={val}>
                  <line
                    x1={paddingLeft}
                    y1={yPos}
                    x2={width - paddingRight}
                    y2={yPos}
                    className="stroke-slate-200 dark:stroke-slate-700/55"
                    strokeWidth="1"
                    strokeDasharray={val === 0 ? undefined : "3 4"}
                  />
                  <text
                    x={paddingLeft - 10}
                    y={yPos + 4}
                    textAnchor="end"
                    className="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium tabular-nums"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* X-axis bucket labels (intelligently thinned for dense date ranges) */}
            {chartData.map((d, i) => {
              const isEdge = i === 0 || i === chartData.length - 1;
              const isStepTick =
                i % labelStep === 0 && i < chartData.length - Math.max(2, labelStep);
              const showLabel = isEdge || isStepTick || safeHoveredIdx === i;
              if (!showLabel) return null;

              return (
                <text
                  key={d.key}
                  x={getX(i)}
                  y={height - 6}
                  textAnchor="middle"
                  className={`text-[11px] font-medium transition-colors ${safeHoveredIdx === i
                      ? isMock
                        ? "fill-blue-600 dark:fill-blue-400 font-semibold"
                        : "fill-cyan-600 dark:fill-cyan-400 font-semibold"
                      : "fill-slate-500 dark:fill-slate-400"
                    }`}
                >
                  {d.label}
                </text>
              );
            })}

            {/* Subtle gradient area fill with progressive horizontal reveal */}
            <g clipPath={`url(#${clipId})`}>
              <path d={areaPath} fill={`url(#${areaFillId})`} />
            </g>

            {/* Single active animated spline line */}
            <motion.path
              key={`line-${seriesSignature}`}
              d={linePath}
              fill="none"
              stroke={seriesColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={shouldReduceMotion ? false : { pathLength: 0, opacity: 0.45 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            />

            {/* Interactive hover guide line + data points */}
            {chartData.map((d, i) => {
              const pt = points[i];
              const isHovered = safeHoveredIdx === i;
              const zoneWidth = chartWidth / Math.max(chartData.length, 1);
              const pointDelay = shouldReduceMotion
                ? 0
                : Math.min(0.65, 0.1 + i * (densePoints ? 0.01 : 0.065));
              const dotRadius = isHovered ? 5.2 : densePoints ? 2.2 : 4;

              return (
                <g key={d.key}>
                  {isHovered && (
                    <line
                      x1={pt.x}
                      y1={paddingTop}
                      x2={pt.x}
                      y2={bottomY}
                      className="stroke-slate-300 dark:stroke-slate-600"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                  )}

                  <motion.g
                    key={`pt-${seriesSignature}-${d.key}`}
                    initial={shouldReduceMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.22, delay: pointDelay, ease: "easeOut" }}
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={dotRadius}
                      fill="currentColor"
                      className="text-white dark:text-[#0D1527] transition-[r] duration-150 cursor-pointer"
                      stroke={seriesColor}
                      strokeWidth={densePoints && !isHovered ? "1.75" : "2.5"}
                    />
                  </motion.g>

                  <rect
                    x={pt.x - zoneWidth / 2}
                    y={paddingTop - 4}
                    width={zoneWidth}
                    height={chartHeight + 18}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                </g>
              );
            })}
          </svg>

          {/* Subtle zero-data indicator when selected range has 0 of the active type */}
          {!loading && activeSeriesTotal === 0 && (
            <div
              data-testid="trend-empty-badge"
              className="pointer-events-none absolute inset-0 flex items-center justify-center pb-5"
            >
              <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-100/95 dark:bg-slate-800/85 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 shadow-xs">
                <span>
                  No {selectedType === "mock" ? "mock" : "quiz"} sessions in{" "}
                  {rangeLabel.toLowerCase()}
                </span>
                {onResetToAllTime && (
                  <button
                    type="button"
                    onClick={onResetToAllTime}
                    className="font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    All Time
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Theme-aware hover tooltip for active series */}
          {safeHoveredIdx !== null && chartData[safeHoveredIdx] && (
            <div
              role="tooltip"
              className="absolute -top-2 transform -translate-x-1/2 pointer-events-none z-20 px-3 py-2 rounded-lg bg-white dark:bg-[#111A2E] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700/80 shadow-lg text-xs space-y-1 whitespace-nowrap"
              style={{ left: `${tooltipLeftPct}%` }}
            >
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                {chartData[safeHoveredIdx].tooltipTitle}
              </div>
              <div className="flex items-center justify-between gap-4">
                <span
                  className={`flex items-center gap-1.5 font-medium ${isMock
                      ? "text-blue-600 dark:text-blue-400"
                      : "text-cyan-600 dark:text-cyan-400"
                    }`}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: seriesColor }}
                  />
                  {seriesSingularLabel}
                </span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {seriesValues[safeHoveredIdx] ?? 0}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
