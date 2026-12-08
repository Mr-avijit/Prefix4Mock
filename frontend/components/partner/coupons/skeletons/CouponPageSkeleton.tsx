"use client";

import React from "react";
import CouponHeaderSkeleton from "./CouponHeaderSkeleton";
import CouponMetricsSkeleton from "./CouponMetricsSkeleton";
import CouponToolbarSkeleton from "./CouponToolbarSkeleton";
import CouponListSkeleton from "./CouponListSkeleton";
import CouponGuidanceSkeleton from "./CouponGuidanceSkeleton";

/**
 * Full-page Coupon Management skeleton rendered inside DashboardShell.
 */
export default function CouponPageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading Coupon Management"
      className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-5"
    >
      <span className="sr-only">Loading partner coupon management page...</span>
      <CouponHeaderSkeleton />
      <CouponMetricsSkeleton />
      <CouponToolbarSkeleton />
      <CouponListSkeleton />
      <CouponGuidanceSkeleton />
    </div>
  );
}
