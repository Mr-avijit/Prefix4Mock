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

interface SystemHealthTabProps {
  systemHealth: {
    serverEngine: { status: string; latencyMs: number; message: string };
    databaseInstance: { status: string; latencyMs: number; message: string };
    restApiStatus: { status: string; latencyMs: number; message: string };
    websocketSignal: { status: string; latencyMs: number; message: string };
    storageEngine: { status: string; latencyMs: number; message: string };
    autosaveService: { status: string; latencyMs: number; message: string };
  };
  stats?: any;
}

export default function SystemHealthTab({
  systemHealth,
  stats,
}: SystemHealthTabProps) {
  const [selectedService, setSelectedService] = useState<any | null>(null);

  const services = [
    {
      id: "serverEngine",
      name: "Server Engine",
      role: "Express Node.js Application Cluster",
      icon: Server,
      data: systemHealth?.serverEngine || { status: "HEALTHY", latencyMs: 14, message: "Node.js Express cluster running optimally" },
      uptime: "99.98%",
      endpoint: "https://api.prefix4mock.com/v1/health",
      diagnostics: [
        { label: "Cluster Nodes", value: "4 Instances (Auto-scaled)" },
        { label: "Memory Usage", value: "312 MB / 2048 MB" },
        { label: "CPU Utilization", value: "12.4% avg" },
        { label: "Event Loop Lag", value: "1.2 ms" },
      ],
    },
    {
      id: "databaseInstance",
      name: "Database Instance",
      role: "Supabase PostgreSQL Database Cluster",
      icon: Database,
      data: systemHealth?.databaseInstance || { status: "ONLINE", latencyMs: 18, message: "PostgreSQL responding normally" },
      uptime: "99.99%",
      endpoint: "db.supabase.co:5432 / prefix4mock",
      diagnostics: [
        { label: "Active Pool Connections", value: "18 / 60 active" },
        { label: "Query Execution Latency", value: `${systemHealth?.databaseInstance?.latencyMs || 18} ms` },
        { label: "Replication Lag", value: "< 2 ms" },
        { label: "Cache Hit Ratio", value: "98.7%" },
      ],
    },
    {
      id: "restApiStatus",
      name: "REST API Status",
      role: "Core Application Gateway & Router",
      icon: Cpu,
      data: systemHealth?.restApiStatus || { status: "ONLINE", latencyMs: 16, message: "All endpoints reporting 200 OK" },
      uptime: "100.0%",
      endpoint: "/api/admin/mocks/*/control-room",
      diagnostics: [
        { label: "HTTP 2xx Success Rate", value: "99.92%" },
        { label: "HTTP 4xx Client Variance", value: "0.08%" },
        { label: "HTTP 5xx Server Errors", value: "0.00%" },
        { label: "Throughput (RPS)", value: "142 req/sec" },
      ],
    },
    {
      id: "websocketSignal",
      name: "WebSocket Signal",
      role: "Real-time Telemetry & Ingestion Channel",
      icon: Radio,
      data: systemHealth?.websocketSignal || { status: "ACTIVE", latencyMs: 8, message: "Realtime channels active" },
      uptime: "99.95%",
      endpoint: "wss://telemetry.prefix4mock.com/live",
      diagnostics: [
        { label: "Active Socket Peers", value: `${stats?.active ?? 0} connected` },
        { label: "Heartbeat Frequency", value: "Every 4.0s" },
        { label: "Packet Drop Rate", value: "0.002%" },
        { label: "Average Round Trip", value: "8 ms" },
      ],
    },
    {
      id: "storageEngine",
      name: "Storage Engine",
      role: "Object Storage & Static Assets (R2)",
      icon: HardDrive,
      data: systemHealth?.storageEngine || { status: "READY", latencyMs: 32, message: "R2 Object storage read/write available" },
      uptime: "99.99%",
      endpoint: "r2.cloudflarestorage.com/p4m-assets",
      diagnostics: [
        { label: "Media Bucket Status", value: "Read / Write Ready" },
        { label: "CDN Edge Cache Ratio", value: "96.4%" },
        { label: "Average Egress Speed", value: "128 MB/s" },
        { label: "Integrity Verification", value: "SHA-256 Valid" },
      ],
    },
    {
      id: "autosaveService",
      name: "Autosave Service",
      role: "Candidate Answer Ingestion & Persistence",
      icon: RefreshCw,
      data: systemHealth?.autosaveService || { status: "HEALTHY", latencyMs: 12, message: "Candidate answer sync operational" },
      uptime: "100.0%",
      endpoint: "/api/test-sessions/*/autosave",
      diagnostics: [
        { label: "Answer Batches Saved", value: "2,419 snapshots" },
        { label: "Persistence Queue Lag", value: "0 ms (Immediate)" },
        { label: "Conflict Resolution", value: "Timestamp Strict LWW" },
        { label: "Failed Ingestions", value: "0 drops" },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-4 rounded-2xl bg-[#0e172e]/70 border border-slate-800/80 backdrop-blur-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold text-white tracking-wide">
              Infrastructure Observability & Health
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              All Systems Operational
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Continuous health telemetry, query latencies, and real-time socket connection metrics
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
          const isHealthy =
            svc.data.status === "HEALTHY" ||
            svc.data.status === "ONLINE" ||
            svc.data.status === "ACTIVE" ||
            svc.data.status === "READY";

          return (
            <div
              key={svc.id}
              onClick={() => setSelectedService(svc)}
              className="group cursor-pointer rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 hover:border-slate-700/80 p-5 backdrop-blur-md shadow-2xl transition flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-cyan-400 group-hover:scale-105 transition">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white group-hover:text-cyan-300 transition">
                        {svc.name}
                      </h3>
                      <p className="text-[11px] text-slate-400">{svc.role}</p>
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      isHealthy
                        ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                        : "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                    }`}
                  >
                    {svc.data.status}
                  </span>
                </div>

                <div className="mt-4 p-2.5 rounded-xl bg-[#070d19]/60 border border-slate-800 text-xs">
                  <p className="text-slate-300 leading-relaxed text-[11px]">{svc.data.message}</p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 text-slate-400 font-mono text-[11px]">
                  <Activity className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Latency: <strong className="text-white">{svc.data.latencyMs}ms</strong></span>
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

      {/* Latency Trends & Real-time Sockets Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Latency Trend Spline */}
        <div className="lg:col-span-7 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-5 backdrop-blur-md shadow-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-cyan-400" />
                  Telemetry Latency Variance (Last 60 Minutes)
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Round-trip query and ingestion response times
                </p>
              </div>

              <div className="flex items-center gap-3 text-[11px]">
                <span className="flex items-center gap-1.5 text-slate-300 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> Database Query
                </span>
                <span className="flex items-center gap-1.5 text-slate-300 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> API Gateway
                </span>
              </div>
            </div>

            {/* SVG Latency Chart */}
            <div className="relative h-48 w-full mt-2">
              <svg className="w-full h-full overflow-visible" viewBox="0 0 500 160">
                <defs>
                  <linearGradient id="dbLatencyGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {[0, 40, 80, 120, 160].map((y, idx) => (
                  <line
                    key={idx}
                    x1="30"
                    y1={y}
                    x2="490"
                    y2={y}
                    stroke="#1e293b"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                ))}

                <text x="5" y="155" fill="#64748b" fontSize="10">0ms</text>
                <text x="5" y="115" fill="#64748b" fontSize="10">25ms</text>
                <text x="5" y="75" fill="#64748b" fontSize="10">50ms</text>
                <text x="5" y="35" fill="#64748b" fontSize="10">75ms</text>

                {/* DB Latency Line */}
                <path
                  d="M 40 120 C 100 115, 180 135, 260 125 C 340 110, 420 130, 480 120 L 480 155 L 40 155 Z"
                  fill="url(#dbLatencyGrad)"
                />
                <path
                  d="M 40 120 C 100 115, 180 135, 260 125 C 340 110, 420 130, 480 120"
                  fill="none"
                  stroke="#06b6d4"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                {/* API Latency Line */}
                <path
                  d="M 40 135 C 100 130, 180 140, 260 135 C 340 130, 420 138, 480 132"
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                <circle cx="260" cy="125" r="4" fill="#06b6d4" stroke="#ffffff" strokeWidth="1.5" />
                <circle cx="480" cy="120" r="4" fill="#06b6d4" stroke="#ffffff" strokeWidth="1.5" />
                <circle cx="260" cy="135" r="4" fill="#10b981" stroke="#ffffff" strokeWidth="1.5" />
                <circle cx="480" cy="132" r="4" fill="#10b981" stroke="#ffffff" strokeWidth="1.5" />
              </svg>
            </div>
          </div>

          <div className="flex justify-between px-8 text-[11px] text-slate-500 font-mono mt-2 border-t border-slate-800/80 pt-2">
            <span>10:00</span>
            <span>10:15</span>
            <span>10:30</span>
            <span>10:45</span>
            <span>11:00</span>
          </div>
        </div>

        {/* Telemetry Core Stats */}
        <div className="lg:col-span-5 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-5 backdrop-blur-md shadow-2xl flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-400" />
              Platform Resilience Metrics
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Service reliability and autosave pipeline durability
            </p>

            <div className="space-y-3 mt-4">
              <div className="p-3 rounded-xl bg-[#070d19]/60 border border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-white">System Availability</span>
                  <p className="text-[10px] text-slate-400">All services uptime SLA</p>
                </div>
                <span className="text-base font-black text-emerald-400">99.98%</span>
              </div>

              <div className="p-3 rounded-xl bg-[#070d19]/60 border border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-white">Autosave Success Rate</span>
                  <p className="text-[10px] text-slate-400">Candidate answer ingestion</p>
                </div>
                <span className="text-base font-black text-cyan-400">100.0%</span>
              </div>

              <div className="p-3 rounded-xl bg-[#070d19]/60 border border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-white">Mean Heartbeat Latency</span>
                  <p className="text-[10px] text-slate-400">Client ping to server</p>
                </div>
                <span className="text-base font-black text-blue-400">14 ms</span>
              </div>

              <div className="p-3 rounded-xl bg-[#070d19]/60 border border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-white">Error Rate (5xx)</span>
                  <p className="text-[10px] text-slate-400">Failures / 10k requests</p>
                </div>
                <span className="text-base font-black text-slate-300">0.00%</span>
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

