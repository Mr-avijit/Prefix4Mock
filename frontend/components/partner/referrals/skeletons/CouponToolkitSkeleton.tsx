"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function CouponToolkitSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading coupon promotional sharing toolkit"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-4"
    >
      <span className="sr-only">Loading assigned promotional coupon toolkit</span>
      <div className="flex items-start gap-3.5">
        <SkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
        <div className="space-y-2 flex-1 min-w-0">
          <SkeletonBlock className="h-4 sm:h-5 w-60 max-w-full rounded-md" />
          <SkeletonBlock className="h-3.5 w-96 max-w-full rounded" />
        </div>
      </div>

      <div className="rounded-xl border border-dashed border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-slate-50/70 dark:bg-[#0D1322] py-10 px-4 flex flex-col items-center justify-center gap-3">
        <SkeletonBlock className="w-10 h-10 rounded-xl" />
        <SkeletonBlock className="h-4 w-48 rounded-md" />
        <SkeletonBlock className="h-3 w-72 max-w-full rounded" />
      </div>
    </section>
  );
}
