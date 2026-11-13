"use client";

import React, { useState, useEffect, useRef } from "react";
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
  Send,
  ChevronDown,
  RefreshCw,
  AlertTriangle,
  ShieldAlert,
} from "lucide-react";
import { LiveMock, MockRulesAndSecurity, MockSchedule } from "@/types/mock";

interface ControlRoomHeaderProps {
  mock: LiveMock;
  actionLoading?: boolean;
  onControlAction: (action: string, payload?: Record<string, unknown>) => Promise<void>;
  onOpenBroadcast: () => void;
  role?: "admin" | "expert";
}

function formatClockFromIso(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatScheduleClock(timeStr: string | null | undefined): string | null {
  if (!timeStr) return null;
  const trimmed = timeStr.trim();
  if (!trimmed) return null;
  // Already 12h clock (e.g. "10:00 AM")
  if (/[ap]m$/i.test(trimmed)) return trimmed;
  // Convert HH:mm or HH:mm:ss to 12h
  const match = /^(\d{1,2}):(\d{2})/.exec(trimmed);
  if (!match) return trimmed;
  const h24 = Number(match[1]);
  const mins = match[2];
  if (!Number.isFinite(h24)) return trimmed;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${mins} ${period}`;
}

export default function ControlRoomHeader({
  mock,
  actionLoading = false,
  onControlAction,
  onOpenBroadcast,
  role = "admin",
}: ControlRoomHeaderProps) {
  const scheduleObj: MockSchedule | undefined = Array.isArray(mock.schedule)
    ? mock.schedule[0]
    : mock.schedule;
  const rulesObj: MockRulesAndSecurity | undefined = Array.isArray(mock.rules_and_security)
    ? mock.rules_and_security[0]
    : mock.rules_and_security;

  const derivedLocked =
    typeof mock.isLocked === "boolean"
      ? mock.isLocked
      : rulesObj
      ? rulesObj.resume_allowed === false
      : false;

  const [isLocked, setIsLocked] = useState(derivedLocked);
  const [showExtendMenu, setShowExtendMenu] = useState(false);
  const [remainingTimeStr, setRemainingTimeStr] = useState<string>("—");
  const [showEndModal, setShowEndModal] = useState(false);
  const [showLockModal, setShowLockModal] = useState(false);
  const [activeAction, setActiveAction] = useState<"lock" | "pause" | "extend" | "end" | null>(null);

  const extendMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setIsLocked(derivedLocked);
  }, [derivedLocked]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (extendMenuRef.current && !extendMenuRef.current.contains(e.target as Node)) {
        setShowExtendMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowExtendMenu(false);
        setShowEndModal(false);
        setShowLockModal(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const isQuiz = mock.session_type === "quiz";
  const isCompleted = mock.status === "completed" || mock.status === "archived";
  const isPendingApproval =
    !isQuiz &&
    (mock.status === "draft" ||
      mock.status === "pending_review" ||
      mock.status === "ready_for_review" ||
      mock.status === "rejected");

  const isControlsDisabled =
    actionLoading || activeAction !== null || (role === "expert" && isPendingApproval);

  const durationMins = mock.est_duration_mins || scheduleObj?.duration_mins || 60;

  // Compute live remaining countdown from actual starts_at / scheduled_at / ends_at
  useEffect(() => {
    const calculateCountdown = () => {
      if (isCompleted) {
        setRemainingTimeStr("Completed");
        return;
      }
      if (mock.status !== "live") {
        setRemainingTimeStr("Not Active");
        return;
      }

      const startIso = mock.starts_at || mock.scheduled_at;
      let endMs: number | null = null;
      if (mock.ends_at && !Number.isNaN(new Date(mock.ends_at).getTime())) {
        endMs = new Date(mock.ends_at).getTime();
      } else if (startIso && !Number.isNaN(new Date(startIso).getTime())) {
        endMs = new Date(startIso).getTime() + durationMins * 60 * 1000;
      }

      if (!endMs) {
        setRemainingTimeStr(`${durationMins}m 00s left`);
        return;
      }

      const diffMs = endMs - Date.now();
      if (diffMs <= 0) {
        setRemainingTimeStr("Time Expired");
        return;
      }

      const totalSecs = Math.floor(diffMs / 1000);
      const hrs = Math.floor(totalSecs / 3600);
      const mins = Math.floor((totalSecs % 3600) / 60);
      const secs = totalSecs % 60;
      if (hrs > 0) {
        setRemainingTimeStr(`${hrs}h ${mins}m left`);
      } else {
        setRemainingTimeStr(`${mins}m ${secs.toString().padStart(2, "0")}s left`);
      }
    };

    calculateCountdown();
    const interval = setInterval(calculateCountdown, 1000);
    return () => clearInterval(interval);
  }, [mock, durationMins, isCompleted]);

  const rawDateIso =
    scheduleObj?.exam_date || mock.starts_at || mock.scheduled_at || mock.created_at;
  const examDateStr =
    rawDateIso && !Number.isNaN(new Date(rawDateIso).getTime())
      ? new Date(rawDateIso).toLocaleDateString("en-US", {
          timeZone: "Asia/Kolkata",
          month: "short",
          day: "2-digit",
          year: "numeric",
        })
      : "Unscheduled";

  const startIso = mock.starts_at || mock.scheduled_at;
  const startTimeStr =
    formatScheduleClock(scheduleObj?.start_time) || formatClockFromIso(startIso) || "—";

  const computedEndIso =
    mock.ends_at ||
    (startIso && !Number.isNaN(new Date(startIso).getTime())
      ? new Date(new Date(startIso).getTime() + durationMins * 60 * 1000).toISOString()
      : null);

  const endTimeStr =
    formatScheduleClock(scheduleObj?.end_time) || formatClockFromIso(computedEndIso) || "—";

  const creatorEmail =
    mock.creator?.email ||
    mock.creator_name ||
    (typeof mock.created_by === "string" ? mock.created_by : "Session Owner");

  const handleToggleLock = async () => {
    const next = !isLocked;
    if (next && mock.status === "live" && !showLockModal) {
      setShowLockModal(true);
      return;
    }
    try {
      setActiveAction("lock");
      setShowLockModal(false);
      await onControlAction(next ? "lock_session" : "unlock_session");
      setIsLocked(next);
    } finally {
      setActiveAction(null);
    }
  };

  const handlePauseResume = async () => {
    if (isCompleted) return;
    try {
      setActiveAction("pause");
      if (mock.status === "live") {
        await onControlAction("pause_exam");
      } else if (mock.status === "scheduled") {
        await onControlAction("start_exam");
      } else {
        await onControlAction("resume_exam");
      }
    } finally {
      setActiveAction(null);
    }
  };

  const handleExtendTime = async (mins: number) => {
    if (isCompleted) return;
    try {
      setActiveAction("extend");
      setShowExtendMenu(false);
      await onControlAction("extend_time", { extension_mins: mins });
    } finally {
      setActiveAction(null);
    }
  };

  const handleEndSession = async () => {
    if (isCompleted) return;
    try {
      setActiveAction("end");
      await onControlAction("end_exam");
      setShowEndModal(false);
    } finally {
      setActiveAction(null);
    }
  };

  return (
    <header className="relative z-20 rounded-2xl bg-gradient-to-br from-[#0D162E] via-[#091124] to-[#0B1732] border border-white/[0.08] p-4 sm:p-5 shadow-[0_8px_28px_rgba(0,0,0,0.34)]">
      {/* Subtle Restrained Blue Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-2xl overflow-hidden"
      >
        <div className="absolute -right-12 -top-16 w-96 h-56 rounded-full bg-blue-600/15 blur-3xl" />
      </div>

      <div className="relative space-y-3">
        {/* Compact Breadcrumb Row */}
        <nav
          aria-label="Control Room Breadcrumb"
          className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 flex-wrap"
        >
          <Link
            href={role === "expert" ? "/expert/dashboard" : "/admin/dashboard"}
            className="hover:text-slate-200 transition-colors"
          >
            {role === "expert" ? "Expert" : "Admin"}
          </Link>
          <span className="text-slate-600">&rsaquo;</span>
          <Link
            href={role === "expert" ? "/expert/mocks" : "/admin/mocks"}
            className="hover:text-slate-200 transition-colors"
          >
            {role === "expert" ? "Live Sessions" : "Live Session Analytics"}
          </Link>
          <span className="text-slate-600">&rsaquo;</span>
          <span className="text-slate-200 font-semibold truncate max-w-[220px] sm:max-w-xs">
            {mock.title}
          </span>
          <span className="text-slate-600">&rsaquo;</span>
          <span className="text-cyan-400 font-semibold">Control Room</span>
        </nav>

        {/* Unapproved Expert Mock Warning Banner */}
        {role === "expert" && isPendingApproval && (
          <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/35 text-amber-200 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                This Mock session is currently <strong>{mock.status.toUpperCase()}</strong> and awaiting Administrator approval. Live hosting controls will unlock once approved.
              </span>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-200 border border-amber-500/30 shrink-0">
              Awaiting Approval
            </span>
          </div>
        )}

        {/* Main Header Content */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Left Identity */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest bg-purple-500/15 text-purple-300 border border-purple-500/35">
                CONTROL ROOM
              </span>
              {isLocked && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/35">
                  <Lock className="w-3 h-3" /> Entry Locked
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                {mock.title}
              </h1>

              <span className="font-mono text-[11px] font-bold text-cyan-300 bg-[#0D213A] border border-cyan-500/30 px-2 py-0.5 rounded-md">
                #{mock.mock_code}
              </span>

              <span
                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wider border ${
                  isQuiz
                    ? "bg-purple-950/60 text-purple-300 border-purple-500/35"
                    : "bg-[#11244E] text-blue-300 border-blue-500/35"
                }`}
              >
                {isQuiz ? "QUIZ SESSION" : "MOCK SESSION"}
              </span>

              <span
                data-testid="cr-session-status-badge"
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wider border ${
                  mock.status === "live"
                    ? "bg-[#092C27] text-emerald-400 border-emerald-500/40"
                    : mock.status === "scheduled"
                    ? "bg-[#10244C] text-blue-300 border-blue-500/35"
                    : mock.status === "completed"
                    ? "bg-slate-800/90 text-slate-300 border-slate-600/50"
                    : "bg-amber-950/60 text-amber-300 border-amber-500/35"
                }`}
              >
                {mock.status === "live" && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                )}
                <span>{mock.status.toUpperCase()}</span>
              </span>
            </div>

            <div className="text-xs text-slate-400">
              Created by <span className="text-slate-200 font-semibold">{creatorEmail}</span>
            </div>
          </div>

          {/* Right Dual Action Rows */}
          <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
            {/* Row 1: Back, Lock/Unlock, Broadcast */}
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={role === "expert" ? "/expert/mocks" : "/admin/mocks"}
                className="h-8 px-3 bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-slate-200 hover:text-white rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </Link>

              <button
                type="button"
                onClick={handleToggleLock}
                disabled={isControlsDisabled || isCompleted}
                data-testid="cr-lock-btn"
                className={`h-8 px-3 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  isLocked
                    ? "bg-amber-500/20 text-amber-200 border-amber-500/40 hover:bg-amber-500/30"
                    : "bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.1] text-slate-200 hover:text-white"
                }`}
              >
                {activeAction === "lock" ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                    <span>{isLocked ? "Unlocking..." : "Locking..."}</span>
                  </>
                ) : isLocked ? (
                  <>
                    <Unlock className="w-3.5 h-3.5 text-amber-300" />
                    <span>Unlock Session</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-slate-300" />
                    <span>Lock Session</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenBroadcast}
                disabled={isControlsDisabled}
                className="h-8 px-3 bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-slate-200 hover:text-white rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5 text-sky-400" />
                <span>Broadcast</span>
              </button>
            </div>

            {/* Row 2: Pause/Resume, +10 Mins, End Mock/Quiz */}
            <div className="flex flex-wrap items-center gap-2">
              {mock.status === "live" ? (
                <button
                  type="button"
                  disabled={isControlsDisabled}
                  onClick={handlePauseResume}
                  data-testid="cr-pause-btn"
                  className="h-8 px-3.5 bg-gradient-to-r from-[#F59E0B] to-[#D97706] hover:from-[#FBBF24] hover:to-[#F59E0B] text-white font-bold text-xs rounded-xl shadow-[0_2px_14px_rgba(245,158,11,0.3)] transition-all inline-flex items-center gap-1.5 border border-amber-400/35 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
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
              ) : (mock.status === "approved" || mock.status === "scheduled") ? (
                <button
                  type="button"
                  disabled={isControlsDisabled}
                  onClick={handlePauseResume}
                  data-testid="cr-resume-btn"
                  className="h-8 px-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl shadow-[0_2px_14px_rgba(16,185,129,0.3)] transition-all inline-flex items-center gap-1.5 border border-emerald-400/35 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {activeAction === "pause" ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>{mock.status === "scheduled" ? "Starting..." : "Resuming..."}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{mock.status === "scheduled" ? `Start ${isQuiz ? "Quiz" : "Mock"}` : `Resume ${isQuiz ? "Quiz" : "Mock"}`}</span>
                    </>
                  )}
                </button>
              ) : null}

              {/* Extend Time Dropdown */}
              <div className="relative" ref={extendMenuRef}>
                <button
                  type="button"
                  disabled={isControlsDisabled || isCompleted}
                  onClick={() => setShowExtendMenu((v) => !v)}
                  data-testid="cr-extend-btn"
                  aria-expanded={showExtendMenu}
                  className="h-8 px-3.5 bg-gradient-to-r from-[#2563EB] to-[#0891B2] hover:from-[#3B82F6] hover:to-[#06B6D4] text-white font-bold text-xs rounded-xl shadow-[0_2px_14px_rgba(14,165,233,0.3)] transition-all inline-flex items-center gap-1.5 border border-cyan-400/35 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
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
                      <ChevronDown className="w-3 h-3 text-cyan-100" />
                    </>
                  )}
                </button>

                {showExtendMenu && (
                  <div className="absolute right-0 mt-1.5 w-36 bg-[#0D152A] border border-white/[0.12] rounded-xl shadow-2xl overflow-hidden z-50 py-1">
                    {[5, 10, 15, 30].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => handleExtendTime(mins)}
                        className="w-full text-left px-3.5 py-1.5 text-xs text-slate-200 hover:bg-blue-600 hover:text-white font-semibold transition-colors cursor-pointer"
                      >
                        +{mins} Minutes
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* End Session Button */}
              <button
                type="button"
                disabled={isControlsDisabled || isCompleted}
                onClick={() => setShowEndModal(true)}
                data-testid="cr-end-btn"
                className="h-8 px-3.5 bg-gradient-to-r from-[#E11D48] to-[#DC2626] hover:from-[#F43F5E] hover:to-[#EF4444] text-white font-bold text-xs rounded-xl shadow-[0_2px_14px_rgba(225,29,72,0.3)] transition-all inline-flex items-center gap-1.5 border border-rose-400/35 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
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

        {/* Metadata Chips Row */}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <div className="px-3 py-1 rounded-xl bg-white/[0.03] border border-white/[0.07] text-slate-400 font-medium inline-flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-blue-400" />
            <span>Exam Date:</span>
            <span className="font-semibold text-white">{examDateStr}</span>
          </div>

          <div className="px-3 py-1 rounded-xl bg-white/[0.03] border border-white/[0.07] text-slate-400 font-medium inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-purple-400" />
            <span>Duration:</span>
            <span className="font-semibold text-white">{durationMins} Minutes</span>
          </div>

          <div className="px-3 py-1 rounded-xl bg-white/[0.03] border border-white/[0.07] text-slate-400 font-medium inline-flex items-center gap-1.5">
            <Play className="w-3 h-3 text-cyan-400 fill-cyan-400" />
            <span>Started:</span>
            <span className="font-semibold text-white">{startTimeStr}</span>
          </div>

          <div
            className={`px-3 py-1 rounded-xl font-medium inline-flex items-center gap-1.5 border ${
              mock.status === "live"
                ? "bg-[#092926] border-emerald-500/35 text-emerald-300"
                : "bg-white/[0.03] border-white/[0.07] text-slate-300"
            }`}
          >
            <Clock
              className={`w-3.5 h-3.5 ${
                mock.status === "live" ? "text-emerald-400" : "text-slate-400"
              }`}
            />
            <span>Ends:</span>
            <span className="font-semibold text-white">{endTimeStr}</span>
            <span
              className={`font-semibold font-mono ${
                mock.status === "live" ? "text-emerald-400" : "text-slate-400"
              }`}
            >
              ({remainingTimeStr})
            </span>
          </div>
        </div>
      </div>

      {/* Lock Session Confirmation Modal */}
      {showLockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="max-w-md w-full bg-[#0D162D] border border-amber-500/50 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-amber-400">
              <Lock className="w-6 h-6 shrink-0" />
              <div>
                <h3 className="text-base font-bold text-white">Lock Live Session Entry?</h3>
                <span className="text-[11px] text-amber-300">Candidate Access Restriction</span>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Locking this session disables new candidate entry and session resume until unlocked. Active candidates inside the exam can continue.
            </p>
            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowLockModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleToggleLock}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Lock Session
              </button>
            </div>
          </div>
        </div>
      )}

      {/* High-Impact End Session Confirmation Modal */}
      {showEndModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="max-w-md w-full bg-[#0D162D] border border-rose-500/60 rounded-2xl p-6 shadow-2xl space-y-4">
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

            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/70 text-xs text-rose-200">
              <strong>Target Session:</strong> {mock.title} (#{mock.mock_code})
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={activeAction === "end"}
                onClick={() => setShowEndModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={activeAction === "end"}
                onClick={handleEndSession}
                data-testid="cr-confirm-end-btn"
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/25 flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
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
    </header>
  );
}
