"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function CouponHeaderSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading coupon management header"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
    >
      <span className="sr-only">Loading coupon management header</span>
      <div className="flex items-start gap-3.5 min-w-0">
        <SkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
        <div className="space-y-2 py-0.5 min-w-0">
          <SkeletonBlock className="h-6 sm:h-7 w-48 sm:w-56 rounded-lg" />
          <SkeletonBlock className="h-3.5 w-64 sm:w-80 max-w-full rounded-md" />
        </div>
      </div>

      <SkeletonBlock className="h-7 w-40 rounded-full shrink-0" />
    </section>
  );
}
