"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function SignupTrendsSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading signup trends"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-5 min-h-[260px]"
    >
      <span className="sr-only">Loading weekly attributed signup trends</span>
      <div className="space-y-2">
        <SkeletonBlock className="h-5 w-32 rounded-md" />
        <SkeletonBlock className="h-3.5 w-52 max-w-full rounded" />
      </div>

      <div className="flex items-end justify-around gap-4 h-36 pt-4 px-2">
        <SkeletonBlock className="w-12 sm:w-16 h-16 rounded-t-xl" />
        <SkeletonBlock className="w-12 sm:w-16 h-24 rounded-t-xl" />
        <SkeletonBlock className="w-12 sm:w-16 h-28 rounded-t-xl" />
        <SkeletonBlock className="w-12 sm:w-16 h-32 rounded-t-xl" />
      </div>
    </section>
  );
}
