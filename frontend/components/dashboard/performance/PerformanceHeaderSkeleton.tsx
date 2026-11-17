import React from "react";
import { Skeleton } from "../shared/DashboardSkeletons";

export default function PerformanceHeaderSkeleton() {
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-6 w-56 bg-slate-200 dark:bg-slate-800/60" />
        <Skeleton className="h-3 w-80 bg-slate-200 dark:bg-slate-800/40" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-xl p-0.5 gap-0.5 h-8 w-60">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex-1 h-6 rounded-lg bg-slate-200 dark:bg-slate-800/60" />
          ))}
        </div>
      </div>
    </div>
  );
}