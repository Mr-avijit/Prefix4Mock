"use client";

import React from "react";
import { PieChart as PieChartIcon } from "lucide-react";
import { SessionSummary } from "@/types/mock";

interface SessionDistributionDonutProps {
  summary: SessionSummary | null;
}

export default function SessionDistributionDonut({
  summary,
}: SessionDistributionDonutProps) {
  const total = summary?.totalSessions ?? 33;
  const mockCount = summary?.breakdown?.mockCount ?? 20;
  const quizCount = summary?.breakdown?.quizCount ?? 13;

  const mockPct = total > 0 ? Math.round((mockCount / total) * 100) : 61;
  const quizPct = total > 0 ? Math.max(0, 100 - mockPct) : 39;

  const radius = 48;
  const circumference = 2 * Math.PI * radius; // ~301.59
  const mockArc = (mockPct / 100) * circumference;
  const quizArc = circumference - mockArc;

  return (
    <div className="rounded-xl p-3.5 bg-white dark:bg-[#0D1527] border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between h-[235px] transition-colors overflow-hidden">
      {/* ── CARD HEADER ── */}
      <div className="flex items-center gap-2 mb-1">
        <div className="w-7 h-7 rounded-lg bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-200 dark:border-cyan-500/20 flex items-center justify-center text-cyan-600 dark:text-cyan-400">
          <PieChartIcon className="w-4 h-4" />
        </div>
        <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tracking-tight font-sans">
          Session Distribution
        </h3>
      </div>

      {/* ── DONUT & STATS SPLIT ── */}
      <div className="flex items-center justify-around gap-4 my-auto py-1">
        {/* Donut Ring */}
        <div className="relative w-32 h-32 flex items-center justify-center flex-shrink-0">
          <svg
            viewBox="0 0 120 120"
            className="w-full h-full -rotate-90 select-none overflow-visible"
          >
            {/* Base Background Track */}
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="transparent"
              className="stroke-slate-100 dark:stroke-slate-800/80"
              strokeWidth="12"
            />

            {/* Mock Sessions Arc (Purple) */}
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="transparent"
              stroke="#A855F7"
              strokeWidth="12"
              strokeDasharray={`${mockArc} ${circumference}`}
              strokeDashoffset="0"
              strokeLinecap="round"
              className="transition-all duration-500"
            />

            {/* Quiz Sessions Arc (Cyan) */}
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="transparent"
              stroke="#06B6D4"
              strokeWidth="12"
              strokeDasharray={`${quizArc} ${circumference}`}
              strokeDashoffset={`-${mockArc}`}
              strokeLinecap="round"
              className="transition-all duration-500"
            />
          </svg>

          {/* Central Metric Value */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none select-none">
            <span className="text-2xl font-black text-slate-900 dark:text-white leading-none font-sans">
              {total}
            </span>
            <span className="text-[9px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mt-0.5">
              Total Sessions
            </span>
          </div>
        </div>

        {/* Legend Metrics */}
        <div className="flex flex-col gap-3 min-w-[120px]">
          {/* Mock Sessions */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#A855F7] flex-shrink-0" />
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                Mock Sessions
              </span>
            </div>
            <span className="font-mono text-[11px] font-bold text-slate-900 dark:text-white whitespace-nowrap">
              {mockCount} ({mockPct}%)
            </span>
          </div>

          {/* Quiz Sessions */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4] flex-shrink-0" />
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                Quiz Sessions
              </span>
            </div>
            <span className="font-mono text-[11px] font-bold text-slate-900 dark:text-white whitespace-nowrap">
              {quizCount} ({quizPct}%)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
