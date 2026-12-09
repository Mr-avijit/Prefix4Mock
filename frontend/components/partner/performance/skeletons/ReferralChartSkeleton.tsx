"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function ReferralChartSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading referral performance chart"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 flex flex-col justify-between min-h-[320px]"
    >
      <span className="sr-only">Loading daily referral clicks and attributed signups chart</span>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <SkeletonBlock className="h-5 w-44 rounded-md" />
          <SkeletonBlock className="h-3.5 w-64 max-w-full rounded" />
        </div>
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-4 w-16 rounded" />
          <SkeletonBlock className="h-4 w-16 rounded" />
        </div>
      </div>

      <div className="mt-6 space-y-5 flex-1 flex flex-col justify-between py-2">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center gap-3">
            <SkeletonBlock className="h-3 w-6 rounded shrink-0" />
            <div className="h-px flex-1 border-b border-dashed border-slate-200 dark:border-[rgba(148,163,184,0.12)]" aria-hidden="true" />
          </div>
        ))}
      </div>
    </section>
  );
}
