"use client";

import React from "react";
import { Search, Filter, LayoutGrid, List, X } from "lucide-react";

export type CouponStatusFilter = "all" | "active" | "paused" | "expired" | "draft";

interface CouponToolbarProps {
  searchTerm: string;
  onSearchChange: (val: string) => void;
  statusFilter: CouponStatusFilter;
  onStatusFilterChange: (val: CouponStatusFilter) => void;
  viewMode: "grid" | "list";
  onViewModeChange: (mode: "grid" | "list") => void;
  onClearFilters: () => void;
  hasDraftStatus?: boolean;
}

export default function CouponToolbar({
  searchTerm,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  viewMode,
  onViewModeChange,
  onClearFilters,
  hasDraftStatus = false,
}: CouponToolbarProps) {
  const hasActiveFilter = searchTerm.trim().length > 0 || statusFilter !== "all";

  return (
    <div
      role="region"
      aria-label="Coupon Search and Filters"
      className="flex flex-col md:flex-row md:items-center justify-between gap-3"
    >
      {/* Search Box */}
      <div className="relative w-full md:max-w-sm">
        <Search
          className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#68758F] pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search coupon code..."
          aria-label="Search coupon code"
          className="w-full h-10 pl-9 pr-9 text-xs sm:text-[13px] rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 dark:border-[rgba(148,163,184,0.16)] dark:bg-[#0D1322] dark:text-[#F4F5FA] dark:placeholder:text-[#68758F] focus:outline-none focus:ring-2 focus:ring-purple-500/40 focus:border-purple-500 transition-colors"
        />
        {searchTerm && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            aria-label="Clear coupon search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:text-[#68758F] dark:hover:text-[#F4F5FA] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Filter, Clear & View Toggle */}
      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full md:w-auto">
        <div className="flex items-center gap-2 flex-1 sm:flex-initial">
          <div className="relative flex items-center flex-1 sm:flex-initial">
            <Filter
              className="w-3.5 h-3.5 absolute left-3 text-slate-500 dark:text-[#9AA6BF] pointer-events-none"
              aria-hidden="true"
            />
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value as CouponStatusFilter)}
              aria-label="Filter coupons by status"
              className="w-full sm:w-auto h-10 pl-8 pr-8 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-800 dark:border-[rgba(148,163,184,0.16)] dark:bg-[#0D1322] dark:text-[#F4F5FA] focus:outline-none focus:ring-2 focus:ring-purple-500/40 cursor-pointer"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="expired">Expired</option>
              {hasDraftStatus && <option value="draft">Draft</option>}
            </select>
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={onClearFilters}
              className="h-10 px-3 rounded-xl text-xs font-semibold border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 dark:border-[rgba(139,53,245,0.3)] dark:bg-[rgba(139,53,245,0.14)] dark:text-[#B66BFF] dark:hover:bg-[rgba(139,53,245,0.22)] transition-colors cursor-pointer shrink-0"
            >
              Clear Filters
            </button>
          )}
        </div>

        {/* Grid / List View Switch */}
        <div
          role="group"
          aria-label="Coupon layout view"
          className="inline-flex items-center p-1 rounded-xl border border-slate-200 bg-slate-100 dark:border-[rgba(148,163,184,0.16)] dark:bg-[#0D1322] shrink-0"
        >
          <button
            type="button"
            onClick={() => onViewModeChange("grid")}
            aria-label="Grid view"
            aria-pressed={viewMode === "grid"}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              viewMode === "grid"
                ? "bg-purple-600/15 text-purple-700 dark:bg-[rgba(139,53,245,0.22)] dark:text-[#B66BFF]"
                : "text-slate-500 hover:text-slate-800 dark:text-[#68758F] dark:hover:text-[#F4F5FA]"
            }`}
          >
            <LayoutGrid className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("list")}
            aria-label="List view"
            aria-pressed={viewMode === "list"}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              viewMode === "list"
                ? "bg-purple-600/15 text-purple-700 dark:bg-[rgba(139,53,245,0.22)] dark:text-[#B66BFF]"
                : "text-slate-500 hover:text-slate-800 dark:text-[#68758F] dark:hover:text-[#F4F5FA]"
            }`}
          >
            <List className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
