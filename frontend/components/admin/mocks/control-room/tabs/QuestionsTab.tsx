"use client";

import React, { useState, useMemo } from "react";
import {
  FileText,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Search,
  ChevronDown,
  Eye,
  Flag,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  BarChart2,
  Filter,
  Loader2,
} from "lucide-react";
import QuestionDetailsDrawer from "../drawers/QuestionDetailsDrawer";

interface QuestionsTabProps {
  questions: any[];
  onFlagQuestion: (questionId: string, reason: string) => Promise<void>;
}

export default function QuestionsTab({
  questions,
  onFlagQuestion,
}: QuestionsTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDifficulty, setSelectedDifficulty] = useState("all");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Drawer state
  const [selectedQuestion, setSelectedQuestion] = useState<any | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [flaggingId, setFlaggingId] = useState<string | null>(null);

  // Filter questions
  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      const matchesSearch =
        searchQuery.trim() === "" ||
        q.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        q.code.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesDifficulty =
        selectedDifficulty === "all" ||
        q.difficulty.toLowerCase() === selectedDifficulty.toLowerCase();

      const matchesType =
        selectedType === "all" ||
        q.type.toLowerCase().includes(selectedType.toLowerCase());

      const matchesStatus =
        selectedStatus === "all" ||
        q.status.toLowerCase() === selectedStatus.toLowerCase();

      return matchesSearch && matchesDifficulty && matchesType && matchesStatus;
    });
  }, [questions, searchQuery, selectedDifficulty, selectedType, selectedStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredQuestions.length / pageSize));
  const displayedQuestions = filteredQuestions.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  // Compute KPI metrics across all questions
  const totalQuestions = questions.length;
  const totalAttempted = questions.reduce((acc, q) => acc + (q.attempted || 0), 0);
  const totalCorrect = questions.reduce((acc, q) => acc + (q.correct || 0), 0);
  const totalIncorrect = questions.reduce((acc, q) => acc + (q.incorrect || 0), 0);
  const totalSkipped = questions.reduce((acc, q) => acc + (q.skipped || 0), 0);
  const avgTime = questions.length > 0 && totalAttempted > 0
    ? Math.round(questions.reduce((acc, q) => acc + (q.avgTimeSecs || 0), 0) / questions.length)
    : 0;

  const avgAccuracy = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;
  const incorrectRate = totalAttempted > 0 ? Math.round((totalIncorrect / totalAttempted) * 100) : 0;

  const mostTimeConsuming = useMemo(() => {
    if (questions.length === 0) return "—";
    const sorted = [...questions].sort(
      (a, b) => (b.avgTimeSecs || 0) - (a.avgTimeSecs || 0)
    );
    if (!sorted[0]?.avgTimeSecs) return "—";
    return `Q. ${sorted[0].order || 1} (${sorted[0].avgTimeSecs}s)`;
  }, [questions]);

  const handleOpenDrawer = (q: any) => {
    setSelectedQuestion(q);
    setIsDrawerOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* ── 1. TOP KPI METRIC CARDS ROW (7 CARDS) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {/* Total Questions */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#111936]/80 to-[#0B1024]/90 border border-white/[0.08] shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
          <span className="text-[11px] font-medium text-slate-400 block">Total Questions</span>
          <div className="text-2xl font-black text-white font-sans">{totalQuestions}</div>
          <span className="text-[10px] text-slate-400">Attached to session</span>
        </div>

        {/* Attempted */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#0F2036]/80 to-[#0B1024]/90 border border-cyan-500/20 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
          <span className="text-[11px] font-medium text-cyan-400 block">Attempted</span>
          <div className="text-2xl font-black text-cyan-300 font-sans">{totalAttempted}</div>
          <span className="text-[10px] text-slate-400">Total answers logged</span>
        </div>

        {/* Correct */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#0A2E2C]/80 to-[#0B1024]/90 border border-emerald-500/30 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
          <span className="text-[11px] font-medium text-emerald-400 block">Correct</span>
          <div className="text-2xl font-black text-emerald-300 font-sans">{totalCorrect}</div>
          <span className="text-[10px] text-emerald-400">{avgAccuracy}% average accuracy</span>
        </div>

        {/* Incorrect */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#2E1018]/80 to-[#0B1024]/90 border border-rose-500/20 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
          <span className="text-[11px] font-medium text-rose-400 block">Incorrect</span>
          <div className="text-2xl font-black text-rose-300 font-sans">{totalIncorrect}</div>
          <span className="text-[10px] text-rose-400">{incorrectRate}% incorrect rate</span>
        </div>

        {/* Skipped */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#251B18]/80 to-[#0B1024]/90 border border-amber-500/20 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
          <span className="text-[11px] font-medium text-amber-400 block">Skipped</span>
          <div className="text-2xl font-black text-amber-300 font-sans">{totalSkipped}</div>
          <span className="text-[10px] text-slate-400">Passed without answering</span>
        </div>

        {/* Avg Response Time */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#181236]/80 to-[#0B1024]/90 border border-purple-500/20 shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
          <span className="text-[11px] font-medium text-purple-400 block">Avg Response Time</span>
          <div className="text-2xl font-black text-purple-300 font-sans">{avgTime}s</div>
          <span className="text-[10px] text-slate-400">Per question pace</span>
        </div>

        {/* Most Time Consuming */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-b from-[#111936]/80 to-[#0B1024]/90 border border-white/[0.08] shadow-[0_4px_20px_rgba(0,0,0,0.3)] space-y-1">
          <span className="text-[11px] font-medium text-slate-400 block">Most Time-Consuming</span>
          <div className="text-xl font-black text-white font-sans truncate">{mostTimeConsuming}</div>
          <span className="text-[10px] text-slate-400">Highest difficulty delay</span>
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
            placeholder="Search by question title or ID code..."
            className="w-full bg-[#121933] border border-white/[0.08] rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none"
          />
        </div>

        <select
          value={selectedType}
          onChange={(e) => {
            setSelectedType(e.target.value);
            setCurrentPage(1);
          }}
          className="bg-[#121933] border border-white/[0.08] rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 focus:outline-none"
        >
          <option value="all">All Question Types</option>
          <option value="single">Single Choice</option>
          <option value="multiple">Multiple Choice</option>
          <option value="numerical">Numerical</option>
        </select>

        <select
          value={selectedDifficulty}
          onChange={(e) => {
            setSelectedDifficulty(e.target.value);
            setCurrentPage(1);
          }}
          className="bg-[#121933] border border-white/[0.08] rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 focus:outline-none"
        >
          <option value="all">All Difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>

        <select
          value={selectedStatus}
          onChange={(e) => {
            setSelectedStatus(e.target.value);
            setCurrentPage(1);
          }}
          className="bg-[#121933] border border-white/[0.08] rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="flagged">Flagged</option>
          <option value="excluded">Excluded</option>
        </select>
      </div>

      {/* ── 3. QUESTIONS TABLE ── */}
      <div className="rounded-2xl bg-[#0C1224]/80 backdrop-blur-xl border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.37)] overflow-hidden">
        <div className="grid grid-cols-12 gap-3 px-6 py-4 border-b border-white/[0.06] text-[11px] font-bold tracking-wider text-slate-400 uppercase bg-[#0E152B]/60">
          <div className="col-span-1">#</div>
          <div className="col-span-4">Question Title & Code</div>
          <div className="col-span-1 text-center">Type</div>
          <div className="col-span-1 text-center">Difficulty</div>
          <div className="col-span-1 text-center">Attempted</div>
          <div className="col-span-1 text-center">Correct</div>
          <div className="col-span-1 text-center">Incorrect</div>
          <div className="col-span-1 text-center">Avg Time</div>
          <div className="col-span-1 text-right">Actions</div>
        </div>

        <div className="divide-y divide-white/[0.04]">
          {displayedQuestions.map((q, idx) => (
            <div
              key={q.id || idx}
              className="grid grid-cols-12 gap-3 px-6 py-4 items-center text-xs hover:bg-white/[0.025] transition group cursor-pointer"
              onClick={() => handleOpenDrawer(q)}
            >
              <div className="col-span-1 font-mono font-bold text-slate-500">
                {(currentPage - 1) * pageSize + idx + 1}
              </div>

              <div className="col-span-4 space-y-1 min-w-0 pr-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-cyan-400">
                    #{q.code}
                  </span>
                  {q.status === "Excluded" && (
                    <span className="text-[9px] font-bold uppercase bg-rose-950 text-rose-300 px-1.5 py-0.2 rounded border border-rose-800">
                      Excluded
                    </span>
                  )}
                </div>
                <h4 className="font-bold text-white group-hover:text-cyan-400 transition truncate">
                  {q.title}
                </h4>
              </div>

              <div className="col-span-1 text-center">
                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-white/[0.05] text-slate-300">
                  {q.type}
                </span>
              </div>

              <div className="col-span-1 text-center">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    q.difficulty.toLowerCase() === "easy"
                      ? "bg-emerald-950/70 text-emerald-400 border border-emerald-500/30"
                      : q.difficulty.toLowerCase() === "hard"
                      ? "bg-rose-950/70 text-rose-400 border border-rose-500/30"
                      : "bg-purple-950/70 text-purple-300 border border-purple-500/30"
                  }`}
                >
                  {q.difficulty}
                </span>
              </div>

              <div className="col-span-1 text-center font-mono font-bold text-white">
                {q.attempted ?? 0}
              </div>

              <div className="col-span-1 text-center font-mono font-bold text-emerald-400">
                {q.correct ?? 0}
              </div>

              <div className="col-span-1 text-center font-mono font-bold text-rose-400">
                {q.incorrect ?? 0}
              </div>

              <div className="col-span-1 text-center font-mono text-slate-300">
                {q.avgTimeSecs || 45}s
              </div>

              <div className="col-span-1 flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => handleOpenDrawer(q)}
                  className="p-1.5 hover:bg-white/[0.08] text-slate-400 hover:text-white rounded-lg transition"
                  title="View Question Details"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                <button
                  disabled={flaggingId === q.id}
                  onClick={async () => {
                    try {
                      setFlaggingId(q.id);
                      await onFlagQuestion(q.id, "Flagged from table");
                    } finally {
                      setFlaggingId(null);
                    }
                  }}
                  className="p-1.5 hover:bg-white/[0.08] text-slate-400 hover:text-rose-400 rounded-lg transition disabled:opacity-50"
                  title="Flag Question"
                >
                  {flaggingId === q.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
                  ) : (
                    <Flag className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/[0.06] text-xs text-slate-400">
          <div>
            Showing {(currentPage - 1) * pageSize + 1} to{" "}
            {Math.min(currentPage * pageSize, filteredQuestions.length)} of{" "}
            {filteredQuestions.length} questions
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

      {/* ── QUESTION DETAILS DRAWER ── */}
      <QuestionDetailsDrawer
        question={selectedQuestion}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onFlagQuestion={onFlagQuestion}
      />
    </div>
  );
}

