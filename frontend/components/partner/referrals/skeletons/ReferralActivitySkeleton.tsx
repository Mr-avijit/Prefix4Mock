"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function ReferralActivitySkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading referral conversion and attribution activity"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] overflow-hidden"
    >
      <span className="sr-only">Loading referral conversion and attribution records</span>
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-[rgba(148,163,184,0.1)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <SkeletonBlock className="w-5 h-5 rounded mt-0.5 shrink-0" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <SkeletonBlock className="h-4 sm:h-5 w-64 max-w-full rounded-md" />
            <SkeletonBlock className="h-3.5 w-80 max-w-full rounded" />
          </div>
        </div>
        <SkeletonBlock className="h-9 w-32 rounded-xl shrink-0" />
      </div>

      <div className="p-4 sm:p-6 space-y-3">
        {[0, 1, 2, 3].map((row) => (
          <div
            key={row}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.1)] bg-slate-50/50 dark:bg-[#0D1322]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <SkeletonBlock className="h-4 w-36 rounded" />
              <SkeletonBlock className="h-4 w-28 rounded hidden sm:block" />
            </div>
            <div className="flex items-center gap-3">
              <SkeletonBlock className="h-5 w-20 rounded-full" />
              <SkeletonBlock className="h-3.5 w-20 rounded" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
