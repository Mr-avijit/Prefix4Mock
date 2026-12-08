"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function ReferralMetricsSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading referral performance summary"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-5 space-y-4"
    >
      <span className="sr-only">Loading referral click, signup, and conversion metrics</span>
      <div className="flex items-center gap-2.5">
        <SkeletonBlock className="w-5 h-5 rounded shrink-0" />
        <SkeletonBlock className="h-4 w-52 rounded-md" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className={`rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.12)] bg-slate-50/70 dark:bg-[#0D1322] p-3.5 sm:p-4 flex items-center gap-3 ${
              idx === 2 ? "col-span-2 lg:col-span-1" : ""
            }`}
          >
            <SkeletonBlock className="w-9 h-9 rounded-xl shrink-0" />
            <div className="space-y-1.5 flex-1 min-w-0">
              <SkeletonBlock className="h-3 w-28 max-w-full rounded" />
              <SkeletonBlock className="h-6 w-14 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
