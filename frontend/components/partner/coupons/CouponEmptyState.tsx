"use client";

import React from "react";
import { Ticket, Info } from "lucide-react";

interface CouponEmptyStateProps {
  isFiltered: boolean;
  onClearFilters: () => void;
}

export default function CouponEmptyState({
  isFiltered,
  onClearFilters,
}: CouponEmptyStateProps) {
  if (isFiltered) {
    return (
      <section
        aria-label="No matching coupons"
        className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-8 sm:p-12 text-center space-y-3 shadow-xs dark:shadow-none"
      >
        <div
          aria-hidden="true"
          className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 text-slate-500 dark:bg-[#161E31] dark:border-[rgba(148,163,184,0.16)] dark:text-[#9AA6BF] flex items-center justify-center mx-auto"
        >
          <Ticket className="w-5 h-5" />
        </div>
        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
          No matching coupons found
        </h2>
        <p className="text-xs text-slate-600 dark:text-[#9AA6BF] max-w-md mx-auto">
          No assigned coupons match your current search term or status filter.
        </p>
        <div className="pt-1">
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-xl border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 dark:border-[rgba(139,53,245,0.3)] dark:bg-[rgba(139,53,245,0.14)] dark:text-[#B66BFF] dark:hover:bg-[rgba(139,53,245,0.22)] transition-colors cursor-pointer"
          >
            Clear Filters
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="No coupons assigned yet"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-6 sm:p-12 flex flex-col items-center justify-center text-center space-y-4 shadow-xs dark:shadow-none"
    >
      <div
        aria-hidden="true"
        className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 text-slate-500 dark:bg-[#161E31] dark:border-[rgba(148,163,184,0.16)] dark:text-[#9AA6BF] flex items-center justify-center"
      >
        <Ticket className="w-5 h-5" />
      </div>

      <div className="space-y-1.5 max-w-lg">
        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
          No coupons assigned yet
        </h2>
        <p className="text-xs text-slate-600 dark:text-[#9AA6BF] leading-relaxed">
          Your partner account doesn&apos;t have any promotional coupons at the moment. When
          platform administration assigns coupons, they&apos;ll appear here for you to review and
          share.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-[rgba(148,163,184,0.16)] dark:bg-[#0D1322] px-4 py-2.5 flex items-center justify-center gap-2 text-xs text-slate-600 dark:text-[#9AA6BF] max-w-2xl">
        <Info className="w-4 h-4 text-slate-500 dark:text-[#9AA6BF] shrink-0" aria-hidden="true" />
        <span className="text-left sm:text-center">
          Coupons are assigned by platform administration. Partners can share assigned coupons but
          cannot create or modify them.
        </span>
      </div>
    </section>
  );
}
