"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function CouponGuidanceSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading coupon sharing guidance"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-4"
    >
      <span className="sr-only">Loading coupon sharing steps</span>
      <div className="flex items-start gap-3.5">
        <SkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
        <div className="space-y-2 flex-1 min-w-0">
          <SkeletonBlock className="h-4 sm:h-5 w-36 rounded-md" />
          <SkeletonBlock className="h-3.5 w-72 max-w-full rounded" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <SkeletonBlock className="h-20 w-full rounded-xl" />
        <SkeletonBlock className="h-20 w-full rounded-xl" />
      </div>

      <SkeletonBlock className="h-11 w-full rounded-xl" />
    </section>
  );
}
