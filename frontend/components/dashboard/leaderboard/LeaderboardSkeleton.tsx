import React from "react";
import { Skeleton } from "../shared/DashboardSkeletons";

export default function LeaderboardSkeleton() {
  return (
    <div className="space-y-6 text-slate-800 dark:text-slate-200" aria-busy="true">
      
      {/* Header Skeleton */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-2">
          <Skeleton className="h-6 w-48 bg-slate-200 dark:bg-slate-800/60" />
          <Skeleton className="h-3.5 w-80 bg-slate-200 dark:bg-slate-800/40" />
        </div>
        
        {/* Timeframe selectors */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-xl p-0.5 gap-0.5 h-8 w-48">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex-1 h-6 rounded-lg bg-slate-200 dark:bg-slate-800/60" />
          ))}
        </div>
      </div>

      {/* Category Tabs Skeleton */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-4 pb-0.5">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-24 bg-slate-200 dark:bg-slate-800/50 rounded-t-lg" />
        ))}
      </div>

      {/* Top 3 Podium Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end pt-4 max-w-4xl mx-auto">
        
        {/* Podium 2: Silver (Left) */}
        <div className="bg-white dark:bg-[#0b1220]/45 border border-slate-200 dark:border-slate-800/60 p-5 rounded-2xl flex flex-col items-center space-y-3 h-[180px] justify-center order-2 md:order-1 shadow-sm">
          <div className="relative">
            <Skeleton className="w-14 h-14 rounded-full bg-slate-200 dark:bg-slate-800/50" />
            <Skeleton className="absolute -bottom-2 -right-2 w-6 h-6 rounded-full bg-slate-300 dark:bg-slate-800/70" />
          </div>
          <Skeleton className="h-4 w-28 bg-slate-200 dark:bg-slate-800/60" />
          <Skeleton className="h-3 w-16 bg-slate-200 dark:bg-slate-800/40" />
          <Skeleton className="h-3 w-20 bg-slate-200 dark:bg-slate-800/30" />
        </div>

        {/* Podium 1: Gold (Center - Taller) */}
        <div className="bg-white dark:bg-[#0b1220]/60 border border-amber-200 dark:border-slate-800 p-6 rounded-2xl flex flex-col items-center space-y-4 h-[210px] justify-center order-1 md:order-2 shadow-sm relative">
          <div className="relative">
            <Skeleton className="w-16 h-16 rounded-full bg-slate-200 dark:bg-slate-800/50" />
            <Skeleton className="absolute -bottom-2 -right-2 w-7 h-7 rounded-full bg-slate-300 dark:bg-slate-800/75" />
          </div>
          <Skeleton className="h-4.5 w-32 bg-slate-200 dark:bg-slate-800/65" />
          <Skeleton className="h-3 w-18 bg-slate-200 dark:bg-slate-800/40" />
          <Skeleton className="h-3 w-24 bg-slate-200 dark:bg-slate-800/30" />
        </div>

        {/* Podium 3: Bronze (Right) */}
        <div className="bg-white dark:bg-[#0b1220]/45 border border-slate-200 dark:border-slate-800/60 p-5 rounded-2xl flex flex-col items-center space-y-3 h-[160px] justify-center order-3 md:order-3 shadow-sm">
          <div className="relative">
            <Skeleton className="w-12 h-12 rounded-full bg-slate-200 dark:bg-slate-800/50" />
            <Skeleton className="absolute -bottom-2 -right-2 w-5.5 h-5.5 rounded-full bg-slate-300 dark:bg-slate-800/70" />
          </div>
          <Skeleton className="h-4 w-24 bg-slate-200 dark:bg-slate-800/60" />
          <Skeleton className="h-3 w-14 bg-slate-200 dark:bg-slate-800/40" />
          <Skeleton className="h-3 w-16 bg-slate-200 dark:bg-slate-800/30" />
        </div>

      </div>

      {/* Current User Sticky Card Placeholder */}
      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0b1220]/40 max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Skeleton className="h-5 w-8 bg-slate-200 dark:bg-slate-800/50" />
          <Skeleton className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800/50" />
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-28 bg-slate-200 dark:bg-slate-800/65" />
            <Skeleton className="h-2.5 w-36 bg-slate-200 dark:bg-slate-800/45" />
          </div>
        </div>
        <div className="flex gap-6 items-center">
          <Skeleton className="h-3 w-16 bg-slate-200 dark:bg-slate-800/40" />
          <Skeleton className="h-3 w-16 bg-slate-200 dark:bg-slate-800/40" />
          <Skeleton className="h-3.5 w-10 bg-slate-200 dark:bg-slate-800/50" />
        </div>
      </div>

      {/* Main Table Skeleton */}
      <div className="bg-white dark:bg-[#0b1220]/40 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 space-y-4 shadow-sm">
        {/* Search bar skeleton */}
        <div className="flex justify-between items-center flex-wrap gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
          <Skeleton className="h-3.5 w-24 bg-slate-200 dark:bg-slate-800/55" />
          <Skeleton className="h-8 w-64 rounded-xl bg-slate-200 dark:bg-slate-800/40" />
        </div>

        {/* Table Rows skeleton */}
        <div className="space-y-3.5 pt-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800/60 last:border-0">
              <div className="flex items-center space-x-4 flex-1">
                <Skeleton className="h-4 w-6 bg-slate-200 dark:bg-slate-800/50" />
                <Skeleton className="h-7 w-7 rounded-full bg-slate-200 dark:bg-slate-800/40" />
                <Skeleton className="h-3.5 w-28 bg-slate-200 dark:bg-slate-800/60" />
              </div>
              <div className="flex space-x-8 sm:space-x-12">
                <Skeleton className="h-3 w-10 bg-slate-200 dark:bg-slate-800/40" />
                <Skeleton className="h-3 w-10 bg-slate-200 dark:bg-slate-800/40" />
                <Skeleton className="h-3 w-8 bg-slate-200 dark:bg-slate-800/40" />
                <Skeleton className="h-3 w-6 bg-slate-200 dark:bg-slate-800/40" />
              </div>
            </div>
          ))}
        </div>

        {/* Pagination controls skeleton */}
        <div className="flex justify-between items-center pt-3 border-t border-slate-200 dark:border-slate-800 select-none">
          <Skeleton className="h-7 w-12 rounded bg-slate-200 dark:bg-slate-800/40" />
          <Skeleton className="h-3.5 w-24 bg-slate-200 dark:bg-slate-800/40" />
          <Skeleton className="h-7 w-12 rounded bg-slate-200 dark:bg-slate-800/40" />
        </div>
      </div>

    </div>
  );
}
