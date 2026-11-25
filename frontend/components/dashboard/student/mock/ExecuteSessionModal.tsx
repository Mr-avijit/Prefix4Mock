"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Play,
  Shuffle,
  Loader2,
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  ArrowRight,
  RotateCcw,
  MapPin,
  Search,
  X,
  Radio,
  Zap,
  Info,
  Check,
  Award,
  Layers,
  LayoutGrid,
  SlidersHorizontal,
  ExternalLink,
  Eye,
} from "lucide-react";
import WizardView from "@/components/dashboard/student/mock/WizardView";
import TrialExpiryModal from "@/components/subscription/TrialExpiryModal";

// ── Types & Interfaces ────────────────────────────────────────────────────────

export type TabCategory = "all" | "live" | "mocks" | "quizzes" | "customized";

export interface SessionItem {
  id: string;
  mock_code?: string;
  title: string;
  description?: string | null;
  session_type?: "mock" | "quiz" | string;
  mock_type?: "mock" | "quiz" | string;
  status: "live" | "scheduled" | "completed" | "draft" | string;
  duration_seconds?: number;
  est_duration_mins?: number;
  total_marks?: number | string;
  negative_marks?: number | string;
  starts_at?: string | null;
  scheduled_at?: string | null;
  ends_at?: string | null;
  quiz_venue?: string | null;
  venue?: string | null;
  target_role?: string;
  difficulty_level?: string;
  is_registered?: boolean;
  active_session_id?: string | null;
  requires_entry_key?: boolean;
  subjects?: { id: string; name: string } | null;
  classes?: { id: string; name: string } | null;
  [key: string]: any;
}

export interface ExecuteSessionModalProps {
  open?: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onClose?: () => void;
  role?: "student" | "aspirant";
  userRole?: "student" | "aspirant";
  initialTab?: TabCategory;
  onSessionStarted?: (sessionId: string) => void;
  onPracticeCreated?: (sessionId: string) => void;
}

// ── Main Component ───────────────────────────────────────────────────────────

