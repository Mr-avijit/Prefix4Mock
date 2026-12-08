"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function CouponToolbarSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading coupon search and filters"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <span className="sr-only">Loading search and filter controls</span>
      <SkeletonBlock className="h-10 w-full sm:w-80 rounded-xl" />
      <div className="flex items-center justify-between sm:justify-end gap-2.5">
        <SkeletonBlock className="h-10 w-36 rounded-xl" />
        <SkeletonBlock className="h-10 w-20 rounded-xl shrink-0" />
      </div>
    </div>
  );
}
