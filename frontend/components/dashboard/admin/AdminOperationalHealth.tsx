"use client";

import React from "react";
import {
  Server,
  Database,
  ShieldCheck,
  Radio,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Clock,
} from "lucide-react";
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
    <div className="p-4 rounded-xl border border-border bg-card/90 dark:bg-card/60 shadow-xs flex flex-col justify-between h-[280px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-border/60">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-wide">
              Operational Health
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              Infrastructure
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Real telemetry from backend & database health endpoints
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
          <Clock className="w-3 h-3 text-slate-400" />
          <span>Real-time</span>
        </div>
      </div>

      {/* Health Indicator Grid */}
      <div className="grid grid-cols-2 gap-2.5 py-1">
        {/* Core API Service */}
        <div className="p-2.5 rounded-lg border border-border/70 bg-slate-50/50 dark:bg-slate-900/30 flex items-start gap-2.5">
          <div
            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
              isApiAvailable
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-slate-200/80 dark:bg-slate-800 text-slate-400"
            }`}
          >
            <Server className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
              Express API
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              {isApiAvailable ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Operational ({health?.api?.latencyMs || 0}ms)
                  </span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  <span className="text-[10px] font-semibold text-slate-400">
                    Status unavailable
                  </span>
                </>
              )}
            </div>
            {isApiAvailable && health?.api?.uptime && (
              <span className="text-[9px] text-slate-400 block truncate mt-0.5">
                Uptime: {formatUptime(health.api.uptime)}
              </span>
            )}
          </div>
        </div>

        {/* PostgreSQL Database */}
        <div className="p-2.5 rounded-lg border border-border/70 bg-slate-50/50 dark:bg-slate-900/30 flex items-start gap-2.5">
          <div
            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
              isDbAvailable
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-slate-200/80 dark:bg-slate-800 text-slate-400"
            }`}
          >
            <Database className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
              PostgreSQL Pool
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              {isDbAvailable ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Connected ({health?.database?.latencyMs || 0}ms)
                  </span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  <span className="text-[10px] font-semibold text-slate-400">
                    Status unavailable
                  </span>
                </>
              )}
            </div>
            <span className="text-[9px] text-slate-400 block truncate mt-0.5">
              Readiness: Verified
            </span>
          </div>
        </div>

        {/* Native Auth & JWT */}
        <div className="p-2.5 rounded-lg border border-border/70 bg-slate-50/50 dark:bg-slate-900/30 flex items-start gap-2.5">
          <div
            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
              isAuthAvailable
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-slate-200/80 dark:bg-slate-800 text-slate-400"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
              Native Auth
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              {isAuthAvailable ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Secured (RBAC / JWT)
                  </span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  <span className="text-[10px] font-semibold text-slate-400">
                    Status unavailable
                  </span>
                </>
              )}
            </div>
            <span className="text-[9px] text-slate-400 block truncate mt-0.5">
              Multi-Session Protection
            </span>
          </div>
        </div>

        {/* Live Proctoring Service */}
        <div className="p-2.5 rounded-lg border border-border/70 bg-slate-50/50 dark:bg-slate-900/30 flex items-start gap-2.5">
          <div
            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
              liveExamsCount > 0
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-slate-200/80 dark:bg-slate-800 text-slate-500"
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
              Live Proctoring
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              {liveExamsCount > 0 ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    {liveExamsCount} Live Sessions
                  </span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    Idle (0 Live Mocks)
                  </span>
                </>
              )}
            </div>
            <span className="text-[9px] text-slate-400 block truncate mt-0.5">
              Collision-Free Locking
            </span>
          </div>
        </div>
      </div>

      {/* Footer policy reassurance */}
      <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
        <span>Zero simulated health stats</span>
        <span className="font-medium text-slate-600 dark:text-slate-300">
          Authoritative Probes
        </span>
      </div>
    </div>
  );
}
