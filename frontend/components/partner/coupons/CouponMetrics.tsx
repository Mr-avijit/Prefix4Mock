"use client";

import React from "react";
import { Ticket, CheckCircle2, ArrowLeftRight } from "lucide-react";
import type { PartnerCouponData, PartnerPerformanceSummaryData } from "../dashboard/types";

interface CouponMetricsProps {
  coupons: PartnerCouponData[];
  performanceSummary?: PartnerPerformanceSummaryData | null;
  hasError?: boolean;
}

export default function CouponMetrics({
  coupons,
  performanceSummary = null,
  hasError = false,
}: CouponMetricsProps) {
  const assignedCount: string | number = hasError
    ? performanceSummary?.couponPerformance?.assignedCount ?? "—"
    : coupons.length;

  const activeCount: string | number = hasError
    ? performanceSummary?.couponPerformance?.activeCount ?? "—"
    : coupons.filter((c) => (c.coupon_status || "").toLowerCase() === "active").length;

  // Sum actual backend-provided redemption counts without fabricating missing values
  let totalRedemptions: string | number;
  if (hasError) {
    totalRedemptions = performanceSummary?.couponPerformance?.totalTimesRedeemedLifetime ?? "—";
  } else if (coupons.length === 0) {
    totalRedemptions = 0;
  } else {
    const withNumeric = coupons.filter((c) => typeof c.times_redeemed === "number");
    if (withNumeric.length > 0) {
      totalRedemptions = withNumeric.reduce((acc, c) => acc + Number(c.times_redeemed || 0), 0);
    } else if (
      typeof performanceSummary?.couponPerformance?.totalTimesRedeemedLifetime === "number"
    ) {
      totalRedemptions = performanceSummary.couponPerformance.totalTimesRedeemedLifetime;
    } else {
      totalRedemptions = "—";
    }
  }

  const cards = [
    {
      label: "Assigned Coupons",
      value: assignedCount,
      Icon: Ticket,
      iconClasses:
        "bg-purple-50 border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF]",
    },
    {
      label: "Active Coupons",
      value: activeCount,
      Icon: CheckCircle2,
      iconClasses:
        "bg-emerald-50 border-emerald-200 text-emerald-600 dark:bg-[rgba(16,201,151,0.12)] dark:border-[rgba(16,201,151,0.26)] dark:text-[#10C997]",
    },
    {
      label: "Total Redemptions",
      value: totalRedemptions,
      Icon: ArrowLeftRight,
      iconClasses:
        "bg-sky-50 border-sky-200 text-sky-600 dark:bg-[rgba(56,189,248,0.12)] dark:border-[rgba(56,189,248,0.26)] dark:text-[#38BDF8]",
    },
  ];

  return (
    <section
      aria-label="Coupon Summary Metrics"
      className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4"
    >
      {cards.map(({ label, value, Icon, iconClasses }) => (
        <div
          key={label}
          className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-5 flex items-center gap-3.5 shadow-xs dark:shadow-none"
        >
          <div
            aria-hidden="true"
            className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${iconClasses}`}
          >
            <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-slate-600 dark:text-[#9AA6BF] leading-tight">
              {label}
            </span>
            <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F4F5FA] leading-tight mt-0.5 tabular-nums">
              {value}
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}
