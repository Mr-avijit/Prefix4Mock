import React from "react";
import PerformanceHeaderSkeleton from "./PerformanceHeaderSkeleton";
import PerformanceKpiSkeleton from "./PerformanceKpiSkeleton";
import PerformanceCalendarSkeleton from "./PerformanceCalendarSkeleton";
import PerformanceCompareSkeleton from "./PerformanceCompareSkeleton";
import PerformanceChartSkeleton from "./PerformanceChartSkeleton";
import PerformanceSubjectTableSkeleton from "./PerformanceSubjectTableSkeleton";
import PerformanceHistorySkeleton from "./PerformanceHistorySkeleton";

export default function PerformancePageSkeleton() {
  return (
    <div className="space-y-6 text-slate-800 dark:text-slate-200" aria-busy="true">
      {/* 1. Header bar */}
      <PerformanceHeaderSkeleton />

      {/* 2. KPI Summary Cards */}
      <PerformanceKpiSkeleton />

      {/* 3. Calendar & Compare widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <PerformanceCalendarSkeleton />
        <PerformanceCompareSkeleton />
      </div>

      {/* 4. Subject Performance Table */}
      <PerformanceSubjectTableSkeleton />

      {/* 5. Timeline history & Accuracy trend chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <PerformanceHistorySkeleton />
        </div>
        <div className="lg:col-span-5">
          <PerformanceChartSkeleton titleWidth="w-28" />
        </div>
      </div>
    </div>
  );
}