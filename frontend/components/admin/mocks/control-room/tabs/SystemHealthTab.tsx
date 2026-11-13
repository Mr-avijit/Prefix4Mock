"use client";

import React, { useState } from "react";
import {
  Server,
  Database,
  Radio,
  HardDrive,
  RefreshCw,
  Cpu,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Clock,
  ChevronRight,
  X,
  ShieldCheck,
  TrendingDown,
  Info,
} from "lucide-react";

import type {
  ControlRoomStats,
  ControlRoomSystemHealth,
  ControlRoomSystemHealthItem,
} from "@/types/mock";

interface SystemHealthTabProps {
  systemHealth?: ControlRoomSystemHealth | null;
  stats?: ControlRoomStats | null;
}

const UNKNOWN_ITEM = (label: string): ControlRoomSystemHealthItem => ({
  status: "UNKNOWN",
  latencyMs: null,
  message: `${label} telemetry not yet available`,
});

const POSITIVE_STATUSES = new Set(["HEALTHY", "ONLINE", "ACTIVE", "READY", "OPERATIONAL"]);
const DEGRADED_STATUSES = new Set(["DEGRADED", "OFFLINE", "DOWN", "ERROR", "UNAVAILABLE"]);

export default function SystemHealthTab({
  systemHealth,
  stats,
}: SystemHealthTabProps) {
  const [selectedService, setSelectedService] = useState<{
    id: string;
    name: string;
    role: string;
    icon: React.ComponentType<{ className?: string }>;
    data: ControlRoomSystemHealthItem;
    endpoint: string;
    diagnostics: Array<{ label: string; value: string }>;
  } | null>(null);

  const serverEngine = systemHealth?.serverEngine ?? UNKNOWN_ITEM("Server Engine");
  const databaseInstance = systemHealth?.databaseInstance ?? UNKNOWN_ITEM("Database Instance");
  const restApiStatus = systemHealth?.restApiStatus ?? UNKNOWN_ITEM("REST API");
  const websocketSignal = systemHealth?.websocketSignal ?? UNKNOWN_ITEM("WebSocket Signal");
  const storageEngine = systemHealth?.storageEngine ?? UNKNOWN_ITEM("Storage Engine");
  const autosaveService = systemHealth?.autosaveService ?? UNKNOWN_ITEM("Autosave Service");

  const services = [
    {
      id: "serverEngine",
      name: "Server Engine",
      role: "Express Node.js Application Runtime",
      icon: Server,
      data: serverEngine,
      endpoint: "/api/admin/mocks/:id/control-room",
      diagnostics: [
        { label: "Status", value: serverEngine.status },
        { label: "Latency", value: serverEngine.latencyMs != null ? `${serverEngine.latencyMs} ms` : "—" },
        { label: "Message", value: serverEngine.message },
        { label: "Transport", value: "Node.js Express Process" },
      ],
    },
    {
      id: "databaseInstance",
      name: "Database Instance",
      role: "Supabase PostgreSQL Database Cluster",
      icon: Database,
      data: databaseInstance,
      endpoint: "PostgreSQL (Supabase)",
      diagnostics: [
        { label: "Status", value: databaseInstance.status },
        {
          label: "Query Execution Latency",
          value: databaseInstance.latencyMs != null ? `${databaseInstance.latencyMs} ms` : "—",
        },
        { label: "Probe Target", value: "live_mocks / test_sessions" },
        { label: "Message", value: databaseInstance.message },
      ],
    },
    {
      id: "restApiStatus",
      name: "REST API Status",
      role: "Core Application Gateway & Router",
      icon: Cpu,
      data: restApiStatus,
      endpoint: "/api/admin/mocks/*/control-room",
      diagnostics: [
        { label: "Status", value: restApiStatus.status },
        {
          label: "Probe Latency",
          value: restApiStatus.latencyMs != null ? `${restApiStatus.latencyMs} ms` : "—",
        },
        { label: "Polling Mode", value: "REST HTTP (4s interval)" },
        { label: "Message", value: restApiStatus.message },
      ],
    },
    {
      id: "websocketSignal",
      name: "WebSocket Signal",
      role: "Real-time Telemetry & Ingestion Channel",
      icon: Radio,
      data: websocketSignal,
      endpoint: "HTTP Polling Fallback",
      diagnostics: [
        { label: "Status", value: websocketSignal.status },
        {
          label: "Socket Latency",
          value: websocketSignal.latencyMs != null ? `${websocketSignal.latencyMs} ms` : "—",
        },
        { label: "Active Candidates", value: stats ? `${stats.active} active` : "—" },
        { label: "Message", value: websocketSignal.message },
      ],
    },
    {
      id: "storageEngine",
      name: "Storage Engine",
      role: "Object Storage & Static Assets (R2)",
      icon: HardDrive,
      data: storageEngine,
      endpoint: "Cloudflare R2 Bucket Probe",
      diagnostics: [
        { label: "Status", value: storageEngine.status },
        {
          label: "Bucket Head Latency",
          value: storageEngine.latencyMs != null ? `${storageEngine.latencyMs} ms` : "—",
        },
        { label: "Message", value: storageEngine.message },
        { label: "Verification", value: "HeadBucket Probe" },
      ],
    },
    {
      id: "autosaveService",
      name: "Autosave Service",
      role: "Candidate Answer Ingestion & Persistence",
      icon: RefreshCw,
      data: autosaveService,
      endpoint: "/api/test-sessions/*/autosave",
      diagnostics: [
        { label: "Status", value: autosaveService.status },
        {
          label: "Check Latency",
          value: autosaveService.latencyMs != null ? `${autosaveService.latencyMs} ms` : "—",
        },
        { label: "Submitted Answers", value: stats ? `${stats.submitted ?? stats.completed}` : "—" },
        { label: "Message", value: autosaveService.message },
      ],
    },
  ];

  const overall = systemHealth?.overallStatus ?? (
    services.some((s) => DEGRADED_STATUSES.has(s.data.status))
      ? "DEGRADED"
      : services.every((s) => POSITIVE_STATUSES.has(s.data.status))
        ? "OPERATIONAL"
        : "PARTIAL"
  );

  const bannerConfig =
    overall === "OPERATIONAL"
      ? {
        label: "All Systems Operational",
        badge: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
        iconColor: "text-emerald-400",
      }
      : overall === "DEGRADED"
        ? {
          label: "Service Degradation Detected",
          badge: "bg-rose-500/10 text-rose-400 border-rose-500/25",
          iconColor: "text-rose-400",
        }
        : {
          label: "Partial Telemetry / Check Signals",
          badge: "bg-amber-500/10 text-amber-400 border-amber-500/25",
          iconColor: "text-amber-400",
        };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-4 rounded-xl bg-[#0B1222] border border-[#1E293B] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <ShieldCheck className={`w-5 h-5 ${bannerConfig.iconColor}`} />
            <h2 className="text-base font-bold text-white tracking-wide">
              Infrastructure Observability & Health
            </h2>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${bannerConfig.badge}`}>
              {bannerConfig.label}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Live backend probe telemetry, database query latencies, and object storage status
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
          <Clock className="w-3.5 h-3.5 text-cyan-400" />
          <span>Polled at 4s intervals</span>
        </div>
      </div>

      {/* 6 Observable Health Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {services.map((svc) => {
          const Icon = svc.icon;
          const isHealthy = POSITIVE_STATUSES.has(svc.data.status);
          const isDegraded = DEGRADED_STATUSES.has(svc.data.status);

          return (
            <div
              key={svc.id}
              onClick={() => setSelectedService(svc)}
              className="group cursor-pointer rounded-xl bg-[#0B1222] border border-[#1E293B] hover:border-slate-600/80 p-4 transition flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-cyan-400 shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white group-hover:text-cyan-300 transition truncate">
                        {svc.name}
                      </h3>
                      <p className="text-[11px] text-slate-400 truncate">{svc.role}</p>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 border ${isHealthy
                        ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                        : isDegraded
                          ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
                          : "bg-amber-500/15 text-amber-400 border-amber-500/30"
                      }`}
                  >
                    {svc.data.status}
                  </span>
                </div>

                <div className="mt-4 p-2.5 rounded-lg bg-[#070D1A] border border-[#1E293B] text-xs">
                  <p className="text-slate-300 leading-relaxed text-[11px]">{svc.data.message}</p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#1E293B] flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 text-slate-400 font-mono text-[11px]">
                  <Activity className="w-3.5 h-3.5 text-cyan-400" />
                  <span>
                    Latency:{" "}
                    <strong className="text-white">
                      {svc.data.latencyMs != null ? `${svc.data.latencyMs}ms` : "—"}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-1 text-[11px] font-bold text-blue-400 group-hover:text-blue-300 transition">
                  <span>Diagnostics</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Service Latency & Session Signal Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-xl bg-[#0B1222] border border-[#1E293B] p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-cyan-400" />
                  Probe Latency Comparison (Latest Sample)
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Measured latency from the current control room health check
                </p>
              </div>
            </div>

            <div className="space-y-3 mt-4">
              {services.map((svc) => {
                const ms = svc.data.latencyMs;
                const widthPct = ms != null ? Math.max(6, Math.min(100, Math.round((ms / 250) * 100))) : 0;
                const barColor =
                  ms == null
                    ? "bg-slate-600"
                    : ms < 80
                      ? "bg-emerald-500"
                      : ms < 180
                        ? "bg-amber-400"
                        : "bg-rose-500";
                return (
                  <div key={svc.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-medium">{svc.name}</span>
                      <span className="font-mono text-slate-300">
                        {ms != null ? `${ms} ms` : svc.data.status}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Telemetry Core Stats */}
        <div className="lg:col-span-5 rounded-xl bg-[#0B1222] border border-[#1E293B] p-4 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-400" />
              Platform Resilience Snapshot
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Derived directly from live Control Room probe results
            </p>

            <div className="space-y-2.5 mt-4">
              <div className="p-3 rounded-xl bg-[#070D1A] border border-[#1E293B] flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-white">Overall Health Verdict</span>
                  <p className="text-[10px] text-slate-400">Aggregated across 6 infrastructure checks</p>
                </div>
                <span className={`text-sm font-bold ${bannerConfig.iconColor}`}>{overall}</span>
              </div>

              <div className="p-3 rounded-xl bg-[#070D1A] border border-[#1E293B] flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-white">Database Query Latency</span>
                  <p className="text-[10px] text-slate-400">Live Supabase round-trip check</p>
                </div>
                <span className="text-sm font-bold font-mono text-cyan-400">
                  {databaseInstance.latencyMs != null ? `${databaseInstance.latencyMs} ms` : "—"}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[#070D1A] border border-[#1E293B] flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-white">Storage Engine Status</span>
                  <p className="text-[10px] text-slate-400">Cloudflare R2 bucket readiness</p>
                </div>
                <span className="text-sm font-bold text-slate-200">{storageEngine.status}</span>
              </div>

              <div className="p-3 rounded-xl bg-[#070D1A] border border-[#1E293B] flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-white">Active Test Streams</span>
                  <p className="text-[10px] text-slate-400">Candidates currently active in session</p>
                </div>
                <span className="text-sm font-bold font-mono text-blue-400">
                  {stats ? stats.active : "—"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Service Diagnostics Modal */}
      {selectedService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="max-w-lg w-full bg-[#0d162d] border border-slate-700/80 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Server className="w-5 h-5 text-cyan-400" />
                <h3 className="text-sm font-bold text-white">
                  {selectedService.name} Diagnostics
                </h3>
              </div>
              <button
                onClick={() => setSelectedService(null)}
                className="w-7 h-7 rounded-lg bg-slate-800/80 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800 text-xs">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Endpoint Address</span>
              <p className="font-mono text-cyan-400 mt-1">{selectedService.endpoint}</p>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Telemetry Metrics</span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {selectedService.diagnostics.map((diag: any, idx: number) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[#070d19]/70 border border-slate-800/80"
                  >
                    <span className="text-[10px] text-slate-400">{diag.label}</span>
                    <p className="text-white font-bold mt-0.5">{diag.value}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800 text-xs">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Health Status</span>
              <p className="text-slate-300 mt-1">{selectedService.data.message}</p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedService(null)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-lg shadow-blue-600/30 transition"
              >
                Close Diagnostics
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

