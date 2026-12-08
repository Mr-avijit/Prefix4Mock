"use client";

import React from "react";
import { SkeletonBlock } from "./SkeletonBlock";

export default function DashboardHeaderSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading workspace header"
      className="h-16 bg-white dark:bg-[#0B0F19] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0"
    >
      <span className="sr-only">Loading workspace header</span>
      <div className="flex items-center gap-3 min-w-0">
        <SkeletonBlock className="h-5 w-5 rounded-md lg:hidden" />
        <SkeletonBlock className="h-4 w-36 rounded-md" />
      </div>

      <div className="hidden lg:flex flex-1 justify-center px-4">
        <SkeletonBlock className="h-9 w-full max-w-[340px] rounded-xl" />
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <SkeletonBlock className="h-9 w-9 rounded-lg" />
        <SkeletonBlock className="h-9 w-9 rounded-lg" />
        <div className="w-[1px] h-4 bg-slate-200 dark:bg-[rgba(148,163,184,0.13)] mx-0.5 hidden sm:block" aria-hidden="true" />
        <SkeletonBlock className="h-9 w-9 rounded-full" />
        <div className="hidden sm:flex flex-col gap-1.5">
          <SkeletonBlock className="h-3 w-14 rounded" />
          <SkeletonBlock className="h-2.5 w-10 rounded" />
        </div>
      </div>
    </div>
  );
}
