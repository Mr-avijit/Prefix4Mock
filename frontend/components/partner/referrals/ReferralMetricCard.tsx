"use client";

import React from "react";
import type { LucideIcon } from "lucide-react";

interface ReferralMetricCardProps {
  label: string;
  value: string | number;
  Icon: LucideIcon;
  accent: "cyan" | "emerald" | "purple";
  className?: string;
}

const ACCENT_MAP: Record<ReferralMetricCardProps["accent"], string> = {
  cyan: "bg-sky-50 border-sky-200 text-sky-600 dark:bg-[rgba(17,197,232,0.12)] dark:border-[rgba(17,197,232,0.25)] dark:text-[#11C5E8]",
  emerald:
    "bg-emerald-50 border-emerald-200 text-emerald-600 dark:bg-[rgba(16,201,151,0.12)] dark:border-[rgba(16,201,151,0.25)] dark:text-[#10C997]",
  purple:
    "bg-purple-50 border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.12)] dark:border-[rgba(139,53,245,0.26)] dark:text-[#B66BFF]",
};

export default function ReferralMetricCard({
  label,
  value,
  Icon,
  accent,
  className = "",
}: ReferralMetricCardProps) {
  return (
    <div
      className={`rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.12)] bg-slate-50/70 dark:bg-[#0D1322] p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3.5 transition-colors ${className}`}
    >
      <div
        aria-hidden="true"
        className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 ${ACCENT_MAP[accent]}`}
      >
        <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
      </div>
      <div className="min-w-0 flex-1">
        <span className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-[#9AA6BF] leading-tight">
          {label}
        </span>
        <div className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F4F5FA] leading-tight mt-0.5 tabular-nums">
          {value}
        </div>
      </div>
    </div>
  );
}
