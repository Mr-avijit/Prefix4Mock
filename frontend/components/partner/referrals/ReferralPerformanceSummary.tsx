"use client";

import React from "react";
import { BarChart3, MousePointerClick, Users, TrendingUp } from "lucide-react";
import ReferralMetricCard from "./ReferralMetricCard";
import type {
  ReferralIdentityResponse,
  ReferralPartnerMetricsResponse,
} from "@/lib/services/referral.service";
import type { PartnerPerformanceSummaryData } from "../dashboard/types";

interface ReferralPerformanceSummaryProps {
  partnerReferrals: ReferralPartnerMetricsResponse | null;
  referralIdentity: ReferralIdentityResponse | null;
  performanceSummary: PartnerPerformanceSummaryData | null;
  hasError?: boolean;
}

export default function ReferralPerformanceSummary({
  partnerReferrals,
  referralIdentity,
  performanceSummary,
  hasError = false,
}: ReferralPerformanceSummaryProps) {
  const clicks =
    partnerReferrals?.summary?.totalClicks ??
    referralIdentity?.referralCode?.click_count ??
    performanceSummary?.referralFunnel?.totalClicks ??
    null;

  const signups =
    partnerReferrals?.summary?.totalSignups ??
    referralIdentity?.referralCode?.signup_count ??
    performanceSummary?.referralFunnel?.attributedSignups ??
    null;

  const conversionPercent =
    partnerReferrals?.summary?.conversionRatePercent ??
    performanceSummary?.referralFunnel?.clickToSignupRatePercent ??
    (clicks !== null && clicks > 0 && signups !== null
      ? Number(((signups / clicks) * 100).toFixed(2))
      : partnerReferrals || performanceSummary || referralIdentity
      ? 0
      : null);

  return (
    <section
      aria-label="Referral Performance Summary"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-5 space-y-4 shadow-xs dark:shadow-none"
    >
      <div className="flex items-center gap-2.5">
        <BarChart3
          className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-purple-600 dark:text-[#B66BFF] shrink-0"
          aria-hidden="true"
        />
        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
          Referral Performance Summary
        </h2>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <ReferralMetricCard
          label="Total Link Clicks"
          value={hasError && clicks === null ? "—" : clicks ?? 0}
          Icon={MousePointerClick}
          accent="cyan"
        />
        <ReferralMetricCard
          label="Attributed Signups"
          value={hasError && signups === null ? "—" : signups ?? 0}
          Icon={Users}
          accent="emerald"
        />
        <ReferralMetricCard
          label="Signup Conversion Rate"
          value={hasError && conversionPercent === null ? "—" : `${conversionPercent ?? 0}%`}
          Icon={TrendingUp}
          accent="emerald"
          className="col-span-2 lg:col-span-1"
        />
      </div>
    </section>
  );
}
