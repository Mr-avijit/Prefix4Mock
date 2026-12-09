"use client";

import React from "react";
import PerformanceHeaderSkeleton from "./PerformanceHeaderSkeleton";
import PerformanceMetricsSkeleton from "./PerformanceMetricsSkeleton";
import ReferralChartSkeleton from "./ReferralChartSkeleton";
import ConversionFunnelSkeleton from "./ConversionFunnelSkeleton";
import SignupTrendsSkeleton from "./SignupTrendsSkeleton";
import CouponPerformanceSkeleton from "./CouponPerformanceSkeleton";
import AttributionInsightsSkeleton from "./AttributionInsightsSkeleton";

export default function PerformancePageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading Performance Analytics"
      className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-5"
    >
      <span className="sr-only">Loading partner performance analytics dashboard...</span>
      <PerformanceHeaderSkeleton />
      <PerformanceMetricsSkeleton />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <div className="lg:col-span-7 min-w-0">
          <ReferralChartSkeleton />
        </div>
        <div className="lg:col-span-5 min-w-0">
          <ConversionFunnelSkeleton />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <div className="lg:col-span-6 min-w-0">
          <SignupTrendsSkeleton />
        </div>
        <div className="lg:col-span-6 min-w-0">
          <CouponPerformanceSkeleton />
        </div>
      </div>

      <AttributionInsightsSkeleton />
    </div>
  );
}
