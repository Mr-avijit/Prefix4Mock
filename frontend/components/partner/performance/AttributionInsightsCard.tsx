"use client";

import React, { useMemo } from "react";
import { Sparkles, Layers, Calendar, Repeat } from "lucide-react";
import type { PartnerPerformanceSummaryData } from "../dashboard/types";
import { buildAttributionInsights } from "./performanceUtils";

interface AttributionInsightsCardProps {
  performanceSummary: PartnerPerformanceSummaryData | null;
}

export default function AttributionInsightsCard({
  performanceSummary,
}: AttributionInsightsCardProps) {
  const insights = useMemo(
    () => buildAttributionInsights(performanceSummary),
    [performanceSummary]
  );

  const iconForKind = (kind: "source" | "peak" | "repeat") => {
    if (kind === "source") return Layers;
    if (kind === "peak") return Calendar;
    return Repeat;
  };

  return (
    <section
      aria-label="Attribution Insights"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-4 shadow-xs dark:shadow-none"
    >
      <div className="flex items-start gap-2.5">
        <Sparkles
          className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-purple-600 dark:text-[#B66BFF] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
            Attribution Insights
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
            Evidence-backed takeaways from your referral performance in the selected period.
          </p>
        </div>
      </div>

      {insights.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-[rgba(148,163,184,0.16)] bg-slate-50/70 dark:bg-[#0D1322] p-6 text-center space-y-1.5">
          <p className="text-xs font-semibold text-slate-800 dark:text-[#F4F5FA]">
            No attribution insights available yet
          </p>
          <p className="text-[11px] text-slate-600 dark:text-[#9AA6BF] max-w-md mx-auto">
            Verified insights will appear here once referral clicks, attributed signups, or coupon
            orders are recorded in the selected UTC period.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {insights.map((item) => {
            const Icon = iconForKind(item.kind);
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-slate-50/70 dark:bg-[#0D1322] p-3.5 flex items-center gap-3"
              >
                <div
                  aria-hidden="true"
                  className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF] flex items-center justify-center shrink-0"
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-[#F4F5FA] leading-snug">
                    {item.title}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-[#9AA6BF] mt-0.5 leading-snug">
                    {item.summary}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
