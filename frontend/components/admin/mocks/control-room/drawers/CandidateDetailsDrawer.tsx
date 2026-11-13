"use client";

import React, { useState } from "react";
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Send,
  RotateCcw,
  Flag,
  ScrollText,
  Wifi,
  Smartphone,
  Globe,
  Check,
  User,
  ShieldAlert,
  Loader2,
} from "lucide-react";

interface CandidateDetailsDrawerProps {
  candidate: any | null;
  isOpen: boolean;
  onClose: () => void;
  onAction: (action: string, payload: any) => Promise<void>;
  onSendMessage: (candidateId: string, candidateName: string) => void;
  role?: string;
}

export default function CandidateDetailsDrawer({
  candidate,
  isOpen,
  onClose,
  onAction,
  onSendMessage,
  role = "admin",
}: CandidateDetailsDrawerProps) {
  const [subTab, setSubTab] = useState<"Overview" | "Activity" | "Answers" | "Connection">("Overview");
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const [showForceSubmitModal, setShowForceSubmitModal] = useState(false);
  const [forceSubmitReason, setForceSubmitReason] = useState("");

  if (!isOpen || !candidate) return null;

  const progressPct = typeof candidate.progressPct === "number" ? candidate.progressPct : 0;
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progressPct / 100) * circumference;

  const handleExecuteAction = async (actionName: string, payload: any) => {
    try {
      setActiveAction(actionName);
      await onAction(actionName, payload);
    } finally {
      setActiveAction(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm transition-opacity">
      {/* Click outside to close */}
      <div className="flex-1" onClick={onClose} />

      {/* Slide-Over Glass Drawer */}
      <div className="w-full max-w-md h-full bg-[#0C1226]/95 backdrop-blur-2xl border-l border-white/[0.1] shadow-2xl flex flex-col justify-between overflow-y-auto p-6 space-y-5 animate-slide-left select-none">
        {/* ── DRAWER HEADER ── */}
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
            <h2 className="text-sm font-bold text-white tracking-tight font-sans">
              Candidate Details
            </h2>
            <button
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-white rounded-lg transition hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Candidate Identity Card */}
          <div className="p-4 rounded-2xl bg-gradient-to-b from-[#141E3C]/80 to-[#0F162E]/90 border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white font-black text-sm shadow-[0_0_15px_rgba(37,99,235,0.4)]">
                  {candidate.avatarInitials || "CA"}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {candidate.name}
                  </h3>
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="text-cyan-400 font-semibold">
                      #{candidate.studentCode || "STU-00000"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Status Badge */}
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                  candidate.status === "Active"
                    ? "bg-[#0A2E2C] text-emerald-400 border border-emerald-500/40 shadow-[0_0_10px_rgba(16,185,129,0.25)]"
                    : candidate.status === "Completed"
                    ? "bg-[#132A38] text-cyan-300 border border-cyan-500/30"
                    : candidate.status === "Disconnected"
                    ? "bg-rose-950/70 text-rose-400 border border-rose-500/30"
                    : "bg-[#182038] text-amber-300 border border-amber-500/30"
                }`}
              >
                ● {candidate.status}
              </span>
            </div>

            <div className="text-[11px] text-slate-400 pt-1 border-t border-white/[0.06]">
              Joined: <span className="text-slate-200">{candidate.joinTime || "10:01:12 AM"}</span> • Last Activity: <span className="text-slate-200">{candidate.lastActivity || "10:47:22 AM"}</span>
            </div>
          </div>

          {/* Sub-Tabs Navigation */}
          <div className="flex items-center gap-1 p-1 bg-[#121933] rounded-xl border border-white/[0.06]">
            {(["Overview", "Activity", "Answers", "Connection"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setSubTab(tab)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition text-center cursor-pointer ${
                  subTab === tab
                    ? "bg-blue-600 text-white shadow-md shadow-blue-950/50"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* ── TAB CONTENT ── */}
          {subTab === "Overview" && (
            <div className="space-y-4">
              {/* Circular Progress Gauge & Stats */}
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between gap-4">
                {/* Donut Gauge */}
                <div className="relative w-28 h-28 flex items-center justify-center flex-shrink-0">
                  <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
                    <circle
                      cx="55"
                      cy="55"
                      r={radius}
                      fill="transparent"
                      stroke="rgba(255, 255, 255, 0.08)"
                      strokeWidth="10"
                    />
                    <circle
                      cx="55"
                      cy="55"
                      r={radius}
                      fill="transparent"
                      stroke="url(#progressGaugeGrad)"
                      strokeWidth="10"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                    />
                    <defs>
                      <linearGradient id="progressGaugeGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#06b6d4" />
                        <stop offset="100%" stopColor="#10b981" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                    <span className="text-lg font-black text-white font-sans">
                      {progressPct}%
                    </span>
                    <span className="text-[9px] uppercase tracking-wider text-slate-400">
                      Progress
                    </span>
                  </div>
                </div>

                {/* Progress Breakdown */}
                <div className="space-y-2 text-xs flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Answered
                    </span>
                    <span className="font-mono font-bold text-white">
                      {candidate.answeredCount ?? 0} / {candidate.totalQuestions ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-rose-400" /> Unanswered
                    </span>
                    <span className="font-mono font-bold text-white">
                      {candidate.unansweredCount ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-purple-400" /> Marked for Review
                    </span>
                    <span className="font-mono font-bold text-white">
                      {candidate.reviewCount ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-cyan-400" /> Time Remaining
                    </span>
                    <span className="font-mono font-bold text-cyan-400">
                      {candidate.timeRemaining || "--"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Candidate Metadata List */}
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-1 border-b border-white/[0.04]">
                  <span className="text-slate-400 flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-slate-500" /> Class / Audience
                  </span>
                  <span className="font-semibold text-slate-200">{candidate.class || "General"}</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-white/[0.04]">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Smartphone className="w-3.5 h-3.5 text-slate-500" /> Device
                  </span>
                  <span className="font-semibold text-slate-200">{candidate.device || "Standard Browser"}</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-white/[0.04]">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Globe className="w-3.5 h-3.5 text-slate-500" /> IP Address
                  </span>
                  <span className="font-mono font-semibold text-slate-300">{candidate.ip || "Protected"}</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-400 flex items-center gap-2">
                    <Wifi className="w-3.5 h-3.5 text-slate-500" /> Autosave
                  </span>
                  <span className="text-emerald-400 font-bold flex items-center gap-1 font-mono text-[11px]">
                    <Check className="w-3 h-3" /> Synced ({candidate.lastActivity || "--"})
                  </span>
                </div>
              </div>
            </div>
          )}

          {subTab === "Activity" && (
            <div className="space-y-2.5 p-3 rounded-2xl bg-white/[0.02] border border-white/[0.06] max-h-72 overflow-y-auto text-xs">
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04] flex items-center justify-between">
                <div>
                  <span className="font-semibold text-white">Joined the session</span>
                  <p className="text-[10px] text-slate-400">Authenticated via Secure Token</p>
                </div>
                <span className="font-mono text-[10px] text-slate-500">{candidate.joinTime || "--"}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04] flex items-center justify-between">
                <div>
                  <span className="font-semibold text-white">Autosaved answer snapshot</span>
                  <p className="text-[10px] text-slate-400">{candidate.answeredCount || 0} answers synchronized</p>
                </div>
                <span className="font-mono text-[10px] text-emerald-400">{candidate.lastActivity || "--"}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04] flex items-center justify-between">
                <div>
                  <span className="font-semibold text-white">Heartbeat validated</span>
                  <p className="text-[10px] text-slate-400">Connection active</p>
                </div>
                <span className="font-mono text-[10px] text-slate-500">{candidate.lastActivity || "--"}</span>
              </div>
            </div>
          )}

          {subTab === "Answers" && (
            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Answered Questions:</span>
                <span className="font-bold text-emerald-400 font-mono">{candidate.answeredCount || 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Unanswered Questions:</span>
                <span className="font-bold text-slate-300 font-mono">{candidate.unansweredCount || 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Marked for Review:</span>
                <span className="font-bold text-purple-400 font-mono">{candidate.reviewCount || 0}</span>
              </div>
              <p className="text-[11px] text-slate-500 italic pt-2 border-t border-white/[0.06]">
                Per-question answer keys and option choices are recorded securely in PostgreSQL exam session storage.
              </p>
            </div>
          )}

          {subTab === "Connection" && (
            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Connection Status:</span>
                <span className={`font-bold font-mono ${candidate.connection === 'Online' ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {candidate.connection || 'Offline'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Reconnection Allowed:</span>
                <span className="font-bold text-white font-mono">{candidate.isReentryAllowed ? 'YES' : 'RESTRICTED'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Network Status:</span>
                <span className="font-bold text-slate-300">{candidate.connection === 'Online' ? 'Active WebSocket Link' : 'Disconnected'}</span>
              </div>
            </div>
          )}
        </div>

        {/* ── CANDIDATE ACTION BUTTONS ── */}
        <div className="space-y-2 pt-4 border-t border-white/[0.08]">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Candidate Actions
          </h4>
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={activeAction !== null}
              onClick={() => onSendMessage(candidate.userId, candidate.name)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-md shadow-purple-950/50 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send Message</span>
            </button>

            <button
              disabled={activeAction !== null}
              onClick={() => handleExecuteAction("allow_reentry", { target_user_id: candidate.userId })}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 border border-white/[0.08] flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {activeAction === "allow_reentry" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              <span>{activeAction === "allow_reentry" ? "Allowing..." : "Allow Reconnection"}</span>
            </button>

            <button
              disabled={activeAction !== null}
              onClick={() => handleExecuteAction("flag_candidate", { target_user_id: candidate.userId, flag_reason: "Flagged by Proctor" })}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {activeAction === "flag_candidate" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Flag className="w-3.5 h-3.5" />
              )}
              <span>{activeAction === "flag_candidate" ? "Flagging..." : "Flag Issue"}</span>
            </button>

            {role === "admin" ? (
              <button
                disabled={activeAction !== null}
                onClick={() => setShowForceSubmitModal(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                {activeAction === "force_submit" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5" />
                )}
                <span>{activeAction === "force_submit" ? "Submitting..." : "Force Submit"}</span>
              </button>
            ) : (
              <div
                title="Force submit is restricted to Administrator proctors"
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/[0.02] text-slate-500 border border-white/[0.05] flex items-center justify-center gap-1.5 cursor-not-allowed"
              >
                <ShieldAlert className="w-3.5 h-3.5 opacity-50" />
                <span>Admin Only</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Force-Submit Confirmation Modal with Mandatory Reason */}
      {showForceSubmitModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in">
          <div className="w-full max-w-md rounded-2xl bg-[#0D152A] border border-amber-500/30 shadow-[0_0_50px_rgba(245,158,11,0.2)] p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">
                  Force-Submit Candidate Attempt
                </h3>
                <p className="text-xs text-slate-400">
                  Candidate: <span className="font-semibold text-slate-200">{candidate.name}</span> (#{candidate.studentCode || candidate.userId?.slice(-5)})
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-500/[0.08] border border-amber-500/20 text-xs text-amber-200/90 leading-relaxed space-y-1">
              <p className="font-semibold text-amber-300">Irreversible Proctor Action</p>
              <p>
                This will immediately terminate the candidate&apos;s examination attempt, grade all recorded responses with the canonical scoring engine, and create their official test results.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 block">
                Reason for Force-Submission <span className="text-rose-400">*</span>
              </label>
              <textarea
                value={forceSubmitReason}
                onChange={(e) => setForceSubmitReason(e.target.value)}
                placeholder="e.g., Candidate requested early proctored exit / System timeout recovery / Policy non-compliance..."
                rows={3}
                className="w-full rounded-xl bg-slate-900/90 border border-white/10 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400/60 focus:ring-1 focus:ring-amber-400/40 transition resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                disabled={activeAction !== null}
                onClick={() => {
                  setShowForceSubmitModal(false);
                  setForceSubmitReason("");
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-white/[0.06] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={activeAction !== null || !forceSubmitReason.trim()}
                onClick={async () => {
                  try {
                    await handleExecuteAction("force_submit", {
                      target_user_id: candidate.userId,
                      reason: forceSubmitReason.trim(),
                    });
                    setShowForceSubmitModal(false);
                    setForceSubmitReason("");
                  } catch (e) {
                    // Feedback handled upstream
                  }
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_15px_rgba(245,158,11,0.3)]"
              >
                {activeAction === "force_submit" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Confirm Force-Submit</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

