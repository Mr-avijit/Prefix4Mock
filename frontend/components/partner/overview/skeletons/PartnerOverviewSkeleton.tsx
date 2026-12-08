"use client";

import React from "react";
import DashboardHeaderSkeleton from "./DashboardHeaderSkeleton";
import WelcomeSectionSkeleton from "./WelcomeSectionSkeleton";
import PartnerProfileSkeleton from "./PartnerProfileSkeleton";
import KPIGridSkeleton from "./KPIGridSkeleton";
import ReferralActivitySkeleton from "./ReferralActivitySkeleton";
import GetStartedSkeleton from "./GetStartedSkeleton";
import EarningsStatusSkeleton from "./EarningsStatusSkeleton";
import { SkeletonBlock } from "./SkeletonBlock";

/**
 * Full-content Partner Overview skeleton (rendered inside DashboardShell).
 */
export default function PartnerOverviewSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading Partner Overview"
      className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-5"
    >
      <span className="sr-only">Loading partner overview dashboard...</span>
      <WelcomeSectionSkeleton />
      <PartnerProfileSkeleton />
      <KPIGridSkeleton />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <div className="lg:col-span-7 min-w-0">
          <ReferralActivitySkeleton />
        </div>
        <div className="lg:col-span-5 min-w-0">
          <GetStartedSkeleton />
        </div>
      </div>

      <EarningsStatusSkeleton />
    </div>
  );
}

/**
 * Full-shell Suspense / Auth-hydration skeleton matching fixed sidebar + header + overview.
 */
export function PartnerWorkspaceShellSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="min-h-screen flex bg-dashboard-bg text-text-primary"
    >
      <span className="sr-only">Initializing Partner Workspace...</span>
      {/* Desktop Sidebar Skeleton */}
      <aside
        aria-hidden="true"
        className="hidden lg:flex w-[260px] shrink-0 h-screen sticky top-0 bg-sidebar-bg border-r border-border/30 flex-col justify-between p-4"
      >
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-2 pt-1 pb-4 border-b border-border/30">
            <SkeletonBlock className="w-9 h-9 rounded-lg" />
            <div className="space-y-1.5">
              <SkeletonBlock className="h-4 w-16 rounded" />
              <SkeletonBlock className="h-2.5 w-24 rounded" />
            </div>
          </div>

          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((idx) => (
              <SkeletonBlock key={idx} className="h-10 w-full rounded-lg" />
            ))}
          </div>

          <div className="pt-4 border-t border-border/30 space-y-2">
            <SkeletonBlock className="h-2.5 w-20 rounded mx-2" />
            <SkeletonBlock className="h-10 w-full rounded-lg" />
          </div>
        </div>

        <div className="pt-4 border-t border-border/30 space-y-2">
          <SkeletonBlock className="h-9 w-full rounded-lg" />
          <SkeletonBlock className="h-9 w-full rounded-lg" />
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col gap-3 p-3 sm:p-3.5 lg:p-4 min-w-0 bg-dashboard-bg">
        <div className="rounded-xl overflow-hidden border border-border/85">
          <DashboardHeaderSkeleton />
        </div>
        <main className="flex-1 rounded-xl border border-border bg-surface">
          <PartnerOverviewSkeleton />
        </main>
      </div>
    </div>
  );
}
