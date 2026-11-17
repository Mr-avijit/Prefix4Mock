import React from "react";
import { Skeleton } from "../shared/DashboardSkeletons";

export default function PerformanceCompareSkeleton() {
  return (
    <div className="bg-white dark:bg-[#0b1220]/40 border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-sm flex flex-col space-y-4 p-4 justify-between h-full" aria-busy="true">
      {/* Header bar */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Skeleton className="w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-800/40" />
          <Skeleton className="h-4 w-36 bg-slate-200 dark:bg-slate-800/60" />
        </div>
        <Skeleton className="h-7 w-36 rounded-lg bg-slate-200 dark:bg-slate-800/40" />
      </div>

      <div className="grid grid-cols-2 gap-4 flex-1">
        {/* Current Period Card */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/10 space-y-3 flex flex-col justify-between shadow-sm">
          <div className="space-y-1">
            <Skeleton className="h-3 w-20 bg-slate-200 dark:bg-slate-800/60" />
            <Skeleton className="h-7 w-8 bg-slate-200 dark:bg-slate-800/40 mt-1" />
            <Skeleton className="h-2.5 w-24 bg-slate-200 dark:bg-slate-800/30" />
          </div>
          <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-2">
            <div className="flex justify-between"><Skeleton className="h-2.5 w-12 bg-slate-200 dark:bg-slate-800/30" /><Skeleton className="h-2.5 w-8 bg-slate-200 dark:bg-slate-800/40" /></div>
            <div className="flex justify-between"><Skeleton className="h-2.5 w-12 bg-slate-200 dark:bg-slate-800/30" /><Skeleton className="h-2.5 w-8 bg-slate-200 dark:bg-slate-800/40" /></div>
          </div>
        </div>

        {/* Prior Period Card */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/10 space-y-3 flex flex-col justify-between shadow-sm">
          <div className="space-y-1">
            <Skeleton className="h-3 w-16 bg-slate-200 dark:bg-slate-800/60" />
            <Skeleton className="h-7 w-8 bg-slate-200 dark:bg-slate-800/40 mt-1" />
            <Skeleton className="h-2.5 w-24 bg-slate-200 dark:bg-slate-800/30" />
          </div>
          <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-2">
            <div className="flex justify-between"><Skeleton className="h-2.5 w-12 bg-slate-200 dark:bg-slate-800/30" /><Skeleton className="h-2.5 w-8 bg-slate-200 dark:bg-slate-800/40" /></div>
            <div className="flex justify-between"><Skeleton className="h-2.5 w-12 bg-slate-200 dark:bg-slate-800/30" /><Skeleton className="h-2.5 w-8 bg-slate-200 dark:bg-slate-800/40" /></div>
          </div>
        </div>
      </div>
    </div>
  );
}