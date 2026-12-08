"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";
import IndependentTrackingSkeleton from "./IndependentTrackingSkeleton";

export default function ReferralLinkSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading partner referral link card"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-4"
    >
      <span className="sr-only">Loading your official partner referral link and share actions</span>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3.5 min-w-0">
          <SkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
          <div className="space-y-2 flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <SkeletonBlock className="h-4 sm:h-5 w-48 max-w-full rounded-md" />
              <SkeletonBlock className="h-5 w-24 rounded-full hidden sm:block" />
            </div>
            <SkeletonBlock className="h-3.5 w-80 max-w-full rounded" />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <SkeletonBlock className="h-9 w-24 rounded-xl" />
          <SkeletonBlock className="h-9 w-24 rounded-xl" />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <SkeletonBlock className="h-11 flex-1 rounded-xl" />
        <SkeletonBlock className="h-11 w-full sm:w-32 rounded-xl shrink-0" />
      </div>

      <IndependentTrackingSkeleton />
    </section>
  );
}
