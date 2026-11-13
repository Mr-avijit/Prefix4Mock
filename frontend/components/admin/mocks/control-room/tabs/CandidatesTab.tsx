"use client";

import React, { useState, useMemo } from "react";
import {
  Users,
  Radio,
  CheckCircle2,
  WifiOff,
  Clock,
  AlertTriangle,
  Search,
  ChevronDown,
  Download,
  Eye,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  Send,
  RotateCcw,
  Flag,
  ShieldAlert,
} from "lucide-react";
import CandidateDetailsDrawer from "../drawers/CandidateDetailsDrawer";

interface CandidatesTabProps {
  stats: any;
  candidates: any[];
  onAction: (action: string, payload: any) => Promise<void>;
  onSendMessage: (candidateId: string, candidateName: string) => void;
  role?: string;
}

export default function CandidatesTab({
  stats,
  candidates,
  onAction,
  onSendMessage,
  role = "admin",
}: CandidatesTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedProgress, setSelectedProgress] = useState("all");
  const [selectedAudience, setSelectedAudience] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Selected candidate for details drawer
  const [selectedCandidate, setSelectedCandidate] = useState<any | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Filter candidates
  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      const matchesSearch =
        searchQuery.trim() === "" ||
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.studentCode.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus =
        selectedStatus === "all" ||
        c.status.toLowerCase() === selectedStatus.toLowerCase();

      let matchesProgress = true;
      if (selectedProgress === "low") matchesProgress = (c.progressPct ?? 0) <= 25;
      else if (selectedProgress === "mid") matchesProgress = (c.progressPct ?? 0) > 25 && (c.progressPct ?? 0) <= 75;
      else if (selectedProgress === "high") matchesProgress = (c.progressPct ?? 0) > 75;

      return matchesSearch && matchesStatus && matchesProgress;
    });
  }, [candidates, searchQuery, selectedStatus, selectedProgress]);

  const totalPages = Math.max(1, Math.ceil(filteredCandidates.length / pageSize));
  const displayedCandidates = filteredCandidates.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const handleOpenCandidate = (candidate: any) => {
    setSelectedCandidate(candidate);
    setIsDrawerOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* ── 1. 6 KPI METRIC CARDS ROW ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Total Joined */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#111936]/80 to-[#0B1024]/90 border border-white/[0.08] shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-medium">Total Joined</span>
            <div className="w-6 h-6 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-black text-white font-sans">
            {stats?.totalJoined ?? candidates.length ?? 0}
          </div>
          <span className="text-[10px] text-slate-400">Entered the session</span>
        </div>

        {/* Active Now */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#0A2E2C]/80 to-[#0B1024]/90 border border-emerald-500/30 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-medium">Active Now</span>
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
          <span className="text-[10px] text-slate-400">Currently taking test</span>
        </div>

        {/* Completed */}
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
          <span className="text-[10px] text-slate-400">Submitted answers</span>
        </div>

        {/* Disconnected */}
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
          <span className="text-[10px] text-slate-400">Connection lost</span>
        </div>

        {/* Not Started */}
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
          <span className="text-[10px] text-slate-400">Registered candidates</span>
        </div>

        {/* Attention */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#251E14]/80 to-[#0B1024]/90 border border-amber-500/25 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-medium">Attention</span>
            <div className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center">
              <AlertTriangle className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-400 font-sans">
            {stats?.attention ?? 0}
          </div>
          <span className="text-[10px] text-amber-400 font-medium">Need your review</span>
        </div>
      </div>

      {/* ── 2. FILTER TOOLBAR ── */}
      <div className="flex flex-wrap items-center gap-2.5 p-2.5 bg-[#0C1224]/80 backdrop-blur-xl border border-white/[0.08] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.37)]">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search candidate (name, ID, email...)"
            className="w-full bg-[#121933] border border-white/[0.08] rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none font-medium"
          />
        </div>

        <select
          value={selectedStatus}
          onChange={(e) => {
            setSelectedStatus(e.target.value);
            setCurrentPage(1);
          }}
          className="bg-[#121933] border border-white/[0.08] rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 focus:outline-none"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="disconnected">Disconnected</option>
          <option value="not started">Not Started</option>
          <option value="attention">Attention</option>
        </select>

        <select
          value={selectedProgress}
          onChange={(e) => {
            setSelectedProgress(e.target.value);
            setCurrentPage(1);
          }}
          className="bg-[#121933] border border-white/[0.08] rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 focus:outline-none"
        >
          <option value="all">All Progress</option>
          <option value="low">0 - 25%</option>
          <option value="mid">26 - 75%</option>
          <option value="high">76 - 100%</option>
        </select>

        <select
          value={selectedAudience}
          onChange={(e) => setSelectedAudience(e.target.value)}
          className="bg-[#121933] border border-white/[0.08] rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 focus:outline-none"
        >
          <option value="all">All Audiences</option>
          <option value="student">Student</option>
          <option value="aspirant">Aspirant</option>
        </select>

        <button
          type="button"
          onClick={() => {
            const csvEscape = (v: unknown) => {
              const s = String(v ?? "");
              return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
            };
            const headers = [
              "Serial",
              "Name",
              "Student Code",
              "Email",
              "Status",
              "Progress (%)",
              "Answered",
              "Total Questions",
              "Current Q",
              "Time Left",
              "Connection",
            ];
            const rows = filteredCandidates.map((c, idx) => [
              idx + 1,
              c.name,
              `#${c.studentCode}`,
              c.email,
              c.status,
              c.progressPct ?? 0,
              c.answeredCount ?? 0,
              c.totalQuestions ?? 0,
              c.currentQ || "—",
              c.timeRemaining || "—",
              c.connection || "Offline",
            ]);
            const csv = [headers, ...rows]
              .map((line) => line.map(csvEscape).join(","))
              .join("\n");
            const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `control-room-candidates-${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
          }}
          disabled={filteredCandidates.length === 0}
          className="px-3.5 py-2 bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-45 border border-white/[0.08] text-slate-300 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:cursor-not-allowed"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>

      {/* ── 3. CANDIDATES TABLE ── */}
      <div className="rounded-2xl bg-[#0C1224]/80 backdrop-blur-xl border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.37)] overflow-hidden">
        <div className="grid grid-cols-12 gap-3 px-6 py-4 border-b border-white/[0.06] text-[11px] font-bold tracking-wider text-slate-400 uppercase bg-[#0E152B]/60 select-none">
          <div className="col-span-1">#</div>
          <div className="col-span-3">Candidate</div>
          <div className="col-span-2 text-center">Status</div>
          <div className="col-span-2">Progress</div>
          <div className="col-span-1 text-center">Current Q.</div>
          <div className="col-span-1 text-center">Time Left</div>
          <div className="col-span-1 text-center">Connection</div>
          <div className="col-span-1 text-right">Actions</div>
        </div>

        <div className="divide-y divide-white/[0.04]">
          {displayedCandidates.map((c, idx) => (
            <div
              key={c.id || idx}
              className="grid grid-cols-12 gap-3 px-6 py-3.5 items-center text-xs hover:bg-white/[0.025] transition group cursor-pointer"
              onClick={() => handleOpenCandidate(c)}
            >
              <div className="col-span-1 font-mono text-slate-500 font-bold">
                {(currentPage - 1) * pageSize + idx + 1}
              </div>

              {/* Candidate */}
              <div className="col-span-3 flex items-center gap-3 min-w-0 pr-2">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white font-bold text-xs flex-shrink-0 shadow-sm">
                  {c.avatarInitials}
                </div>
                <div className="min-w-0 truncate">
                  <div className="font-bold text-white group-hover:text-cyan-400 transition truncate">
                    {c.name}
                  </div>
                  <div className="text-[10px] font-mono text-cyan-400">
                    #{c.studentCode}
                  </div>
                </div>
              </div>

              {/* Status */}
              <div className="col-span-2 text-center">
                <span
                  className={`inline-block px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    c.status === "Active"
                      ? "bg-[#0A2E2C] text-emerald-400 border border-emerald-500/40"
                      : c.status === "Completed"
                      ? "bg-[#132A38] text-cyan-300 border border-cyan-500/30"
                      : c.status === "Disconnected"
                      ? "bg-rose-950/70 text-rose-400 border border-rose-500/30"
                      : c.status === "Attention"
                      ? "bg-amber-950/70 text-amber-400 border border-amber-500/30"
                      : "bg-[#182038] text-slate-300 border border-white/[0.08]"
                  }`}
                >
                  ● {c.status}
                </span>
              </div>

              {/* Progress */}
              <div className="col-span-2 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="font-bold text-white">
                    {c.answeredCount ?? 0} / {c.totalQuestions ?? 0}
                  </span>
                  <span className="text-slate-400">({c.progressPct ?? 0}%)</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all"
                    style={{ width: `${c.progressPct ?? 0}%` }}
                  />
                </div>
              </div>

              {/* Current Q. */}
              <div className="col-span-1 text-center font-mono font-bold text-slate-300">
                {c.currentQ || "—"}
              </div>

              {/* Time Remaining */}
              <div className="col-span-1 text-center font-mono font-bold text-cyan-400">
                {c.timeRemaining || "—"}
              </div>

              {/* Connection */}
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

              {/* Actions */}
              <div
                className="col-span-1 flex items-center justify-end gap-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  onClick={() => handleOpenCandidate(c)}
                  className="p-1.5 hover:bg-white/[0.08] text-slate-400 hover:text-white rounded-lg transition"
                  title="View Candidate Details"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleOpenCandidate(c)}
                  className="p-1.5 hover:bg-white/[0.08] text-slate-400 hover:text-white rounded-lg transition"
                  title="Candidate Actions & Controls"
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/[0.06] text-xs text-slate-400">
          <div>
            Showing {(currentPage - 1) * pageSize + 1} to{" "}
            {Math.min(currentPage * pageSize, filteredCandidates.length)} of{" "}
            {filteredCandidates.length} candidates
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="p-1.5 rounded-lg bg-[#121933] border border-white/[0.08] text-slate-300 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-mono font-semibold text-slate-300">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="p-1.5 rounded-lg bg-[#121933] border border-white/[0.08] text-slate-300 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ── CANDIDATE DETAILS DRAWER ── */}
      <CandidateDetailsDrawer
        candidate={selectedCandidate}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onAction={onAction}
        onSendMessage={onSendMessage}
        role={role}
      />
    </div>
  );
}

