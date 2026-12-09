"use client";

import React from "react";
import { Filter, Lock } from "lucide-react";
import type { PartnerPerformanceSummaryData } from "../dashboard/types";

interface ConversionFunnelCardProps {
  performanceSummary: PartnerPerformanceSummaryData | null;
}

export default function ConversionFunnelCard({
  performanceSummary,
}: ConversionFunnelCardProps) {
  const attributionOperational = Boolean(performanceSummary?.attributionOperational);
  const funnel = performanceSummary?.referralFunnel;

  const totalClicks = attributionOperational ? funnel?.totalClicks ?? 0 : null;
  const uniqueVisitors =
    attributionOperational &&
    funnel?.uniqueVisitors !== null &&
    funnel?.uniqueVisitors !== undefined
      ? funnel.uniqueVisitors
      : null;
  const signups = attributionOperational ? funnel?.attributedSignups ?? 0 : null;

  const uniqueVisitorPct =
    totalClicks && totalClicks > 0 && uniqueVisitors !== null
      ? `${((uniqueVisitors / totalClicks) * 100).toFixed(1)}%`
      : totalClicks === 0 && uniqueVisitors !== null
      ? "0%"
      : null;

  const signupPct =
    funnel?.clickToSignupRatePercent !== null && funnel?.clickToSignupRatePercent !== undefined
      ? `${funnel.clickToSignupRatePercent}%`
      : totalClicks && totalClicks > 0 && signups !== null
      ? `${((signups / totalClicks) * 100).toFixed(2)}%`
      : signups === 0
      ? "0%"
      : null;

  const stages: Array<{
    key: string;
    label: string;
    count: string | number;
    pctText: string;
    subtext?: string;
    barClass: string;
    widthClass: string;
  }> = [];

  if (totalClicks !== null) {
    stages.push({
      key: "clicks",
      label: "Link Clicks",
      count: totalClicks,
      pctText: "100%",
      barClass:
        "from-purple-600 to-indigo-600 text-white dark:from-[#8B35F5] dark:to-[#5E35D8]",
      widthClass: "w-full",
    });

    // Only include Unique Visitors (distinct sessions) when backend returns non-null tracked values
    if (uniqueVisitors !== null) {
      stages.push({
        key: "unique",
        label: "Unique Visitors (Sessions)",
        count: uniqueVisitors,
        pctText: `${uniqueVisitorPct ?? "0%"} (of clicks)`,
        barClass:
          "from-sky-600 to-blue-600 text-white dark:from-[#0EA5E9] dark:to-[#1D4ED8]",
        widthClass: "w-[86%]",
      });
    }

    if (signups !== null) {
      stages.push({
        key: "signups",
        label: "Registrations",
        count: signups,
        pctText: `${signupPct ?? "0%"} (of clicks)`,
        barClass:
          "from-emerald-600 to-teal-600 text-white dark:from-[#10B981] dark:to-[#047857]",
        widthClass: uniqueVisitors !== null ? "w-[72%]" : "w-[78%]",
      });
    }
  }

  return (
    <section
      aria-label="Conversion Funnel"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 flex flex-col justify-between space-y-4 shadow-xs dark:shadow-none min-h-[320px]"
    >
      <div className="flex items-start gap-2.5">
        <Filter
          className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-purple-600 dark:text-[#B66BFF] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
            Conversion Funnel
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
            Referral journey across verified tracked events.
          </p>
        </div>
      </div>

      {stages.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-xs text-slate-500 dark:text-[#9AA6BF]">
          Attribution telemetry is unavailable in this environment.
        </div>
      ) : (
        <div className="space-y-3 my-auto">
          {stages.map((st) => (
            <div key={st.key} className="flex items-center gap-3">
              <div className="flex-1 flex justify-center min-w-0">
                <div
                  className={`${st.widthClass} rounded-xl bg-gradient-to-r ${st.barClass} px-3.5 py-2.5 text-center shadow-xs transition-all`}
                >
                  <div className="text-[11px] font-medium opacity-90">{st.label}</div>
                  <div className="text-base sm:text-lg font-bold tabular-nums leading-tight mt-0.5">
                    {st.count}
                  </div>
                </div>
              </div>
              <div className="w-24 sm:w-28 shrink-0 text-right">
                <span className="inline-block px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 dark:bg-[#0D1322] dark:border-[rgba(148,163,184,0.16)] dark:text-[#F4F5FA] text-[10px] sm:text-[11px] font-semibold">
                  {st.pctText}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Policy-Locked Qualified Conversions Footer */}
      <div className="rounded-xl border border-amber-300/80 bg-amber-50/70 dark:border-[rgba(231,169,39,0.28)] dark:bg-[rgba(231,169,39,0.08)] px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-amber-900 dark:text-[#F4F5FA]">
          <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-[#E7A927] shrink-0" aria-hidden="true" />
          <span>Qualified Paid Conversions</span>
        </span>
        <span className="font-bold text-amber-800 dark:text-[#E7A927]">
          {funnel?.qualifiedConversions !== null && funnel?.qualifiedConversions !== undefined
            ? funnel.qualifiedConversions
            : "Pending Policy"}
        </span>
      </div>
    </section>
  );
}
