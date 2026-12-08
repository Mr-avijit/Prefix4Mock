"use client";

import React from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { PartnerPerformanceSummaryData, PartnerProfileData } from "../dashboard/types";

interface EarningsPolicyStatusProps {
  partner: PartnerProfileData | null;
  performanceSummary: PartnerPerformanceSummaryData | null;
}

function formatConfiguredRate(sharePercentage: number | undefined | null): string | null {
  if (sharePercentage === undefined || sharePercentage === null || Number.isNaN(Number(sharePercentage))) {
    return null;
  }
  const numeric = Number(sharePercentage);
  return Number.isInteger(numeric) ? `${numeric}%` : `${numeric.toFixed(2)}%`;
}

export default function EarningsPolicyStatus({
  partner,
  performanceSummary,
}: EarningsPolicyStatusProps) {
  const earningsOperational = Boolean(performanceSummary?.earningsOperational);
  const formattedRate = formatConfiguredRate(partner?.sharePercentage);

  if (earningsOperational) {
    return (
      <section
        aria-label="Earnings & policy status"
        className="rounded-2xl border border-emerald-200 bg-emerald-50/70 dark:border-[rgba(16,201,151,0.3)] dark:bg-[#101A1D] p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4"
      >
        <div
          aria-hidden="true"
          className="w-10 h-10 rounded-xl bg-emerald-100 border border-emerald-200 text-emerald-700 dark:bg-[rgba(16,201,151,0.15)] dark:border-[rgba(16,201,151,0.3)] dark:text-[#10C997] flex items-center justify-center shrink-0"
        >
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
              Earnings &amp; policy status
            </h2>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-200 text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:bg-[rgba(16,201,151,0.14)] dark:border-[rgba(16,201,151,0.35)] dark:text-[#10C997]">
              EARNINGS POLICY ACTIVE
            </span>
          </div>
          <p className="text-xs sm:text-[13px] text-slate-700 dark:text-[#E6EBF5] leading-relaxed">
            {performanceSummary?.readiness?.statusReason ||
              "Partner commission policy governance is active. View verified records inside the Earnings Ledger tab."}
          </p>
          <p className="text-xs text-slate-600 dark:text-[#9AA6BF] leading-relaxed">
            Partner earnings remain separate from personal Student and Expert wallets.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Earnings & policy status"
      className="rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50 via-amber-50/60 to-orange-50/40 dark:border-[rgba(231,169,39,0.35)] dark:from-[#241B0E] dark:via-[#1B1612] dark:to-[#14141A] p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4"
    >
      <div
        aria-hidden="true"
        className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 text-amber-700 dark:bg-[rgba(231,169,39,0.16)] dark:border-[rgba(231,169,39,0.32)] dark:text-[#E7A927] flex items-center justify-center shrink-0"
      >
        <Lock className="w-5 h-5" />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
            Earnings &amp; policy status
          </h2>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:bg-[rgba(231,169,39,0.16)] dark:border-[rgba(231,169,39,0.35)] dark:text-[#E7A927]">
            EARNINGS NOT ACTIVATED
          </span>
        </div>

        <p className="text-xs sm:text-[13px] text-slate-800 dark:text-[#F4F5FA]/90 leading-relaxed">
          {formattedRate ? (
            <>
              Your configured{" "}
              <strong className="font-bold text-slate-950 dark:text-[#F4F5FA]">{formattedRate} share rate</strong> is
              informational only. Commission calculations and payouts remain disabled pending formal
              business and financial policy approval.
            </>
          ) : (
            "Your configured share rate is informational only. Commission calculations and payouts remain disabled pending formal business and financial policy approval."
          )}
        </p>

        <p className="text-xs text-slate-600 dark:text-[#9AA6BF] leading-relaxed">
          Partner earnings remain separate from personal Student and Expert wallets.
        </p>
      </div>
    </section>
  );
}
