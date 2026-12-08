"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function CouponCardSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading coupon card"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-5 space-y-4"
    >
      <span className="sr-only">Loading coupon card</span>
      <div className="flex items-center justify-between gap-2">
        <SkeletonBlock className="h-5 w-20 rounded-full" />
        <SkeletonBlock className="h-5 w-16 rounded-full" />
      </div>
      <SkeletonBlock className="h-11 w-full rounded-xl" />
      <div className="space-y-2">
        <SkeletonBlock className="h-3.5 w-3/4 rounded" />
        <SkeletonBlock className="h-3 w-1/2 rounded" />
      </div>
      <div className="pt-3 border-t border-slate-200 dark:border-[rgba(148,163,184,0.1)] flex items-center justify-between gap-2">
        <SkeletonBlock className="h-8 w-20 rounded-lg" />
        <div className="flex gap-1.5">
          <SkeletonBlock className="h-8 w-20 rounded-lg" />
          <SkeletonBlock className="h-8 w-20 rounded-lg" />
        </div>
      </div>
    </div>
  );
}
