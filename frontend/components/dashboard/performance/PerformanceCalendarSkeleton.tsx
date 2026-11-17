import React from "react";
import { Skeleton } from "../shared/DashboardSkeletons";

export default function PerformanceCalendarSkeleton() {
  return (
    <div className="bg-white dark:bg-[#0b1220]/40 border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-sm flex flex-col" aria-busy="true">
      {/* Header bar */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Skeleton className="w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-800/40" />
          <Skeleton className="h-4 w-32 bg-slate-200 dark:bg-slate-800/60" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-6 w-6 rounded bg-slate-200 dark:bg-slate-800/40" />
          <Skeleton className="h-4 w-20 bg-slate-200 dark:bg-slate-800/60" />
          <Skeleton className="h-6 w-6 rounded bg-slate-200 dark:bg-slate-800/40" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 flex-1 min-h-[300px]">
        {/* Calendar days grid */}
        <div className="sm:col-span-8 p-4 flex flex-col justify-between space-y-3">
          <div className="grid grid-cols-7 gap-4 border-b border-slate-200 dark:border-slate-800 pb-2">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className="h-3 w-6 mx-auto bg-slate-200 dark:bg-slate-800/60" />
            ))}
          </div>
          
          <div className="grid grid-cols-7 gap-1.5 flex-grow pt-1">
            {Array.from({ length: 35 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full rounded-lg bg-slate-100 dark:bg-slate-800/30" />
            ))}
          </div>

          {/* Legend scale */}
          <div className="flex items-center justify-start gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <Skeleton className="w-2.5 h-2.5 rounded bg-slate-200 dark:bg-slate-800/40" />
                <Skeleton className="h-2 w-10 bg-slate-200 dark:bg-slate-800/30" />
              </div>
            ))}
          </div>
        </div>

        {/* Selected Date Details Panel */}
        <div className="sm:col-span-4 p-4 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/5 flex flex-col">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-2">
            <Skeleton className="h-2.5 w-16 bg-slate-200 dark:bg-slate-800/40" />
            <Skeleton className="h-4 w-28 bg-slate-200 dark:bg-slate-800/60 mt-1.5" />
          </div>
          <div className="flex-grow mt-4 space-y-3">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/10 space-y-2 shadow-sm">
                <Skeleton className="h-3.5 w-full bg-slate-200 dark:bg-slate-800/60" />
                <div className="flex justify-between items-center pt-1">
                  <Skeleton className="h-2.5 w-16 bg-slate-200 dark:bg-slate-800/40" />
                  <Skeleton className="h-4 w-12 rounded bg-slate-200 dark:bg-slate-800/40" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}