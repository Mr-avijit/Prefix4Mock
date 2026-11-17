import React from "react";
import { Skeleton } from "../shared/DashboardSkeletons";

interface PerformanceChartSkeletonProps {
  heightClass?: string;
  titleWidth?: string;
}

export default function PerformanceChartSkeleton({
  heightClass = "h-[300px]",
  titleWidth = "w-32"
}: PerformanceChartSkeletonProps) {
  return (
    <div className="bg-white dark:bg-[#0b1220]/40 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 flex flex-col space-y-6 shadow-sm h-full justify-between" aria-busy="true">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3 space-y-2">
        <Skeleton className={`h-4 ${titleWidth} bg-slate-200 dark:bg-slate-800/60`} />
        <Skeleton className="h-2.5 w-48 bg-slate-200 dark:bg-slate-800/40" />
      </div>

      <div className={`relative ${heightClass} w-full min-h-0 flex flex-col justify-between pt-4`}>
        {/* Horizontal grid lines */}
        <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-20">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="border-b border-slate-300 dark:border-slate-700 border-dashed w-full h-0" />
          ))}
        </div>

        {/* Shimmer graph bar elements or path */}
        <div className="h-full flex items-end justify-between gap-3 pt-6 z-10">
          {Array.from({ length: 8 }).map((_, i) => {
            const heights = ["h-1/3", "h-2/5", "h-3/5", "h-2/3", "h-4/5", "h-1/2", "h-3/4", "h-2/3"];
            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                <Skeleton className={`w-full ${heights[i]} rounded-t-lg bg-indigo-500/20`} />
                <Skeleton className="h-2.5 w-6 bg-slate-200 dark:bg-slate-800/30 shrink-0" />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}