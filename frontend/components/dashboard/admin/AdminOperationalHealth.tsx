"use client";

import React from "react";
import { Server, Database, ShieldCheck, Radio, Clock } from "lucide-react";
import { SystemHealthData } from "@/lib/actions/adminDashboard";

interface AdminOperationalHealthProps {
  health?: SystemHealthData;
  liveExamsCount: number;
}

export default function AdminOperationalHealth({
  health,
  liveExamsCount,
}: AdminOperationalHealthProps) {
  const isApiAvailable = health?.api?.status === "healthy";
  const isDbAvailable = health?.database?.status === "connected";
  const isAuthAvailable = health?.auth?.status === "healthy";

  const formatUptime = (seconds?: number) => {
    if (!seconds) return "Unknown";
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    return `${hours}h ${mins}m`;
  };

  return (
    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1527] shadow-xs flex flex-col justify-between min-h-[320px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Operational Health
            </h2>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-[#10192e] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
              Telemetry
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Backend API & database connection probes
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <Clock className="w-3.5 h-3.5" />
          <span className="font-mono text-[11px]">Probed</span>
        </div>
      </div>

      {/* 2x2 Telemetry Grid */}
      <div className="grid grid-cols-2 gap-2.5 py-2.5">
        {/* Core API Service */}
        <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-[#10192e] flex items-start gap-2.5">
          <div
            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
              isApiAvailable
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-slate-200 dark:bg-slate-800 text-slate-400"
            }`}
          >
            <Server className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-900 dark:text-slate-100 block truncate">
              Express API
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              {isApiAvailable ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                    {health?.api?.latencyMs || 0}ms
                  </span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="text-[11px] text-slate-400">Unavailable</span>
                </>
              )}
            </div>
            {isApiAvailable && health?.api?.uptime && (
              <span className="text-[10px] text-slate-400 dark:text-slate-500 block truncate mt-0.5 font-mono">
                Uptime: {formatUptime(health.api.uptime)}
              </span>
            )}
          </div>
        </div>

        {/* PostgreSQL Database Pool */}
        <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-[#10192e] flex items-start gap-2.5">
          <div
            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
              isDbAvailable
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-slate-200 dark:bg-slate-800 text-slate-400"
            }`}
          >
            <Database className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-900 dark:text-slate-100 block truncate">
              PostgreSQL
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              {isDbAvailable ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                    {health?.database?.latencyMs || 0}ms
                  </span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="text-[11px] text-slate-400">Unavailable</span>
                </>
              )}
            </div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 block truncate mt-0.5 font-mono">
              Pool Ready
            </span>
          </div>
        </div>

        {/* Native Auth & Session Service */}
        <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-[#10192e] flex items-start gap-2.5">
          <div
            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
              isAuthAvailable
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-slate-200 dark:bg-slate-800 text-slate-400"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-900 dark:text-slate-100 block truncate">
              Native Auth
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              {isAuthAvailable ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Active
                  </span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="text-[11px] text-slate-400">Unavailable</span>
                </>
              )}
            </div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 block truncate mt-0.5 font-mono">
              RBAC Verified
            </span>
          </div>
        </div>

        {/* Live Proctoring Engine */}
        <div className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-[#10192e] flex items-start gap-2.5">
          <div
            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
              liveExamsCount > 0
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-slate-200 dark:bg-slate-800 text-slate-500"
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-900 dark:text-slate-100 block truncate">
              Live Proctoring
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              {liveExamsCount > 0 ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                    {liveExamsCount} Live
                  </span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Idle (0 active)</span>
                </>
              )}
            </div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 block truncate mt-0.5 font-mono">
              Session Locks
            </span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>System Infrastructure</span>
        <span className="font-medium text-slate-700 dark:text-slate-300">
          Continuous Monitoring
        </span>
      </div>
    </div>
  );
}
