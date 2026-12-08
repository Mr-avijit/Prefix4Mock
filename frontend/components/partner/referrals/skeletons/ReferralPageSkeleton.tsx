"use client";

import React from "react";
import ReferralHeaderSkeleton from "./ReferralHeaderSkeleton";
import ReferralLinkSkeleton from "./ReferralLinkSkeleton";
import ReferralMetricsSkeleton from "./ReferralMetricsSkeleton";
import ReferralActivitySkeleton from "./ReferralActivitySkeleton";
import CouponToolkitSkeleton from "./CouponToolkitSkeleton";

/**
 * Full-page Referrals skeleton rendered inside DashboardShell while initial hydration resolves.
 */
export default function ReferralPageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading Referral Management"
      className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-5"
    >
      <span className="sr-only">Loading partner referral management page...</span>
      <ReferralHeaderSkeleton />
      <ReferralLinkSkeleton />
      <ReferralMetricsSkeleton />
      <ReferralActivitySkeleton />
      <CouponToolkitSkeleton />
    </div>
  );
}
