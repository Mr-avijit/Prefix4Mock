"use client";

import React from "react";
import {
  Calendar,
  Clock,
  Download,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

interface AdminCommandHeaderProps {
  dateRange: "7d" | "30d" | "90d";
  onDateRangeChange: (range: "7d" | "30d" | "90d") => void;
  isSyncActive: "active" | "connecting" | "offline";
  isRefreshing: boolean;
  onRefresh: () => void;
  onDownloadReport: () => Promise<void>;
  isDownloadingReport: boolean;
  lastUpdated: Date;
}

const emptySubscribe = () => () => {};

export default function AdminCommandHeader({
  dateRange,
  onDateRangeChange,
  isSyncActive,
  isRefreshing,
  onRefresh,
  onDownloadReport,
  isDownloadingReport,
  lastUpdated,
}: AdminCommandHeaderProps) {
  const isMounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const formattedDate = isMounted
    ? new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date())
    : "";

  const formatLastUpdated = (date: Date) => {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  };

  return (
    <div className="space-y-3.5">
      {/* Top Bar: Title, Context, Synchronization status & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] shadow-xs">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-500/20">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Admin Command Center
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#10192e] text-slate-600 dark:text-slate-400">
              Primary Hub
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Platform operations, registration velocity, moderation queues, and operational status
          </p>
        </div>

        {/* Right side controls: Live Sync, Date, Refresh & Report */}
        <div className="flex flex-wrap items-center gap-2 select-none">
          {/* Live Sync Status Indicator (Steady, no ping loop) */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#10192e] text-xs">
            {isSyncActive === "active" ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-slate-700 dark:text-slate-300 font-medium text-[11px]">
                  Database Connected
                </span>
              </>
            ) : isSyncActive === "connecting" ? (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                <span className="text-amber-600 dark:text-amber-400 font-medium text-[11px]">
                  Synchronizing...
                </span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                <span className="text-rose-600 dark:text-rose-400 font-medium text-[11px]">
                  Sync Offline
                </span>
              </>
            )}
          </div>

          {/* Current Date */}
          {formattedDate && (
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#10192e] text-xs font-medium text-slate-600 dark:text-slate-400">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>{formattedDate}</span>
            </div>
          )}

          {/* Last Updated Timestamp */}
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-slate-500 dark:text-slate-400">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-mono text-[11px]">Updated {formatLastUpdated(lastUpdated)}</span>
          </div>

          {/* Refresh Action */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10192e] hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 min-h-[36px]"
            title="Refresh dashboard metrics"
            aria-label="Refresh dashboard data"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 ${
                isRefreshing ? "animate-spin text-blue-500" : ""
              }`}
            />
            <span className="hidden sm:inline">{isRefreshing ? "Refreshing..." : "Refresh"}</span>
          </button>

          {/* Export Report Action */}
          <button
            type="button"
            onClick={onDownloadReport}
            disabled={isDownloadingReport}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium shadow-xs transition-colors cursor-pointer disabled:opacity-50 min-h-[36px]"
            title="Export CSV performance report"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isDownloadingReport ? "Exporting..." : "Export Report"}</span>
          </button>
        </div>
      </div>

      {/* Control Strip: Analysis Window Selector & Status */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 px-1 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Analysis Window:
          </span>
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => onDateRangeChange("7d")}
              className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                dateRange === "7d"
                  ? "bg-white dark:bg-[#0d1527] text-blue-600 dark:text-blue-400 font-semibold shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => onDateRangeChange("30d")}
              className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                dateRange === "30d"
                  ? "bg-white dark:bg-[#0d1527] text-blue-600 dark:text-blue-400 font-semibold shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Last 30 Days
            </button>
            <button
              type="button"
              onClick={() => onDateRangeChange("90d")}
              className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                dateRange === "90d"
                  ? "bg-white dark:bg-[#0d1527] text-blue-600 dark:text-blue-400 font-semibold shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Quarter (90d)
            </button>
          </div>
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>Synchronized with authoritative database records</span>
        </div>
      </div>
    </div>
  );
}
