"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Clock,
  Play,
  Pause,
  X,
  Lock,
  Unlock,
  Radio,
  Send,
  MoreHorizontal,
  ChevronDown,
  Sparkles,
  RefreshCw,
  AlertTriangle,
  ShieldAlert,
} from "lucide-react";
import { LiveMock } from "@/types/mock";

interface ControlRoomHeaderProps {
  mock: LiveMock;
  actionLoading?: boolean;
  onControlAction: (action: string, payload?: any) => Promise<void>;
  onOpenBroadcast: () => void;
  role?: "admin" | "expert";
}

export default function ControlRoomHeader({
  mock,
  actionLoading = false,
  onControlAction,
  onOpenBroadcast,
  role = "admin",
}: ControlRoomHeaderProps) {
  const [isLocked, setIsLocked] = useState(false);
  const [showExtendMenu, setShowExtendMenu] = useState(false);
  const [remainingTimeStr, setRemainingTimeStr] = useState<string>("—");
  const [showEndModal, setShowEndModal] = useState(false);

  // Per-action dedicated loading states to prevent race conditions and provide feedback
  const [activeAction, setActiveAction] = useState<"lock" | "pause" | "extend" | "end" | null>(null);

  const isQuiz = mock.session_type === "quiz";
  const isPendingApproval = !isQuiz && (mock.status === "draft" || mock.status === "pending_review" || mock.status === "rejected");
  const isControlsDisabled = actionLoading || activeAction !== null || (role === "expert" && isPendingApproval);

  // Compute live remaining countdown
  useEffect(() => {
    const calculateCountdown = () => {
      if (mock.status === "completed") {
        setRemainingTimeStr("Completed");
        return;
      }
      if (mock.status !== "live") {
        setRemainingTimeStr("Not Active");
        return;
      }

      const durationMins = mock.est_duration_mins || mock.schedule?.duration_mins || 60;
      const startTime = mock.starts_at || mock.scheduled_at;

      if (!startTime) {
        setRemainingTimeStr(`${durationMins}m 00s`);
        return;
      }

      const endMs = new Date(startTime).getTime() + durationMins * 60 * 1000;
      const diffMs = endMs - Date.now();

      if (diffMs <= 0) {
        setRemainingTimeStr("Time Expired");
        return;
      }

      const totalSecs = Math.floor(diffMs / 1000);
      const m = Math.floor(totalSecs / 60);
      const s = totalSecs % 60;
      setRemainingTimeStr(`in ${m}m ${s.toString().padStart(2, "0")}s`);
    };

    calculateCountdown();
    const interval = setInterval(calculateCountdown, 1000);
    return () => clearInterval(interval);
  }, [mock]);

  // Formatted exam date
  const examDateStr = mock.schedule?.exam_date
    ? new Date(mock.schedule.exam_date).toLocaleDateString("en-US", {
        month: "short",
        day: "2-digit",
        year: "numeric",
      })
    : new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "2-digit",
        year: "numeric",
      });

  const durationMins = mock.est_duration_mins || mock.schedule?.duration_mins || 60;
  const startTimeStr = mock.schedule?.start_time || "10:00 AM";
  const endTimeStr = mock.schedule?.end_time || "11:00 AM";
  const creatorEmail =
    mock.creator?.email ||
    (typeof mock.created_by === "string" ? mock.created_by : "Session Owner");

  // Lock / Unlock Session
  const handleToggleLock = async () => {
    try {
      setActiveAction("lock");
      const next = !isLocked;
      await onControlAction(next ? "lock_session" : "unlock_session");
      setIsLocked(next);
    } finally {
      setActiveAction(null);
    }
  };

  // Pause / Resume Session
  const handlePauseResume = async () => {
    try {
      setActiveAction("pause");
      if (mock.status === "live") {
        await onControlAction("pause_exam");
      } else {
        await onControlAction("resume_exam");
      }
    } finally {
      setActiveAction(null);
    }
  };

  // Extend Session Time
  const handleExtendTime = async (mins: number) => {
    try {
      setActiveAction("extend");
      setShowExtendMenu(false);
      await onControlAction("extend_time", { extension_mins: mins });
    } finally {
      setActiveAction(null);
    }
  };

  // End Session
  const handleEndSession = async () => {
    try {
      setActiveAction("end");
      await onControlAction("end_exam");
      setShowEndModal(false);
    } finally {
      setActiveAction(null);
    }
  };

  return (
    <div className="relative z-10 space-y-3 pb-3 border-b border-white/[0.08]">
      {/* ── BREADCRUMB ROW (Admin/Expert > Live Session Analytics > Session Title > Control Room) ── */}
      <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
        <Link
          href={role === "expert" ? "/expert/dashboard" : "/admin"}
          className="hover:text-slate-200 transition"
        >
          {role === "expert" ? "Expert" : "Admin"}
        </Link>
        <span>&rsaquo;</span>
        <Link
          href={role === "expert" ? "/expert/mocks" : "/admin/mocks"}
          className="hover:text-slate-200 transition"
        >
          {role === "expert" ? "Live Sessions" : "Live Session Analytics"}
        </Link>
        <span>&rsaquo;</span>
        <span className="text-slate-300 font-semibold truncate max-w-xs">{mock.title}</span>
        <span>&rsaquo;</span>
        <span className="text-cyan-400 font-bold">Control Room</span>
      </div>

      {/* ── UNAPPROVED EXPERT MOCK WARNING BANNER ── */}
      {role === "expert" && isPendingApproval && (
        <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-300 text-xs flex items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              This Mock session is currently <strong>{mock.status.toUpperCase()}</strong> and awaiting Administrator approval. Live hosting controls will unlock once approved.
            </span>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-200 border border-amber-500/30">
            Awaiting Approval
          </span>
        </div>
      )}

      {/* ── TOP BAR: TITLE, BADGES, AND DUAL ACTION ROWS ── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left Side: Header Identification & Meta */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-widest bg-gradient-to-r from-purple-900/60 to-indigo-900/60 text-purple-300 border border-purple-500/40 shadow-[0_0_15px_rgba(168,85,247,0.25)]">
              CONTROL ROOM
            </span>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight font-sans">
              {mock.title}
            </h1>
            <span className="font-mono text-xs font-bold text-cyan-400 bg-cyan-950/40 border border-cyan-500/30 px-2 py-0.5 rounded-md shadow-sm">
              #{mock.mock_code}
            </span>

            {/* Session Type Badge */}
            <span
              className={`px-3 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                isQuiz
                  ? "bg-purple-950/70 text-purple-300 border-purple-500/40 shadow-[0_0_10px_rgba(168,85,247,0.25)]"
                  : "bg-blue-950/70 text-blue-300 border-blue-500/40 shadow-[0_0_10px_rgba(37,99,235,0.25)]"
              }`}
            >
              {isQuiz ? "QUIZ SESSION" : "MOCK SESSION"}
            </span>

            {/* Lifecycle Status Pill */}
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                mock.status === "live"
                  ? "bg-[#0A2E2C] text-emerald-400 border-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.3)]"
                  : mock.status === "scheduled"
                  ? "bg-[#10244C] text-blue-400 border-blue-500/30"
                  : mock.status === "completed"
                  ? "bg-slate-800 text-slate-300 border-slate-700"
                  : "bg-amber-950/70 text-amber-400 border-amber-500/30"
              }`}
            >
              {mock.status === "live" && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              )}
              <span>{mock.status.toUpperCase()}</span>
            </span>
          </div>

          <div className="text-xs text-slate-400">
            Created by <span className="text-slate-200 font-semibold">{creatorEmail}</span>
          </div>
        </div>

        {/* Right Side: Primary Actions Subrows */}
        <div className="flex flex-col items-end gap-2.5">
          {/* Subrow 1: Back, Lock, Broadcast */}
          <div className="flex items-center gap-2">
            <Link
              href={role === "expert" ? "/expert/mocks" : "/admin/mocks"}
              className="px-3.5 py-1.5 bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-300 hover:text-white rounded-xl text-xs font-semibold transition flex items-center gap-1.5 shadow-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </Link>

            <button
              onClick={handleToggleLock}
              disabled={isControlsDisabled}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 border shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isLocked
                  ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                  : "bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-slate-300 hover:text-white"
              }`}
              title={isLocked ? "Unlock Candidate Entry" : "Lock Candidate Entry"}
            >
              {activeAction === "lock" ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                  <span>{isLocked ? "Unlocking..." : "Locking..."}</span>
                </>
              ) : isLocked ? (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock Session</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock Session</span>
                </>
              )}
            </button>

            <button
              onClick={onOpenBroadcast}
              disabled={isControlsDisabled}
              className="px-3.5 py-1.5 bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-300 hover:text-white rounded-xl text-xs font-semibold transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send className="w-3.5 h-3.5 text-blue-400" />
              <span>Broadcast</span>
            </button>
          </div>

          {/* Subrow 2: Pause/Resume, Extend Time (+10 Mins), End Session */}
          <div className="flex items-center gap-2">
            {mock.status === "live" ? (
              <button
                disabled={isControlsDisabled}
                onClick={handlePauseResume}
                className="px-4 py-2 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white font-bold text-xs rounded-xl shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:shadow-[0_0_25px_rgba(245,158,11,0.5)] transition flex items-center gap-1.5 border border-amber-400/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {activeAction === "pause" ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Pausing...</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>Pause {isQuiz ? "Quiz" : "Mock"}</span>
                  </>
                )}
              </button>
            ) : mock.status === "approved" || mock.status === "scheduled" ? (
              <button
                disabled={isControlsDisabled}
                onClick={handlePauseResume}
                className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl shadow-[0_0_20px_rgba(16,185,129,0.35)] hover:shadow-[0_0_25px_rgba(16,185,129,0.5)] transition flex items-center gap-1.5 border border-emerald-400/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {activeAction === "pause" ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Resuming...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Resume {isQuiz ? "Quiz" : "Exam"}</span>
                  </>
                )}
              </button>
            ) : null}

            {/* Extend Time Button with Dropdown (+5, +10, +15) */}
            <div className="relative">
              <button
                disabled={isControlsDisabled}
                onClick={() => setShowExtendMenu((v) => !v)}
                className="px-4 py-2 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-bold text-xs rounded-xl shadow-[0_0_20px_rgba(6,182,212,0.35)] hover:shadow-[0_0_25px_rgba(6,182,212,0.5)] transition flex items-center gap-1.5 border border-cyan-400/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {activeAction === "extend" ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Extending...</span>
                  </>
                ) : (
                  <>
                    <Clock className="w-3.5 h-3.5" />
                    <span>+10 Mins</span>
                    <ChevronDown className="w-3 h-3 text-cyan-200" />
                  </>
                )}
              </button>

              {showExtendMenu && (
                <div className="absolute right-0 mt-1.5 w-32 bg-[#0F172A]/95 backdrop-blur-xl border border-white/[0.12] rounded-xl shadow-2xl overflow-hidden z-50 py-1">
                  {[5, 10, 15, 30].map((mins) => (
                    <button
                      key={mins}
                      onClick={() => handleExtendTime(mins)}
                      className="w-full text-left px-3.5 py-1.5 text-xs text-slate-200 hover:bg-blue-600 hover:text-white font-semibold transition"
                    >
                      +{mins} Minutes
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* End Exam Button */}
            <button
              disabled={isControlsDisabled}
              onClick={() => setShowEndModal(true)}
              className="px-4 py-2 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-bold text-xs rounded-xl shadow-[0_0_20px_rgba(244,63,94,0.35)] hover:shadow-[0_0_25px_rgba(244,63,94,0.5)] transition flex items-center gap-1.5 border border-rose-400/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {activeAction === "end" ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Ending...</span>
                </>
              ) : (
                <>
                  <X className="w-3.5 h-3.5" />
                  <span>End {isQuiz ? "Quiz" : "Mock"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ── METADATA CHIPS ROW (EXAM DATE, DURATION, STARTED, ENDS COUNTDOWN) ── */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
        <div className="px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.06] text-slate-300 font-medium flex items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-blue-400" />
          <span>Exam Date:</span>
          <span className="font-bold text-white">{examDateStr}</span>
        </div>

        <div className="px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.06] text-slate-300 font-medium flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-purple-400" />
          <span>Duration:</span>
          <span className="font-bold text-white">{durationMins} Minutes</span>
        </div>

        <div className="px-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/[0.06] text-slate-300 font-medium flex items-center gap-2">
          <Play className="w-3.5 h-3.5 text-cyan-400 fill-cyan-400" />
          <span>Started:</span>
          <span className="font-bold text-white">{startTimeStr}</span>
        </div>

        <div className="px-3 py-1.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 font-medium flex items-center gap-2 shadow-[0_0_12px_rgba(16,185,129,0.15)]">
          <Clock className="w-3.5 h-3.5 text-emerald-400" />
          <span>Ends:</span>
          <span className="font-bold text-white">{endTimeStr}</span>
          <span className="text-emerald-400 font-bold font-mono">
            ({remainingTimeStr})
          </span>
        </div>
      </div>

      {/* ── HIGH-IMPACT END SESSION CONFIRMATION MODAL ── */}
      {showEndModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in">
          <div className="max-w-md w-full bg-[#0d162d] border border-rose-500/80 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <ShieldAlert className="w-7 h-7 shrink-0" />
              <div>
                <h3 className="text-base font-bold text-white">
                  Conclude Live {isQuiz ? "Quiz" : "Mock"} Session?
                </h3>
                <span className="text-[11px] text-rose-300">Irreversible Session Operation</span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Ending this session will immediately finalize all currently active candidate attempts and mark the session as completed. Candidates will no longer be able to submit further answers.
            </p>

            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/80 text-xs text-rose-200">
              <strong>Target Session:</strong> {mock.title} (#{mock.mock_code})
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={activeAction === "end"}
                onClick={() => setShowEndModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={activeAction === "end"}
                onClick={handleEndSession}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 flex items-center gap-1.5 disabled:opacity-50"
              >
                {activeAction === "end" ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Ending Session...
                  </>
                ) : (
                  <>
                    <X className="w-3.5 h-3.5" /> Confirm & End Session
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
