import React from "react";
import { Skeleton } from "../shared/DashboardSkeletons";

export default function PerformanceSubjectTableSkeleton() {
  return (
    <div className="bg-white dark:bg-[#0b1220]/40 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 space-y-6 flex flex-col shadow-sm" aria-busy="true">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Skeleton className="w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-800/40" />
          <Skeleton className="h-4 w-52 bg-slate-200 dark:bg-slate-800/60" />
        </div>
      </div>
      
      {/* Bar Chart Area Placeholder */}
      <div className="relative h-[220px] w-full min-h-0 flex flex-col justify-end pt-4">
        <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-20">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="border-b border-slate-300 dark:border-slate-700 border-dashed w-full h-0" />
          ))}
        </div>
        <div className="h-full flex items-end justify-around gap-6 pt-6 z-10">
          {Array.from({ length: 5 }).map((_, i) => {
            const heights = ["h-2/5", "h-3/5", "h-2/3", "h-4/5", "h-1/2"];
            return (
              <div key={i} className="w-16 flex flex-col items-center gap-2 h-full justify-end">
                <Skeleton className={`w-8 ${heights[i]} rounded-t-lg bg-indigo-500/25`} />
                <Skeleton className="h-2.5 w-12 bg-slate-200 dark:bg-slate-800/30 shrink-0" />
              </div>
            );
          })}
        </div>
      </div>

      {/* Table Section */}
      <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex-grow">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <Skeleton className="h-3 w-28 bg-slate-200 dark:bg-slate-800/60" />
          <Skeleton className="h-8 w-64 rounded-xl bg-slate-200 dark:bg-slate-800/40" />
        </div>

        <div className="overflow-x-auto w-full relative">
          <table className="w-full text-left border-collapse min-w-[600px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20">
                {["Subject", "Attempts", "Avg Score", "Highest", "Lowest", "Accuracy", "Trend"].map((label, idx) => (
                  <th key={idx} className="py-3 px-4">
                    <Skeleton className={`h-3 w-16 bg-slate-200 dark:bg-slate-800/50 ${label !== "Subject" ? "mx-auto" : ""}`} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx}>
                  <td className="py-3 px-4"><Skeleton className="h-3.5 w-24 bg-slate-200 dark:bg-slate-800/60" /></td>
                  <td className="py-3 px-4"><Skeleton className="h-3.5 w-8 bg-slate-200 dark:bg-slate-800/40 mx-auto" /></td>
                  <td className="py-3 px-4"><Skeleton className="h-3.5 w-10 bg-slate-200 dark:bg-slate-800/40 mx-auto" /></td>
                  <td className="py-3 px-4"><Skeleton className="h-3.5 w-10 bg-slate-200 dark:bg-slate-800/40 mx-auto" /></td>
                  <td className="py-3 px-4"><Skeleton className="h-3.5 w-10 bg-slate-200 dark:bg-slate-800/40 mx-auto" /></td>
                  <td className="py-3 px-4"><Skeleton className="h-3.5 w-10 bg-slate-200 dark:bg-slate-800/40 mx-auto" /></td>
                  <td className="py-3 px-4"><Skeleton className="h-3.5 w-10 bg-slate-200 dark:bg-slate-800/40 mx-auto" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Table Pagination */}
        <div className="flex justify-between items-center pt-3 border-t border-slate-200 dark:border-slate-800 flex-wrap gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Skeleton className="h-3.5 w-24 bg-slate-200 dark:bg-slate-800/40" />
            <Skeleton className="h-7 w-20 rounded bg-slate-200 dark:bg-slate-800/45" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-12 rounded bg-slate-200 dark:bg-slate-800/45" />
            <Skeleton className="h-7 w-12 rounded bg-slate-200 dark:bg-slate-800/45" />
          </div>
        </div>
      </div>
    </div>
  );
}