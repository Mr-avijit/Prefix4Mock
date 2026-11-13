"use client";

import React, { useState, useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { AlertCircle, PieChart as PieChartIcon, RotateCcw } from "lucide-react";
import { SessionSummary } from "@/types/mock";
import AnimatedNumber from "./AnimatedNumber";

interface SessionDistributionDonutProps {
  summary: SessionSummary | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  rangeLabel?: string;
  onResetToAllTime?: () => void;
}

export default function SessionDistributionDonut({
  summary,
  loading = false,
  error = null,
  onRetry,
  rangeLabel,
  onResetToAllTime,
}: SessionDistributionDonutProps) {
  const [hoveredType, setHoveredType] = useState<"mock" | "quiz" | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const total = summary?.totalSessions ?? 0;
  const mockCount = summary?.breakdown?.mockCount ?? 0;
  const quizCount = summary?.breakdown?.quizCount ?? 0;
  const segmentSum = mockCount + quizCount;
  const isReady = Boolean(summary) && !loading && !error;

  const mockPct = total > 0 ? Math.round((mockCount / total) * 100) : 0;
  const quizPct =
    total > 0
      ? segmentSum === total
        ? Math.max(0, 100 - mockPct)
        : Math.round((quizCount / total) * 100)
      : 0;

  const radius = 60;
  const circumference = 2 * Math.PI * radius;
  const mockShare = segmentSum > 0 ? mockCount / segmentSum : 0;
  const quizShare = segmentSum > 0 ? quizCount / segmentSum : 0;
  // Tiny 1.5px visual seam between segments when both types are present
  const seam = mockCount > 0 && quizCount > 0 ? 1.5 : 0;
  const mockArc = Math.max(0, mockShare * circumference - seam);
  const quizStartDistance = mockShare * circumference + seam / 2;
  const quizArc = Math.max(0, quizShare * circumference - seam);
  const quizOffset = -quizStartDistance;

  // Animate radial arc draw cleanly when real summary data completes (safe under React StrictMode, never on hover)
  const dataSignature = summary ? `${total}:${mockCount}:${quizCount}` : "";
  const completedSigRef = useRef<string>("");
  const rafRef = useRef<number | null>(null);
  const [sweepProgress, setSweepProgress] = useState<number>(() =>
    shouldReduceMotion ? 1 : 0
  );

  useEffect(() => {
    if (error || !summary) {
      completedSigRef.current = "";
      return;
    }
    if (loading) return;

    if (shouldReduceMotion) {
      completedSigRef.current = dataSignature;
      setSweepProgress(1);
      return;
    }

    if (completedSigRef.current === dataSignature) {
      setSweepProgress(1);
      return;
    }

    const fromProgress = completedSigRef.current === "" ? 0 : 0.2;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }

    let startTime: number | null = null;
    const duration = 850;

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsed = now - startTime;
      const raw = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - raw, 3);
      setSweepProgress(fromProgress + (1 - fromProgress) * eased);

      if (raw < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        completedSigRef.current = dataSignature;
        setSweepProgress(1);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [dataSignature, summary, loading, error, shouldReduceMotion]);

  const currentSweepLength = sweepProgress * circumference;
  const animatedMockArc = Math.min(mockArc, Math.max(0, currentSweepLength));
  const animatedQuizArc = Math.min(
    quizArc,
    Math.max(0, currentSweepLength - quizStartDistance)
  );

  if (loading && !summary) {
    return (
      <div
        data-testid="session-distribution-donut"
        className="rounded-xl p-4 bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between min-h-[248px] lg:h-full animate-pulse"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-36 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-2.5 w-48 bg-slate-100 dark:bg-slate-800/70 rounded" />
          </div>
        </div>
        <div className="flex items-center justify-around gap-4 my-auto">
          <div className="w-36 h-36 rounded-full border-[14px] border-slate-200 dark:border-slate-800" />
          <div className="space-y-3 w-36">
            <div className="h-3 w-full bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-3 w-full bg-slate-200 dark:bg-slate-800 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (error && !loading) {
    return (
      <div
        data-testid="session-distribution-donut"
        className="rounded-xl p-4 bg-white dark:bg-[#0D1527] border border-rose-200/80 dark:border-rose-500/25 shadow-xs flex flex-col justify-between min-h-[248px] lg:h-full transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-purple-50 dark:bg-[#231942] border border-purple-200/80 dark:border-purple-500/25 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
            <PieChartIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white tracking-tight truncate">
              Session Distribution
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Breakdown of total sessions by type
            </p>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center text-center gap-2.5 my-auto py-4 px-3">
          <div className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 flex items-center justify-center text-rose-600 dark:text-rose-400">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="space-y-0.5 max-w-[240px]">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              Unable to load distribution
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
      </div>
    );
  }

  return (
    <div
      data-testid="session-distribution-donut"
      className="rounded-xl p-4 bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between min-h-[248px] lg:h-full transition-colors"
    >
      {/* ── CARD HEADER ── */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-full bg-purple-50 dark:bg-[#231942] border border-purple-200/80 dark:border-purple-500/25 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
          <PieChartIcon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white tracking-tight truncate">
            Session Distribution
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            Breakdown of total sessions by type
          </p>
        </div>
      </div>

      {/* ── DONUT & LEGEND SPLIT ── */}
      <div className="flex flex-col sm:flex-row items-center justify-center sm:justify-around gap-4 sm:gap-3 my-auto py-1">
        {/* Donut Ring */}
        <div className="relative w-32 h-32 xl:w-[138px] xl:h-[138px] flex items-center justify-center shrink-0">
          <svg
            viewBox="0 0 152 152"
            className="w-full h-full -rotate-90 select-none"
            role="img"
            aria-label={`Session distribution: ${mockCount} Mock Sessions (${mockPct}%), ${quizCount} Quiz Sessions (${quizPct}%), Total ${total}`}
          >
            {/* Base Background Track */}
            <circle
              cx="76"
              cy="76"
              r={radius}
              fill="transparent"
              className="stroke-slate-100 dark:stroke-slate-800/90"
              strokeWidth="14"
            />

            {/* Mock Sessions Arc (Purple) */}
            {mockCount > 0 && (
              <circle
                cx="76"
                cy="76"
                r={radius}
                fill="transparent"
                stroke="#A855F7"
                strokeWidth={hoveredType === "mock" ? 16 : 14}
                strokeDasharray={`${animatedMockArc} ${circumference}`}
                strokeDashoffset="0"
                strokeLinecap="butt"
                opacity={hoveredType && hoveredType !== "mock" ? 0.45 : 1}
                className="transition-[stroke-width,opacity] duration-200 cursor-pointer"
                onMouseEnter={() => setHoveredType("mock")}
                onMouseLeave={() => setHoveredType(null)}
              />
            )}

            {/* Quiz Sessions Arc (Cyan) */}
            {quizCount > 0 && (
              <circle
                cx="76"
                cy="76"
                r={radius}
                fill="transparent"
                stroke="#06B6D4"
                strokeWidth={hoveredType === "quiz" ? 16 : 14}
                strokeDasharray={`${animatedQuizArc} ${circumference}`}
                strokeDashoffset={quizOffset}
                strokeLinecap="butt"
                opacity={hoveredType && hoveredType !== "quiz" ? 0.45 : 1}
                className="transition-[stroke-width,opacity] duration-200 cursor-pointer"
                onMouseEnter={() => setHoveredType("quiz")}
                onMouseLeave={() => setHoveredType(null)}
              />
            )}
          </svg>

          {/* Central Metric Value */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none select-none px-4">
            <span className="text-[26px] xl:text-[28px] font-bold text-slate-900 dark:text-white leading-none tracking-tight tabular-nums">
              <AnimatedNumber value={total} durationMs={800} enabled={isReady} />
            </span>
            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
              Total Sessions
            </span>
          </div>
        </div>

        {/* Right Legend */}
        <div className="flex flex-col gap-3 w-full sm:w-auto sm:flex-1 min-w-0 max-w-[205px]">
          <button
            type="button"
            onMouseEnter={() => setHoveredType("mock")}
            onMouseLeave={() => setHoveredType(null)}
            className="flex items-center justify-between gap-2 text-left rounded-md px-1.5 py-1 -mx-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-default min-w-0"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#A855F7] shrink-0" />
              <span className="text-[11px] xl:text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                Mock Sessions
              </span>
            </div>
            <span className="text-[11px] xl:text-xs font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              <AnimatedNumber value={mockCount} durationMs={800} enabled={isReady} /> (
              <AnimatedNumber value={mockPct} suffix="%" durationMs={800} enabled={isReady} />)
            </span>
          </button>

          <button
            type="button"
            onMouseEnter={() => setHoveredType("quiz")}
            onMouseLeave={() => setHoveredType(null)}
            className="flex items-center justify-between gap-2 text-left rounded-md px-1.5 py-1 -mx-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-default min-w-0"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#06B6D4] shrink-0" />
              <span className="text-[11px] xl:text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                Quiz Sessions
              </span>
            </div>
            <span className="text-[11px] xl:text-xs font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              <AnimatedNumber value={quizCount} durationMs={800} enabled={isReady} /> (
              <AnimatedNumber value={quizPct} suffix="%" durationMs={800} enabled={isReady} />)
            </span>
          </button>

          {summary && total === 0 && (
            <div
              data-testid="donut-empty-note"
              className="mt-1 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400 space-y-1.5"
            >
              <p className="leading-snug">
                No sessions in {rangeLabel || "this range"}.
              </p>
              {onResetToAllTime && (
                <button
                  type="button"
                  onClick={onResetToAllTime}
                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors"
                >
                  View All Time →
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
