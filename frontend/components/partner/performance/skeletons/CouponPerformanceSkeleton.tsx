"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function CouponPerformanceSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading top performing coupons"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-4 min-h-[260px]"
    >
      <span className="sr-only">Loading coupon performance table</span>
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-2">
          <SkeletonBlock className="h-5 w-48 rounded-md" />
          <SkeletonBlock className="h-3.5 w-60 max-w-full rounded" />
        </div>
        <SkeletonBlock className="h-8 w-28 rounded-lg shrink-0" />
      </div>

      <div className="space-y-2.5 pt-1">
        {[0, 1, 2, 3].map((row) => (
          <div
            key={row}
            className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.1)] bg-slate-50/50 dark:bg-[#0D1322]"
          >
            <SkeletonBlock className="h-5 w-24 rounded" />
            <SkeletonBlock className="h-5 w-16 rounded-full" />
            <SkeletonBlock className="h-4 w-10 rounded" />
            <SkeletonBlock className="h-5 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </section>
  );
}
