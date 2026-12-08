"use client";

import React from "react";
import { SkeletonBlock } from "./SkeletonBlock";

export default function ReferralActivitySkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading referral activity chart"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 flex flex-col justify-between min-h-[320px]"
    >
      <span className="sr-only">Loading referral activity chart</span>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <SkeletonBlock className="w-5 h-5 rounded mt-0.5 shrink-0" />
          <div className="space-y-2">
            <SkeletonBlock className="h-5 w-32 rounded-md" />
            <SkeletonBlock className="h-3.5 w-64 max-w-full rounded" />
          </div>
        </div>
        <SkeletonBlock className="h-9 w-32 rounded-xl shrink-0" />
      </div>

      <div className="mt-6 flex-1 flex flex-col justify-between gap-6 py-2">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center gap-3">
            <SkeletonBlock className="h-3 w-3 rounded shrink-0" />
            <div className="h-px flex-1 border-b border-dashed border-slate-200 dark:border-[rgba(148,163,184,0.1)]" aria-hidden="true" />
          </div>
        ))}
      </div>
    </section>
  );
}
