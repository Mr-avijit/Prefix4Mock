"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function PerformanceMetricsSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading performance summary KPIs"
      className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
    >
      <span className="sr-only">Loading referral clicks, signups, conversion rate, and coupon KPIs</span>
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <SkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
              <div className="space-y-1.5 min-w-0">
                <SkeletonBlock className="h-3 w-24 rounded" />
                <SkeletonBlock className="h-7 w-14 rounded-md" />
              </div>
            </div>
            <SkeletonBlock className="w-4 h-4 rounded shrink-0" />
          </div>
          <SkeletonBlock className="h-3 w-36 max-w-full rounded" />
        </div>
      ))}
    </section>
  );
}
