"use client";

import React from "react";
import { SkeletonBlock } from "./SkeletonBlock";

export default function GetStartedSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading quick actions"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-4 min-h-[320px]"
    >
      <span className="sr-only">Loading quick start actions</span>
      <div className="flex items-start gap-2.5">
        <SkeletonBlock className="w-5 h-5 rounded mt-0.5 shrink-0" />
        <div className="space-y-2 flex-1 min-w-0">
          <SkeletonBlock className="h-5 w-28 rounded-md" />
          <SkeletonBlock className="h-3.5 w-56 max-w-full rounded" />
        </div>
      </div>

      <div className="space-y-3 pt-1">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-slate-50 dark:bg-[#12182A] p-3.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <SkeletonBlock className="w-9 h-9 rounded-xl shrink-0" />
              <div className="space-y-1.5 flex-1 min-w-0">
                <SkeletonBlock className="h-3.5 w-36 max-w-full rounded" />
                <SkeletonBlock className="h-3 w-44 max-w-full rounded" />
              </div>
            </div>
            <SkeletonBlock className="h-8 w-24 rounded-xl shrink-0" />
          </div>
        ))}
      </div>
    </section>
  );
}
