"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function AttributionInsightsSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading attribution insights"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-4"
    >
      <span className="sr-only">Loading key attribution takeaways</span>
      <div className="space-y-2">
        <SkeletonBlock className="h-5 w-40 rounded-md" />
        <SkeletonBlock className="h-3.5 w-64 max-w-full rounded" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.12)] bg-slate-50/70 dark:bg-[#0D1322] p-3.5 flex items-center gap-3"
          >
            <SkeletonBlock className="w-9 h-9 rounded-xl shrink-0" />
            <div className="space-y-1.5 flex-1 min-w-0">
              <SkeletonBlock className="h-3.5 w-36 max-w-full rounded" />
              <SkeletonBlock className="h-3 w-44 max-w-full rounded" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
