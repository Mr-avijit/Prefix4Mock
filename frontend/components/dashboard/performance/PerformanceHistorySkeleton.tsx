import React from "react";
import { Skeleton } from "../shared/DashboardSkeletons";

export default function PerformanceHistorySkeleton() {
  return (
    <div className="bg-white dark:bg-[#0b1220]/40 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 flex flex-col space-y-6 shadow-sm" aria-busy="true">
      <div className="flex items-center justify-between gap-3 flex-wrap border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="space-y-1">
          <Skeleton className="h-4 w-36 bg-slate-200 dark:bg-slate-800/60" />
          <Skeleton className="h-3 w-72 bg-slate-200 dark:bg-slate-800/40" />
        </div>
        <Skeleton className="h-8 w-56 rounded-xl bg-slate-200 dark:bg-slate-800/40" />
      </div>

      {/* Filters Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-950/20 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="space-y-1.5">
          <Skeleton className="h-2.5 w-10 bg-slate-200 dark:bg-slate-800/50" />
          <Skeleton className="h-8 w-full rounded-xl bg-slate-200 dark:bg-slate-800/30" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="h-2.5 w-10 bg-slate-200 dark:bg-slate-800/50" />
          <Skeleton className="h-8 w-full rounded-xl bg-slate-200 dark:bg-slate-800/30" />
        </div>
        <div className="space-y-1.5 col-span-2 sm:col-span-1">
          <Skeleton className="h-2.5 w-16 bg-slate-200 dark:bg-slate-800/50" />
          <Skeleton className="h-8 w-full rounded-xl bg-slate-200 dark:bg-slate-800/30" />
        </div>
      </div>

      {/* Timeline List cards */}
      <div className="space-y-3 max-h-[360px] overflow-hidden pr-0.5">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-850 bg-slate-50/70 dark:bg-slate-900/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="space-y-2 min-w-0 flex-1">
              <Skeleton className="h-4 w-3/4 bg-slate-200 dark:bg-slate-800/60" />
              <Skeleton className="h-2.5 w-1/2 bg-slate-200 dark:bg-slate-800/40" />
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <Skeleton className="h-4 w-8 bg-slate-200 dark:bg-slate-800/40" />
              <Skeleton className="h-5.5 w-16 rounded-lg bg-slate-200 dark:bg-slate-800/40" />
            </div>
          </div>
        ))}
      </div>

      {/* Timeline Pagination footer */}
      <div className="flex justify-between items-center pt-3 border-t border-slate-200 dark:border-slate-850">
        <Skeleton className="h-7 w-12 rounded bg-slate-200 dark:bg-slate-800/40" />
        <Skeleton className="h-3.5 w-24 bg-slate-200 dark:bg-slate-800/40" />
        <Skeleton className="h-7 w-12 rounded bg-slate-200 dark:bg-slate-800/40" />
      </div>
    </div>
  );
}