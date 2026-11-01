"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  History, ChevronDown, ChevronRight, Loader2, CheckCircle2,
  XCircle, MinusCircle, AlertCircle, Clock, BookOpen, Trophy,
  RefreshCw, ChevronLeft, BarChart3
} from "lucide-react";

interface HistoryItem {
  sessionId: string;
  testName: string;
  sessionType: "live" | "open";
  status: string;
  startedAt: string;
  submittedAt: string | null;
  score: number | null;
  totalMarks: number;
  percentage: number | null;
  accuracy: number | null;
  totalQuestions: number;
  attemptedQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  unansweredQuestions: number;
  timeSpentSeconds: number | null;
  wizardState: any;
  attemptNumber: number;
}

interface QuestionBreakdown {
  questionNumber: number;
  questionId: string;
  statement: string;
  options: { id: string; option_key: string; option_text: string; is_correct: boolean }[];
  selectedOptionIds: string[];
  isCorrect: boolean | null;
  marksAwarded: number;
  timeSpentSeconds: number;
  status: "correct" | "incorrect" | "skipped";
}

function formatDuration(seconds: number | null): string {
  if (!seconds) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function TestHubClient() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Expanded row state: sessionId → breakdown data
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [loadingBreakdown, setLoadingBreakdown] = useState<Set<string>>(new Set());
  const [breakdownData, setBreakdownData] = useState<Record<string, QuestionBreakdown[]>>({});

  const fetchHistory = useCallback(async (p: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/student/mocks/history?page=${p}&limit=10`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load test history");
      setItems(data.items || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotal(data.pagination?.total || 0);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchHistory(page); }, [page, fetchHistory]);

  const toggleRow = async (sessionId: string) => {
    if (expandedRows.has(sessionId)) {
      setExpandedRows(prev => { const next = new Set(prev); next.delete(sessionId); return next; });
      return;
    }

    setExpandedRows(prev => new Set(prev).add(sessionId));

    if (breakdownData[sessionId]) return; // already loaded

    setLoadingBreakdown(prev => new Set(prev).add(sessionId));
    try {
      const res = await fetch(`/api/student/mocks/history/${sessionId}`);
      const data = await res.json();
      if (res.ok) {
        setBreakdownData(prev => ({ ...prev, [sessionId]: data.questions || [] }));
      }
    } catch {}
    setLoadingBreakdown(prev => { const next = new Set(prev); next.delete(sessionId); return next; });
  };

  if (loading && items.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-slate-900/30 p-6">
        <div className="flex items-center gap-3 mb-5">
          <History size={16} className="text-indigo-400" />
          <h2 className="text-sm font-bold text-slate-800 dark:text-white">Test Hub</h2>
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800/40 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-5 flex items-center gap-3">
        <AlertCircle size={16} className="text-rose-400 shrink-0" />
        <p className="text-xs text-rose-300 font-semibold">{error}</p>
        <button onClick={() => fetchHistory(page)} className="ml-auto text-xs text-rose-400 hover:text-rose-200 font-bold flex items-center gap-1 cursor-pointer">
          <RefreshCw size={11} /> Retry
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-slate-900/30 p-8 text-center">
        <div className="flex items-center gap-3 mb-6 justify-center">
          <History size={16} className="text-indigo-400" />
          <h2 className="text-sm font-bold text-slate-800 dark:text-white">Test Hub</h2>
        </div>
        <BookOpen size={32} className="text-slate-600 mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-500">No completed tests yet</p>
        <p className="text-xs text-slate-500 mt-1">Complete your first mock test to see your history here.</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-slate-900/30 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/50 dark:border-slate-800/50">
        <div className="flex items-center gap-2.5">
          <History size={15} className="text-indigo-400" />
          <h2 className="text-sm font-bold text-slate-800 dark:text-white">Test Hub</h2>
          <span className="text-[10px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
            {total} tests
          </span>
        </div>
        <button onClick={() => fetchHistory(page)} className="text-slate-400 hover:text-indigo-400 transition-colors cursor-pointer">
          <RefreshCw size={13} />
        </button>
      </div>

      {/* Table Header */}
      <div className="hidden sm:grid grid-cols-[2fr_1fr_1fr_1fr_1fr_80px] gap-3 px-5 py-2 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200/40 dark:border-slate-800/40">
        {["Test Name", "Date", "Score", "Accuracy", "Duration", ""].map((h, i) => (
          <span key={i} className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{h}</span>
        ))}
      </div>

      {/* Rows */}
      <div className="divide-y divide-slate-200/40 dark:divide-slate-800/40">
        {items.map(item => {
          const isExpanded = expandedRows.has(item.sessionId);
          const isLoadingBd = loadingBreakdown.has(item.sessionId);
          const bd = breakdownData[item.sessionId];
          const passPercentage = item.percentage !== null ? item.percentage >= 50 : null;

          return (
            <div key={item.sessionId}>
              {/* Summary Row */}
              <button
                onClick={() => toggleRow(item.sessionId)}
                className="w-full grid grid-cols-[2fr_1fr_1fr_1fr_1fr_80px] gap-3 items-center px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors text-left cursor-pointer"
              >
                {/* Test Name */}
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    passPercentage === true ? "bg-emerald-400" :
                    passPercentage === false ? "bg-amber-400" :
                    "bg-slate-500"
                  }`} />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{item.testName}</p>
                    <p className="text-[10px] text-slate-400 font-semibold">
                      {item.sessionType === "open" ? "Open Mock" : "Live Mock"}
                      {item.attemptNumber > 1 && ` · Attempt ${item.attemptNumber}`}
                    </p>
                  </div>
                </div>

                {/* Date */}
                <span className="text-[10px] text-slate-500 font-semibold">{formatDate(item.startedAt)}</span>

                {/* Score */}
                <span className={`text-xs font-bold ${
                  passPercentage === true ? "text-emerald-500" :
                  passPercentage === false ? "text-amber-500" :
                  "text-slate-500"
                }`}>
                  {item.score !== null ? `${Number(item.score).toFixed(1)} / ${Number(item.totalMarks).toFixed(0)}` : "—"}
                  {item.percentage !== null && (
                    <span className="text-[10px] font-semibold text-slate-400 block">{Number(item.percentage).toFixed(1)}%</span>
                  )}
                </span>

                {/* Accuracy */}
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {item.accuracy !== null ? `${Number(item.accuracy).toFixed(1)}%` : "—"}
                </span>

                {/* Duration */}
                <span className="text-[10px] text-slate-500 font-semibold flex items-center gap-1">
                  <Clock size={10} className="shrink-0" />
                  {formatDuration(item.timeSpentSeconds)}
                </span>

                {/* Expand */}
                <div className="flex justify-end">
                  {isLoadingBd ? (
                    <Loader2 size={14} className="animate-spin text-indigo-400" />
                  ) : isExpanded ? (
                    <ChevronDown size={14} className="text-indigo-400" />
                  ) : (
                    <ChevronRight size={14} className="text-slate-400" />
                  )}
                </div>
              </button>

              {/* Expanded Breakdown */}
              {isExpanded && (
                <div className="border-t border-slate-200/40 dark:border-slate-800/40 bg-slate-50/50 dark:bg-slate-900/20 px-5 py-4">
                  {/* Stats summary */}
                  <div className="grid grid-cols-4 gap-3 mb-4">
                    {[
                      { icon: CheckCircle2, label: "Correct",   value: item.correctAnswers,   color: "text-emerald-400" },
                      { icon: XCircle,      label: "Incorrect", value: item.incorrectAnswers,  color: "text-rose-400" },
                      { icon: MinusCircle,  label: "Skipped",   value: item.unansweredQuestions, color: "text-slate-400" },
                      { icon: BarChart3,    label: "Attempted", value: item.attemptedQuestions, color: "text-indigo-400" },
                    ].map(({ icon: Icon, label, value, color }) => (
                      <div key={label} className="bg-white dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/60 rounded-lg p-3 text-center">
                        <Icon size={14} className={`${color} mx-auto mb-1`} />
                        <p className={`text-base font-extrabold ${color}`}>{value}</p>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">{label}</p>
                      </div>
                    ))}
                  </div>

                  {/* Per-question breakdown */}
                  {isLoadingBd ? (
                    <div className="flex justify-center py-6"><Loader2 className="animate-spin text-indigo-400" size={20} /></div>
                  ) : bd && bd.length > 0 ? (
                    <div className="space-y-1.5 max-h-[400px] overflow-y-auto pr-1">
                      {bd.map(q => (
                        <div
                          key={q.questionId}
                          className={`flex items-center gap-3 p-3 rounded-lg border text-xs ${
                            q.status === "correct"   ? "border-emerald-500/20 bg-emerald-500/5" :
                            q.status === "incorrect" ? "border-rose-500/20 bg-rose-500/5" :
                                                      "border-slate-800/50 bg-slate-900/20"
                          }`}
                        >
                          <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold bg-slate-800 text-slate-300">
                            {q.questionNumber}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-slate-700 dark:text-slate-300 font-medium truncate text-[11px]">
                              {q.statement.length > 120 ? q.statement.slice(0, 120) + "..." : q.statement}
                            </p>
                            {q.status !== "skipped" && (
                              <p className="text-[10px] text-slate-500 mt-0.5">
                                {q.status === "correct" ? `+${q.marksAwarded} marks` : `${q.marksAwarded} marks`}
                                {" · "}
                                {q.timeSpentSeconds}s
                              </p>
                            )}
                          </div>
                          <div className="shrink-0">
                            {q.status === "correct"   && <CheckCircle2 size={14} className="text-emerald-400" />}
                            {q.status === "incorrect" && <XCircle size={14} className="text-rose-400" />}
                            {q.status === "skipped"   && <MinusCircle size={14} className="text-slate-500" />}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 text-center py-4">No question breakdown available.</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200/40 dark:border-slate-800/40">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold text-slate-400 hover:text-slate-200 disabled:opacity-40 disabled:pointer-events-none border border-slate-700 rounded-lg cursor-pointer"
          >
            <ChevronLeft size={11} /> Previous
          </button>
          <span className="text-[10px] text-slate-500 font-semibold">Page {page} of {totalPages}</span>
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold text-slate-400 hover:text-slate-200 disabled:opacity-40 disabled:pointer-events-none border border-slate-700 rounded-lg cursor-pointer"
          >
            Next <ChevronRight size={11} />
          </button>
        </div>
      )}
    </div>
  );
}
