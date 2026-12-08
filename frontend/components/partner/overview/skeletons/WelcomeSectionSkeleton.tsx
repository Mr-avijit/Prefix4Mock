"use client";

import React from "react";
import { SkeletonBlock } from "./SkeletonBlock";

export default function WelcomeSectionSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading partner greeting"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <span className="sr-only">Loading partner greeting and verification status</span>
      <div className="flex items-stretch gap-3.5 min-w-0">
        <SkeletonBlock className="w-1 rounded-full shrink-0 self-stretch min-h-[48px]" />
        <div className="space-y-2 py-0.5 min-w-0">
          <SkeletonBlock className="h-7 sm:h-8 w-56 sm:w-64 rounded-lg" />
          <SkeletonBlock className="h-4 w-48 sm:w-56 rounded-md" />
        </div>
      </div>

      <div className="flex flex-col sm:items-end gap-2 shrink-0">
        <SkeletonBlock className="h-7 w-36 rounded-full" />
        <SkeletonBlock className="h-3 w-28 rounded" />
      </div>
    </section>
  );
}
