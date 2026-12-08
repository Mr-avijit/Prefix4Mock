"use client";

import React from "react";

export type PartnerKpiAccent = "violet" | "emerald" | "cyan";

interface PartnerKpiCardProps {
  label: string;
  value: string | number;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: PartnerKpiAccent;
}

const ACCENT_MAP: Record<PartnerKpiAccent, { box: string; icon: string }> = {
  violet: {
    box: "bg-purple-50 border-purple-200 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)]",
    icon: "text-purple-600 dark:text-[#B66BFF]",
  },
  emerald: {
    box: "bg-emerald-50 border-emerald-200 dark:bg-[rgba(16,201,151,0.12)] dark:border-[rgba(16,201,151,0.26)]",
    icon: "text-emerald-600 dark:text-[#10C997]",
  },
  cyan: {
    box: "bg-sky-50 border-sky-200 dark:bg-[rgba(22,199,232,0.12)] dark:border-[rgba(22,199,232,0.26)]",
    icon: "text-sky-600 dark:text-[#16C7E8]",
  },
};

export default function PartnerKpiCard({
  label,
  value,
  description,
  icon: Icon,
  accent = "violet",
}: PartnerKpiCardProps) {
  const styles = ACCENT_MAP[accent];

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] hover:border-purple-400/60 dark:hover:border-[rgba(139,53,245,0.3)] bg-white dark:bg-[#101626] p-3.5 sm:p-5 flex flex-col sm:flex-row items-start gap-3 shadow-xs dark:shadow-none transition-colors duration-200 motion-reduce:transition-none min-w-0">
      <div
        aria-hidden="true"
        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 ${styles.box}`}
      >
        <Icon className={`w-4 h-4 sm:w-[18px] sm:h-[18px] ${styles.icon}`} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[11px] sm:text-xs font-medium text-slate-600 dark:text-[#9AA6BF] leading-snug">
          {label}
        </div>
        <div className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F4F5FA] tabular-nums">
          {value}
        </div>
        <div className="mt-1 text-[11px] text-slate-500 dark:text-[#68758F] leading-snug break-words">
          {description}
        </div>
      </div>
    </div>
  );
}
