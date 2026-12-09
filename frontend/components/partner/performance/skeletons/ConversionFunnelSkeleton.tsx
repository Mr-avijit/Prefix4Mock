"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function ConversionFunnelSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading conversion funnel"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-5 min-h-[320px]"
    >
      <span className="sr-only">Loading referral conversion funnel</span>
      <div className="space-y-2">
        <SkeletonBlock className="h-5 w-40 rounded-md" />
        <SkeletonBlock className="h-3.5 w-56 max-w-full rounded" />
      </div>

      <div className="space-y-3 pt-1 flex flex-col items-center">
        <SkeletonBlock className="h-14 w-full rounded-xl" />
        <SkeletonBlock className="h-14 w-5/6 rounded-xl" />
        <SkeletonBlock className="h-14 w-2/3 rounded-xl" />
      </div>
    </section>
  );
}
