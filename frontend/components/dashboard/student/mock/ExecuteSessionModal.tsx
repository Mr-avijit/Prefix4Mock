"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Play,
  Shuffle,
  Loader2,
  AlertCircle,
  BookOpen,
  Key,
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
  FileText,
} from "lucide-react";
import WizardView from "@/components/dashboard/student/mock/WizardView";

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

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState<string>("" );
  const [subjectFilter, setSubjectFilter] = useState<string>("all");

  // In-flight Action States
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const [startingSessionId, setStartingSessionId] = useState<string | null>(null);
  const [startingStatusText, setStartingStatusText] = useState<string>("Preparing session...");

  // Quiz Entry Key State
  const [selectedQuizForEntry, setSelectedQuizForEntry] = useState<SessionItem | null>(null);
  const [entryKeyInput, setEntryKeyInput] = useState<string>("");
  const [keyError, setKeyError] = useState<string | null>(null);
  const [keyLocked, setKeyLocked] = useState<boolean>(false);
  const [verifyingKey, setVerifyingKey] = useState<boolean>(false);

  // Customized Practice (Open Mock) Wizard State
  const [customSessionId, setCustomSessionId] = useState<string | null>(null);
  const [initializingWizard, setInitializingWizard] = useState<boolean>(false);

  // Pre-Exam Session Details Dialog State
  const [selectedSessionForDetails, setSelectedSessionForDetails] = useState<SessionItem | null>(null);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [sessionDetailsData, setSessionDetailsData] = useState<any>(null);

  const handleViewDetails = async (session: SessionItem) => {
    setSelectedSessionForDetails(session);
    setLoadingDetails(true);
    try {
      const res = await fetch(`/api/student/mocks/${session.id}/details`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && (data.session || data.data?.session)) {
        setSessionDetailsData(data.session || data.data?.session);
      } else {
        setSessionDetailsData(session);
      }
    } catch {
      setSessionDetailsData(session);
    } finally {
      setLoadingDetails(false);
    }
  };

  // Modal close handler
  const handleClose = useCallback(() => {
    setSelectedQuizForEntry(null);
    setSelectedSessionForDetails(null);
    setSessionDetailsData(null);
    setEntryKeyInput("");
    setKeyError(null);
    setErrorMsg(null);
    onOpenChange?.(false);
    onClose?.();
  }, [onOpenChange, onClose]);

  // Keyboard navigation: Escape key closes modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isModalOpen) {
        if (selectedQuizForEntry) {
          setSelectedQuizForEntry(null);
        } else if (selectedSessionForDetails) {
          setSelectedSessionForDetails(null);
          setSessionDetailsData(null);
        } else {
          handleClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isModalOpen, selectedQuizForEntry, selectedSessionForDetails, handleClose]);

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

  // ── Tab Filtering Logic ───────────────────────────────────────────────────

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    sessions.forEach((s) => {
      const subName = s.subjects?.name || s.subject || (typeof s.subject_name === "string" ? s.subject_name : null);
      if (subName) set.add(subName);
    });
    return Array.from(set).sort();
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      const rawType = (s.session_type || s.mock_type || "").toLowerCase();
      const isQuiz = rawType === "quiz";
      const isMock = rawType === "mock" || rawType === "full_length" || !isQuiz;
      const isLive = (s.status || "").toLowerCase() === "live";

      // 1. Tab category filter
      if (activeTab === "live" && !isLive) return false;
      if (activeTab === "mocks" && !isMock) return false;
      if (activeTab === "quizzes" && !isQuiz) return false;

      // 2. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const titleMatch = (s.title || "").toLowerCase().includes(q);
        const descMatch = (s.description || "").toLowerCase().includes(q);
        const subMatch = (s.subjects?.name || "").toLowerCase().includes(q);
        const venueMatch = (s.quiz_venue || s.venue || "").toLowerCase().includes(q);
        if (!titleMatch && !descMatch && !subMatch && !venueMatch) return false;
      }

      // 3. Subject filter
      if (subjectFilter !== "all") {
        const subName = s.subjects?.name || s.subject || s.subject_name;
        if (subName !== subjectFilter) return false;
      }

      return true;
    });
  }, [sessions, activeTab, searchQuery, subjectFilter]);

  // Tab counters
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

  // ── Action Handlers ────────────────────────────────────────────────────────

  // 1. Pre-register for scheduled Mock session
  const handleRegister = async (mockId: string) => {
    setRegisteringId(mockId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/student/mocks/${mockId}/register`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || data.error || "Failed to register for session");
      }
      setSessions((prev) =>
        prev.map((s) => (s.id === mockId ? { ...s, is_registered: true } : s))
      );
    } catch (err: any) {
      setErrorMsg(err.message || "Registration failed. Please try again.");
    } finally {
      setRegisteringId(null);
    }
  };

  // 2. Start Mock Assessment (Direct)
  const handleStartMock = async (mockId: string) => {
    setStartingSessionId(mockId);
    setStartingStatusText("Verifying session authorization...");
    setErrorMsg(null);

    try {
      // Auto-register if not yet registered
      const targetSession = sessions.find((s) => s.id === mockId);
      if (targetSession && !targetSession.is_registered) {
        setStartingStatusText("Auto-registering for mock exam...");
        const regRes = await fetch(`/api/student/mocks/${mockId}/register`, { method: "POST" });
        if (!regRes.ok) {
          const regData = await regRes.json().catch(() => ({}));
          throw new Error(regData.message || regData.error || "Failed to complete session registration.");
        }
        setSessions((prev) => prev.map((s) => (s.id === mockId ? { ...s, is_registered: true } : s)));
      }

      setStartingStatusText("Launching assessment player...");
      const res = await fetch("/api/student/mocks/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mockId }),
      });

      const body = await res.json().catch(() => ({}));

      // Active attempt conflict resolution (409)
      if (res.status === 409 && (body.sessionId || body.data?.session?.id)) {
        const activeId = body.sessionId || body.data?.session?.id;
        setStartingStatusText("Restoring your active session...");
        await new Promise((r) => setTimeout(r, 300));
        handleClose();
        router.push(`/${activeRole}/dashboard/execute/${activeId}`);
        return;
      }

      if (!res.ok) {
        throw new Error(body.message || body.error || "Failed to start assessment.");
      }

      const activeId = body.session?.id || body.data?.session?.id;
      onSessionStarted?.(activeId);
      handleClose();
      router.push(`/${activeRole}/dashboard/execute/${activeId}`);
    } catch (err: any) {
      setErrorMsg(err.message || "Unable to start mock exam.");
      setStartingSessionId(null);
    }
  };

  // 3. Start Quiz with 4-character Entry Key
  const handleStartQuizWithKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuizForEntry) return;

    const trimmedKey = entryKeyInput.trim().toUpperCase();
    if (trimmedKey.length !== 4) {
      setKeyError("Entry Key must be exactly 4 uppercase alphanumeric characters.");
      return;
    }

    setVerifyingKey(true);
    setKeyError(null);

    try {
      const res = await fetch("/api/student/mocks/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mockId: selectedQuizForEntry.id,
          entryKey: trimmedKey,
        }),
      });

      const body = await res.json().catch(() => ({}));

      // Lockout handling (429)
      if (res.status === 429) {
        setKeyLocked(true);
        setKeyError(body.error || "Too many failed attempts. Entry temporarily locked for 15 minutes.");
        setVerifyingKey(false);
        return;
      }

      // Invalid Key handling (403)
      if (res.status === 403) {
        setKeyError(body.error || "Invalid Entry Key. Please verify with the instructor and try again.");
        setVerifyingKey(false);
        return;
      }

      // Active attempt conflict (409)
      if (res.status === 409 && (body.sessionId || body.data?.session?.id)) {
        const activeId = body.sessionId || body.data?.session?.id;
        setSelectedQuizForEntry(null);
        handleClose();
        router.push(`/${activeRole}/dashboard/execute/${activeId}`);
        return;
      }

      if (!res.ok) {
        throw new Error(body.error || body.message || "Failed to verify entry key");
      }

      const activeId = body.session?.id || body.data?.session?.id;
      onSessionStarted?.(activeId);
      setSelectedQuizForEntry(null);
      handleClose();
      router.push(`/${activeRole}/dashboard/execute/${activeId}`);
    } catch (err: any) {
      setKeyError(err.message || "An unexpected error occurred during verification.");
      setVerifyingKey(false);
    }
  };

  // 4. Initialize Customized Practice Session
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

  // Single-action pending lock
  const isActionPending = Boolean(
    startingSessionId ||
    registeringId ||
    initializingWizard ||
    verifyingKey ||
    loadingDetails
  );

  // If modal is not open, do not render
  if (!isModalOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="execute-session-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 md:p-6 bg-[#080D18]/80 animate-in fade-in duration-150"
    >
      {/* ── Modal Outer Container (1000–1100px desktop, solid surfaces, 1px subtle borders) ── */}
      <div className="relative w-full h-full sm:h-auto sm:max-h-[88vh] sm:max-w-[1080px] bg-[#101827] border-0 sm:border sm:border-[#263449] sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#F1F5F9] transition-all select-none">
        
        {/* ── A. Modern Header ────────────────────────────────────────────── */}
        <div className="flex items-center justify-between border-b border-[#263449] px-5 sm:px-6 py-4 bg-[#101827] shrink-0">
          <div className="flex items-center gap-3">
            {/* Assessment Icon Surface */}
            <div className="w-10 h-10 rounded-xl bg-[#151F30] border border-[#263449] flex items-center justify-center shadow-inner shrink-0">
              <Play className="w-4 h-4 text-[#6366F1] fill-[#6366F1]" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2
                  id="execute-session-title"
                  className="text-base sm:text-lg font-bold text-[#F1F5F9] tracking-tight font-sans truncate"
                >
                  Execute Assessment Session
                </h2>
                {/* Role Badge */}
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#151F30] text-[#94A3B8] border border-[#263449] shrink-0">
                  {activeRole === "aspirant" ? "Aspirant Portal" : "Student Portal"}
                </span>
              </div>
              <p className="text-xs text-[#94A3B8] mt-0.5 truncate hidden sm:block">
                Launch live exams, join in-venue quizzes, or configure customized practice sessions.
              </p>
            </div>
          </div>

          {/* Clean Close Button */}
          <button
            onClick={handleClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded-lg bg-[#151F30] hover:bg-[#1A2940] border border-[#263449] text-[#94A3B8] hover:text-[#F1F5F9] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* ── B. Modern Horizontal Tab Navigation ─────────────────────────── */}
        <div className="flex items-center gap-1.5 px-5 sm:px-6 py-2.5 bg-[#101827] border-b border-[#263449] overflow-x-auto shrink-0 no-scrollbar">
          {[
            { id: "all", label: "All Sessions", count: tabCounts.all, icon: BookOpen, color: "text-[#94A3B8]" },
            { id: "live", label: "Live Now", count: tabCounts.live, icon: Radio, color: "text-[#10B981]", isLive: true },
            { id: "mocks", label: "Mock Tests", count: tabCounts.mocks, icon: BookOpen, color: "text-[#38BDF8]" },
            { id: "quizzes", label: "Quizzes", count: tabCounts.quizzes, icon: Zap, color: "text-[#A855F7]" },
            { id: "customized", label: "Customized Practice", count: null, icon: Shuffle, color: "text-[#F59E0B]" },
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
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-[#151F30] text-[#F1F5F9] border border-[#384A66] shadow-sm"
                    : "text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#151F30]/60 border border-transparent"
                }`}
              >
                <Icon size={13} className={isActive ? tab.color : "text-[#64748B]"} />
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                      isActive ? "bg-[#263449] text-white" : "bg-[#151F30] text-[#64748B]"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.isLive && tab.count > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse ml-0.5" />
                )}
              </button>
            );
          })}
        </div>

        {/* ── C. Search & Filter Toolbar (Tabs 1-4) ───────────────────────── */}
        {activeTab !== "customized" && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 px-5 sm:px-6 py-3 bg-[#0D1524] border-b border-[#263449] shrink-0">
            {/* Search Input */}
            <div className="relative w-full sm:w-80">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                placeholder="Search sessions by title, subject or venue..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#151F30] border border-[#263449] rounded-lg pl-9 pr-8 py-2 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-[#6366F1] focus:ring-1 focus:ring-[#6366F1]/30 focus:outline-none transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#F1F5F9]"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Subject Dropdown & Refresh Button */}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              {availableSubjects.length > 0 && (
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="bg-[#151F30] border border-[#263449] rounded-lg px-3 py-2 text-xs text-[#94A3B8] focus:border-[#6366F1] focus:outline-none cursor-pointer"
                >
                  <option value="all">All Subjects</option>
                  {availableSubjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              )}

              <button
                onClick={fetchSessions}
                disabled={loading}
                title="Refresh sessions list"
                className="p-2 rounded-lg bg-[#151F30] hover:bg-[#1A2940] text-[#94A3B8] hover:text-[#F1F5F9] border border-[#263449] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw size={13} className={loading ? "animate-spin text-[#6366F1]" : ""} />
              </button>
            </div>
          </div>
        )}

        {/* ── Global Error Banner ─────────────────────────────────────────── */}
        {errorMsg && (
          <div className="bg-[#F43F5E]/10 border-b border-[#F43F5E]/20 px-5 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs text-[#FDA4AF] font-medium shrink-0">
            <div className="flex items-center gap-2">
              <AlertCircle size={14} className="shrink-0 text-[#F43F5E]" />
              <span>{errorMsg}</span>
            </div>
            <button onClick={() => setErrorMsg(null)} className="text-[#FDA4AF] hover:text-white">
              ✕
            </button>
          </div>
        )}

        {/* ── Content Body (Internal Scrolling) ─────────────────────────── */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 bg-[#080D18]">
          {/* TAB 1, 2, 3, 4: Sessions List */}
          {activeTab !== "customized" && (
            <>
              {loading ? (
                <div className="py-20 flex flex-col items-center justify-center space-y-3">
                  <Loader2 size={30} className="animate-spin text-[#6366F1]" />
                  <p className="text-xs font-semibold text-[#94A3B8] tracking-wide">
                    Loading available sessions...
                  </p>
                </div>
              ) : filteredSessions.length > 0 ? (
                <div className="space-y-3">
                  {filteredSessions.map((session) => {
                    const rawType = (session.session_type || session.mock_type || "").toLowerCase();
                    const isQuiz = rawType === "quiz";
                    const isLive = (session.status || "").toLowerCase() === "live";
                    const isScheduled = (session.status || "").toLowerCase() === "scheduled";

                    const venue = session.quiz_venue || session.venue;
                    const durationMins =
                      session.est_duration_mins ||
                      (session.duration_seconds ? Math.round(session.duration_seconds / 60) : 60);

                    return (
                      <div
                        key={session.id}
                        className="bg-[#111C2D] hover:bg-[#152238] border border-[#263449] hover:border-[#384A66] rounded-xl p-4 sm:p-4.5 transition-all shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 group"
                      >
                        {/* Session Left Column: Badges, Title, Metadata */}
                        <div className="space-y-2 flex-1 min-w-0">
                          {/* Row 1: Badges */}
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Session Type Badge */}
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                                isQuiz
                                  ? "bg-[#7C3AED]/15 text-[#C4B5FD] border-[#7C3AED]/30"
                                  : "bg-[#6366F1]/15 text-[#A5B4FC] border-[#6366F1]/30"
                              }`}
                            >
                              {isQuiz ? "Quiz Session" : "Mock Test"}
                            </span>

                            {/* Status Badge */}
                            {isLive ? (
                              <span className="bg-[#10B981]/15 text-[#6EE7B7] border border-[#10B981]/30 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                                Live Now
                              </span>
                            ) : isScheduled ? (
                              <span className="bg-[#38BDF8]/15 text-[#7DD3FC] border border-[#38BDF8]/30 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                                Scheduled
                              </span>
                            ) : (
                              <span className="bg-[#1E293B] text-[#94A3B8] border border-[#334155] text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                                Completed
                              </span>
                            )}

                            {/* Registered Badge */}
                            {session.is_registered && (
                              <span className="bg-[#10B981]/10 text-[#6EE7B7] border border-[#10B981]/20 text-[10px] font-semibold px-2 py-0.5 rounded flex items-center gap-1">
                                <CheckCircle2 size={11} className="text-[#10B981]" /> Registered
                              </span>
                            )}

                            {/* Venue Badge for Quiz */}
                            {isQuiz && venue && (
                              <span className="text-[10px] text-[#94A3B8] bg-[#151F30] px-2 py-0.5 rounded border border-[#263449] flex items-center gap-1 truncate max-w-[200px]">
                                <MapPin size={10} className="text-[#A855F7] shrink-0" />
                                <span className="truncate">{venue}</span>
                              </span>
                            )}
                          </div>

                          {/* Row 2: Title & Code */}
                          <div className="space-y-0.5">
                            <h3 className="text-sm sm:text-base font-bold text-[#F1F5F9] group-hover:text-white transition-colors tracking-tight truncate">
                              {session.title}
                            </h3>
                            {session.description && (
                              <p className="text-xs text-[#94A3B8] line-clamp-1 max-w-xl">
                                {session.description}
                              </p>
                            )}
                          </div>

                          {/* Row 3: Metadata Specifications */}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#94A3B8]">
                            <span className="flex items-center gap-1">
                              <Clock size={12} className="text-[#64748B]" />
                              <span className="font-medium font-mono">{durationMins} Mins</span>
                            </span>

                            {session.total_marks !== undefined && (
                              <span>
                                <span className="text-[#64748B]">Marks:</span>{" "}
                                <span className="font-medium font-mono text-[#F1F5F9]">{Number(session.total_marks).toFixed(0)}</span>
                              </span>
                            )}

                            {session.negative_marks !== undefined && (
                              <span className="text-[#F43F5E] font-medium font-mono">
                                -{Number(session.negative_marks).toFixed(2)} Neg
                              </span>
                            )}

                            {session.starts_at && (
                              <span className="flex items-center gap-1">
                                <Calendar size={11} className="text-[#64748B]" />
                                <span>
                                  {new Date(session.starts_at).toLocaleDateString([], {
                                    month: "short",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Session Right Column: Action Buttons */}
                        <div className="sm:shrink-0 flex items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#263449]">
                          {/* Info / Details Button */}
                          <button
                            type="button"
                            onClick={() => handleViewDetails(session)}
                            title="View exam details and syllabus"
                            className="p-2 rounded-lg bg-[#151F30] hover:bg-[#1A2940] border border-[#263449] hover:border-[#384A66] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors shrink-0 cursor-pointer"
                          >
                            <Info size={14} />
                          </button>

                          {/* Contextual Action CTA Button */}
                          {session.active_session_id ? (
                            <button
                              onClick={() => {
                                handleClose();
                                router.push(`/${activeRole}/dashboard/execute/${session.active_session_id}`);
                              }}
                              className="h-9 px-4 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer animate-pulse shrink-0"
                            >
                              <RotateCcw size={13} />
                              <span>Resume Attempt</span>
                            </button>
                          ) : isLive ? (
                            // LIVE STATUS ACTION
                            isQuiz ? (
                              <button
                                onClick={() => {
                                  setSelectedQuizForEntry(session);
                                  setEntryKeyInput("");
                                  setKeyError(null);
                                }}
                                disabled={isActionPending}
                                className="h-9 px-4 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                <Key size={13} />
                                <span>Enter Quiz Key</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => handleStartMock(session.id)}
                                disabled={isActionPending}
                                className="h-9 px-4 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                {startingSessionId === session.id ? (
                                  <>
                                    <Loader2 size={13} className="animate-spin" />
                                    <span>{startingStatusText}</span>
                                  </>
                                ) : (
                                  <>
                                    <Play size={13} className="fill-white" />
                                    <span>{session.is_registered ? "Join" : "Register & Join"}</span>
                                  </>
                                )}
                              </button>
                            )
                          ) : isScheduled ? (
                            // SCHEDULED STATUS ACTION
                            session.is_registered ? (
                              <button
                                onClick={() => handleViewDetails(session)}
                                disabled={isActionPending}
                                className="h-9 px-3.5 rounded-lg bg-[#151F30] hover:bg-[#1A2940] text-[#F1F5F9] border border-[#263449] hover:border-[#384A66] text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm disabled:opacity-50 shrink-0"
                              >
                                <CheckCircle2 size={13} className="text-[#10B981] shrink-0" />
                                <span>Registered • View Details</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => handleRegister(session.id)}
                                disabled={isActionPending}
                                className="h-9 px-4 rounded-lg bg-[#151F30] hover:bg-[#1A2940] text-indigo-400 hover:text-indigo-300 border border-indigo-500/30 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                {registeringId === session.id ? (
                                  <Loader2 size={13} className="animate-spin" />
                                ) : (
                                  <Calendar size={13} />
                                )}
                                <span>Register</span>
                              </button>
                            )
                          ) : (
                            <button
                              disabled
                              className="h-9 px-3.5 rounded-lg bg-[#151F30] text-[#64748B] border border-[#263449] text-xs font-semibold cursor-not-allowed shrink-0"
                            >
                              {session.status === "completed" ? "Closed" : "Unavailable"}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Empty State */
                <div className="py-16 text-center space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-[#151F30] border border-[#263449] flex items-center justify-center mx-auto text-[#64748B]">
                    <BookOpen size={20} />
                  </div>
                  <h4 className="text-sm font-bold text-[#F1F5F9]">No sessions found</h4>
                  <p className="text-xs text-[#94A3B8] max-w-sm mx-auto leading-relaxed">
                    There are no sessions currently matching your selected criteria. Try adjusting your search query or switch to another tab.
                  </p>
                  {(searchQuery || subjectFilter !== "all") && (
                    <button
                      onClick={() => {
                        setSearchQuery("");
                        setSubjectFilter("all");
                      }}
                      className="px-3.5 py-1.5 bg-[#151F30] hover:bg-[#1A2940] text-xs font-semibold text-[#F1F5F9] border border-[#263449] rounded-lg transition-colors cursor-pointer"
                    >
                      Clear Search Filters
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB 5: Customized Practice (WizardView Integration) */}
          {activeTab === "customized" && (
            <div className="space-y-4">
              {!customSessionId ? (
                /* Overview & Launch Card */
                <div className="flex flex-col items-center justify-center text-center py-10 px-4 space-y-5 bg-[#111C2D] border border-[#263449] rounded-xl">
                  <div className="w-14 h-14 rounded-xl bg-[#151F30] border border-[#F59E0B]/30 flex items-center justify-center mx-auto shadow-inner">
                    <Shuffle size={24} className="text-[#F59E0B]" />
                  </div>

                  <div className="space-y-1.5 max-w-md">
                    <h3 className="text-base font-bold text-[#F1F5F9] tracking-tight">
                      Customized Practice Assessment
                    </h3>
                    <p className="text-xs text-[#94A3B8] leading-relaxed">
                      Configure a targeted mock session dynamically adapted to your syllabus, chapter focus, and preferred question count using the 6-step builder.
                    </p>
                  </div>

                  {/* Specification Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full max-w-lg text-[11px]">
                    {[
                      { label: "Questions", val: "30 Items" },
                      { label: "Time Limit", val: "45 Minutes" },
                      { label: "Scoring", val: "+1.00 / -0.25" },
                      { label: "Languages", val: "Multi-lingual" },
                    ].map((item, idx) => (
                      <div key={idx} className="bg-[#151F30] border border-[#263449] rounded-lg p-3 text-center">
                        <span className="block text-[#64748B] text-[10px] font-semibold">{item.label}</span>
                        <span className="font-bold text-[#F1F5F9] mt-0.5 block font-mono">{item.val}</span>
                      </div>
                    ))}
                  </div>

                  {/* Launch CTA Button */}
                  <button
                    onClick={handleInitializePractice}
                    disabled={initializingWizard}
                    className="px-6 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-white text-xs font-bold rounded-lg shadow-sm flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                  >
                    {initializingWizard ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Initializing 6-Step Wizard...</span>
                      </>
                    ) : (
                      <>
                        <Zap size={14} className="fill-white" />
                        <span>Start 6-Step Practice Wizard</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                /* Embedded WizardView */
                <div className="bg-[#111C2D] border border-[#263449] rounded-xl p-3 sm:p-5">
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#263449] px-1">
                    <div className="flex items-center gap-2">
                      <Shuffle size={14} className="text-[#F59E0B]" />
                      <span className="text-xs font-bold text-[#F1F5F9]">Customized Practice Wizard</span>
                    </div>
                    <button
                      onClick={() => setCustomSessionId(null)}
                      className="text-[11px] text-[#94A3B8] hover:text-[#F1F5F9] font-semibold cursor-pointer"
                    >
                      Reset / Back to Overview
                    </button>
                  </div>

                  <WizardView
                    sessionId={customSessionId}
                    userRole={activeRole}
                    onComplete={() => {
                      handleClose();
                      router.push(`/${activeRole}/dashboard/execute/${customSessionId}`);
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── D. Modal Footer ────────────────────────────────────────────── */}
        <div className="border-t border-[#263449] px-5 sm:px-6 py-3 bg-[#101827] flex items-center justify-between shrink-0 text-xs text-[#94A3B8]">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-[#10B981]" />
            <span>
              {activeTab === "customized"
                ? "Self-Paced Practice Engine"
                : `Showing ${filteredSessions.length} eligible session${filteredSessions.length === 1 ? "" : "s"}`}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                handleClose();
                router.push(`/${activeRole}/mocks`);
              }}
              className="text-[#94A3B8] hover:text-[#6366F1] text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
            >
              <span>Open Dedicated Sessions Hub</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>

        {/* ── Dialog: Quiz Entry Key Verification ────────────────────────── */}
        {selectedQuizForEntry && (
          <div className="absolute inset-0 z-20 bg-[#080D18]/85 flex items-center justify-center p-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="relative w-full max-w-md bg-[#101827] border border-[#263449] rounded-xl p-6 shadow-2xl text-[#F1F5F9] space-y-4">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[#263449] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/30 flex items-center justify-center">
                    <Key size={15} className="text-[#C4B5FD]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#F1F5F9]">Enter Quiz Entry Key</h3>
                    <p className="text-[10px] text-[#94A3B8] line-clamp-1">{selectedQuizForEntry.title}</p>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedQuizForEntry(null)}
                  className="w-7 h-7 rounded-lg hover:bg-[#151F30] flex items-center justify-center text-[#94A3B8] hover:text-white"
                >
                  <X size={15} />
                </button>
              </div>

              {/* Instructions */}
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                This Quiz session requires a 4-character authorization key issued by your session instructor or venue administrator.
              </p>

              {/* Error Banner */}
              {keyError && (
                <div className="bg-[#F43F5E]/10 border border-[#F43F5E]/30 rounded-lg p-3 flex items-center gap-2.5 text-xs text-[#FDA4AF]">
                  <AlertCircle size={14} className="text-[#F43F5E] shrink-0" />
                  <span>{keyError}</span>
                </div>
              )}

              {/* Form Input */}
              <form onSubmit={handleStartQuizWithKey} className="space-y-4">
                <div>
                  <label htmlFor="quiz-entry-key" className="block text-[11px] font-bold text-[#94A3B8] uppercase tracking-wider mb-2">
                    4-Character Entry Key
                  </label>
                  <input
                    id="quiz-entry-key"
                    type="text"
                    maxLength={4}
                    disabled={verifyingKey || keyLocked}
                    value={entryKeyInput}
                    onChange={(e) => setEntryKeyInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                    placeholder="e.g. 7K2M"
                    autoFocus
                    className="w-full text-center tracking-[0.5em] font-mono text-2xl font-bold uppercase py-2.5 px-4 bg-[#151F30] border-2 border-[#7C3AED]/40 rounded-xl text-white placeholder-[#64748B] focus:outline-none focus:border-[#7C3AED] focus:ring-1 focus:ring-[#7C3AED]/30 disabled:opacity-50 transition-all"
                  />
                  <span className="block text-[10px] text-[#64748B] mt-1.5 text-center">
                    Allowed characters: A-Z, 0-9 (Maximum 5 attempts)
                  </span>
                </div>

                {/* Submit & Cancel */}
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedQuizForEntry(null)}
                    disabled={verifyingKey}
                    className="flex-1 py-2.5 bg-[#151F30] hover:bg-[#1A2940] text-[#94A3B8] hover:text-[#F1F5F9] font-bold text-xs rounded-lg border border-[#263449] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={verifyingKey || entryKeyInput.trim().length !== 4 || keyLocked}
                    className="flex-1 py-2.5 bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-xs rounded-lg transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {verifyingKey ? (
                      <>
                        <Loader2 size={13} className="animate-spin" /> Verifying...
                      </>
                    ) : (
                      <>
                        <Key size={13} /> Verify & Begin
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── Dialog: Pre-Exam Session Details & Instructions ────────────── */}
        {selectedSessionForDetails && (
          <div className="absolute inset-0 z-20 bg-[#080D18]/85 flex items-center justify-center p-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="relative w-full max-w-lg bg-[#101827] border border-[#263449] rounded-xl p-6 shadow-2xl text-[#F1F5F9] space-y-4 max-h-[85vh] overflow-y-auto">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[#263449] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/30 flex items-center justify-center">
                    <Info size={15} className="text-[#38BDF8]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#F1F5F9]">Session Details & Instructions</h3>
                    <p className="text-[10px] text-[#94A3B8]">Pre-exam specifications & registration status</p>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setSelectedSessionForDetails(null);
                    setSessionDetailsData(null);
                  }}
                  className="w-7 h-7 rounded-lg hover:bg-[#151F30] flex items-center justify-center text-[#94A3B8] hover:text-white"
                >
                  <X size={15} />
                </button>
              </div>

              {loadingDetails ? (
                <div className="py-12 flex flex-col items-center justify-center space-y-2">
                  <Loader2 size={24} className="animate-spin text-[#6366F1]" />
                  <p className="text-xs text-[#94A3B8]">Loading session specifications...</p>
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  {/* Title & Status */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                        (selectedSessionForDetails.session_type || "").toLowerCase() === "quiz"
                          ? "bg-[#7C3AED]/15 text-[#C4B5FD] border-[#7C3AED]/30"
                          : "bg-[#6366F1]/15 text-[#A5B4FC] border-[#6366F1]/30"
                      }`}>
                        {(selectedSessionForDetails.session_type || "").toLowerCase() === "quiz" ? "Live Quiz" : "Mock Test"}
                      </span>
                      {selectedSessionForDetails.is_registered ? (
                        <span className="bg-[#10B981]/15 text-[#6EE7B7] border border-[#10B981]/30 text-[10px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                          <CheckCircle2 size={11} className="text-[#10B981]" /> Registered
                        </span>
                      ) : (
                        <span className="bg-[#151F30] text-[#94A3B8] border border-[#263449] text-[10px] font-bold px-2 py-0.5 rounded">
                          Not Registered
                        </span>
                      )}
                    </div>
                    <h4 className="text-base font-bold text-[#F1F5F9]">
                      {sessionDetailsData?.title || selectedSessionForDetails.title}
                    </h4>
                    {(sessionDetailsData?.description || selectedSessionForDetails.description) && (
                      <p className="text-[#94A3B8] text-xs">
                        {sessionDetailsData?.description || selectedSessionForDetails.description}
                      </p>
                    )}
                  </div>

                  {/* Specification Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="bg-[#151F30] border border-[#263449] rounded-lg p-2.5 text-center">
                      <span className="block text-[#64748B] text-[10px]">Duration</span>
                      <span className="font-bold text-[#F1F5F9] font-mono">
                        {Math.round((sessionDetailsData?.duration_seconds || selectedSessionForDetails.duration_seconds || 3600) / 60)} Mins
                      </span>
                    </div>
                    <div className="bg-[#151F30] border border-[#263449] rounded-lg p-2.5 text-center">
                      <span className="block text-[#64748B] text-[10px]">Total Marks</span>
                      <span className="font-bold text-[#F1F5F9] font-mono">
                        {Number(sessionDetailsData?.total_marks || selectedSessionForDetails.total_marks || 0).toFixed(0)}
                      </span>
                    </div>
                    <div className="bg-[#151F30] border border-[#263449] rounded-lg p-2.5 text-center">
                      <span className="block text-[#64748B] text-[10px]">Negative Mark</span>
                      <span className="font-bold text-[#F43F5E] font-mono">
                        -{Number(sessionDetailsData?.negative_marks || selectedSessionForDetails.negative_marks || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="bg-[#151F30] border border-[#263449] rounded-lg p-2.5 text-center">
                      <span className="block text-[#64748B] text-[10px]">Questions</span>
                      <span className="font-bold text-[#F1F5F9] font-mono">
                        {sessionDetailsData?.question_count || "Standard"}
                      </span>
                    </div>
                  </div>

                  {/* Scheduled Time & Venue */}
                  <div className="space-y-1.5 bg-[#151F30] border border-[#263449] rounded-lg p-3">
                    {(sessionDetailsData?.starts_at || selectedSessionForDetails.starts_at) && (
                      <div className="flex items-center gap-2 text-[#94A3B8]">
                        <Calendar size={13} className="text-[#6366F1] shrink-0" />
                        <span>Starts: {new Date(sessionDetailsData?.starts_at || selectedSessionForDetails.starts_at!).toLocaleString()}</span>
                      </div>
                    )}
                    {(sessionDetailsData?.venue || selectedSessionForDetails.venue) && (
                      <div className="flex items-center gap-2 text-[#94A3B8]">
                        <MapPin size={13} className="text-[#A855F7] shrink-0" />
                        <span>Venue: {sessionDetailsData?.venue || selectedSessionForDetails.venue}</span>
                      </div>
                    )}
                  </div>

                  {/* Pre-Exam Instructions */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block">
                      Instructions & Anti-Cheating Rules
                    </span>
                    <div className="p-3 bg-[#080D18] border border-[#263449] rounded-lg text-[#94A3B8] text-xs leading-relaxed max-h-36 overflow-y-auto whitespace-pre-wrap">
                      {sessionDetailsData?.instructions ||
                        "Please ensure a stable internet connection. The examination timer begins immediately upon test start. All answers are continuously saved to the secure database. Navigating away from the examination window or switching tabs may be flagged by the proctoring desk."}
                    </div>
                  </div>

                  {/* Dialog Actions */}
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSessionForDetails(null);
                        setSessionDetailsData(null);
                      }}
                      className="flex-1 py-2.5 bg-[#151F30] hover:bg-[#1A2940] text-[#94A3B8] hover:text-[#F1F5F9] font-bold text-xs rounded-lg border border-[#263449] transition-colors cursor-pointer"
                    >
                      Close Details
                    </button>

                    {/* Contextual Action from Details View */}
                    {selectedSessionForDetails.active_session_id ? (
                      <button
                        onClick={() => {
                          const sid = selectedSessionForDetails.active_session_id;
                          setSelectedSessionForDetails(null);
                          handleClose();
                          router.push(`/${activeRole}/dashboard/execute/${sid}`);
                        }}
                        className="flex-1 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-white font-bold text-xs rounded-lg transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw size={13} /> Resume Session
                      </button>
                    ) : (selectedSessionForDetails.status || "").toLowerCase() === "live" ? (
                      (selectedSessionForDetails.session_type || "").toLowerCase() === "quiz" ? (
                        <button
                          onClick={() => {
                            const sess = selectedSessionForDetails;
                            setSelectedSessionForDetails(null);
                            setSelectedQuizForEntry(sess);
                            setEntryKeyInput("");
                            setKeyError(null);
                          }}
                          className="flex-1 py-2.5 bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-xs rounded-lg transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Key size={13} /> Enter Quiz Key
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            const sid = selectedSessionForDetails.id;
                            setSelectedSessionForDetails(null);
                            handleStartMock(sid);
                          }}
                          className="flex-1 py-2.5 bg-[#10B981] hover:bg-[#059669] text-white font-bold text-xs rounded-lg transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Play size={13} className="fill-white" />
                          {selectedSessionForDetails.is_registered ? "Join" : "Register & Join"}
                        </button>
                      )
                    ) : !selectedSessionForDetails.is_registered && (selectedSessionForDetails.status || "").toLowerCase() === "scheduled" ? (
                      <button
                        onClick={async () => {
                          const sid = selectedSessionForDetails.id;
                          await handleRegister(sid);
                          setSelectedSessionForDetails((prev) => prev ? { ...prev, is_registered: true } : null);
                        }}
                        disabled={registeringId === selectedSessionForDetails.id}
                        className="flex-1 py-2.5 bg-[#6366F1] hover:bg-[#4F46E5] text-white font-bold text-xs rounded-lg transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {registeringId === selectedSessionForDetails.id ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Calendar size={13} />
                        )}
                        Register for Exam
                      </button>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
