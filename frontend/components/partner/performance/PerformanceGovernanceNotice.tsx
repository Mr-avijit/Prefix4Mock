"use client";

import React from "react";
import { Info, ShieldCheck, Lock } from "lucide-react";
import type { PartnerPerformanceSummaryData, PartnerProfileData } from "../dashboard/types";

interface PerformanceGovernanceNoticeProps {
  partner: PartnerProfileData | null;
  performanceSummary: PartnerPerformanceSummaryData | null;
}

export default function PerformanceGovernanceNotice({
  partner,
  performanceSummary,
}: PerformanceGovernanceNoticeProps) {
  const attributionOperational = Boolean(performanceSummary?.attributionOperational);
  const readiness = performanceSummary?.readiness;

  return (
    <section
      aria-label="Attribution Readiness and Commission Governance Boundary"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-5 space-y-3 shadow-xs dark:shadow-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-[#F4F5FA] flex items-center gap-2">
          <Info className="w-4 h-4 text-purple-600 dark:text-[#B66BFF] shrink-0" aria-hidden="true" />
          <span>Attribution Readiness &amp; Commission Governance Boundary</span>
        </h3>

        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-100 border border-slate-200 text-slate-700 dark:bg-[#0D1322] dark:border-[rgba(148,163,184,0.16)] dark:text-[#9AA6BF]">
          {attributionOperational ? (
            <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-[#10C997]" aria-hidden="true" />
          ) : (
            <Lock className="w-3 h-3" aria-hidden="true" />
          )}
          <span>{attributionOperational ? "Telemetry Active" : "Schema Incomplete"}</span>
        </span>
      </div>

      <div className="flex flex-wrap gap-2 text-[11px]">
        <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 dark:bg-[#0D1322] dark:border-[rgba(148,163,184,0.14)] dark:text-[#9AA6BF]">
          Referral Tracking:{" "}
          <strong className="text-slate-900 dark:text-[#F4F5FA]">
            {readiness?.referralTrackingReady ? "Ready" : "Unavailable"}
          </strong>
        </span>
        <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 dark:bg-[#0D1322] dark:border-[rgba(148,163,184,0.14)] dark:text-[#9AA6BF]">
          Coupon Redemptions:{" "}
          <strong className="text-slate-900 dark:text-[#F4F5FA]">
            {readiness?.couponUsageReady ? "Ready" : "Unavailable"}
          </strong>
        </span>
        <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 dark:bg-[#0D1322] dark:border-[rgba(148,163,184,0.14)] dark:text-[#9AA6BF]">
          Payment Attribution:{" "}
          <strong className="text-slate-900 dark:text-[#F4F5FA]">
            {readiness?.paymentAttributionReady ? "Ready" : "Unavailable"}
          </strong>
        </span>
        <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 dark:bg-[rgba(231,169,39,0.1)] dark:border-[rgba(231,169,39,0.25)] dark:text-[#E7A927]">
          Commission Policy:{" "}
          <strong>
            {readiness?.commissionPolicyApproved ? "Approved" : "Pending Governance"}
          </strong>
        </span>
      </div>

      <p className="text-xs text-slate-600 dark:text-[#9AA6BF] leading-relaxed">
        Configured Share Rate:{" "}
        <strong className="text-slate-900 dark:text-[#F4F5FA]">
          {partner?.sharePercentage !== undefined
            ? `${Number(partner.sharePercentage).toFixed(2)}%`
            : "Configured"}
        </strong>
        .{" "}
        {readiness?.statusReason ||
          "Financial commission totals and payout eligibility remain locked until formal business policy approval (POL-001, POL-006, POL-007, POL-008, POL-009). Per POL-019 / POL-025, Partner commissions are strictly segregated from user_wallets."}
      </p>
    </section>
  );
}
