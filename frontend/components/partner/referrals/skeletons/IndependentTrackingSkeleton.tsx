"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function IndependentTrackingSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading tracking information"
      className="rounded-xl border border-purple-200 dark:border-[rgba(139,53,245,0.22)] bg-purple-50/50 dark:bg-[rgba(139,53,245,0.06)] p-3.5 flex items-start gap-2.5"
    >
      <span className="sr-only">Loading independent tracking explanation</span>
      <SkeletonBlock className="w-4 h-4 rounded-full shrink-0 mt-0.5" />
      <div className="flex-1 space-y-1.5">
        <SkeletonBlock className="h-3 w-full max-w-2xl rounded" />
        <SkeletonBlock className="h-3 w-4/5 max-w-xl rounded" />
      </div>
    </div>
  );
}
