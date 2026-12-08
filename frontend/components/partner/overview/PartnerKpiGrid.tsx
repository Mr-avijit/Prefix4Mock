"use client";

import React from "react";
import {
  MousePointerClick,
  Users,
  Ticket,
  BadgeCheck,
} from "lucide-react";
import PartnerKpiCard from "./PartnerKpiCard";
import {
  PartnerCouponData,
  PartnerPerformanceSummaryData,
} from "../dashboard/types";
import type { ReferralPartnerMetricsResponse } from "@/lib/services/referral.service";

interface PartnerKpiGridProps {
  coupons: PartnerCouponData[];
  referralMetrics: ReferralPartnerMetricsResponse | null;
  performanceSummary: PartnerPerformanceSummaryData | null;
  analyticsRangeLabel?: string;
}

export default function PartnerKpiGrid({
  coupons,
  referralMetrics,
  performanceSummary,
  analyticsRangeLabel = "30 days",
}: PartnerKpiGridProps) {
  const funnel = performanceSummary?.referralFunnel;
  const couponPerf = performanceSummary?.couponPerformance;

  const totalClicks =
    funnel?.totalClicks ?? referralMetrics?.summary?.totalClicks ?? 0;
  const uniqueVisitors = funnel?.uniqueVisitors;
  const attributedSignups =
    funnel?.attributedSignups ?? referralMetrics?.summary?.totalSignups ?? 0;
  const conversionRate =
    funnel?.clickToSignupRatePercent ??
    referralMetrics?.summary?.conversionRatePercent ??
    0;

  const assignedCouponsCount =
    couponPerf?.assignedCount ?? coupons.length;
  const activeCouponsCount =
    couponPerf?.activeCount ??
    coupons.filter(
      (c) => (c.coupon_status || "active").toLowerCase() === "active"
    ).length;

  const totalRedemptions =
    couponPerf?.totalTimesRedeemedLifetime ??
    coupons.reduce((sum, c) => sum + (Number(c.times_redeemed) || 0), 0);

  const clicksDescription =
    uniqueVisitors !== null && uniqueVisitors !== undefined
      ? `${uniqueVisitors} unique visitors · ${analyticsRangeLabel}`
      : `Unique visitors · ${analyticsRangeLabel}`;

  const signupDescription = `${Number(conversionRate || 0).toFixed(2)}% click-to-signup`;

  const assignedDescription = `${activeCouponsCount} active · ${totalRedemptions} redemptions`;

  const redemptionsDescription =
    totalRedemptions === 0
      ? "No redemptions recorded"
      : `${totalRedemptions} total redemptions`;

  return (
    <section
      aria-label="Partner performance metrics"
      className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
    >
      <PartnerKpiCard
        label="Referral Clicks"
        value={totalClicks}
        description={clicksDescription}
        icon={MousePointerClick}
        accent="violet"
      />
      <PartnerKpiCard
        label="Attributed Signups"
        value={attributedSignups}
        description={signupDescription}
        icon={Users}
        accent="emerald"
      />
      <PartnerKpiCard
        label="Assigned Coupons"
        value={assignedCouponsCount}
        description={assignedDescription}
        icon={Ticket}
        accent="cyan"
      />
      <PartnerKpiCard
        label="Coupon Redemptions"
        value={totalRedemptions}
        description={redemptionsDescription}
        icon={BadgeCheck}
        accent="violet"
      />
    </section>
  );
}
