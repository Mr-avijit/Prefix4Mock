"use client";

import React from "react";
import PerformanceAnalyticsPage from "../performance/PerformanceAnalyticsPage";
import type {
  PartnerAnalyticsGroupBy,
  PartnerAnalyticsRange,
  PartnerCouponData,
  PartnerPerformanceSummaryData,
  PartnerProfileData,
} from "./types";

export interface PartnerPerformanceTabProps {
  partner: PartnerProfileData | null;
  coupons: PartnerCouponData[];
  performanceSummary: PartnerPerformanceSummaryData | null;
  loading?: boolean;
  error?: string | null;
  range: PartnerAnalyticsRange;
  groupBy: PartnerAnalyticsGroupBy;
  lastUpdatedAt?: Date | null;
  customFrom?: string;
  customTo?: string;
  onRangeChange: (nextRange: PartnerAnalyticsRange) => void;
  onCustomRangeApply?: (from: string, to: string) => void;
  onGroupByChange: (nextGroupBy: PartnerAnalyticsGroupBy) => void;
  onRetry: () => void;
  onNavigateCoupons?: () => void;
}

/**
 * Partner Performance Analytics Tab Wrapper.
 * Delegates to PerformanceAnalyticsPage while preserving the POL-019 / POL-025
 * partner commission & user_wallets isolation boundary.
 */
export default function PartnerPerformanceTab(props: PartnerPerformanceTabProps) {
  return <PerformanceAnalyticsPage {...props} />;
}
