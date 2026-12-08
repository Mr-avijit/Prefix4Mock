"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function CouponMetricsSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading coupon summary metrics"
      className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4"
    >
      <span className="sr-only">Loading assigned coupon metrics</span>
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-5 flex items-center gap-3.5"
        >
          <SkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
          <div className="space-y-2 flex-1 min-w-0">
            <SkeletonBlock className="h-3 w-28 rounded" />
            <SkeletonBlock className="h-7 w-12 rounded-md" />
          </div>
        </div>
      ))}
    </section>
  );
}
