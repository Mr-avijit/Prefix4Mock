"use client";

import React, { useState } from "react";
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Flag,
  FileEdit,
  Check,
  ShieldCheck,
  AlertOctagon,
  Sparkles,
  Loader2,
} from "lucide-react";

interface QuestionDetailsDrawerProps {
  question: any | null;
  isOpen: boolean;
  onClose: () => void;
  onFlagQuestion: (questionId: string, reason: string) => Promise<void>;
}

export default function QuestionDetailsDrawer({
  question,
  isOpen,
  onClose,
  onFlagQuestion,
}: QuestionDetailsDrawerProps) {
  const [internalNote, setInternalNote] = useState("");
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const [activeAction, setActiveAction] = useState<string | null>(null);

  if (!isOpen || !question) return null;

  const handleExecuteFlag = async (reason: string, actionName: string) => {
    try {
      setActiveAction(actionName);
      await onFlagQuestion(question.id, reason);
    } finally {
      setActiveAction(null);
    }
  };

  const totalAttempts = question.attempted ?? 0;
  const correctPct =
    totalAttempts > 0
      ? Math.round(((question.correct ?? 0) / totalAttempts) * 100)
      : 0;
  const incorrectPct =
    totalAttempts > 0
      ? Math.round(((question.incorrect ?? 0) / totalAttempts) * 100)
      : 0;

  const handleSaveNote = () => {
    if (!internalNote.trim()) return;
    setNoteSaved(true);
    setTimeout(() => {
      setShowNoteInput(false);
      setNoteSaved(false);
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm transition-opacity">
      {/* Click outside to close */}
      <div className="flex-1" onClick={onClose} />

      {/* Slide-Over Glass Drawer */}
      <div className="w-full max-w-lg h-full bg-[#0C1226]/95 backdrop-blur-2xl border-l border-white/[0.1] shadow-2xl flex flex-col justify-between overflow-y-auto p-6 space-y-5 animate-slide-left select-none">
        {/* ── HEADER ── */}
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-xs font-bold text-cyan-400 bg-cyan-950/40 border border-cyan-500/30 px-2 py-0.5 rounded-md">
                #{question.code || `Q-${question.order}`}
              </span>
              <h2 className="text-sm font-bold text-white tracking-tight font-sans">
                Question #{question.order} Details
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-white rounded-lg transition hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Badges Row */}
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-950/70 text-blue-300 border border-blue-500/40">
              {question.type || "Multiple Choice"}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-950/70 text-purple-300 border border-purple-500/40">
              Difficulty: {question.difficulty || "Medium"}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-500/40">
              +{question.marks || 1} MARKS
            </span>
            {question.negativeMarks > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-950/70 text-rose-300 border border-rose-500/40">
                -{question.negativeMarks} MARKS
              </span>
            )}
          </div>

          {/* Question Statement Card */}
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Question Statement
            </span>
            <p className="text-sm font-medium text-white leading-relaxed">
              {question.title}
            </p>
          </div>

          {/* Options List */}
          <div className="space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Available Options
            </span>
            <div className="space-y-2">
              {(question.options || []).map((opt: any, idx: number) => {
                const isCorrect = opt.isCorrect;
                return (
                  <div
                    key={opt.id || idx}
                    className={`p-3 rounded-xl border flex items-center justify-between text-xs transition ${
                      isCorrect
                        ? "bg-emerald-950/30 border-emerald-500/50 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.15)]"
                        : "bg-white/[0.02] border-white/[0.06] text-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs ${
                          isCorrect
                            ? "bg-emerald-500 text-white"
                            : "bg-white/[0.06] text-slate-400"
                        }`}
                      >
                        {opt.key || String.fromCharCode(65 + idx)}
                      </span>
                      <span className="font-medium">{opt.text}</span>
                    </div>

                    {isCorrect && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-500/40">
                        <Check className="w-3 h-3" /> Correct Answer
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Performance Analytics Card */}
          <div className="p-4 rounded-2xl bg-gradient-to-b from-[#111936]/80 to-[#0B1024]/90 border border-white/[0.08] space-y-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 block">
              Performance Summary
            </span>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                <span className="text-[10px] text-slate-400 block">Attempted</span>
                <span className="text-base font-bold text-white font-mono">{question.attempted ?? 0}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                <span className="text-[10px] text-emerald-400 block">Correct %</span>
                <span className="text-base font-bold text-emerald-400 font-mono">{correctPct}%</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                <span className="text-[10px] text-rose-400 block">Incorrect %</span>
                <span className="text-base font-bold text-rose-400 font-mono">{incorrectPct}%</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                <span className="text-[10px] text-purple-400 block">Avg Time</span>
                <span className="text-base font-bold text-purple-400 font-mono">{question.avgTimeSecs || 45}s</span>
              </div>
            </div>
          </div>

          {/* Explanation if present */}
          {question.explanation && (
            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400 block">
                Official Explanation
              </span>
              <p className="text-xs text-slate-300 leading-relaxed">
                {question.explanation}
              </p>
            </div>
          )}

          {/* Internal Note Input Box */}
          {showNoteInput && (
            <div className="p-3 rounded-xl bg-[#121933] border border-white/[0.08] space-y-2">
              <textarea
                value={internalNote}
                onChange={(e) => setInternalNote(e.target.value)}
                placeholder="Enter internal proctor/admin note regarding this question..."
                rows={2}
                className="w-full bg-transparent border-0 text-xs text-white placeholder-slate-500 focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setShowNoteInput(false)}
                  className="px-2.5 py-1 text-slate-400 hover:text-white text-xs"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveNote}
                  className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold flex items-center gap-1"
                >
                  {noteSaved ? <Check className="w-3 h-3" /> : "Save Note"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ── QUESTION ACTIONS ── */}
        <div className="space-y-2 pt-4 border-t border-white/[0.08]">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Question Management
          </h4>
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={activeAction !== null}
              onClick={() => handleExecuteFlag("Flagged for content review", "flag_review")}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {activeAction === "flag_review" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Flag className="w-3.5 h-3.5" />
              )}
              <span>{activeAction === "flag_review" ? "Flagging..." : "Flag Issue"}</span>
            </button>

            <button
              disabled={activeAction !== null}
              onClick={() => setShowNoteInput((v) => !v)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 border border-white/[0.08] flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <FileEdit className="w-3.5 h-3.5" />
              <span>Add Note</span>
            </button>

            <button
              disabled={activeAction !== null}
              onClick={() => alert(`Reviewing question #${question.order} telemetry.`)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border border-blue-500/30 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Review</span>
            </button>

            <button
              disabled={activeAction !== null}
              onClick={() => {
                if (confirm(`Exclude question #${question.order} from exam scoring for this live session?`)) {
                  handleExecuteFlag("Excluded from session scoring", "exclude_scoring");
                }
              }}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {activeAction === "exclude_scoring" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <AlertOctagon className="w-3.5 h-3.5" />
              )}
              <span>{activeAction === "exclude_scoring" ? "Excluding..." : "Exclude from Scoring"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

