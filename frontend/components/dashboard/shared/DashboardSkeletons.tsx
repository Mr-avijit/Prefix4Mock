"use client";

import React from "react";

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`bg-shimmer animate-shimmer rounded-md ${className}`}
      {...props}
    />
  );
}

export function CardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {/* Card 1: TOTAL USERS (Split) */}
      <div className="p-5 rounded-xl border border-slate-200/80 dark:border-slate-800/60 bg-white dark:bg-slate-900/40 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-6 w-10" />
        </div>
        <div className="grid grid-cols-2 gap-4 pt-2">
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-8" />
            <Skeleton className="h-2.5 w-10" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-8" />
            <Skeleton className="h-2.5 w-10" />
          </div>
        </div>
      </div>

      {/* Card 2: TOTAL QUESTIONS (Single) */}
      <div className="p-5 rounded-xl border border-slate-200/80 dark:border-slate-800/60 bg-white dark:bg-slate-900/40 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-3.5 w-10" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-16" />
        </div>
      </div>

      {/* Card 3: PENDING APPROVALS (Split) */}
      <div className="p-5 rounded-xl border border-slate-200/80 dark:border-slate-800/60 bg-white dark:bg-slate-900/40 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-6 w-10" />
        </div>
        <div className="grid grid-cols-2 gap-4 pt-2">
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-8" />
            <Skeleton className="h-2.5 w-10" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-8" />
            <Skeleton className="h-2.5 w-10" />
          </div>
        </div>
      </div>

      {/* Card 4: ACTIVE EXAMS (Single) */}
      <div className="p-5 rounded-xl border border-slate-200/80 dark:border-slate-800/60 bg-white dark:bg-slate-900/40 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-3.5 w-10" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-12" />
          <Skeleton className="h-2.5 w-28" />
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton() {
  return (
    <div className="border border-slate-200/80 dark:border-slate-800/60 rounded-2xl overflow-hidden bg-white dark:bg-slate-900/40">
      <div className="p-4 border-b border-slate-200/80 dark:border-slate-800/60 bg-slate-50/55 dark:bg-slate-900/20 flex items-center justify-between">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-8 w-24 rounded-lg" />
      </div>
      <div className="p-4 space-y-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800/40 last:border-0">
            <div className="flex items-center space-x-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-6 w-12 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <div className="p-4 sm:p-6 border border-slate-200/80 dark:border-slate-800/60 rounded-2xl bg-white dark:bg-slate-900/40 space-y-6 overflow-hidden">
      <div className="flex items-center justify-between">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3 w-48" />
        </div>
        <Skeleton className="h-8 w-28 rounded-lg" />
      </div>
      {/* Visual Chart Shimmer mock */}
      <div className="h-60 flex items-end justify-between gap-1 sm:gap-2 pt-4 overflow-hidden">
        {Array.from({ length: 12 }).map((_, i) => {
          // Variable heights to make it look like a real chart
          const heights = ["h-1/4", "h-2/5", "h-1/2", "h-3/5", "h-2/3", "h-4/5", "h-3/4", "h-1/2", "h-2/3", "h-3/5", "h-1/3", "h-3/4"];
          return (
            <div key={i} className="flex-1 flex flex-col items-center gap-1 sm:gap-2 h-full justify-end min-w-0">
              <Skeleton className={`w-full ${heights[i]} rounded-t-lg bg-indigo-200/50 dark:bg-indigo-950/20`} />
              <Skeleton className="h-3 w-4 sm:w-8" />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ContentSkeleton() {
  return (
    <div className="space-y-6 overflow-hidden">
      {/* Header Info */}
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      {/* Stats row */}
      <CardSkeleton />
      {/* Main grids */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 min-w-0">
          <ChartSkeleton />
        </div>
        <div className="min-w-0">
          <TableSkeleton />
        </div>
      </div>
    </div>
  );
}

export function FullPageSkeleton() {
  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-hidden w-full">
      {/* Sidebar Layout placeholder */}
      <div className="hidden lg:flex w-64 flex-col border-r border-slate-200/80 dark:border-slate-800/60 bg-white dark:bg-slate-900/40 p-5 space-y-6 shrink-0">
        <div className="flex items-center space-x-2">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-5 w-28" />
        </div>
        <div className="space-y-4 pt-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center space-x-3 py-1">
              <Skeleton className="h-5 w-5 rounded-md" />
              <Skeleton className="h-4 w-32" />
            </div>
          ))}
        </div>
      </div>

      {/* Header & Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        {/* Header bar placeholder */}
        <div className="h-16 border-b border-slate-200/80 dark:border-slate-800/60 bg-white/60 dark:bg-slate-900/20 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between">
          <Skeleton className="h-5 w-32" />
          <div className="flex items-center space-x-4">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-8 w-8 rounded-full" />
            <div className="flex items-center space-x-2">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div className="hidden sm:block space-y-1">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-2 w-10" />
              </div>
            </div>
          </div>
        </div>

        {/* Content area placeholder */}
        <main className="flex-1 p-4 sm:p-6 md:p-8 w-full min-w-0 overflow-x-hidden">
          <ContentSkeleton />
        </main>
      </div>
    </div>
  );
}

/**
 * Universal Dashboard Overview Skeleton
 * Fallback skeleton when role is generic or loading dynamically.
 */
export function DashboardOverviewSkeleton() {
  return (
    <div className="space-y-6 p-4 md:p-6 animate-pulse select-none">
      {/* Hero Header Shimmer */}
      <div className="p-6 rounded-2xl bg-[#0c1427]/80 border border-slate-800/80 backdrop-blur-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-64 bg-slate-800/90 rounded-xl" />
          <Skeleton className="h-4 w-96 bg-slate-800/50 rounded-lg" />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-28 bg-slate-800/80 rounded-xl" />
          <Skeleton className="h-9 w-32 bg-slate-800/80 rounded-xl" />
        </div>
      </div>

      {/* KPI Cards Row (4-6 Glass Metrics) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="p-4 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-3"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="h-7 w-7 rounded-xl bg-slate-800/90" />
              <Skeleton className="h-3 w-10 bg-slate-800/60 rounded" />
            </div>
            <div className="space-y-1 pt-1">
              <Skeleton className="h-6 w-16 bg-slate-700/80 rounded-lg" />
              <Skeleton className="h-3 w-20 bg-slate-800/60 rounded" />
            </div>
          </div>
        ))}
      </div>

      {/* Middle Row: Trend Chart & Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <Skeleton className="h-4 w-36 bg-slate-800/90 rounded" />
              <Skeleton className="h-3 w-48 bg-slate-800/50 rounded" />
            </div>
            <Skeleton className="h-7 w-24 bg-slate-800/80 rounded-lg" />
          </div>
          <div className="h-56 rounded-xl bg-slate-900/60 border border-slate-800/40 p-4 flex items-end justify-between gap-3">
            {Array.from({ length: 10 }).map((_, j) => (
              <div key={j} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                <Skeleton
                  className={`w-full rounded-t-lg bg-slate-800/70`}
                  style={{ height: `${20 + (j * 17) % 70}%` }}
                />
                <Skeleton className="h-2.5 w-6 bg-slate-800/50 rounded" />
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-4 flex flex-col justify-between">
          <div className="space-y-1">
            <Skeleton className="h-4 w-32 bg-slate-800/90 rounded" />
            <Skeleton className="h-3 w-40 bg-slate-800/50 rounded" />
          </div>
          <div className="flex items-center justify-center py-4">
            <Skeleton className="w-40 h-40 rounded-full bg-slate-800/70 border-8 border-slate-900" />
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/60">
            <Skeleton className="h-3 w-20 bg-slate-800/60 rounded" />
            <Skeleton className="h-3 w-20 bg-slate-800/60 rounded" />
          </div>
        </div>
      </div>

      {/* Bottom Table Shimmer */}
      <div className="p-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-44 bg-slate-800/90 rounded" />
          <Skeleton className="h-7 w-28 bg-slate-800/80 rounded-xl" />
        </div>
        <div className="space-y-3 pt-2">
          {Array.from({ length: 5 }).map((_, k) => (
            <div
              key={k}
              className="p-3.5 rounded-xl bg-slate-900/50 border border-slate-800/40 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="w-9 h-9 rounded-xl bg-slate-800/80" />
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-36 bg-slate-700/80 rounded" />
                  <Skeleton className="h-2.5 w-24 bg-slate-800/60 rounded" />
                </div>
              </div>
              <div className="flex items-center gap-4">
                <Skeleton className="h-3 w-16 bg-slate-800/60 rounded" />
                <Skeleton className="h-6 w-20 rounded-full bg-slate-800/70" />
                <Skeleton className="h-7 w-16 rounded-lg bg-slate-800/80" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Dedicated Admin Dashboard Skeleton
 * Matches Admin Dashboard's split KPI cards, SVG progress circle widgets, and growth curves.
 */
export function AdminDashboardSkeleton() {
  return (
    <div className="space-y-4 md:space-y-5 pb-8 animate-pulse select-none">
      {/* Title & Realtime Live Sync Bar */}
      <div className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-6 w-56 bg-slate-200 dark:bg-slate-800 rounded-lg" />
          <Skeleton className="h-3.5 w-80 bg-slate-200/70 dark:bg-slate-800/60 rounded" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-32 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <Skeleton className="h-8 w-24 rounded-lg bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>

      {/* Row 1: 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] flex flex-col justify-between min-h-[268px]"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
                <Skeleton className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-800" />
              </div>
              <Skeleton className="h-8 w-28 bg-slate-200 dark:bg-slate-800 rounded mt-1" />
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/60 grid grid-cols-2 gap-2">
                <Skeleton className="h-9 rounded-lg bg-slate-100 dark:bg-[#10192e]" />
                <Skeleton className="h-9 rounded-lg bg-slate-100 dark:bg-[#10192e]" />
                <Skeleton className="h-9 rounded-lg bg-slate-100 dark:bg-[#10192e]" />
                <Skeleton className="h-9 rounded-lg bg-slate-100 dark:bg-[#10192e]" />
              </div>
            </div>
            <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between">
              <Skeleton className="h-3 w-28 bg-slate-200/70 dark:bg-slate-800/60 rounded" />
              <Skeleton className="w-3.5 h-3.5 rounded bg-slate-200/70 dark:bg-slate-800/60" />
            </div>
          </div>
        ))}
      </div>

      {/* Row 2: Velocity Chart (2 cols) & Action Required (1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] space-y-4 min-h-[380px] flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
            <Skeleton className="h-4 w-44 bg-slate-200 dark:bg-slate-800 rounded" />
            <Skeleton className="h-7 w-32 rounded-lg bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Skeleton className="h-14 rounded-lg bg-slate-100 dark:bg-[#10192e]" />
            <Skeleton className="h-14 rounded-lg bg-slate-100 dark:bg-[#10192e]" />
            <Skeleton className="h-14 rounded-lg bg-slate-100 dark:bg-[#10192e]" />
          </div>
          <div className="h-48 rounded-lg bg-slate-50 dark:bg-[#10192e] flex items-center justify-center p-4">
            <Skeleton className="w-full h-36 bg-slate-200/50 dark:bg-slate-800/40 rounded-lg" />
          </div>
        </div>

        {/* Action Required Queue */}
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] flex flex-col justify-between min-h-[380px] space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
            <Skeleton className="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded" />
            <Skeleton className="h-3.5 w-16 bg-slate-200 dark:bg-slate-800 rounded" />
          </div>
          <div className="space-y-2.5 flex-1">
            {Array.from({ length: 4 }).map((_, j) => (
              <Skeleton key={j} className="h-14 rounded-lg bg-slate-100 dark:bg-[#10192e]" />
            ))}
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex justify-between">
            <Skeleton className="h-3 w-28 bg-slate-200 dark:bg-slate-800 rounded" />
            <Skeleton className="h-3 w-16 bg-slate-200 dark:bg-slate-800 rounded" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Dedicated Expert Dashboard Skeleton
 * Matches Expert Studio's creator metrics, question bank breakdown, and live test session queue.
 */
export function ExpertDashboardSkeleton() {
  return (
    <div className="space-y-6 p-4 md:p-6 animate-pulse select-none">
      {/* Creator Welcome Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-blue-950/40 to-indigo-950/40 border border-blue-500/20 backdrop-blur-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-64 bg-slate-800/90 rounded-xl" />
          <Skeleton className="h-4 w-80 bg-slate-800/60 rounded-lg" />
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-9 w-28 bg-blue-600/30 rounded-xl" />
          <Skeleton className="h-9 w-32 bg-purple-600/30 rounded-xl" />
        </div>
      </div>

      {/* Row 1: 3 Creator Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="p-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-3"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="w-9 h-9 rounded-xl bg-slate-800/90" />
              <Skeleton className="h-3.5 w-12 bg-slate-800/60 rounded" />
            </div>
            <div className="space-y-1">
              <Skeleton className="h-7 w-20 bg-slate-700/80 rounded-lg" />
              <Skeleton className="h-3 w-28 bg-slate-800/60 rounded" />
            </div>
          </div>
        ))}
      </div>

      {/* Row 2: Authoring Performance & Question Bank Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-40 bg-slate-800/90 rounded" />
            <Skeleton className="h-7 w-24 rounded-lg bg-slate-800/80" />
          </div>
          <div className="h-56 rounded-xl bg-slate-900/60 border border-slate-800/40 p-4 flex items-end justify-between gap-3">
            {Array.from({ length: 8 }).map((_, j) => (
              <div key={j} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                <Skeleton
                  className="w-full rounded-t-lg bg-slate-800/70"
                  style={{ height: `${25 + (j * 15) % 65}%` }}
                />
                <Skeleton className="h-2 w-6 bg-slate-800/50 rounded" />
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-4">
          <Skeleton className="h-4 w-36 bg-slate-800/90 rounded" />
          <div className="space-y-3 pt-2">
            {Array.from({ length: 4 }).map((_, k) => (
              <div key={k} className="p-3 rounded-xl bg-slate-900/50 border border-slate-800/40 flex items-center justify-between">
                <Skeleton className="h-3.5 w-24 bg-slate-700/80 rounded" />
                <Skeleton className="h-5 w-12 rounded-full bg-slate-800/70" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Dedicated Student Dashboard Skeleton
 * Matches Student's Streak, Entitlement badge, 4 Exam Prep KPIs, Score chart, and available mocks.
 */
export function StudentDashboardSkeleton() {
  return (
    <div className="space-y-5 p-4 md:p-6 animate-pulse select-none">
      {/* Header Greeting & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div className="space-y-1">
          <Skeleton className="h-6 w-52 bg-slate-200 dark:bg-slate-800/90 rounded-lg" />
          <Skeleton className="h-3.5 w-72 bg-slate-200/70 dark:bg-slate-800/50 rounded" />
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-7 w-28 rounded-full bg-slate-200/80 dark:bg-slate-800/70" />
          <Skeleton className="h-7 w-28 rounded-full bg-slate-200/80 dark:bg-slate-800/70" />
          <Skeleton className="h-8 w-32 rounded-lg bg-indigo-600/30" />
        </div>
      </div>

      {/* Row 1: 4 Student KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="p-4 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[120px]"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-800/80" />
              <Skeleton className="h-7 w-14 bg-slate-300 dark:bg-slate-700/90 rounded" />
            </div>
            <div className="space-y-1 mt-auto">
              <Skeleton className="h-3 w-24 bg-slate-200 dark:bg-slate-800/70 rounded" />
              <Skeleton className="h-2 w-28 bg-slate-200/70 dark:bg-slate-800/50 rounded" />
            </div>
          </div>
        ))}
      </div>

      {/* Row 2: Score Analytics Area Chart & Study Target Widget */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl h-[320px] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-40 bg-slate-200 dark:bg-slate-800/90 rounded" />
            <Skeleton className="h-6 w-20 rounded-md bg-slate-200 dark:bg-slate-800/70" />
          </div>
          <div className="h-52 rounded-lg bg-slate-100/50 dark:bg-slate-900/40 border border-slate-200/40 dark:border-slate-800/30 flex items-center justify-center p-4">
            <Skeleton className="w-full h-36 bg-slate-200/60 dark:bg-slate-800/40 rounded" />
          </div>
        </div>

        <div className="p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl h-[320px] flex flex-col justify-between">
          <Skeleton className="h-4 w-32 bg-slate-200 dark:bg-slate-800/90 rounded" />
          <div className="space-y-3">
            <Skeleton className="h-10 w-full rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
            <Skeleton className="h-10 w-full rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
            <Skeleton className="h-10 w-full rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
          </div>
          <Skeleton className="h-8 w-full rounded-lg bg-indigo-600/20" />
        </div>
      </div>
    </div>
  );
}

/**
 * Dedicated Aspirant Dashboard Skeleton
 * Matches Aspirant's Target Exam badge, 4 Competitive KPIs, Countdown timer, and syllabus matrix.
 */
export function AspirantDashboardSkeleton() {
  return (
    <div className="space-y-5 p-4 md:p-6 animate-pulse select-none">
      {/* Header Target Exam & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div className="space-y-1">
          <Skeleton className="h-6 w-52 bg-slate-200 dark:bg-slate-800/90 rounded-lg" />
          <Skeleton className="h-3.5 w-72 bg-slate-200/70 dark:bg-slate-800/50 rounded" />
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-7 w-32 rounded-full bg-sky-500/15" />
          <Skeleton className="h-7 w-28 rounded-full bg-slate-200/80 dark:bg-slate-800/70" />
          <Skeleton className="h-8 w-32 rounded-lg bg-sky-600/30" />
        </div>
      </div>

      {/* Row 1: 4 Competitive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="p-4 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[120px]"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-800/80" />
              <Skeleton className="h-6 w-16 bg-slate-300 dark:bg-slate-700/90 rounded" />
            </div>
            <div className="space-y-1 mt-auto">
              <Skeleton className="h-3 w-28 bg-slate-200 dark:bg-slate-800/70 rounded" />
              <Skeleton className="h-2 w-32 bg-slate-200/70 dark:bg-slate-800/50 rounded" />
            </div>
          </div>
        ))}
      </div>

      {/* Row 2: Accuracy Area Chart & Syllabus Coverage Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl h-[320px] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-44 bg-slate-200 dark:bg-slate-800/90 rounded" />
            <Skeleton className="h-6 w-24 rounded-md bg-slate-200 dark:bg-slate-800/70" />
          </div>
          <div className="h-52 rounded-lg bg-slate-100/50 dark:bg-slate-900/40 border border-slate-200/40 dark:border-slate-800/30 flex items-center justify-center p-4">
            <Skeleton className="w-full h-36 bg-slate-200/60 dark:bg-slate-800/40 rounded" />
          </div>
        </div>

        <div className="p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl h-[320px] flex flex-col justify-between">
          <Skeleton className="h-4 w-36 bg-slate-200 dark:bg-slate-800/90 rounded" />
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, j) => (
              <div key={j} className="space-y-1">
                <div className="flex justify-between">
                  <Skeleton className="h-2.5 w-20 bg-slate-200 dark:bg-slate-800/70 rounded" />
                  <Skeleton className="h-2.5 w-8 bg-slate-200 dark:bg-slate-800/70 rounded" />
                </div>
                <Skeleton className="h-2 w-full rounded bg-slate-200/60 dark:bg-slate-800/50" />
              </div>
            ))}
          </div>
          <Skeleton className="h-8 w-full rounded-lg bg-sky-600/20" />
        </div>
      </div>
    </div>
  );
}

/**
 * Control Room Header Skeleton
 */
export function ControlRoomHeaderSkeleton() {
  return (
    <div className="rounded-2xl bg-[#0C1226]/90 border border-white/[0.08] p-5 shadow-2xl backdrop-blur-2xl space-y-4 animate-pulse select-none">
      {/* Top Breadcrumb & Status */}
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
        <Skeleton className="h-3.5 w-56 bg-slate-800/80 rounded" />
        <Skeleton className="h-6 w-24 rounded-full bg-slate-800/80" />
      </div>

      {/* Main Title, Code, and Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-7 w-80 bg-slate-700/90 rounded-xl" />
            <Skeleton className="h-5 w-20 rounded bg-slate-800/70" />
            <Skeleton className="h-5 w-16 rounded bg-slate-800/70" />
          </div>
          <Skeleton className="h-3.5 w-60 bg-slate-800/60 rounded" />
        </div>

        {/* Action Controls Shimmer */}
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-9 w-20 rounded-xl bg-slate-800/80" />
          <Skeleton className="h-9 w-24 rounded-xl bg-slate-800/80" />
          <Skeleton className="h-9 w-28 rounded-xl bg-slate-800/80" />
          <Skeleton className="h-9 w-28 rounded-xl bg-slate-800/80" />
          <Skeleton className="h-9 w-24 rounded-xl bg-slate-800/80" />
        </div>
      </div>

      {/* Bottom Metadata Pills */}
      <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-white/[0.06]">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-6 w-28 rounded-lg bg-slate-800/60" />
        ))}
      </div>
    </div>
  );
}

/**
 * Control Room Tab-Level Skeletons
 */
export function ControlRoomTabSkeleton({ tab = "overview" }: { tab?: string }) {
  if (tab === "questions") {
    return (
      <div className="space-y-5 animate-pulse select-none">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="p-4 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-2">
              <Skeleton className="h-3 w-20 bg-slate-800/60 rounded" />
              <Skeleton className="h-6 w-12 bg-slate-700/80 rounded-lg" />
            </div>
          ))}
        </div>
        <div className="p-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-40 bg-slate-800/90 rounded" />
            <Skeleton className="h-7 w-48 bg-slate-800/80 rounded-xl" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Array.from({ length: 6 }).map((_, j) => (
              <div key={j} className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/40 space-y-3">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-4 w-16 bg-slate-800/80 rounded" />
                  <Skeleton className="h-4 w-16 bg-slate-800/60 rounded-full" />
                </div>
                <Skeleton className="h-3.5 w-full bg-slate-800/70 rounded" />
                <Skeleton className="h-3.5 w-3/4 bg-slate-800/70 rounded" />
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <Skeleton className="h-7 rounded-lg bg-slate-800/50" />
                  <Skeleton className="h-7 rounded-lg bg-slate-800/50" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tab === "candidates") {
    return (
      <div className="space-y-5 animate-pulse select-none">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="p-4 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-2">
              <Skeleton className="h-3 w-16 bg-slate-800/60 rounded" />
              <Skeleton className="h-6 w-10 bg-slate-700/80 rounded" />
            </div>
          ))}
        </div>
        <div className="p-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <Skeleton className="h-8 w-72 bg-slate-800/80 rounded-xl" />
            <Skeleton className="h-8 w-40 bg-slate-800/80 rounded-xl" />
          </div>
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, k) => (
              <div key={k} className="p-3 rounded-xl bg-slate-900/50 border border-slate-800/40 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Skeleton className="w-8 h-8 rounded-xl bg-slate-800/80" />
                  <div className="space-y-1">
                    <Skeleton className="h-3.5 w-32 bg-slate-700/80 rounded" />
                    <Skeleton className="h-2.5 w-20 bg-slate-800/60 rounded" />
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <Skeleton className="h-3 w-28 bg-slate-800/60 rounded" />
                  <Skeleton className="h-5 w-20 rounded-full bg-slate-800/70" />
                  <Skeleton className="h-7 w-14 rounded-lg bg-slate-800/80" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Default Overview Tab Skeleton
  return (
    <div className="space-y-5 animate-pulse select-none">
      {/* 8 Metric Pills */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="p-3.5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-2">
            <Skeleton className="h-3 w-16 bg-slate-800/60 rounded" />
            <Skeleton className="h-6 w-10 bg-slate-700/80 rounded" />
          </div>
        ))}
      </div>

      {/* Trend & Donut Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-4">
          <Skeleton className="h-4 w-44 bg-slate-800/90 rounded" />
          <div className="h-52 rounded-xl bg-slate-900/60 border border-slate-800/40 flex items-center justify-center">
            <Skeleton className="h-36 w-full max-w-lg bg-slate-800/50 rounded-lg" />
          </div>
        </div>
        <div className="p-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-4 flex flex-col justify-between">
          <Skeleton className="h-4 w-40 bg-slate-800/90 rounded" />
          <div className="flex items-center justify-center py-4">
            <Skeleton className="w-36 h-36 rounded-full bg-slate-800/70" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-full bg-slate-800/60 rounded" />
            <Skeleton className="h-3 w-3/4 bg-slate-800/60 rounded" />
          </div>
        </div>
      </div>

      {/* Live Candidates Table & Activity Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-3">
          <Skeleton className="h-4 w-36 bg-slate-800/90 rounded" />
          {Array.from({ length: 5 }).map((_, m) => (
            <div key={m} className="p-3 rounded-xl bg-slate-900/50 border border-slate-800/40 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Skeleton className="w-7 h-7 rounded-lg bg-slate-800/80" />
                <Skeleton className="h-3 w-32 bg-slate-800/70 rounded" />
              </div>
              <Skeleton className="h-3 w-20 bg-slate-800/60 rounded" />
            </div>
          ))}
        </div>
        <div className="p-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 space-y-3">
          <Skeleton className="h-4 w-32 bg-slate-800/90 rounded" />
          {Array.from({ length: 4 }).map((_, n) => (
            <div key={n} className="p-3 rounded-xl bg-slate-900/50 border border-slate-800/40 space-y-1.5">
              <Skeleton className="h-3 w-24 bg-slate-800/80 rounded" />
              <Skeleton className="h-2.5 w-40 bg-slate-800/50 rounded" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Complete Control Room Page Skeleton
 */
export function ControlRoomPageSkeleton() {
  return (
    <div className="relative min-h-screen bg-[#070d19] text-slate-100 p-4 sm:p-6 space-y-5 overflow-hidden">
      <ControlRoomHeaderSkeleton />
      <div className="flex items-center gap-2 overflow-x-auto py-1">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-28 rounded-xl bg-slate-800/80 shrink-0" />
        ))}
      </div>
      <ControlRoomTabSkeleton tab="overview" />
    </div>
  );
}
