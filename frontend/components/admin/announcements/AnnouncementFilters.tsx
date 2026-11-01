"use client";

import React, { useState } from "react";
import { Search, Filter, RotateCcw, ChevronDown, Calendar, Users, AlertCircle } from "lucide-react";
import { AdminAnnouncementFilters } from "@/types/announcements";

interface AnnouncementFiltersProps {
  filters: AdminAnnouncementFilters;
  onFilterChange: (filters: AdminAnnouncementFilters) => void;
  onReset: () => void;
}

export default function AnnouncementFilters({
  filters,
  onFilterChange,
  onReset,
}: AnnouncementFiltersProps) {
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const hasActiveFilters =
    !!filters.search ||
    (!!filters.audience && filters.audience !== "all") ||
    (!!filters.priority && filters.priority !== "all") ||
    (!!filters.status && filters.status !== "all") ||
    !!filters.startDate ||
    !!filters.endDate;

  return (
    <div className="w-full space-y-3">
      {/* Desktop Toolbar & Mobile Search Header */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none" />
          <input
            type="text"
            value={filters.search || ""}
            onChange={(e) => onFilterChange({ ...filters, search: e.target.value, page: 1 })}
            placeholder="Search announcements..."
            className="w-full pl-9 pr-4 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
          />
        </div>

        {/* Mobile Filter Toggle Button */}
        <div className="flex items-center gap-2 md:hidden">
          <button
            onClick={() => setIsMobileOpen(!isMobileOpen)}
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filters</span>
            {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />}
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isMobileOpen ? "rotate-180" : ""}`} />
          </button>
          {hasActiveFilters && (
            <button
              onClick={onReset}
              className="p-2 text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 rounded-lg border border-rose-500/20"
              title="Reset Filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Desktop Filter Controls (Compact Horizontal Toolbar) */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          {/* Audience Selector */}
          <div className="relative">
            <select
              value={filters.audience || "all"}
              onChange={(e) => onFilterChange({ ...filters, audience: e.target.value, page: 1 })}
              className="pl-8 pr-7 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 appearance-none cursor-pointer"
            >
              <option value="all">All Audiences</option>
              <option value="student">Students</option>
              <option value="aspirant">Aspirants</option>
              <option value="expert">Experts</option>
              <option value="specific_users">Specific Users</option>
            </select>
            <Users className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <ChevronDown className="w-3 h-3 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>

          {/* Priority Selector */}
          <div className="relative">
            <select
              value={filters.priority || "all"}
              onChange={(e) => onFilterChange({ ...filters, priority: e.target.value, page: 1 })}
              className="pl-8 pr-7 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 appearance-none cursor-pointer"
            >
              <option value="all">All Priorities</option>
              <option value="normal">Normal</option>
              <option value="important">Important</option>
              <option value="urgent">Urgent</option>
            </select>
            <AlertCircle className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <ChevronDown className="w-3 h-3 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>

          {/* Date Range Start */}
          <div className="relative">
            <input
              type="date"
              value={filters.startDate || ""}
              onChange={(e) => onFilterChange({ ...filters, startDate: e.target.value, page: 1 })}
              className="px-2.5 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
              title="Start Date"
            />
          </div>

          {/* Reset Filters */}
          {hasActiveFilters && (
            <button
              onClick={onReset}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 transition-all duration-200 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Collapsible Panel */}
      {isMobileOpen && (
        <div className="md:hidden p-3.5 bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                Audience
              </label>
              <select
                value={filters.audience || "all"}
                onChange={(e) => onFilterChange({ ...filters, audience: e.target.value, page: 1 })}
                className="w-full p-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
              >
                <option value="all">All Audiences</option>
                <option value="student">Students</option>
                <option value="aspirant">Aspirants</option>
                <option value="expert">Experts</option>
                <option value="specific_users">Specific Users</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
                Priority
              </label>
              <select
                value={filters.priority || "all"}
                onChange={(e) => onFilterChange({ ...filters, priority: e.target.value, page: 1 })}
                className="w-full p-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
              >
                <option value="all">All Priorities</option>
                <option value="normal">Normal</option>
                <option value="important">Important</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-1">
              Created After
            </label>
            <input
              type="date"
              value={filters.startDate || ""}
              onChange={(e) => onFilterChange({ ...filters, startDate: e.target.value, page: 1 })}
              className="w-full p-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
            />
          </div>

          {hasActiveFilters && (
            <button
              onClick={onReset}
              className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-lg text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Filters</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
