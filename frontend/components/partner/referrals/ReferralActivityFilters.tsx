"use client";

import React from "react";

export type AttributionStatusFilter =
  | "all"
  | "attributed"
  | "pending_verification"
  | "invalid"
  | "revoked";

const BACKEND_STATUS_OPTIONS: Array<{ value: AttributionStatusFilter; label: string }> = [
  { value: "all", label: "All Statuses" },
  { value: "attributed", label: "Attributed" },
  { value: "pending_verification", label: "Pending Verification" },
  { value: "invalid", label: "Invalid" },
  { value: "revoked", label: "Revoked" },
];

interface ReferralActivityFiltersProps {
  statusFilter: AttributionStatusFilter;
  onStatusFilterChange: (next: AttributionStatusFilter) => void;
  totalOnPage: number;
  filteredCount: number;
}

export default function ReferralActivityFilters({
  statusFilter,
  onStatusFilterChange,
  totalOnPage,
  filteredCount,
}: ReferralActivityFiltersProps) {
  return (
    <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-[rgba(148,163,184,0.1)] bg-slate-50/70 dark:bg-[#0B101D] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter loaded attributions by status">
        {BACKEND_STATUS_OPTIONS.map((opt) => {
          const active = statusFilter === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onStatusFilterChange(opt.value)}
              aria-pressed={active}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60 ${
                active
                  ? "bg-purple-600 text-white dark:bg-[#8B35F5]"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 dark:bg-[#12182A] dark:text-[#9AA6BF] dark:border-[rgba(148,163,184,0.16)] dark:hover:text-[#F4F5FA]"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <span className="text-[11px] text-slate-500 dark:text-[#68758F]">
        Showing {filteredCount} of {totalOnPage} loaded record{totalOnPage === 1 ? "" : "s"}
      </span>
    </div>
  );
}
