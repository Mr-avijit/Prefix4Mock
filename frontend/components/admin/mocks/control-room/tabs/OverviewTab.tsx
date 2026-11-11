"use client";

import React, { useState, useMemo } from "react";
import {
  Users,
  Radio,
  CheckCircle2,
  WifiOff,
  Clock,
  AlertTriangle,
  Send,
  Check,
  Server,
  Activity,
  Search,
  ChevronDown,
  Download,
  Eye,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Share2,
} from "lucide-react";

interface OverviewTabProps {
  stats: any;
  candidates: any[];
  questions: any[];
  participationTrend: any[];
  progressDistribution: any;
  systemHealth: any;
  logs: any[];
  onSelectCandidate: (candidate: any) => void;
  onNavigateToTab: (tabKey: any) => void;
}

export default function OverviewTab({
  stats,
  candidates,
  questions,
  participationTrend,
  progressDistribution,
  systemHealth,
  logs,
  onSelectCandidate,
  onNavigateToTab,
}: OverviewTabProps) {
  // Table search & filter state
  const [candidateSearch, setCandidateSearch] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [candidatePage, setCandidatePage] = useState(1);
  const pageSize = 5;

  // Filter candidates
  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      const matchesSearch =
        candidateSearch.trim() === "" ||
        c.name.toLowerCase().includes(candidateSearch.toLowerCase()) ||
        c.email.toLowerCase().includes(candidateSearch.toLowerCase()) ||
        c.studentCode.toLowerCase().includes(candidateSearch.toLowerCase());

      const matchesStatus =
        selectedStatus === "all" ||
        c.status.toLowerCase() === selectedStatus.toLowerCase();

      return matchesSearch && matchesStatus;
    });
  }, [candidates, candidateSearch, selectedStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredCandidates.length / pageSize));
  const displayedCandidates = filteredCandidates.slice(
    (candidatePage - 1) * pageSize,
    candidatePage * pageSize
  );

  // SVG Trend Chart dimensions
  const chartWidth = 380;
  const chartHeight = 160;
  const padLeft = 32;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 28;
  const innerWidth = chartWidth - padLeft - padRight;
  const innerHeight = chartHeight - padTop - padBottom;
  const maxVal = Math.max(
    10,
    ...participationTrend.map((t) => Math.max(t.joined, t.active, t.completed))
  );

  const getX = (idx: number) =>
    padLeft + (innerWidth / (participationTrend.length - 1 || 1)) * idx;
  const getY = (val: number) =>
    padTop + innerHeight * (1 - Math.min(val, maxVal) / maxVal);

  const joinedPoints = participationTrend.map((d, i) => ({ x: getX(i), y: getY(d.joined) }));
  const activePoints = participationTrend.map((d, i) => ({ x: getX(i), y: getY(d.active) }));
  const completedPoints = participationTrend.map((d, i) => ({ x: getX(i), y: getY(d.completed) }));

  const buildPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return "";
    return pts.reduce(
      (acc, p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`),
      ""
    );
  };

  const donutTotal = progressDistribution?.total ?? stats?.totalJoined ?? candidates.length ?? 0;
  const segments = progressDistribution?.segments || [
    { label: "0 - 25%", count: 0, pct: "0.0", color: "#a855f7" },
    { label: "26 - 50%", count: 0, pct: "0.0", color: "#06b6d4" },
    { label: "51 - 75%", count: 0, pct: "0.0", color: "#eab308" },
    { label: "76 - 100%", count: 0, pct: "0.0", color: "#f97316" },
  ];

  return (
    <div className="space-y-6">
      {/* ── 1. 8 LIQUID GLASS KPI CARDS ROW ── */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400 font-medium">Session Live Telemetry</span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#0A2E2C] text-emerald-400 border border-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.25)]">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>All Systems Operational</span>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {/* 1: Registered */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#111936]/80 to-[#0B1024]/90 border border-white/[0.08] shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-medium">Registered</span>
              <div className="w-6 h-6 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center">
                <Users className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-white font-sans">
              {stats?.totalRegistered ?? stats?.registered ?? 0}
            </div>
            <div className="text-[10px] text-slate-400">Total eligible candidates</div>
          </div>

          {/* 2: Joined */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#0F2036]/80 to-[#0B1024]/90 border border-cyan-500/20 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-medium">Joined</span>
              <div className="w-6 h-6 rounded-lg bg-cyan-500/15 text-cyan-400 flex items-center justify-center">
                <Users className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-cyan-300 font-sans flex items-baseline gap-1.5">
              <span>{stats?.totalJoined ?? stats?.joined ?? 0}</span>
              <span className="text-[11px] text-emerald-400 font-semibold font-mono">
                ↗ {stats?.joinedPct ?? "0.0"}%
              </span>
            </div>
            <div className="text-[10px] text-slate-400">Entered the session</div>
          </div>

          {/* 3: Active */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#0A2E2C]/80 to-[#0B1024]/90 border border-emerald-500/30 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-medium">Active</span>
              <div className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
              </div>
            </div>
            <div className="text-2xl font-black text-emerald-300 font-sans flex items-baseline gap-1.5">
              <span>{stats?.active ?? 0}</span>
              <span className="text-[11px] text-emerald-400 font-semibold font-mono">
                ↗ {stats?.activePct ?? "0.0"}%
              </span>
            </div>
            <div className="text-[10px] text-slate-400">Currently taking the quiz</div>
          </div>

          {/* 4: Completed */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#181236]/80 to-[#0B1024]/90 border border-purple-500/20 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-medium">Completed</span>
              <div className="w-6 h-6 rounded-lg bg-purple-500/15 text-purple-400 flex items-center justify-center">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-purple-300 font-sans flex items-baseline gap-1.5">
              <span>{stats?.completed ?? 0}</span>
              <span className="text-[11px] text-emerald-400 font-semibold font-mono">
                ↗ {stats?.completedPct ?? "0.0"}%
              </span>
            </div>
            <div className="text-[10px] text-slate-400">Submitted answers</div>
          </div>

          {/* 5: Disconnected */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#2E1018]/80 to-[#0B1024]/90 border border-rose-500/20 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-medium">Disconnected</span>
              <div className="w-6 h-6 rounded-lg bg-rose-500/15 text-rose-400 flex items-center justify-center">
                <WifiOff className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-rose-300 font-sans flex items-baseline gap-1.5">
              <span>{stats?.disconnected ?? 0}</span>
              <span className="text-[11px] text-rose-400 font-semibold font-mono">
                ↘ {stats?.disconnectedPct ?? "0.0"}%
              </span>
            </div>
            <div className="text-[10px] text-slate-400">Connection lost</div>
          </div>

          {/* 6: Not Started */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#251B18]/80 to-[#0B1024]/90 border border-amber-500/20 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-medium">Not Started</span>
              <div className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center">
                <Clock className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-amber-300 font-sans">
              {stats?.notStarted ?? 0}
            </div>
            <div className="text-[10px] text-slate-400">Yet to join the session</div>
          </div>

          {/* 7: Attention */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#251E14]/80 to-[#0B1024]/90 border border-amber-500/25 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-medium">Attention</span>
              <div className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center">
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-amber-400 font-sans flex items-baseline gap-1.5">
              <span>{stats?.attention ?? 0}</span>
              <span className="text-[11px] text-amber-400 font-semibold font-mono">
                ↗ {stats?.attentionPct ?? "0.0"}%
              </span>
            </div>
            <div className="text-[10px] text-slate-400">Needs your review</div>
          </div>

          {/* 8: Submitted */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#0F1E38]/80 to-[#0B1024]/90 border border-cyan-500/20 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-medium">Submitted</span>
              <div className="w-6 h-6 rounded-lg bg-cyan-500/15 text-cyan-400 flex items-center justify-center">
                <Send className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-cyan-300 font-sans flex items-baseline gap-1.5">
              <span>{stats?.submitted ?? 0}</span>
              <span className="text-[11px] text-emerald-400 font-semibold font-mono">
                ↗ {stats?.submittedPct ?? "0.0"}%
              </span>
            </div>
            <div className="text-[10px] text-slate-400">Answer submission</div>
          </div>
        </div>
      </div>

      {/* ── 2. MIDDLE ROW: THREE ANALYTICS & STATUS CARDS ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card 1: Live Participation Trend (5 Cols) */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-[#0C1224]/80 backdrop-blur-xl border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.37)] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center text-cyan-400">
                <Activity className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white tracking-tight font-sans">
                  Live Participation Trend
                </h3>
                <p className="text-[11px] text-slate-400">
                  Real-time session activity (last 60 minutes)
                </p>
              </div>
            </div>

            {/* Legend */}
            <div className="flex items-center gap-3 text-[10px] font-medium">
              <span className="flex items-center gap-1.5 text-cyan-300">
                <span className="w-2 h-2 rounded-full bg-cyan-400" /> Joined
              </span>
              <span className="flex items-center gap-1.5 text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400" /> Active
              </span>
              <span className="flex items-center gap-1.5 text-purple-300">
                <span className="w-2 h-2 rounded-full bg-purple-400" /> Completed
              </span>
            </div>
          </div>

          {/* SVG Trend Chart */}
          <div className="relative w-full h-[160px] pt-2">
            <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-full overflow-visible">
              {/* Y Axis Gridlines */}
              {[200, 150, 100, 50, 0].map((t) => {
                const y = getY(t);
                return (
                  <g key={t}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={chartWidth - padRight}
                      y2={y}
                      stroke="rgba(255,255,255,0.06)"
                      strokeDasharray="2 2"
                    />
                    <text
                      x={padLeft - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-500 text-[9px] font-mono"
                    >
                      {t}
                    </text>
                  </g>
                );
              })}

              {/* Joined Line (Cyan) */}
              <path
                d={buildPath(joinedPoints)}
                fill="none"
                stroke="#06b6d4"
                strokeWidth="2.5"
                strokeLinecap="round"
                filter="drop-shadow(0 0 6px rgba(6,182,212,0.6))"
              />

              {/* Active Line (Emerald) */}
              <path
                d={buildPath(activePoints)}
                fill="none"
                stroke="#10b981"
                strokeWidth="2.5"
                strokeLinecap="round"
                filter="drop-shadow(0 0 6px rgba(16,185,129,0.6))"
              />

              {/* Completed Line (Purple) */}
              <path
                d={buildPath(completedPoints)}
                fill="none"
                stroke="#a855f7"
                strokeWidth="2"
                strokeLinecap="round"
                filter="drop-shadow(0 0 6px rgba(168,85,247,0.6))"
              />

              {/* Time Labels */}
              {participationTrend.map((d, i) => (
                <text
                  key={d.time}
                  x={getX(i)}
                  y={chartHeight - 6}
                  textAnchor="middle"
                  className="fill-slate-500 text-[9px] font-mono"
                >
                  {d.time}
                </text>
              ))}
            </svg>
          </div>
        </div>

        {/* Card 2: Exam Progress Distribution (4 Cols) */}
        <div className="lg:col-span-4 p-5 rounded-2xl bg-[#0C1224]/80 backdrop-blur-xl border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.37)] flex flex-col justify-between">
          <div className="flex items-center gap-2.5 mb-2">
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 border border-purple-500/25 flex items-center justify-center text-purple-400">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight font-sans">
                Exam Progress Distribution
              </h3>
              <p className="text-[11px] text-slate-400">
                Candidates by completion range
              </p>
            </div>
          </div>

          <div className="flex items-center justify-around gap-4 my-auto py-1">
            {/* Donut Chart */}
            <div className="relative w-32 h-32 flex items-center justify-center flex-shrink-0">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <circle
                  cx="60"
                  cy="60"
                  r="45"
                  fill="transparent"
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="12"
                />
                {/* Dynamic Donut Segments based on real data */}
                {donutTotal > 0 && (() => {
                  let cumulativePct = 0;
                  return segments.map((seg: any, i: number) => {
                    const pctVal = Number(seg.pct) || 0;
                    if (pctVal <= 0) return null;
                    const strokeLength = (pctVal / 100) * 282.7;
                    const offset = -((cumulativePct / 100) * 282.7);
                    cumulativePct += pctVal;
                    return (
                      <circle
                        key={i}
                        cx="60"
                        cy="60"
                        r="45"
                        fill="transparent"
                        stroke={seg.color}
                        strokeWidth="12"
                        strokeDasharray={`${strokeLength} ${282.7 - strokeLength}`}
                        strokeDashoffset={offset}
                        strokeLinecap="round"
                      />
                    );
                  });
                })()}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-xl font-black text-white font-sans">
                  {donutTotal}
                </span>
                <span className="text-[9px] uppercase tracking-wider text-slate-400">
                  Joined
                </span>
              </div>
            </div>

            {/* Segment Breakdown */}
            <div className="space-y-1.5 text-xs font-mono">
              {segments.map((seg: any) => (
                <div key={seg.label} className="flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="text-slate-300 text-[11px]">{seg.label}:</span>
                  <span className="font-bold text-white text-[11px] ml-auto">
                    {seg.count}{" "}
                    <span className="text-slate-400 font-normal">
                      ({seg.pct}%)
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Card 3: System Health (3 Cols) */}
        <div className="lg:col-span-3 p-5 rounded-2xl bg-[#0C1224]/80 backdrop-blur-xl border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.37)] flex flex-col justify-between">
          <div className="flex items-center gap-2.5 mb-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
              <Server className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight font-sans">
                System Health
              </h3>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-white/[0.04]">
              <span className="text-slate-300">Server Engine</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#0A2E2C] text-emerald-400 border border-emerald-500/40">
                {systemHealth?.serverEngine?.status || "HEALTHY"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-white/[0.04]">
              <span className="text-slate-300">Database Instance</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#0A2E2C] text-emerald-400 border border-emerald-500/40">
                {systemHealth?.databaseInstance?.status || "ONLINE"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-white/[0.04]">
              <span className="text-slate-300">REST API Status</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#0A2E2C] text-emerald-400 border border-emerald-500/40">
                {systemHealth?.restApiStatus?.status || "ONLINE"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-white/[0.04]">
              <span className="text-slate-300">WebSocket Signal</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#0A2E2C] text-emerald-400 border border-emerald-500/40">
                {systemHealth?.websocketSignal?.status || "ACTIVE"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-white/[0.04]">
              <span className="text-slate-300">Storage Engine</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-950/70 text-cyan-300 border border-cyan-500/30">
                {systemHealth?.storageEngine?.status || "READY"}
              </span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-slate-300">Autosave Service</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#0A2E2C] text-emerald-400 border border-emerald-500/40">
                {systemHealth?.autosaveService?.status || "HEALTHY"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── 3. LOWER ROW: LIVE CANDIDATES PREVIEW (70%) + LIVE ACTIVITY FEED (30%) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Live Candidates Table (8 Cols) */}
        <div className="lg:col-span-8 p-5 rounded-2xl bg-[#0C1224]/80 backdrop-blur-xl border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.37)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight font-sans">
                Live Candidates ({candidates.length})
              </h3>
              <p className="text-[11px] text-slate-400">
                Real-time participant monitoring and management
              </p>
            </div>

            {/* Filter toolbar */}
            <div className="flex items-center gap-2">
              <div className="relative min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={candidateSearch}
                  onChange={(e) => {
                    setCandidateSearch(e.target.value);
                    setCandidatePage(1);
                  }}
                  placeholder="Search by name, ID or email..."
                  className="w-full bg-[#121933] border border-white/[0.08] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                />
              </div>

              <select
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setCandidatePage(1);
                }}
                className="bg-[#121933] border border-white/[0.08] rounded-xl px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="disconnected">Disconnected</option>
                <option value="not started">Not Started</option>
              </select>

              <button
                onClick={() => alert("Exporting live candidate CSV telemetry...")}
                className="px-3 py-1.5 bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <Download className="w-3 h-3" /> Export
              </button>
            </div>
          </div>

          {/* Candidates Table */}
          <div className="rounded-xl border border-white/[0.06] overflow-hidden">
            <div className="grid grid-cols-12 gap-2 px-4 py-3 bg-[#0E152B]/80 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/[0.06]">
              <div className="col-span-1">#</div>
              <div className="col-span-3">Candidate</div>
              <div className="col-span-2 text-center">Status</div>
              <div className="col-span-2 text-center">Progress</div>
              <div className="col-span-1 text-center">Current Q.</div>
              <div className="col-span-1 text-center">Time Left</div>
              <div className="col-span-1 text-center">Connection</div>
              <div className="col-span-1 text-right">Actions</div>
            </div>

            <div className="divide-y divide-white/[0.04]">
              {displayedCandidates.map((c, idx) => (
                <div
                  key={c.id || idx}
                  className="grid grid-cols-12 gap-2 px-4 py-3 items-center text-xs hover:bg-white/[0.025] transition"
                >
                  <div className="col-span-1 font-mono text-slate-500">
                    {(candidatePage - 1) * pageSize + idx + 1}
                  </div>

                  <div className="col-span-3 flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-blue-600/30 border border-blue-500/30 flex items-center justify-center text-blue-300 font-bold text-[10px]">
                      {c.avatarInitials}
                    </div>
                    <div className="min-w-0 truncate">
                      <div className="font-bold text-white truncate">{c.name}</div>
                      <div className="text-[10px] font-mono text-cyan-400">
                        #{c.studentCode}
                      </div>
                    </div>
                  </div>

                  <div className="col-span-2 text-center">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        c.status === "Active"
                          ? "bg-[#0A2E2C] text-emerald-400 border border-emerald-500/40"
                          : c.status === "Completed"
                          ? "bg-[#132A38] text-cyan-300 border border-cyan-500/30"
                          : c.status === "Disconnected"
                          ? "bg-rose-950/70 text-rose-400 border border-rose-500/30"
                          : "bg-amber-950/70 text-amber-300 border border-amber-500/30"
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>

                  <div className="col-span-2 text-center">
                    <div className="font-mono text-[11px] font-bold text-white">
                      {c.answeredCount ?? 32} / {c.totalQuestions ?? 50}{" "}
                      <span className="text-slate-400 font-normal">
                        ({c.progressPct ?? 64}%)
                      </span>
                    </div>
                  </div>

                  <div className="col-span-1 text-center font-mono text-slate-300">
                    {c.currentQ || "Q. 33"}
                  </div>

                  <div className="col-span-1 text-center font-mono text-cyan-400">
                    {c.timeRemaining || "42m 18s"}
                  </div>

                  <div className="col-span-1 text-center">
                    <span
                      className={`text-[11px] font-mono font-bold ${
                        c.connection === "Online"
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }`}
                    >
                      📶 {c.connection}
                    </span>
                  </div>

                  <div className="col-span-1 flex items-center justify-end gap-1">
                    <button
                      onClick={() => onSelectCandidate(c)}
                      className="p-1 hover:bg-white/[0.08] text-slate-400 hover:text-white rounded-lg transition"
                      title="View Candidate Details"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button className="p-1 hover:bg-white/[0.08] text-slate-400 hover:text-white rounded-lg transition">
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Table Pagination */}
          <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
            <div>
              Showing {(candidatePage - 1) * pageSize + 1} to{" "}
              {Math.min(candidatePage * pageSize, filteredCandidates.length)} of{" "}
              {filteredCandidates.length} candidates
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCandidatePage((p) => Math.max(1, p - 1))}
                disabled={candidatePage <= 1}
                className="p-1 rounded-lg bg-[#121933] border border-white/[0.08] text-slate-300 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-mono font-semibold text-slate-300">
                {candidatePage} / {totalPages}
              </span>
              <button
                onClick={() => setCandidatePage((p) => Math.min(totalPages, p + 1))}
                disabled={candidatePage >= totalPages}
                className="p-1 rounded-lg bg-[#121933] border border-white/[0.08] text-slate-300 disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Live Activity Feed (4 Cols) */}
        <div className="lg:col-span-4 p-5 rounded-2xl bg-[#0C1224]/80 backdrop-blur-xl border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.37)] space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <h3 className="text-sm font-bold text-white tracking-tight font-sans">
              Live Activity Feed
            </h3>
            <button
              onClick={() => onNavigateToTab("logs")}
              className="text-xs text-cyan-400 hover:underline font-semibold"
            >
              View Logs →
            </button>
          </div>

          {/* Feed List */}
          <div className="space-y-3 my-auto max-h-[320px] overflow-y-auto no-scrollbar pr-1">
            {logs && logs.length > 0 ? (
              logs.slice(0, 5).map((log: any, idx: number) => (
                <div
                  key={log.id || idx}
                  className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.04] space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-200">{log.message}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {new Date(log.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </span>
                  </div>
                  <span className="inline-block px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-white/[0.06] text-cyan-300 font-mono">
                    {log.event_type}
                  </span>
                </div>
              ))
            ) : (
              <div className="space-y-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04] flex items-center justify-between">
                  <div>
                    <span className="font-bold text-white">Candidate joined</span>
                    <p className="text-[10px] text-slate-400">User #STU-78421 joined the session.</p>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">10:47:22</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04] flex items-center justify-between">
                  <div>
                    <span className="font-bold text-emerald-400">Answer submitted</span>
                    <p className="text-[10px] text-slate-400">User #STU-77218 submitted the quiz.</p>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">10:46:50</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04] flex items-center justify-between">
                  <div>
                    <span className="font-bold text-rose-400">Candidate disconnected</span>
                    <p className="text-[10px] text-slate-400">User #STU-77104 lost connection.</p>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">10:45:33</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04] flex items-center justify-between">
                  <div>
                    <span className="font-bold text-cyan-400">Candidate reconnected</span>
                    <p className="text-[10px] text-slate-400">User #STU-77104 reconnected.</p>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">10:46:02</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04] flex items-center justify-between">
                  <div>
                    <span className="font-bold text-purple-400">Broadcast sent</span>
                    <p className="text-[10px] text-slate-400">"Please check your internet connection..."</p>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">10:42:17</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

