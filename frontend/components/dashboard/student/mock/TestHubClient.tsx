"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  History, ChevronDown, ChevronRight, Loader2, CheckCircle2,
  XCircle, MinusCircle, AlertCircle, Clock, BookOpen, Trophy,
  RefreshCw, ChevronLeft, BarChart3, Search, Play, Sparkles,
  Shuffle, Filter, ArrowUpDown, X, Check, Award
} from "lucide-react";

export interface HistoryItem {
  sessionId: string;
  testName: string;
  sessionType: "live" | "open" | string;
  category: "mock" | "quiz" | "practice";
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

export interface QuestionOptionItem {
  id: string;
  optionKey: string;
  optionText: string;
  optionHtml?: string | null;
  isCorrect?: boolean;
}

export interface QuestionBreakdown {
  questionNumber: number;
  questionId: string;
  statement: string;
  statementHtml?: string | null;
  explanation?: string | null;
  marks?: number;
  negativeMarks?: number;
  options: QuestionOptionItem[];
  selectedOptionIds: string[];
  selectedOptionKeys?: string[];
  correctOptionIds?: string[];
  correctOptionKeys?: string[];
  isCorrect: boolean | null;
  marksAwarded: number;
  timeSpentSeconds: number;
  status: "correct" | "incorrect" | "skipped";
}

function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface TestHubClientProps {
  role?: "student" | "aspirant";
  onOpenMock?: () => void;
  onOpenQuiz?: () => void;
  onOpenPractice?: () => void;
}

export default function TestHubClient({
  role = "student",
  onOpenMock,
  onOpenQuiz,
  onOpenPractice,
}: TestHubClientProps) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [summary, setSummary] = useState<{
    totalAttempts: number;
    mocksCompleted: number;
    quizzesCompleted: number;
    practiceCompleted: number;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Filters & Search & Sort states
  const [categoryFilter, setCategoryFilter] = useState<"all" | "mock" | "quiz" | "practice">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "completed" | "expired">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "oldest" | "score_high" | "score_low">("recent");

  // Expanded session & question states (Phase 5.4A.9: Single-open accordion)
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(null);
  const [loadingBreakdown, setLoadingBreakdown] = useState<Set<string>>(new Set());
  const [breakdownData, setBreakdownData] = useState<Record<string, QuestionBreakdown[]>>({});
  const [breakdownErrors, setBreakdownErrors] = useState<Record<string, string>>({});

  // Mobile Bottom Sheet state (Phase 5.4A.10)
  const [mobileSheetSession, setMobileSheetSession] = useState<HistoryItem | null>(null);

  // Body scroll lock & Escape key handling for mobile bottom sheet
  useEffect(() => {
    if (!mobileSheetSession) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileSheetSession(null);
        setExpandedQuestionId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileSheetSession]);

  const fetchHistory = useCallback(
    async (
      p = page,
      ps = pageSize,
      sb = sortBy,
      cat = categoryFilter,
      st = statusFilter,
      sq = searchQuery,
      isSilentRefresh = false
    ) => {
      if (isSilentRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const queryParams = new URLSearchParams({
          page: String(p),
          limit: String(ps),
          pageSize: String(ps),
          sortBy: sb,
          category: cat,
          status: st,
        });
        if (sq.trim()) {
          queryParams.append("search", sq.trim());
        }

        let res = await fetch(`/api/${role}/mocks/history?${queryParams.toString()}`);
        if (!res.ok && role !== "student") {
          res = await fetch(`/api/student/mocks/history?${queryParams.toString()}`);
        }
        const raw = await res.json();
        if (!res.ok) throw new Error(raw.error || raw.message || "Failed to load test history");

        const payload = raw.data || raw;
        const rawList = payload.items || payload.sessions || [];

        const mapped: HistoryItem[] = rawList.map((s: any) => {
          if (s.sessionId && s.testName && s.category) return s;
          const result = Array.isArray(s.result) ? s.result[0] : s.result;
          const mock = s.mock;
          const totalQ = Number(s.totalQuestions || result?.total_questions || 0);

          let effectiveTotalMarks = Number(s.totalMarks || result?.total_marks || 0);
          if (effectiveTotalMarks <= 0) {
            effectiveTotalMarks = Number(mock?.total_marks || 0);
          }
          if (effectiveTotalMarks <= 1 && totalQ > 1) {
            effectiveTotalMarks = totalQ * 1.0;
          }

          const isQuiz = s.category === "quiz" || s.mock_session_type === "quiz" || mock?.session_type === "quiz";
          const isPractice = s.category === "practice" || s.mock_session_type === "open" || s.mock_session_type === "practice";
          const category = isQuiz ? "quiz" : isPractice ? "practice" : "mock";

          const pct = s.percentage != null
            ? Number(s.percentage)
            : result?.percentage != null
            ? Number(result.percentage)
            : effectiveTotalMarks > 0 && s.score != null
            ? (Number(s.score) / effectiveTotalMarks) * 100
            : 0;

          return {
            sessionId: s.id || s.sessionId,
            testName: s.testName || mock?.title || (isPractice ? "Customized Practice" : isQuiz ? "Quiz Session" : "Mock Assessment"),
            sessionType: s.sessionType || s.mock_session_type || "live",
            category,
            status: s.status,
            startedAt: s.startedAt || s.started_at,
            submittedAt: s.submittedAt || s.submitted_at,
            score: s.score != null ? Number(s.score) : (result?.score != null ? Number(result.score) : null),
            totalMarks: effectiveTotalMarks,
            percentage: pct != null ? Number(pct.toFixed(1)) : null,
            accuracy: s.accuracy != null ? Number(s.accuracy) : (result?.accuracy != null ? Number(result.accuracy) : 0),
            totalQuestions: totalQ,
            attemptedQuestions: s.attemptedQuestions || result?.attempted_questions || 0,
            correctAnswers: s.correctAnswers || result?.correct_answers || 0,
            incorrectAnswers: s.incorrectAnswers || result?.incorrect_answers || 0,
            unansweredQuestions: s.unansweredQuestions || result?.unanswered_questions || 0,
            timeSpentSeconds: s.timeSpentSeconds || s.time_spent_seconds,
            wizardState: s.wizardState || s.wizard_state,
            attemptNumber: s.attemptNumber || s.attempt_number || 1,
          };
        });

        setItems(mapped);
        setTotalPages(payload.totalPages || payload.pagination?.totalPages || 1);
        setTotalItems(payload.totalItems ?? payload.total ?? payload.pagination?.totalItems ?? mapped.length);

        // Compute or receive authoritative summary metrics
        if (payload.summary) {
          setSummary(payload.summary);
        } else {
          setSummary({
            totalAttempts: mapped.length,
            mocksCompleted: mapped.filter((i) => i.category === "mock").length,
            quizzesCompleted: mapped.filter((i) => i.category === "quiz").length,
            practiceCompleted: mapped.filter((i) => i.category === "practice").length,
          });
        }
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [role, page, pageSize, sortBy, categoryFilter, statusFilter, searchQuery]
  );

  useEffect(() => {
    fetchHistory(page, pageSize, sortBy, categoryFilter, statusFilter, searchQuery);

    const handleRefresh = () => fetchHistory(page, pageSize, sortBy, categoryFilter, statusFilter, searchQuery, true);
    window.addEventListener("prefix4mock_assessment_submitted", handleRefresh);

    return () => {
      window.removeEventListener("prefix4mock_assessment_submitted", handleRefresh);
    };
  }, [page, pageSize, sortBy, categoryFilter, statusFilter, searchQuery, fetchHistory]);

  const loadBreakdown = async (sessionId: string) => {
    if (breakdownData[sessionId]) return; // already loaded from cache

    setLoadingBreakdown((prev) => new Set(prev).add(sessionId));
    setBreakdownErrors((prev) => {
      const next = { ...prev };
      delete next[sessionId];
      return next;
    });

    try {
      let res = await fetch(`/api/${role}/mocks/history/${sessionId}`);
      if (!res.ok && role !== "student") {
        res = await fetch(`/api/student/mocks/history/${sessionId}`);
      }
      const data = await res.json();
      if (res.ok && data.success) {
        const payload = data.data || data;
        const rawQuestions = payload.questions || [];
        const normalized: QuestionBreakdown[] = rawQuestions.map((q: any, idx: number) => {
          const normOptions: QuestionOptionItem[] = (q.options || []).map((opt: any) => ({
            id: opt.id,
            optionKey: opt.optionKey || opt.option_key || "",
            optionText: opt.optionText || opt.option_text || "",
            optionHtml: opt.optionHtml || opt.option_html || null,
            isCorrect: opt.isCorrect !== undefined ? Boolean(opt.isCorrect) : Boolean(opt.is_correct),
          }));

          const selectedIds: string[] = Array.isArray(q.selectedOptionIds)
            ? q.selectedOptionIds
            : Array.isArray(q.userResponse?.selected_options)
            ? q.userResponse.selected_options
            : [];

          const correctIds: string[] = Array.isArray(q.correctOptionIds)
            ? q.correctOptionIds
            : normOptions.filter((o) => o.isCorrect).map((o) => o.id);

          const selectedKeys: string[] = Array.isArray(q.selectedOptionKeys) && q.selectedOptionKeys.length > 0
            ? q.selectedOptionKeys
            : normOptions.filter((o) => selectedIds.includes(o.id)).map((o) => o.optionKey);

          const correctKeys: string[] = Array.isArray(q.correctOptionKeys) && q.correctOptionKeys.length > 0
            ? q.correctOptionKeys
            : normOptions.filter((o) => correctIds.includes(o.id)).map((o) => o.optionKey);

          let status: "correct" | "incorrect" | "skipped" = "skipped";
          if (q.status) {
            status = q.status;
          } else if (selectedIds.length === 0) {
            status = "skipped";
          } else if (q.isCorrect === true || q.userResponse?.is_correct === true) {
            status = "correct";
          } else {
            status = "incorrect";
          }

          return {
            questionNumber: q.questionNumber || idx + 1,
            questionId: q.questionId || q.id || `q-${sessionId}-${idx + 1}`,
            statement: q.statement || "",
            statementHtml: q.statementHtml || q.statement_html || null,
            explanation: q.explanation || null,
            marks: q.marks !== undefined ? Number(q.marks) : 1,
            negativeMarks: q.negativeMarks !== undefined ? Number(q.negativeMarks) : 0,
            options: normOptions,
            selectedOptionIds: selectedIds,
            selectedOptionKeys: selectedKeys,
            correctOptionIds: correctIds,
            correctOptionKeys: correctKeys,
            isCorrect: q.isCorrect !== undefined ? q.isCorrect : q.userResponse?.is_correct ?? (status === "correct"),
            marksAwarded: q.marksAwarded !== undefined ? Number(q.marksAwarded) : Number(q.userResponse?.marks_awarded || 0),
            timeSpentSeconds: q.timeSpentSeconds !== undefined ? Number(q.timeSpentSeconds) : Number(q.userResponse?.time_spent_seconds || 0),
            status,
          };
        });
        setBreakdownData((prev) => ({ ...prev, [sessionId]: normalized }));
      } else {
        setBreakdownErrors((prev) => ({
          ...prev,
          [sessionId]: data?.error || "Failed to load question breakdown.",
        }));
      }
    } catch {
      setBreakdownErrors((prev) => ({
        ...prev,
        [sessionId]: "Network error loading question details. Please retry.",
      }));
    } finally {
      setLoadingBreakdown((prev) => {
        const next = new Set(prev);
        next.delete(sessionId);
        return next;
      });
    }
  };

  const toggleRow = async (sessionId: string) => {
    if (expandedSessionId === sessionId) {
      setExpandedSessionId(null);
      setExpandedQuestionId(null);
      return;
    }

    setExpandedSessionId(sessionId);
    setExpandedQuestionId(null);
    await loadBreakdown(sessionId);
  };

  const openMobileSheet = (item: HistoryItem) => {
    setMobileSheetSession(item);
    setExpandedQuestionId(null);
    loadBreakdown(item.sessionId);
  };

  const closeMobileSheet = () => {
    setMobileSheetSession(null);
    setExpandedQuestionId(null);
  };

  const toggleQuestion = (questionKey: string) => {
    setExpandedQuestionId((prev) => (prev === questionKey ? null : questionKey));
  };

  // Helper to extract authoritative timestamp
  const getAuthoritativeTimestamp = (item: HistoryItem) => {
    const ts = item.submittedAt || item.startedAt;
    return ts ? new Date(ts).getTime() : 0;
  };

  // Filter & Search & Sort memoized processing
  const filteredItems = useMemo(() => {
    let result = [...items];

    // Category filter
    if (categoryFilter !== "all") {
      result = result.filter((item) => item.category === categoryFilter);
    }

    // Status filter
    if (statusFilter === "completed") {
      result = result.filter((item) => ["submitted", "force_submitted"].includes(item.status));
    } else if (statusFilter === "expired") {
      result = result.filter((item) => item.status === "expired");
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (item) =>
          item.testName.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      );
    }

    // Sorting (Authoritative timestamp with session ID tie-breaker)
    result.sort((a, b) => {
      if (sortBy === "recent") {
        const diff = getAuthoritativeTimestamp(b) - getAuthoritativeTimestamp(a);
        if (diff !== 0) return diff;
        return (b.sessionId || "").localeCompare(a.sessionId || "");
      }
      if (sortBy === "oldest") {
        const diff = getAuthoritativeTimestamp(a) - getAuthoritativeTimestamp(b);
        if (diff !== 0) return diff;
        return (a.sessionId || "").localeCompare(b.sessionId || "");
      }
      if (sortBy === "score_high") {
        const diff = (b.score ?? 0) - (a.score ?? 0);
        if (diff !== 0) return diff;
        const timeDiff = getAuthoritativeTimestamp(b) - getAuthoritativeTimestamp(a);
        if (timeDiff !== 0) return timeDiff;
        return (b.sessionId || "").localeCompare(a.sessionId || "");
      }
      if (sortBy === "score_low") {
        const diff = (a.score ?? 0) - (b.score ?? 0);
        if (diff !== 0) return diff;
        const timeDiff = getAuthoritativeTimestamp(b) - getAuthoritativeTimestamp(a);
        if (timeDiff !== 0) return timeDiff;
        return (b.sessionId || "").localeCompare(a.sessionId || "");
      }
      return 0;
    });

    return result;
  }, [items, categoryFilter, statusFilter, searchQuery, sortBy]);

  // Reconcile expanded session when dataset changes (page change, search, filter, or item removal)
  useEffect(() => {
    if (expandedSessionId) {
      const existsInCurrent = filteredItems.some((item) => item.sessionId === expandedSessionId);
      if (!existsInCurrent) {
        setExpandedSessionId(null);
        setExpandedQuestionId(null);
      }
    }
  }, [filteredItems, expandedSessionId]);

  const hasActiveFilters = categoryFilter !== "all" || statusFilter !== "all" || searchQuery.trim() !== "";

  const handleCategoryChange = (cat: "all" | "mock" | "quiz" | "practice") => {
    setCategoryFilter(cat);
    setPage(1);
  };

  const handleStatusChange = (st: "all" | "completed" | "expired") => {
    setStatusFilter(st);
    setPage(1);
  };

  const handleSortChange = (sb: "recent" | "oldest" | "score_high" | "score_low") => {
    setSortBy(sb);
    setPage(1);
  };

  const handlePageSizeChange = (ps: number) => {
    setPageSize(ps);
    setPage(1);
  };

  const resetFilters = () => {
    setCategoryFilter("all");
    setStatusFilter("all");
    setSearchQuery("");
    setSortBy("recent");
    setPage(1);
  };

  // Range text calculation
  const startRecord = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const endRecord = Math.min(totalItems, (page - 1) * pageSize + items.length);
  const rangeText = totalItems > 0 ? `Showing ${startRecord}–${endRecord} of ${totalItems}` : "Showing 0 of 0";

  return (
    <div className="space-y-6">
      {/* ── STAGE 3.A: Assessment Center Header ───────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 sm:p-6 rounded-2xl border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-card/40 backdrop-blur-md shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <BookOpen size={20} />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Assessment Center & Live Sessions
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl">
            Explore scheduled mock examinations, interactive quiz sessions, and personalized practice sets.
          </p>
        </div>

        {/* Action Triggers */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <button
            onClick={() => onOpenMock?.()}
            className="flex items-center gap-2 px-3.5 sm:px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-600/20 cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Play size={13} className="fill-white" />
            <span>Mock Exams</span>
          </button>
          <button
            onClick={() => onOpenQuiz?.()}
            className="flex items-center gap-2 px-3.5 sm:px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md shadow-purple-600/20 cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Sparkles size={13} />
            <span>Quiz Sessions</span>
          </button>
          <button
            onClick={() => onOpenPractice?.()}
            className="flex items-center gap-2 px-3.5 sm:px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-md shadow-amber-600/20 cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Shuffle size={13} />
            <span>Open Practice</span>
          </button>
        </div>
      </div>

      {/* ── STAGE 3.B: Assessment Summary Metrics ──────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Metric 1: Total Attempts */}
        <div className="p-4 sm:p-5 rounded-xl border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-card/40 backdrop-blur-md flex flex-col justify-between shadow-sm hover:border-indigo-500/40 transition-all">
          <div className="flex items-center justify-between gap-2">
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500">
              <History size={16} />
            </div>
            <span className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white">
              {summary?.totalAttempts ?? items.length}
            </span>
          </div>
          <div className="mt-3">
            <p className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              Total Attempts
            </p>
            <p className="text-[9px] text-slate-500 mt-0.5 truncate">All verified attempts</p>
          </div>
        </div>

        {/* Metric 2: Mocks Completed */}
        <div className="p-4 sm:p-5 rounded-xl border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-card/40 backdrop-blur-md flex flex-col justify-between shadow-sm hover:border-sky-500/40 transition-all">
          <div className="flex items-center justify-between gap-2">
            <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-500">
              <BookOpen size={16} />
            </div>
            <span className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white">
              {summary?.mocksCompleted ?? items.filter((i) => i.category === "mock").length}
            </span>
          </div>
          <div className="mt-3">
            <p className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              Mocks Completed
            </p>
            <p className="text-[9px] text-slate-500 mt-0.5 truncate">Full-length assessments</p>
          </div>
        </div>

        {/* Metric 3: Quizzes Completed */}
        <div className="p-4 sm:p-5 rounded-xl border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-card/40 backdrop-blur-md flex flex-col justify-between shadow-sm hover:border-purple-500/40 transition-all">
          <div className="flex items-center justify-between gap-2">
            <div className="p-1.5 rounded-lg bg-purple-500/10 text-purple-500">
              <Sparkles size={16} />
            </div>
            <span className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white">
              {summary?.quizzesCompleted ?? items.filter((i) => i.category === "quiz").length}
            </span>
          </div>
          <div className="mt-3">
            <p className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              Quizzes Completed
            </p>
            <p className="text-[9px] text-slate-500 mt-0.5 truncate">Speed & topic quizzes</p>
          </div>
        </div>

        {/* Metric 4: Practice Completed */}
        <div className="p-4 sm:p-5 rounded-xl border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-card/40 backdrop-blur-md flex flex-col justify-between shadow-sm hover:border-amber-500/40 transition-all">
          <div className="flex items-center justify-between gap-2">
            <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500">
              <Shuffle size={16} />
            </div>
            <span className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white">
              {summary?.practiceCompleted ?? items.filter((i) => i.category === "practice").length}
            </span>
          </div>
          <div className="mt-3">
            <p className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              Custom Practice
            </p>
            <p className="text-[9px] text-slate-500 mt-0.5 truncate">Personalized practice sets</p>
          </div>
        </div>
      </div>

      {/* ── STAGE 3.C: History Navigation, Search & Filters ─────────────── */}
      <div className="rounded-2xl border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-card/40 backdrop-blur-md p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Category Filter Tabs (Horizontally scrollable on mobile) */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900/60 rounded-xl border border-slate-200/60 dark:border-slate-800/60 text-xs overflow-x-auto no-scrollbar flex-nowrap max-w-full shrink-0">
            <button
              onClick={() => handleCategoryChange("all")}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                categoryFilter === "all"
                  ? "bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <span>All</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200/80 dark:bg-slate-800/80 font-mono">
                {summary?.totalAttempts ?? items.length}
              </span>
            </button>
            <button
              onClick={() => handleCategoryChange("mock")}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                categoryFilter === "mock"
                  ? "bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <span>Mock Tests</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200/80 dark:bg-slate-800/80 font-mono">
                {summary?.mocksCompleted ?? items.filter((i) => i.category === "mock").length}
              </span>
            </button>
            <button
              onClick={() => handleCategoryChange("quiz")}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                categoryFilter === "quiz"
                  ? "bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <span>Quiz Sessions</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200/80 dark:bg-slate-800/80 font-mono">
                {summary?.quizzesCompleted ?? items.filter((i) => i.category === "quiz").length}
              </span>
            </button>
            <button
              onClick={() => handleCategoryChange("practice")}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                categoryFilter === "practice"
                  ? "bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <span>Custom Practice</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200/80 dark:bg-slate-800/80 font-mono">
                {summary?.practiceCompleted ?? items.filter((i) => i.category === "practice").length}
              </span>
            </button>
          </div>

          {/* Search Bar & Sort Dropdowns */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full xl:w-auto flex-wrap">
            {/* Search Input */}
            <div className="relative w-full sm:w-56 min-w-0">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search assessments..."
                className="w-full pl-8 pr-7 py-1.5 bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              {searchQuery && (
                <button
                  onClick={() => {
                    setSearchQuery("");
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              {/* Status Dropdown */}
              <select
                value={statusFilter}
                onChange={(e) => handleStatusChange(e.target.value as any)}
                className="flex-1 sm:flex-none px-2.5 py-1.5 bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
              >
                <option value="all">All Status</option>
                <option value="completed">Completed</option>
                <option value="expired">Expired</option>
              </select>

              {/* Sort Dropdown (Latest First is default) */}
              <select
                value={sortBy}
                onChange={(e) => handleSortChange(e.target.value as any)}
                className="flex-1 sm:flex-none px-2.5 py-1.5 bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
              >
                <option value="recent">Latest First</option>
                <option value="oldest">Oldest First</option>
                <option value="score_high">Highest Score</option>
                <option value="score_low">Lowest Score</option>
              </select>

              {/* Refresh Button */}
              <button
                onClick={() => fetchHistory(page, pageSize, sortBy, categoryFilter, statusFilter, searchQuery, true)}
                title="Refresh Assessment History"
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-indigo-400 transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw size={13} className={refreshing ? "animate-spin text-indigo-400" : ""} />
              </button>
            </div>
          </div>
        </div>

        {/* Active Filter Pill */}
        {hasActiveFilters && (
          <div className="flex items-center gap-2 pt-1 text-xs">
            <span className="text-[11px] text-slate-400 font-medium">
              {rangeText}
            </span>
            <button
              onClick={resetFilters}
              className="text-[11px] font-bold text-indigo-500 hover:text-indigo-400 flex items-center gap-1 cursor-pointer ml-auto"
            >
              <X size={11} /> Reset Filters
            </button>
          </div>
        )}

        {/* ── STAGE 3.F: Loading State ───────────────────────────────────── */}
        {loading && items.length === 0 ? (
          <div className="space-y-3 py-4">
            {[1, 2, 3].map((i) => (
              <div key={`skeleton-${i}`} className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800/40 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          /* Error State */
          <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-5 flex items-center justify-between gap-3 text-rose-400">
            <div className="flex items-center gap-2.5">
              <AlertCircle size={16} className="shrink-0" />
              <p className="text-xs font-semibold">{error}</p>
            </div>
            <button
              onClick={() => fetchHistory(page, pageSize, sortBy, categoryFilter, statusFilter, searchQuery)}
              className="px-3 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RefreshCw size={11} /> Retry
            </button>
          </div>
        ) : items.length === 0 && !hasActiveFilters ? (
          /* Genuine Empty State */
          <div className="py-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mx-auto">
              <BookOpen size={24} />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-800 dark:text-white">No completed tests yet</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Complete your first mock examination or speed quiz session to view your verified performance history.
              </p>
            </div>
            <button
              onClick={() => onOpenMock?.()}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer inline-flex items-center gap-1.5 transition-all"
            >
              <Play size={12} className="fill-white" /> Start Mock Exam
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          /* Filter Zero Results State */
          <div className="py-10 text-center space-y-2">
            <Filter size={24} className="text-slate-400 mx-auto" />
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
              No assessments match your current filters
            </p>
            <p className="text-[11px] text-slate-500">Try adjusting your search terms or category selection.</p>
            <button
              onClick={resetFilters}
              className="mt-2 text-xs font-bold text-indigo-500 hover:underline cursor-pointer"
            >
              Reset all filters
            </button>
          </div>
        ) : (
          <>
            {/* ── STAGE 3.D: Desktop & Tablet Table Presentation ──────────── */}
            <div className="hidden sm:block overflow-hidden rounded-xl border border-slate-200/60 dark:border-slate-800/60">
              {/* Table Header */}
              <div className="grid grid-cols-[2fr_1.1fr_1fr_1fr_1fr_70px] gap-3 px-5 py-2.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/60 dark:border-slate-800/60 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <span>Assessment</span>
                <span>Date & Time</span>
                <span>Score</span>
                <span>Accuracy</span>
                <span>Duration</span>
                <span className="text-right">Breakdown</span>
              </div>

              {/* Table Body */}
              <div className="divide-y divide-slate-200/40 dark:divide-slate-800/40">
                {filteredItems.map((item) => {
                  const isExpanded = expandedSessionId === item.sessionId;
                  const isLoadingBd = loadingBreakdown.has(item.sessionId);
                  const bd = breakdownData[item.sessionId];
                  const passPercentage = item.percentage !== null ? item.percentage >= 50 : null;

                  return (
                    <div key={`desktop-row-${item.sessionId}`} className="group">
                      {/* Summary Row */}
                      <button
                        onClick={() => toggleRow(item.sessionId)}
                        className={`w-full grid grid-cols-[2fr_1.1fr_1fr_1fr_1fr_70px] gap-3 items-center px-5 py-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors text-left cursor-pointer ${
                          isExpanded ? "bg-slate-50/50 dark:bg-slate-800/20" : ""
                        }`}
                      >
                        {/* Assessment Name & Category */}
                        <div className="flex items-center gap-2.5 min-w-0 pr-2">
                          <div
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              passPercentage === true
                                ? "bg-emerald-400"
                                : passPercentage === false
                                ? "bg-amber-400"
                                : "bg-slate-500"
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                              {item.testName}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span
                                className={`text-[9px] font-black uppercase px-1.5 py-0.2 rounded font-mono ${
                                  item.category === "quiz"
                                    ? "bg-purple-950 text-purple-300 border border-purple-800/60"
                                    : item.category === "practice"
                                    ? "bg-amber-950 text-amber-300 border border-amber-800/60"
                                    : "bg-indigo-950 text-indigo-300 border border-indigo-800/60"
                                }`}
                              >
                                {item.category === "quiz" ? "QUIZ" : item.category === "practice" ? "PRACTICE" : "MOCK"}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                Attempt #{item.attemptNumber}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Date */}
                        <span className="text-[10px] text-slate-500 font-semibold truncate">
                          {formatDate(item.submittedAt || item.startedAt)}
                        </span>

                        {/* Score */}
                        <div>
                          <span
                            className={`text-xs font-bold ${
                              passPercentage === true
                                ? "text-emerald-500"
                                : passPercentage === false
                                ? "text-amber-500"
                                : "text-slate-500"
                            }`}
                          >
                            {item.score !== null
                              ? `${Number(item.score).toFixed(1)} / ${Number(item.totalMarks).toFixed(0)}`
                              : "—"}
                          </span>
                          {item.percentage !== null && (
                            <span className="text-[10px] font-semibold text-slate-400 block">
                              {Number(item.percentage).toFixed(1)}%
                            </span>
                          )}
                        </div>

                        {/* Accuracy */}
                        <div>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            {item.accuracy !== null ? `${Number(item.accuracy).toFixed(1)}%` : "0.0%"}
                          </span>
                          <span className="text-[9px] text-slate-400 block truncate">
                            {item.correctAnswers} of {item.attemptedQuestions || item.totalQuestions} correct
                          </span>
                        </div>

                        {/* Duration */}
                        <div className="flex items-center gap-1 text-[10px] text-slate-500 font-semibold">
                          <Clock size={11} className="shrink-0 text-slate-400" />
                          <span>{formatDuration(item.timeSpentSeconds)}</span>
                        </div>

                        {/* Action Chevron */}
                        <div className="flex justify-end pr-1">
                          {isLoadingBd ? (
                            <Loader2 size={14} className="animate-spin text-indigo-400" />
                          ) : isExpanded ? (
                            <ChevronDown size={14} className="text-indigo-400 transition-transform" />
                          ) : (
                            <ChevronRight size={14} className="text-slate-400 group-hover:text-slate-200 transition-transform" />
                          )}
                        </div>
                      </button>

                      {/* ── STAGE 3.E: Expanded Question Breakdown ──────── */}
                      {isExpanded && (
                        <div className="border-t border-slate-200/40 dark:border-slate-800/40 bg-slate-50/60 dark:bg-slate-900/30 px-5 py-4">
                          {/* Summary Stats Strip */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
                            {[
                              { icon: CheckCircle2, label: "Correct", value: item.correctAnswers, color: "text-emerald-500 dark:text-emerald-400" },
                              { icon: XCircle, label: "Incorrect", value: item.incorrectAnswers, color: "text-rose-500 dark:text-rose-400" },
                              { icon: MinusCircle, label: "Skipped", value: item.unansweredQuestions, color: "text-slate-400" },
                              { icon: BarChart3, label: "Attempted", value: `${item.attemptedQuestions}/${item.totalQuestions}`, color: "text-indigo-500 dark:text-indigo-400" },
                            ].map(({ icon: Icon, label, value, color }) => (
                              <div
                                key={`desktop-stat-${item.sessionId}-${label}`}
                                className="bg-white dark:bg-slate-900/70 border border-slate-200/50 dark:border-slate-800/60 rounded-xl p-3 text-center"
                              >
                                <Icon size={14} className={`${color} mx-auto mb-1`} />
                                <p className={`text-base font-extrabold ${color}`}>{value}</p>
                                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">{label}</p>
                              </div>
                            ))}
                          </div>

                          {/* Question Level Details */}
                          {isLoadingBd ? (
                            <QuestionReviewSkeleton sessionId={item.sessionId} />
                          ) : breakdownErrors[item.sessionId] ? (
                            <div className="p-4 rounded-xl border border-rose-500/20 bg-rose-500/5 dark:bg-rose-950/20 text-center">
                              <p className="text-xs font-semibold text-rose-500 dark:text-rose-400">
                                {breakdownErrors[item.sessionId]}
                              </p>
                              <button
                                onClick={() => {
                                  setBreakdownErrors((prev) => {
                                    const next = { ...prev };
                                    delete next[item.sessionId];
                                    return next;
                                  });
                                  toggleRow(item.sessionId);
                                }}
                                className="mt-2 px-3 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                              >
                                Retry Loading
                              </button>
                            </div>
                          ) : bd && bd.length > 0 ? (
                            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                              {bd.map((q, qIdx) => {
                                const questionKey = q.questionId || `q-${item.sessionId}-${qIdx + 1}`;
                                const isQExpanded = expandedQuestionId === questionKey;
                                return (
                                  <QuestionReviewCard
                                    key={`desktop-bd-${item.sessionId}-${questionKey}`}
                                    q={q}
                                    qIdx={qIdx}
                                    sessionId={item.sessionId}
                                    isExpanded={isQExpanded}
                                    onToggle={() => toggleQuestion(questionKey)}
                                  />
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500 text-center py-4">
                              No question-level breakdown available for this attempt.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ── STAGE 3.D: Mobile Responsive Cards Presentation (Phase 5.4A.10) ── */}
            <div className="sm:hidden space-y-3">
              {filteredItems.map((item) => {
                const passPercentage = item.percentage !== null ? item.percentage >= 50 : null;

                return (
                  <div
                    key={`mobile-card-${item.sessionId}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => openMobileSheet(item)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openMobileSheet(item);
                      }
                    }}
                    className="rounded-2xl border border-slate-200/70 dark:border-slate-800/80 bg-white dark:bg-card/60 p-4 space-y-3 shadow-sm hover:border-indigo-500/40 hover:shadow-md transition-all cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  >
                    {/* Card Top: Badges & Duration */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[9px] font-black uppercase px-2 py-0.5 rounded font-mono ${
                            item.category === "quiz"
                              ? "bg-purple-950 text-purple-300 border border-purple-800/60"
                              : item.category === "practice"
                              ? "bg-amber-950 text-amber-300 border border-amber-800/60"
                              : "bg-indigo-950 text-indigo-300 border border-indigo-800/60"
                          }`}
                        >
                          {item.category === "quiz" ? "QUIZ" : item.category === "practice" ? "PRACTICE" : "MOCK"}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400">
                          Attempt #{item.attemptNumber}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[10px] text-slate-400 font-semibold">
                        <Clock size={11} />
                        <span>{formatDuration(item.timeSpentSeconds)}</span>
                      </div>
                    </div>

                    {/* Card Title */}
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                      {item.testName}
                    </h3>

                    {/* Metrics Grid */}
                    <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-900/50 p-2.5 rounded-xl border border-slate-200/40 dark:border-slate-800/40">
                      <div>
                        <span className="text-[9px] text-slate-400 uppercase font-bold block">Score</span>
                        <span
                          className={`text-xs font-black ${
                            passPercentage === true
                              ? "text-emerald-500"
                              : passPercentage === false
                              ? "text-amber-500"
                              : "text-slate-500"
                          }`}
                        >
                          {item.score !== null
                            ? `${Number(item.score).toFixed(1)} / ${Number(item.totalMarks).toFixed(0)}`
                            : "—"}
                          {item.percentage !== null && (
                            <span className="text-[10px] text-slate-400 font-normal ml-1">
                              ({Number(item.percentage).toFixed(0)}%)
                            </span>
                          )}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-400 uppercase font-bold block">Accuracy</span>
                        <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                          {item.accuracy !== null ? `${Number(item.accuracy).toFixed(1)}%` : "0.0%"}
                        </span>
                      </div>
                    </div>

                    {/* Card Footer: Date & Review CTA */}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800/40">
                      <span className="text-[10px] text-slate-400 font-medium">
                        {formatDate(item.submittedAt || item.startedAt)}
                      </span>
                      <span className="text-xs font-bold text-indigo-500 hover:text-indigo-400 flex items-center gap-1">
                        Review Details <ChevronRight size={13} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ── STAGE 2 & 5: Universal Responsive Pagination Controls ── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 border-t border-slate-200/50 dark:border-slate-800/50 bg-slate-50/50 dark:bg-slate-900/30 text-xs text-slate-500 rounded-b-xl">
              {/* Left: Range and Page Size Selector */}
              <div className="flex flex-wrap items-center justify-between sm:justify-start gap-3">
                <span className="font-semibold text-slate-600 dark:text-slate-400">
                  {rangeText}
                </span>
                <div className="flex items-center gap-1.5 pl-2 sm:border-l sm:border-slate-200 dark:sm:border-slate-800">
                  <span className="text-[11px] text-slate-400">Per page:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                    className="px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                </div>
              </div>

              {/* Right: Page Navigation (Previous, Numeric Page Buttons, Next) */}
              <div className="flex items-center justify-center sm:justify-end gap-1.5">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer text-xs"
                  title="Previous page"
                >
                  <ChevronLeft size={13} />
                  <span className="hidden sm:inline">Previous</span>
                </button>

                {/* Numeric Page Buttons */}
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                    <button
                      key={`page-btn-${pNum}`}
                      onClick={() => setPage(pNum)}
                      className={`min-w-[28px] h-7 px-1.5 rounded-lg font-bold text-xs transition cursor-pointer flex items-center justify-center ${
                        pNum === page
                          ? "bg-indigo-600 text-white shadow-sm"
                          : "text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                      }`}
                    >
                      {pNum}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer text-xs"
                  title="Next page"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── STAGE 3.G: Mobile Bottom Sheet (Phase 5.4A.10) ────────────────── */}
      {mobileSheetSession && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
          {/* Backdrop */}
          <div
            onClick={closeMobileSheet}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            aria-hidden="true"
          />

          {/* Sheet Container */}
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-sheet-title"
            className="relative z-10 w-full max-w-xl max-h-[88vh] bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-6 duration-200"
          >
            {/* Grab handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            {/* Sticky Sheet Header */}
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80 flex items-start justify-between gap-3 shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                  <span
                    className={`text-[9px] font-black uppercase px-1.5 py-0.2 rounded font-mono ${
                      mobileSheetSession.category === "quiz"
                        ? "bg-purple-950 text-purple-300 border border-purple-800/60"
                        : mobileSheetSession.category === "practice"
                        ? "bg-amber-950 text-amber-300 border border-amber-800/60"
                        : "bg-indigo-950 text-indigo-300 border border-indigo-800/60"
                    }`}
                  >
                    {mobileSheetSession.category === "quiz" ? "QUIZ" : mobileSheetSession.category === "practice" ? "PRACTICE" : "MOCK"}
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold">
                    Attempt #{mobileSheetSession.attemptNumber}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">·</span>
                  <span className="text-[10px] text-slate-400 font-medium">
                    {formatDate(mobileSheetSession.submittedAt || mobileSheetSession.startedAt)}
                  </span>
                </div>
                <h2 id="mobile-sheet-title" className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {mobileSheetSession.testName}
                </h2>
              </div>
              <button
                onClick={closeMobileSheet}
                aria-label="Close review details"
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            {/* Scrollable Sheet Content */}
            <div className="overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
              {/* Summary KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-800/60 text-center">
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Score</p>
                  <p className="text-base font-black text-indigo-500 mt-0.5">
                    {mobileSheetSession.score !== null ? Number(mobileSheetSession.score).toFixed(1) : "—"}
                    <span className="text-xs text-slate-400 font-normal"> / {Number(mobileSheetSession.totalMarks).toFixed(0)}</span>
                  </p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-800/60 text-center">
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Accuracy</p>
                  <p className="text-base font-black text-slate-800 dark:text-white mt-0.5">
                    {mobileSheetSession.accuracy !== null ? `${Number(mobileSheetSession.accuracy).toFixed(1)}%` : "0.0%"}
                  </p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-800/60 text-center">
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Duration</p>
                  <p className="text-base font-black text-slate-800 dark:text-white mt-0.5">
                    {formatDuration(mobileSheetSession.timeSpentSeconds)}
                  </p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-800/60 text-center">
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Percentage</p>
                  <p className="text-base font-black text-slate-800 dark:text-white mt-0.5">
                    {mobileSheetSession.percentage !== null ? `${Number(mobileSheetSession.percentage).toFixed(1)}%` : "—"}
                  </p>
                </div>
              </div>

              {/* 4-Stat Breakdown Strip */}
              <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
                <div className="bg-emerald-500/10 dark:bg-emerald-950/30 border border-emerald-500/20 p-2.5 rounded-xl text-emerald-500 dark:text-emerald-400 font-bold">
                  <span className="text-sm block">{mobileSheetSession.correctAnswers}</span>
                  <span className="text-[9px] uppercase tracking-wider font-semibold opacity-80">Correct</span>
                </div>
                <div className="bg-rose-500/10 dark:bg-rose-950/30 border border-rose-500/20 p-2.5 rounded-xl text-rose-500 dark:text-rose-400 font-bold">
                  <span className="text-sm block">{mobileSheetSession.incorrectAnswers}</span>
                  <span className="text-[9px] uppercase tracking-wider font-semibold opacity-80">Wrong</span>
                </div>
                <div className="bg-slate-500/10 dark:bg-slate-800/40 border border-slate-500/20 p-2.5 rounded-xl text-slate-500 dark:text-slate-400 font-bold">
                  <span className="text-sm block">{mobileSheetSession.unansweredQuestions}</span>
                  <span className="text-[9px] uppercase tracking-wider font-semibold opacity-80">Skipped</span>
                </div>
                <div className="bg-indigo-500/10 dark:bg-indigo-950/30 border border-indigo-500/20 p-2.5 rounded-xl text-indigo-500 dark:text-indigo-400 font-bold">
                  <span className="text-sm block">{mobileSheetSession.attemptedQuestions}/{mobileSheetSession.totalQuestions}</span>
                  <span className="text-[9px] uppercase tracking-wider font-semibold opacity-80">Attempted</span>
                </div>
              </div>

              {/* Question Review Section Header */}
              <div className="pt-2 flex items-center justify-between border-t border-slate-200/60 dark:border-slate-800/60">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  Question Review
                </h3>
                <span className="text-[10px] text-slate-400 font-medium">Single-open accordion</span>
              </div>

              {/* Questions inside Sheet */}
              {loadingBreakdown.has(mobileSheetSession.sessionId) ? (
                <QuestionReviewSkeleton sessionId={mobileSheetSession.sessionId} />
              ) : breakdownErrors[mobileSheetSession.sessionId] ? (
                <div className="p-4 rounded-xl border border-rose-500/20 bg-rose-500/5 text-center space-y-2">
                  <p className="text-xs font-semibold text-rose-500">
                    {breakdownErrors[mobileSheetSession.sessionId]}
                  </p>
                  <button
                    onClick={() => {
                      setBreakdownErrors((prev) => {
                        const next = { ...prev };
                        delete next[mobileSheetSession.sessionId];
                        return next;
                      });
                      loadBreakdown(mobileSheetSession.sessionId);
                    }}
                    className="px-3 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                  >
                    Retry Loading
                  </button>
                </div>
              ) : breakdownData[mobileSheetSession.sessionId] && breakdownData[mobileSheetSession.sessionId].length > 0 ? (
                <div className="space-y-2.5">
                  {breakdownData[mobileSheetSession.sessionId].map((q, qIdx) => {
                    const questionKey = q.questionId || `q-${mobileSheetSession.sessionId}-${qIdx + 1}`;
                    const isQExpanded = expandedQuestionId === questionKey;
                    return (
                      <QuestionReviewCard
                        key={`sheet-bd-${mobileSheetSession.sessionId}-${questionKey}`}
                        q={q}
                        qIdx={qIdx}
                        sessionId={mobileSheetSession.sessionId}
                        isExpanded={isQExpanded}
                        onToggle={() => toggleQuestion(questionKey)}
                      />
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400 text-center py-6">
                  No question-level review available for this attempt.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Complete Question-by-Question Review Card Component with Nested Accordion ─
function QuestionReviewCard({
  q,
  qIdx,
  sessionId,
  isExpanded,
  onToggle,
}: {
  q: QuestionBreakdown;
  qIdx: number;
  sessionId: string;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const isCorrect = q.status === "correct" || q.isCorrect === true;
  const isIncorrect = q.status === "incorrect" || (q.isCorrect === false && q.selectedOptionIds.length > 0);
  const isSkipped = q.status === "skipped" || (q.selectedOptionIds.length === 0 && !isCorrect);

  const selectedKeys =
    q.selectedOptionKeys && q.selectedOptionKeys.length > 0
      ? q.selectedOptionKeys.join(", ")
      : null;
  const correctKeys =
    q.correctOptionKeys && q.correctOptionKeys.length > 0
      ? q.correctOptionKeys.join(", ")
      : null;

  return (
    <div
      className={`rounded-xl border transition-all text-xs overflow-hidden ${
        isExpanded
          ? isCorrect
            ? "border-emerald-500/40 bg-emerald-500/[0.03] dark:bg-emerald-950/20 shadow-sm"
            : isIncorrect
            ? "border-rose-500/40 bg-rose-500/[0.03] dark:bg-rose-950/20 shadow-sm"
            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 shadow-sm"
          : "border-slate-200/70 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/30 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/50 dark:hover:bg-slate-800/20"
      }`}
    >
      {/* ── Accordion Header (Clickable Trigger) ──────────────── */}
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-3 p-3 sm:p-3.5 text-left cursor-pointer transition-colors"
        aria-expanded={isExpanded}
      >
        {/* Left side: Question Pill, Status Badge & Brief Excerpt */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className="px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200/60 dark:border-slate-700/60 font-mono shrink-0">
            Question {q.questionNumber || qIdx + 1}
          </span>

          {isCorrect && (
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 shrink-0">
              <CheckCircle2 size={11} />
              <span className="hidden xs:inline">Correct</span>
            </span>
          )}
          {isIncorrect && (
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 shrink-0">
              <XCircle size={11} />
              <span className="hidden xs:inline">Incorrect</span>
            </span>
          )}
          {isSkipped && (
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full text-slate-500 dark:text-slate-400 bg-slate-500/10 border border-slate-500/20 shrink-0">
              <MinusCircle size={11} />
              <span className="hidden xs:inline">Skipped</span>
            </span>
          )}

          {/* Statement preview */}
          <span className="text-xs text-slate-600 dark:text-slate-300 truncate font-medium">
            {q.statement}
          </span>
        </div>

        {/* Right side: Marks, Time Spent & Chevron */}
        <div className="flex items-center gap-2.5 shrink-0 text-[10px] font-mono">
          <span className="text-slate-500 hidden sm:inline">
            Marks:{" "}
            <strong
              className={
                isCorrect
                  ? "text-emerald-500 dark:text-emerald-400"
                  : isIncorrect
                  ? "text-rose-500 dark:text-rose-400"
                  : "text-slate-400"
              }
            >
              {q.marksAwarded > 0 ? `+${q.marksAwarded}` : q.marksAwarded}
            </strong>
          </span>
          <span className="text-slate-400 hidden sm:inline">•</span>
          <span className="text-slate-400 hidden sm:inline">
            {q.timeSpentSeconds}s
          </span>

          <div className="p-1 rounded-md text-slate-400 hover:text-slate-200">
            {isExpanded ? (
              <ChevronDown size={14} className="text-indigo-500 dark:text-indigo-400 transition-transform" />
            ) : (
              <ChevronRight size={14} className="transition-transform" />
            )}
          </div>
        </div>
      </button>

      {/* ── Accordion Expanded Body ─────────────────────────── */}
      {isExpanded && (
        <div className="px-4 pb-4 pt-1 sm:px-5 sm:pb-5 border-t border-slate-100 dark:border-slate-800/80">
          {/* Question Statement */}
          <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-relaxed my-3.5">
            {q.statement}
          </div>

          {/* Options List */}
          <div className="space-y-2 mb-4">
            {q.options.map((opt) => {
              const isSelected = q.selectedOptionIds.includes(opt.id);
              const isOptionCorrect = Boolean(opt.isCorrect);

              let optionStyle =
                "border-slate-200/70 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/20 text-slate-700 dark:text-slate-300";
              let keyBadgeStyle = "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200";

              if (isSelected && isOptionCorrect) {
                // Selected AND Correct
                optionStyle =
                  "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 font-semibold ring-1 ring-emerald-500/30";
                keyBadgeStyle = "bg-emerald-600 text-white";
              } else if (isSelected && !isOptionCorrect) {
                // Selected AND Incorrect
                optionStyle =
                  "border-rose-500/40 bg-rose-500/10 text-rose-900 dark:text-rose-200 font-semibold ring-1 ring-rose-500/30";
                keyBadgeStyle = "bg-rose-600 text-white";
              } else if (!isSelected && isOptionCorrect) {
                // Not Selected BUT Correct
                optionStyle =
                  "border-emerald-500/30 bg-emerald-500/5 text-emerald-800 dark:text-emerald-300 font-medium";
                keyBadgeStyle =
                  "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30";
              }

              return (
                <div
                  key={`opt-${sessionId}-${q.questionId}-${opt.id}`}
                  className={`flex items-start justify-between gap-3 p-3 rounded-xl border transition-colors ${optionStyle}`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 text-[10px] font-black font-mono ${keyBadgeStyle}`}
                    >
                      {opt.optionKey}
                    </span>
                    <span className="text-xs leading-relaxed pt-0.5 break-words">
                      {opt.optionText}
                    </span>
                  </div>

                  {/* Status Tags on Right */}
                  <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                    {isSelected && (
                      <span
                        className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${
                          isOptionCorrect
                            ? "bg-emerald-500 text-white"
                            : "bg-rose-500 text-white"
                        }`}
                      >
                        Your Answer
                      </span>
                    )}
                    {isOptionCorrect && (
                      <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                        <CheckCircle2 size={10} />
                        Correct
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Answer Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-100/70 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800/60 text-[11px]">
            <div className="flex items-center gap-4">
              <span>
                <span className="text-slate-400 font-medium">Your Answer:</span>{" "}
                {selectedKeys ? (
                  <strong className={isCorrect ? "text-emerald-500" : "text-rose-500"}>
                    Option {selectedKeys}
                  </strong>
                ) : (
                  <span className="text-slate-400 italic">Not Answered</span>
                )}
              </span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span>
                <span className="text-slate-400 font-medium">Correct Answer:</span>{" "}
                <strong className="text-emerald-500 dark:text-emerald-400">
                  {correctKeys ? `Option ${correctKeys}` : "Unavailable"}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-1.5 font-bold">
              <span className="text-slate-400">Result:</span>
              <span
                className={
                  isCorrect
                    ? "text-emerald-500 dark:text-emerald-400"
                    : isIncorrect
                    ? "text-rose-500 dark:text-rose-400"
                    : "text-slate-400"
                }
              >
                {isCorrect ? "Correct" : isIncorrect ? "Incorrect" : "Skipped"}
              </span>
            </div>
          </div>

          {/* Explanation Block (if available) */}
          {q.explanation && (
            <div className="mt-3 p-3.5 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.04] dark:bg-indigo-950/20">
              <div className="flex items-center gap-1.5 text-indigo-500 dark:text-indigo-400 font-bold text-[11px] mb-1">
                <Sparkles size={12} />
                <span>Explanation</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {q.explanation}
              </p>
            </div>
          )}

          {/* Question Metadata Footer */}
          <div className="mt-3 flex items-center justify-between text-[10px] text-slate-400 font-mono pt-2 border-t border-slate-200/40 dark:border-slate-800/40">
            <span>
              Max Marks: <strong>{q.marks ?? 1}</strong>
              {q.negativeMarks !== undefined && Number(q.negativeMarks) > 0 ? (
                <> • Negative: <strong className="text-rose-500">-{q.negativeMarks}</strong></>
              ) : null}
            </span>
            <span>Time Spent: <strong>{q.timeSpentSeconds}s</strong></span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Polished Question Review Skeleton Component ──────────────────────────────
function QuestionReviewSkeleton({ sessionId }: { sessionId: string }) {
  return (
    <div className="space-y-2.5 py-1">
      {[1, 2, 3, 4].map((idx) => (
        <div
          key={`skeleton-bd-${sessionId}-${idx}`}
          className="rounded-xl border border-slate-200/60 dark:border-slate-800/60 bg-white/50 dark:bg-slate-900/20 p-3 sm:p-3.5 flex items-center justify-between gap-3 animate-pulse motion-reduce:animate-none"
        >
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <div className="w-8 h-5 rounded-md bg-slate-200 dark:bg-slate-800 shrink-0" />
            <div className="w-16 h-5 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
            <div className="w-1/2 h-4 rounded bg-slate-200/70 dark:bg-slate-800/70" />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-14 h-4 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="w-4 h-4 rounded bg-slate-200/50 dark:bg-slate-800/50" />
          </div>
        </div>
      ))}
    </div>
  );
}
