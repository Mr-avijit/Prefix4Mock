"use client";

import React from "react";
import { SkeletonBlock } from "./SkeletonBlock";

export default function EarningsStatusSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading earnings and policy status"
      className="rounded-2xl border border-amber-200 dark:border-[rgba(231,169,39,0.22)] bg-amber-50/70 dark:bg-[#161414] p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4"
    >
      <span className="sr-only">Loading financial governance and policy status</span>
      <SkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
      <div className="flex-1 min-w-0 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <SkeletonBlock className="h-5 w-44 rounded-md" />
          <SkeletonBlock className="h-5 w-40 rounded-full" />
        </div>
        <SkeletonBlock className="h-3.5 w-full max-w-2xl rounded" />
        <SkeletonBlock className="h-3.5 w-72 max-w-full rounded" />
      </div>
    </section>
  );
}
