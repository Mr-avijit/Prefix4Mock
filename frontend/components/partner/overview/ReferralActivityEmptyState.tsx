"use client";

import React from "react";
import { BarChart3 } from "lucide-react";

const EMPTY_Y_TICKS = [4, 3, 2, 1, 0];

export default function ReferralActivityEmptyState() {
  return (
    <div className="relative flex-1 flex flex-col justify-between min-h-[210px] pt-2 select-none">
      {/* Horizontal dashed reference grid lines + Y-axis labels */}
      <div className="flex-1 flex flex-col justify-between gap-7" aria-hidden="true">
        {EMPTY_Y_TICKS.map((tick) => (
          <div key={tick} className="flex items-center gap-3">
            <span className="w-4 text-[11px] font-medium text-slate-400 dark:text-[#68758F] tabular-nums text-right shrink-0">
              {tick}
            </span>
            <div className="flex-1 border-b border-dashed border-slate-200 dark:border-[rgba(148,163,184,0.12)]" />
          </div>
        ))}
      </div>

      {/* Centered Empty State Overlay */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
        <div
          aria-hidden="true"
          className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 text-slate-500 dark:bg-[#12182A] dark:border-[rgba(148,163,184,0.15)] dark:text-[#68758F] flex items-center justify-center mb-3"
        >
          <BarChart3 className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F5FA]">
          No referral activity yet
        </h3>
        <p className="text-xs text-slate-500 dark:text-[#68758F] mt-1 max-w-xs">
          Share your link to start tracking visits and signups.
        </p>
      </div>
    </div>
  );
}
