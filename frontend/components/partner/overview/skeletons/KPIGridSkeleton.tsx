"use client";

import React from "react";
import { SkeletonBlock } from "./SkeletonBlock";

export default function KPIGridSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading performance metrics"
      className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
    >
      <span className="sr-only">Loading referral and coupon KPI metrics</span>
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-3.5 sm:p-5 flex items-start gap-3 sm:gap-3.5"
        >
          <SkeletonBlock className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <SkeletonBlock className="h-3.5 w-24 max-w-full rounded" />
            <SkeletonBlock className="h-7 w-12 rounded-md" />
            <SkeletonBlock className="h-3 w-32 max-w-full rounded" />
          </div>
        </div>
      ))}
    </section>
  );
}
