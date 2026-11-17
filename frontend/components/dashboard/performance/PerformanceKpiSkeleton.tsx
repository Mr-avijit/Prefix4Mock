import React from "react";
import { Skeleton } from "../shared/DashboardSkeletons";

export default function PerformanceKpiSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4" aria-busy="true">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="bg-white dark:bg-[#0b1220]/60 border border-slate-200 dark:border-slate-800/80 p-4 rounded-2xl relative overflow-hidden space-y-3 h-[105px] flex flex-col justify-between shadow-sm"
        >
          {/* Icon placeholder top-right */}
          <div className="absolute -right-3 -top-3 w-16 h-16 bg-slate-100 dark:bg-slate-800/20 rounded-full flex items-center justify-center">
            <Skeleton className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800/40" />
          </div>
          
          <div className="space-y-1.5 z-10">
            <Skeleton className="h-3 w-20 bg-slate-200 dark:bg-slate-800/60" />
            <Skeleton className="h-6 w-12 bg-slate-200 dark:bg-slate-800/40 mt-1" />
          </div>
          <Skeleton className="h-3 w-28 bg-slate-200 dark:bg-slate-800/30" />
        </div>
      ))}
    </div>
  );
}