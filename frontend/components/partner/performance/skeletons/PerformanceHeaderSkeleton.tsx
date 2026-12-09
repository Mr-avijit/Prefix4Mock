"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function PerformanceHeaderSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading performance analytics header"
      className="space-y-4"
    >
      <span className="sr-only">Loading performance analytics header and date filters</span>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-stretch gap-3.5 min-w-0">
          <SkeletonBlock className="w-1 rounded-full shrink-0 self-stretch min-h-[48px]" />
          <div className="space-y-2 py-0.5 min-w-0">
            <SkeletonBlock className="h-7 w-56 sm:w-64 rounded-lg" />
            <SkeletonBlock className="h-4 w-72 sm:w-96 max-w-full rounded-md" />
          </div>
        </div>
        <SkeletonBlock className="h-7 w-44 rounded-full shrink-0" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <SkeletonBlock className="h-9 w-28 rounded-xl" />
          <SkeletonBlock className="h-9 w-28 rounded-xl" />
          <SkeletonBlock className="h-9 w-28 rounded-xl" />
          <SkeletonBlock className="h-9 w-24 rounded-xl" />
        </div>
        <SkeletonBlock className="h-9 w-36 rounded-xl" />
      </div>
    </section>
  );
}