export default function ExecuteSessionModal({
  open,
  isOpen,
  onOpenChange,
  onClose,
  role,
  userRole,
  initialTab = "all",
  onSessionStarted,
  onPracticeCreated,
}: ExecuteSessionModalProps) {
  const router = useRouter();
  const isModalOpen = open ?? isOpen ?? false;
  const activeRole: "student" | "aspirant" = role || userRole || "student";

  // Active navigation tab
  const [activeTab, setActiveTab] = useState<TabCategory>(initialTab);

  // Discovery data state
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Search & Filter Toolbar state
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<"all" | "mock" | "quiz">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "live" | "scheduled" | "completed">("all");

  // In-flight Action States
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [showExpiryModal, setShowExpiryModal] = useState(false);
  const [isQuotaLocked, setIsQuotaLocked] = useState(false);

  // Customized Practice (Open Mock) Wizard State
  const [customSessionId, setCustomSessionId] = useState<string | null>(null);
  const [initializingWizard, setInitializingWizard] = useState<boolean>(false);

  // Modal close handler
  const handleClose = useCallback(() => {
    setErrorMsg(null);
    onOpenChange?.(false);
    onClose?.();
  }, [onOpenChange, onClose]);

  // Keyboard navigation: Escape key closes modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isModalOpen) {
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isModalOpen, handleClose]);

  // Sync initial tab when modal opens
  useEffect(() => {
    if (isModalOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isModalOpen, initialTab]);

  // ── Fetch Discovery Feed ───────────────────────────────────────────────────

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/student/mocks/available?session_type=all&status=all");
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || errJson.error || "Failed to load assessment sessions");
      }
      const data = await res.json();
      const list: SessionItem[] = data.data?.mocks || data.mocks || [];
      setSessions(list);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load available sessions. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch data when modal opens
  useEffect(() => {
    if (isModalOpen) {
      fetchSessions();
    }
  }, [isModalOpen, fetchSessions]);

  // ── Tab & Toolbar Filtering Logic ──────────────────────────────────────────

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      const rawType = (s.session_type || s.mock_type || "").toLowerCase();
      const isQuiz = rawType === "quiz";
      const isMock = rawType === "mock" || rawType === "full_length" || !isQuiz;
      const sessionStatus = (s.status || "").toLowerCase();
      const isLive = sessionStatus === "live";
      const isScheduled = sessionStatus === "scheduled";
      const isCompleted = sessionStatus === "completed";

      // 1. Navigation Tab Category
      if (activeTab === "live" && !isLive) return false;
      if (activeTab === "mocks" && !isMock) return false;
      if (activeTab === "quizzes" && !isQuiz) return false;

      // 2. Toolbar Type Filter Dropdown
      if (typeFilter === "mock" && !isMock) return false;
      if (typeFilter === "quiz" && !isQuiz) return false;

      // 3. Toolbar Status Filter Dropdown
      if (statusFilter === "live" && !isLive) return false;
      if (statusFilter === "scheduled" && !isScheduled) return false;
      if (statusFilter === "completed" && !isCompleted) return false;

      // 4. Search Query Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const titleMatch = (s.title || "").toLowerCase().includes(q);
        const codeMatch = (s.mock_code || "").toLowerCase().includes(q);
        const descMatch = (s.description || "").toLowerCase().includes(q);
        const subMatch = (s.subjects?.name || "").toLowerCase().includes(q);
        const venueMatch = (s.quiz_venue || s.venue || "").toLowerCase().includes(q);
        if (!titleMatch && !codeMatch && !descMatch && !subMatch && !venueMatch) return false;
      }

      return true;
    });
  }, [sessions, activeTab, typeFilter, statusFilter, searchQuery]);

  // Dynamic Tab Counters
  const tabCounts = useMemo(() => {
    let liveCount = 0;
    let mockCount = 0;
    let quizCount = 0;

    sessions.forEach((s) => {
      const rawType = (s.session_type || s.mock_type || "").toLowerCase();
      const isQuiz = rawType === "quiz";
      const isLive = (s.status || "").toLowerCase() === "live";

      if (isLive) liveCount++;
      if (isQuiz) quizCount++;
      else mockCount++;
    });

    return {
      all: sessions.length,
      live: liveCount,
      mocks: mockCount,
      quizzes: quizCount,
    };
  }, [sessions]);

  // ── PREVIEW-FIRST ASSESSMENT WORKFLOW ACTIONS ─────────────────────────────

  /**
   * Action A: Preview Existing Session
   * Directly navigates to the dedicated Assessment Preview Page without starting an attempt.
   */
  const handleOpenPreview = (session: SessionItem) => {
    setPreviewingId(session.id);
    handleClose();
    router.push(`/${activeRole}/mocks/${session.id}`);
  };

  /**
   * Action B: Register for Assessment
   * 1. Calls existing registration API.
   * 2. Confirms registration state.
   * 3. DOES NOT start or join attempt automatically.
   * 4. Navigates immediately to dedicated Preview Page.
   */
  const handleRegisterAndPreview = async (session: SessionItem) => {
    setRegisteringId(session.id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/student/mocks/${session.id}/register`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 402 || data.trialExpired || data.quotaExhausted) {
        setIsQuotaLocked(data.quotaExhausted || data.code === "TRIAL_QUOTA_LOCKED");
        setShowExpiryModal(true);
        setRegisteringId(null);
        return;
      }

      if (!res.ok) {
        throw new Error(data.message || data.error || "Failed to register for session");
      }

      // Update local state
      setSessions((prev) =>
        prev.map((s) => (s.id === session.id ? { ...s, is_registered: true } : s))
      );

      // Navigate to Preview Page (Preview-First Assessment Workflow)
      handleClose();
      router.push(`/${activeRole}/mocks/${session.id}`);
    } catch (err: any) {
      setErrorMsg(err.message || "Registration failed. Please try again.");
    } finally {
      setRegisteringId(null);
    }
  };

  /**
   * Action C: Resume Active Attempt
   * Directly restores existing ongoing test session.
   */
  const handleResumeAttempt = (sessionId: string) => {
    handleClose();
    router.push(`/${activeRole}/dashboard/execute/${sessionId}`);
  };

  /**
   * Action D: Initialize Customized Practice Session
   */
  const handleInitializePractice = async () => {
    setInitializingWizard(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/student/mocks/open/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message || body.error || "Failed to initialize custom practice session.");
      }

      const sid =
        body.sessionId ||
        body.data?.sessionId ||
        body.data?.session?.id;

      if (!sid) {
        throw new Error("Session ID missing from response.");
      }

      setCustomSessionId(sid);
      onPracticeCreated?.(sid);
    } catch (err: any) {
      setErrorMsg(err.message || "Unable to initialize practice wizard.");
    } finally {
      setInitializingWizard(false);
    }
  };

  // If modal is not open, do not render
  if (!isModalOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="execute-session-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 md:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
    >
      {/* ── Modal Outer Container (1200–1250px Desktop, Deep Navy in Dark, Clean Surface in Light) ── */}
      <div className="relative w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-[1240px] bg-white dark:bg-[#070D1C] border-0 sm:border border-slate-200 dark:border-[#1C2B4A] sm:rounded-[22px] shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-[#F8FAFC] transition-colors select-none">
        
        {/* ── A. Modern Header (Light Slate / Deep Navy #0A1022) ───────────────────────── */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#1C2B4A] px-5 sm:px-7 py-4 sm:py-5 bg-slate-50/90 dark:bg-[#0A1022] shrink-0">
          <div className="flex items-center gap-3.5">
            {/* Purple Circular Play Icon */}
            <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-[#4F35E8] to-[#6945F5] shadow-lg shadow-indigo-600/30 flex items-center justify-center shrink-0">
              <Play className="w-5 h-5 text-white fill-white translate-x-0.5" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2
                  id="execute-session-title"
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-[#F8FAFC] tracking-tight font-sans truncate"
                >
                  Execute Assessment Session
                </h2>
                {/* Portal Badge */}
                <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-purple-300 dark:border-purple-500/40 bg-purple-50 dark:bg-purple-500/10 text-purple-700 dark:text-purple-300 shrink-0">
                  {activeRole === "aspirant" ? "Aspirant Portal" : "Student Portal"}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#A1AEC5] mt-1 truncate hidden sm:block">
                Launch live exams, join in-venue quizzes, or configure customized practice sessions.
              </p>
            </div>
          </div>

          {/* Modern Close Button */}
          <button
            onClick={handleClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#111A30] dark:hover:bg-[#151F3D] border border-slate-200 dark:border-[#1C2B4A] text-slate-600 hover:text-slate-900 dark:text-[#A1AEC5] dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* ── B. Horizontal Navigation Tabs (Light Slate / Deep Navy #0A1022) ─────────── */}
        <div className="flex items-center gap-2 px-5 sm:px-7 py-3 bg-slate-50/90 dark:bg-[#0A1022] border-b border-slate-200 dark:border-[#1C2B4A] overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden shrink-0">
          {[
            { id: "all", label: "All Sessions", count: tabCounts.all, icon: Layers },
            { id: "live", label: "Live Now", count: tabCounts.live, icon: Radio, isLive: true },
            { id: "mocks", label: "Mock Tests", count: tabCounts.mocks, icon: BookOpen },
            { id: "quizzes", label: "Quizzes", count: tabCounts.quizzes, icon: Zap },
            { id: "customized", label: "Customized Practice", count: null, icon: SlidersHorizontal },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id as TabCategory);
                  setErrorMsg(null);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-[#4F35E8] hover:bg-[#432ec7] text-white shadow-md shadow-indigo-600/20 border border-indigo-500/30"
                    : "bg-white dark:bg-[#111A30] hover:bg-slate-100 dark:hover:bg-[#151F3D] text-slate-600 dark:text-[#A1AEC5] hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-[#1C2B4A]/60"
                }`}
              >
                <Icon size={14} className={isActive ? "text-white" : "text-slate-400 dark:text-[#71819D]"} />
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 dark:bg-[#0E1830] text-slate-600 dark:text-[#71819D] border border-slate-200 dark:border-[#1C2B4A]/40"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.isLive && tab.count > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10DCA0] animate-pulse ml-0.5" />
                )}
              </button>
            );
          })}
        </div>

        {/* ── C. Search & Filter Toolbar (Tabs 1-4) ───────────────────────── */}
        {activeTab !== "customized" && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 sm:px-7 py-3 bg-white dark:bg-[#070D1C] border-b border-slate-200 dark:border-[#1C2B4A] shrink-0">
            {/* Search Input */}
            <div className="relative w-full sm:w-84">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#71819D]" />
              <input
                type="text"
                placeholder="Search sessions by title, subject or venue..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#0A1022] border border-slate-200 dark:border-[#1C2B4A] rounded-xl pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder-[#71819D] focus:border-[#4F35E8] focus:ring-1 focus:ring-[#4F35E8]/30 focus:outline-none transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:text-[#71819D] dark:hover:text-white"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Filter Dropdowns & Refresh */}
            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              {/* All Types Filter */}
              <div className="relative">
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as any)}
                  aria-label="Filter by session type"
                  className="bg-slate-50 dark:bg-[#0A1022] border border-slate-200 dark:border-[#1C2B4A] rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-[#A1AEC5] focus:border-[#4F35E8] focus:outline-none cursor-pointer appearance-none pr-7"
                >
                  <option value="all">All Types</option>
                  <option value="mock">Mock Tests</option>
                  <option value="quiz">Quizzes</option>
                </select>
                <LayoutGrid size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#71819D] pointer-events-none" />
              </div>

              {/* All Status Filter */}
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  aria-label="Filter by session status"
                  className="bg-slate-50 dark:bg-[#0A1022] border border-slate-200 dark:border-[#1C2B4A] rounded-xl px-3 py-2 text-xs text-slate-700 dark:text-[#A1AEC5] focus:border-[#4F35E8] focus:outline-none cursor-pointer appearance-none pr-7"
                >
                  <option value="all">All Status</option>
                  <option value="live">Live Now</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="completed">Completed</option>
                </select>
                <Clock size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#71819D] pointer-events-none" />
              </div>

              {/* Refresh Button */}
              <button
                onClick={fetchSessions}
                disabled={loading}
                title="Refresh sessions list"
                className="p-2 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-[#0A1022] dark:hover:bg-[#111A30] text-slate-600 hover:text-slate-900 dark:text-[#A1AEC5] dark:hover:text-white border border-slate-200 dark:border-[#1C2B4A] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw size={14} className={loading ? "animate-spin text-[#4F35E8]" : ""} />
              </button>
            </div>
          </div>
        )}

        {/* ── Global Error Banner ─────────────────────────────────────────── */}
        {errorMsg && (
          <div className="bg-[#FB456B]/10 border-b border-[#FB456B]/20 px-5 sm:px-7 py-2.5 flex items-center justify-between gap-3 text-xs text-[#FB456B] dark:text-[#FDA4AF] font-medium shrink-0">
            <div className="flex items-center gap-2">
              <AlertCircle size={14} className="shrink-0 text-[#FB456B]" />
              <span>{errorMsg}</span>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-slate-500 hover:text-slate-900 dark:text-[#FDA4AF] dark:hover:text-white cursor-pointer">
              ✕
            </button>
          </div>
        )}

        {/* ── D. Content Body with NO VISIBLE SCROLLBAR ───────────────────── */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 bg-slate-50/50 dark:bg-[#070D1C] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          
          {/* TABS 1, 2, 3, 4: Sessions List */}
          {activeTab !== "customized" && (
            <>
              {loading ? (
                <div className="py-24 flex flex-col items-center justify-center space-y-3">
                  <Loader2 size={30} className="animate-spin text-[#4F35E8]" />
                  <p className="text-xs font-semibold text-slate-600 dark:text-[#A1AEC5] tracking-wide">
                    Loading available sessions...
                  </p>
                </div>
              ) : filteredSessions.length > 0 ? (
                <div className="space-y-3 pb-2">
                  {filteredSessions.map((session, idx) => {
                    const rawType = (session.session_type || session.mock_type || "").toLowerCase();
                    const isQuiz = rawType === "quiz";
                    const isLive = (session.status || "").toLowerCase() === "live";
                    const isScheduled = (session.status || "").toLowerCase() === "scheduled";
                    const isCompleted = (session.status || "").toLowerCase() === "completed";

                    const durationMins =
                      session.est_duration_mins ||
                      (session.duration_seconds ? Math.round(session.duration_seconds / 60) : 60);

                    const totalMarks = session.total_marks ? Number(session.total_marks).toFixed(0) : "1";
                    const negativeMarks = session.negative_marks ? Number(session.negative_marks).toFixed(2) : "0.00";

                    // Format scheduled date e.g. "13 Nov, 15:47"
                    const formattedDate = session.starts_at
                      ? new Date(session.starts_at).toLocaleDateString([], {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                        })
                      : "Flexible Slot";

                    const hasActiveAttempt = Boolean(session.active_session_id);
                    const isCardRegistered = Boolean(session.is_registered);

                    return (
                      <div
                        key={session.id}
                        className={`border rounded-xl p-4 sm:p-5 transition-all duration-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 group shadow-sm ${
                          idx === 1
                            ? "border-[#6945F5] bg-purple-50/50 dark:bg-[#151F3D] shadow-[0_0_20px_rgba(105,69,245,0.12)]"
                            : "border-slate-200 dark:border-[#1C2B4A] bg-white dark:bg-[#0E1830] hover:bg-slate-50 dark:hover:bg-[#151F3D] hover:border-purple-300 dark:hover:border-[#6945F5] hover:shadow-[0_0_20px_rgba(105,69,245,0.10)]"
                        }`}
                      >
                        {/* Left Side: Assessment Icon Square Container */}
                        <div className="flex items-start sm:items-center gap-4 flex-1 min-w-0">
                          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-[#070D1C] border border-slate-200 dark:border-[#1C2B4A] group-hover:border-[#6945F5]/40 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0 transition-colors shadow-inner">
                            {isQuiz ? <Zap size={20} className="text-purple-600 dark:text-[#A855F7]" /> : <BookOpen size={20} className="text-indigo-600 dark:text-[#6366F1]" />}
                          </div>

                          {/* Middle Column: Badges, Title, Metadata */}
                          <div className="space-y-1.5 flex-1 min-w-0">
                            {/* Badges Row */}
                            <div className="flex flex-wrap items-center gap-2">
                              {/* Session Type Badge */}
                              <span
                                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                                  isQuiz
                                    ? "bg-purple-100 text-purple-700 border-purple-200 dark:bg-[#1E294B] dark:text-[#C4B5FD] dark:border-[#2B3E6E]"
                                    : "bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-[#1E294B] dark:text-[#7DD3FC] dark:border-[#2B3E6E]"
                                }`}
                              >
                                {isQuiz ? "QUIZ SESSION" : "MOCK TEST"}
                              </span>

                              {/* Status Badge */}
                              {isLive ? (
                                <span className="bg-emerald-100 text-emerald-700 border border-emerald-300 dark:bg-[#0D2E26] dark:text-[#10DCA0] dark:border-[#165846] text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded flex items-center gap-1.5">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#10DCA0] animate-pulse" />
                                  LIVE NOW
                                </span>
                              ) : isScheduled ? (
                                <span className="bg-sky-100 text-sky-700 border border-sky-200 dark:bg-[#1E294B] dark:text-[#38BDF8] dark:border-[#2B3E6E] text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                                  SCHEDULED
                                </span>
                              ) : (
                                <span className="bg-slate-100 text-slate-600 border border-slate-200 dark:bg-[#111A30] dark:text-[#71819D] dark:border-[#1C2B4A] text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                                  COMPLETED
                                </span>
                              )}

                              {/* Registration Badge */}
                              {isCardRegistered && (
                                <span className="bg-emerald-100 text-emerald-700 border border-emerald-300 dark:bg-[#0D2E26] dark:text-[#10DCA0] dark:border-[#165846] text-[10px] font-semibold px-2 py-0.5 rounded flex items-center gap-1">
                                  <CheckCircle2 size={11} className="text-emerald-600 dark:text-[#10DCA0]" /> Registered
                                </span>
                              )}
                            </div>

                            {/* Session Title */}
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F8FAFC] group-hover:text-indigo-600 dark:group-hover:text-white transition-colors tracking-tight truncate">
                              {session.title}
                            </h3>

                            {/* Metadata Row */}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-[#A1AEC5]">
                              <span className="flex items-center gap-1">
                                <Clock size={12} className="text-slate-400 dark:text-[#71819D]" />
                                <span className="font-medium font-mono text-slate-700 dark:text-slate-300">{durationMins} Mins</span>
                              </span>

                              <span className="flex items-center gap-1">
                                <Award size={12} className="text-slate-400 dark:text-[#71819D]" />
                                <span>Marks: {totalMarks}</span>
                              </span>

                              <span className="text-[#FB456B] font-medium font-mono flex items-center gap-1">
                                <AlertCircle size={11} />
                                -{negativeMarks} Neg
                              </span>

                              <span className="flex items-center gap-1">
                                <Calendar size={12} className="text-slate-400 dark:text-[#71819D]" />
                                <span>{formattedDate}</span>
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Right Column: Info Details Icon + Purple Preview Action Button */}
                        <div className="sm:shrink-0 flex items-center gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200 dark:border-[#1C2B4A] justify-end">
                          {/* Details Button ⓘ */}
                          <button
                            type="button"
                            onClick={() => handleOpenPreview(session)}
                            title="View assessment details and guidelines"
                            className="w-8 h-8 rounded-full border border-slate-200 dark:border-[#1C2B4A] bg-white dark:bg-[#070D1C] hover:bg-slate-100 dark:hover:bg-[#111A30] text-slate-500 dark:text-[#71819D] hover:text-slate-900 dark:hover:text-white hover:border-[#6945F5] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                          >
                            <Info size={15} />
                          </button>

                          {/* ── PREVIEW-FIRST HERO ACTION BUTTON ── */}
                          {hasActiveAttempt ? (
                            // State: Active attempt exists -> Resume Attempt
                            <button
                              onClick={() => handleResumeAttempt(session.active_session_id!)}
                              className="h-9 px-4 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-white text-xs font-bold transition-all shadow-md shadow-amber-500/20 flex items-center gap-1.5 cursor-pointer shrink-0"
                            >
                              <RotateCcw size={13} />
                              <span>Resume Assessment</span>
                            </button>
                          ) : isCardRegistered ? (
                            // State: Already Registered -> Purple "Preview →" Button (Matches Reference)
                            <button
                              onClick={() => handleOpenPreview(session)}
                              disabled={previewingId === session.id}
                              className="h-9 px-4 rounded-lg bg-[#4F35E8] hover:bg-[#5b3ce8] text-white text-xs font-bold transition-all shadow-md shadow-indigo-600/20 flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                            >
                              {previewingId === session.id ? (
                                <>
                                  <Loader2 size={13} className="animate-spin" />
                                  <span>Loading...</span>
                                </>
                              ) : (
                                <>
                                  <Eye size={13} />
                                  <span>Preview</span>
                                  <ArrowRight size={13} />
                                </>
                              )}
                            </button>
                          ) : !isCompleted ? (
                            // State: Not Registered -> "Register →" (Calls registration API, then navigates to Preview Page)
                            <button
                              onClick={() => handleRegisterAndPreview(session)}
                              disabled={registeringId === session.id}
                              className="h-9 px-4 rounded-lg bg-[#4F35E8] hover:bg-[#5b3ce8] text-white text-xs font-bold transition-all shadow-md shadow-indigo-600/20 flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                            >
                              {registeringId === session.id ? (
                                <>
                                  <Loader2 size={13} className="animate-spin" />
                                  <span>Registering...</span>
                                </>
                              ) : (
                                <>
                                  <span>Register</span>
                                  <ArrowRight size={13} />
                                </>
                              )}
                            </button>
                          ) : (
                            // State: Completed / Closed
                            <button
                              disabled
                              className="h-9 px-3.5 rounded-lg bg-slate-100 dark:bg-[#111A30] text-slate-400 dark:text-[#71819D] border border-slate-200 dark:border-[#1C2B4A] text-xs font-semibold cursor-not-allowed shrink-0"
                            >
                              Completed
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Empty State */
                <div className="py-20 text-center space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] flex items-center justify-center mx-auto text-slate-500 dark:text-[#71819D]">
                    <BookOpen size={20} />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">No assessment sessions found</h4>
                  <p className="text-xs text-slate-500 dark:text-[#A1AEC5] max-w-sm mx-auto leading-relaxed">
                    There are no sessions currently matching your selected filters. Try adjusting your search query or switch to another tab.
                  </p>
                  {(searchQuery || typeFilter !== "all" || statusFilter !== "all") && (
                    <button
                      onClick={() => {
                        setSearchQuery("");
                        setTypeFilter("all");
                        setStatusFilter("all");
                      }}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#111A30] dark:hover:bg-[#151F3D] text-xs font-semibold text-slate-800 dark:text-[#F8FAFC] border border-slate-200 dark:border-[#1C2B4A] rounded-xl transition-colors cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB 5: Customized Practice (Open Mock) */}
          {activeTab === "customized" && (
            <div className="p-4 sm:p-6 space-y-6">
              {customSessionId ? (
                /* Inline 6-Step Practice Wizard */
                <div className="bg-white dark:bg-[#0A1022] border border-slate-200 dark:border-[#1C2B4A] rounded-2xl p-6 shadow-xl">
                  <WizardView
                    sessionId={customSessionId}
                    userRole={activeRole}
                    onClose={() => setCustomSessionId(null)}
                    onComplete={() => {
                      handleClose();
                      router.push(`/${activeRole}/dashboard/execute/${customSessionId}`);
                    }}
                  />
                </div>
              ) : (
                /* Feature Parameter Overview & Launcher */
                <div className="max-w-xl mx-auto text-center py-8 space-y-6">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#4F35E8]/20 to-[#6945F5]/30 border border-[#6945F5]/40 flex items-center justify-center mx-auto shadow-xl text-purple-600 dark:text-purple-400">
                    <SlidersHorizontal size={28} />
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                      Customized Practice Examination
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#A1AEC5] leading-relaxed max-w-md mx-auto">
                      Generate an individualized test session tailored to your target subjects, language, and difficulty level through our 6-step setup wizard.
                    </p>
                  </div>

                  {/* 4 Feature Parameter Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
                    <div className="bg-white dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] rounded-xl p-3.5 space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-400 dark:text-[#71819D] uppercase block">Questions</span>
                      <span className="text-base font-bold font-mono text-slate-900 dark:text-white">30 Qs</span>
                    </div>

                    <div className="bg-white dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] rounded-xl p-3.5 space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-400 dark:text-[#71819D] uppercase block">Duration</span>
                      <span className="text-base font-bold font-mono text-slate-900 dark:text-white">45 Mins</span>
                    </div>

                    <div className="bg-white dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] rounded-xl p-3.5 space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-400 dark:text-[#71819D] uppercase block">Marking</span>
                      <span className="text-base font-bold font-mono text-[#10DCA0]">+1.00 Marks</span>
                    </div>

                    <div className="bg-white dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] rounded-xl p-3.5 space-y-0.5">
                      <span className="text-[10px] font-bold text-slate-400 dark:text-[#71819D] uppercase block">Negative</span>
                      <span className="text-base font-bold font-mono text-[#FB456B]">-0.25 Neg</span>
                    </div>
                  </div>

                  {/* Wizard Launcher CTA */}
                  <button
                    onClick={handleInitializePractice}
                    disabled={initializingWizard}
                    className="w-full sm:w-auto px-8 py-3 bg-[#4F35E8] hover:bg-[#6945F5] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/30 transition-all cursor-pointer mx-auto disabled:opacity-50"
                  >
                    {initializingWizard ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Initializing Wizard...</span>
                      </>
                    ) : (
                      <>
                        <SlidersHorizontal size={16} />
                        <span>Start Practice Wizard</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

        </div>

        {/* ── E. Fixed Footer (Light Slate / Deep Navy #0A1022) ─────────────────────────── */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 sm:px-7 py-4 bg-slate-50/90 dark:bg-[#0A1022] border-t border-slate-200 dark:border-[#1C2B4A] shrink-0">
          {/* Left: Green Live Status Indicator & Count */}
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-[#A1AEC5]">
            <span className="w-2 h-2 rounded-full bg-[#10DCA0] animate-pulse" />
            <span>
              Showing {filteredSessions.length} eligible {filteredSessions.length === 1 ? "session" : "sessions"}
            </span>
          </div>

          {/* Right: Open Dedicated Sessions Hub */}
          <button
            onClick={() => {
              handleClose();
              router.push(`/${activeRole}/mocks`);
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-[#111A30] hover:bg-slate-100 dark:hover:bg-[#151F3D] border border-slate-200 dark:border-[#1C2B4A] text-xs font-semibold text-slate-700 dark:text-[#A1AEC5] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <span>Open Dedicated Sessions Hub</span>
            <ExternalLink size={13} />
          </button>
        </div>

      </div>

      {/* Trial Expiry / Quota Lock Notification Modal */}
      <TrialExpiryModal
        isOpen={showExpiryModal}
        onClose={() => setShowExpiryModal(false)}
        role={activeRole}
        isQuotaLocked={isQuotaLocked}
      />
    </div>
  );
}
