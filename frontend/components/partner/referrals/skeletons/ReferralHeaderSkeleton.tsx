"use client";

import React from "react";
import { SkeletonBlock } from "../../overview/skeletons/SkeletonBlock";

export default function ReferralHeaderSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading referral management header"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
    >
      <span className="sr-only">Loading referral management header and tracking status</span>
      <div className="flex items-stretch gap-3 sm:gap-3.5 min-w-0">
        <SkeletonBlock className="w-1 rounded-full shrink-0 self-stretch min-h-[48px]" />
        <div className="space-y-2 py-0.5 min-w-0">
          <SkeletonBlock className="h-7 sm:h-8 w-52 sm:w-64 rounded-lg" />
          <SkeletonBlock className="h-4 w-64 sm:w-80 max-w-full rounded-md" />
        </div>
      </div>

      <SkeletonBlock className="h-7 w-36 rounded-full shrink-0" />
    </section>
  );
}
