"use client";

import React from "react";
import { SkeletonBlock } from "./SkeletonBlock";

export default function PartnerProfileSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading partner profile card"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-5"
    >
      <span className="sr-only">Loading partner identity and referral link</span>
      <div className="flex items-center gap-3.5 sm:gap-4">
        <SkeletonBlock className="w-11 h-11 rounded-xl shrink-0" />
        <div className="space-y-2 flex-1 min-w-0">
          <SkeletonBlock className="h-5 w-40 rounded-md" />
          <SkeletonBlock className="h-3.5 w-64 max-w-full rounded-md" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-2">
          <SkeletonBlock className="h-3 w-24 rounded" />
          <div className="flex flex-col sm:flex-row gap-2.5">
            <SkeletonBlock className="h-10 flex-1 rounded-xl" />
            <SkeletonBlock className="h-10 w-full sm:w-24 rounded-xl shrink-0" />
          </div>
        </div>
        <div className="lg:col-span-7 space-y-2">
          <SkeletonBlock className="h-3 w-24 rounded" />
          <div className="flex flex-col sm:flex-row gap-2.5">
            <SkeletonBlock className="h-10 flex-1 rounded-xl" />
            <SkeletonBlock className="h-10 w-full sm:w-28 rounded-xl shrink-0" />
          </div>
        </div>
      </div>
    </section>
  );
}
