"use client";

import React, { useState, useEffect } from "react";
import {
  Calendar,
  Clock,
  Download,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Radio,
} from "lucide-react";
import toast from "react-hot-toast";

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

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  };

  const formatLastUpdated = (date: Date) => {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  };

  return (
    <div className="space-y-4">
      {/* Top Bar: Title, Greeting, Date & Global Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              Admin Command Center
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              <ShieldCheck className="w-3 h-3 text-indigo-500" />
              Primary Hub
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {getGreeting()}, Administrator. Real-time platform telemetry, moderation queues, and operational status.
          </p>
        </div>

        {/* Right side controls: Live Sync, Date, Refresh & Report */}
        <div className="flex flex-wrap items-center gap-2.5 select-none">
          {/* Live Sync Status Pill */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-bold tracking-wide transition-colors bg-card/80 border-border">
            {isSyncActive === "active" ? (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-[10px] uppercase tracking-wider">
                  Live Sync Active
                </span>
              </>
            ) : isSyncActive === "connecting" ? (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
                </span>
                <span className="text-amber-600 dark:text-amber-400 font-semibold text-[10px] uppercase tracking-wider">
                  Syncing...
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex rounded-full h-2 w-2 bg-rose-500" />
                <span className="text-rose-600 dark:text-rose-400 font-semibold text-[10px] uppercase tracking-wider">
                  Sync Offline
                </span>
              </>
            )}
          </div>

          {/* Current Date Badge */}
          {formattedDate && (
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card/80 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>{formattedDate}</span>
            </div>
          )}

          {/* Last Updated Timestamp */}
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] text-slate-500 dark:text-slate-400">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Updated: {formatLastUpdated(lastUpdated)}</span>
          </div>

          {/* Refresh Action */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer disabled:opacity-50"
            title="Refresh dashboard metrics"
            aria-label="Refresh dashboard data"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 ${
                isRefreshing ? "animate-spin text-indigo-500" : ""
              }`}
            />
            <span className="hidden sm:inline">{isRefreshing ? "Refreshing..." : "Refresh"}</span>
          </button>

          {/* Export Report Action */}
          <button
            type="button"
            onClick={onDownloadReport}
            disabled={isDownloadingReport}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
            title="Export CSV performance report"
          >
            <Download
              className={`w-3.5 h-3.5 ${
                isDownloadingReport ? "animate-bounce" : ""
              }`}
            />
            <span>{isDownloadingReport ? "Exporting..." : "Export Report"}</span>
          </button>
        </div>
      </div>

      {/* Date Filter & View Window Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Analysis Window:
          </span>
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-border">
            <button
              type="button"
              onClick={() => onDateRangeChange("7d")}
              className={`px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                dateRange === "7d"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => {
                onDateRangeChange("30d");
                toast("Showing aggregated 30-day velocity estimate.", { icon: "📊" });
              }}
              className={`px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                dateRange === "30d"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Last 30 Days
            </button>
            <button
              type="button"
              onClick={() => {
                onDateRangeChange("90d");
                toast("Showing quarterly platform telemetry overview.", { icon: "📈" });
              }}
              className={`px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                dateRange === "90d"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Quarter (90d)
            </button>
          </div>
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
          <span>Real-time authoritative backend sync (zero mock injection)</span>
        </div>
      </div>
    </div>
  );
}
