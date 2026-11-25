"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Key,
  Layers,
  Loader2,
  MapPin,
  Play,
  RotateCcw,
  Shield,
  ShieldAlert,
  Sparkles,
  Zap,
  AlertCircle,
  Award,
  ChevronRight,
  Info,
} from "lucide-react";
import TrialExpiryModal from "@/components/subscription/TrialExpiryModal";

export interface AssessmentPreviewClientProps {
  mockId: string;
  role: "student" | "aspirant";
}

export default function AssessmentPreviewClient({
  mockId,
  role,
}: AssessmentPreviewClientProps) {
  const router = useRouter();

  // Data State
  const [session, setSession] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // In-flight Action States
  const [registering, setRegistering] = useState(false);
  const [starting, setStarting] = useState(false);
  const [statusText, setStatusText] = useState("Preparing assessment...");

  // Quiz Entry Key State
  const [entryKey, setEntryKey] = useState("");
  const [keyError, setKeyError] = useState<string | null>(null);
  const [keyLocked, setKeyLocked] = useState(false);
  const [verifyingKey, setVerifyingKey] = useState(false);
  const [showExpiryModal, setShowExpiryModal] = useState(false);
  const [isQuotaLocked, setIsQuotaLocked] = useState(false);

  // 1. Fetch Assessment Session Details
  const fetchDetails = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/student/mocks/${mockId}/details`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message || body.error || "Failed to load assessment details");
      }
      const data = body.session || body.data?.session;
      if (!data) {
        throw new Error("Assessment session not found");
      }
      setSession(data);
    } catch (err: any) {
      setError(err.message || "Failed to retrieve session details. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [mockId]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  // 2. Pre-Register Handler (if user landed here unregistered)
  const handleRegister = async () => {
    setRegistering(true);
    setError(null);
    try {
      const res = await fetch(`/api/student/mocks/${mockId}/register`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || data.error || "Registration failed");
      }
      setSession((prev: any) => (prev ? { ...prev, is_registered: true } : prev));
    } catch (err: any) {
      setError(err.message || "Unable to complete registration.");
    } finally {
      setRegistering(false);
    }
  };

  // 3. Explicit Start Assessment Handler (Separate from Registration)
  const handleStartAssessment = async () => {
    if (!session) return;
    setStarting(true);
    setStatusText("Verifying session entitlement...");
    setError(null);

    try {
      // If quiz session requires entry key, validate it
      const isQuiz = (session.session_type || "").toLowerCase() === "quiz";
      if (isQuiz) {
        const trimmedKey = entryKey.trim().toUpperCase();
        if (trimmedKey.length !== 4) {
          setKeyError("Entry Key must be exactly 4 alphanumeric characters.");
          setStarting(false);
          return;
        }
      }

      setStatusText("Initializing assessment environment...");
      const payload: any = { mockId };
      if (isQuiz) {
        payload.entryKey = entryKey.trim().toUpperCase();
      }

      const res = await fetch("/api/student/mocks/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const body = await res.json().catch(() => ({}));

      // 429 Lockout
      if (res.status === 429) {
        setKeyLocked(true);
        setKeyError(body.error || "Account locked due to multiple failed attempts.");
        setStarting(false);
        return;
      }

      // 403 Invalid Key or Minor Guardian Restriction
      if (res.status === 403) {
        if (
          body.code === "GUARDIAN_CONSENT_REQUIRED" ||
          body.code === "GUARDIAN_CONSENT_DECLINED" ||
          body.code === "GUARDIAN_CONSENT_REVOKED" ||
          body.code === "GUARDIAN_CONSENT_PENDING" ||
          body.code === "DOB_REQUIRED"
        ) {
          setError(body.error || "Guardian authorization required to start this assessment.");
        } else {
          setKeyError(body.error || "Invalid Entry Key. Please verify and try again.");
        }
        setStarting(false);
        return;
      }

      // 402 Entitlement / Trial Lockout
      if (res.status === 402 || body.trialExpired || body.quotaExhausted) {
        setIsQuotaLocked(body.quotaExhausted || body.code === "TRIAL_QUOTA_LOCKED");
        setShowExpiryModal(true);
        setStarting(false);
        return;
      }

      // 409 Active Attempt Conflict — Resume seamlessly
      if (res.status === 409 && (body.sessionId || body.data?.session?.id)) {
        const activeId = body.sessionId || body.data?.session?.id;
        setStatusText("Restoring active assessment attempt...");
        await new Promise((r) => setTimeout(r, 400));
        router.push(`/${role}/dashboard/execute/${activeId}`);
        return;
      }

      if (!res.ok) {
        throw new Error(body.message || body.error || "Failed to start assessment.");
      }

      const activeId = body.sessionId || body.session?.id || body.data?.session?.id;
      setStatusText("Loading questions...");
      await new Promise((r) => setTimeout(r, 400));
      router.push(`/${role}/dashboard/execute/${activeId}`);
    } catch (err: any) {
      setError(err.message || "Unable to start assessment.");
      setStarting(false);
    }
  };

  // ── Render States ──────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-4 text-center p-6">
        <div className="w-14 h-14 rounded-2xl bg-[#0A1022] border border-[#1C2B4A] flex items-center justify-center shadow-xl">
          <Loader2 size={26} className="animate-spin text-[#4F35E8]" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-white tracking-tight">Loading Assessment Preview</h3>
          <p className="text-xs text-[#A1AEC5]">Retrieving rules, syllabus, and examination parameters...</p>
        </div>
      </div>
    );
  }

  if (error && !session) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-4 text-center p-6 max-w-md mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-[#FB456B]/10 border border-[#FB456B]/30 flex items-center justify-center text-[#FB456B]">
          <AlertCircle size={26} />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Assessment Preview Unavailable</h3>
          <p className="text-xs text-slate-500 dark:text-[#A1AEC5] leading-relaxed">{error}</p>
        </div>
        <div className="pt-2 flex items-center gap-3">
          <button
            onClick={() => router.push(`/${role}/dashboard`)}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#111A30] dark:hover:bg-[#151F3D] border border-slate-200 dark:border-[#1C2B4A] text-xs font-semibold text-slate-700 dark:text-white rounded-xl transition-colors cursor-pointer"
          >
            Back to Dashboard
          </button>
          <button
            onClick={fetchDetails}
            className="px-4 py-2 bg-[#4F35E8] hover:bg-[#6945F5] text-xs font-bold text-white rounded-xl transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!session) return null;

  const rawType = (session.session_type || session.mock_type || "").toLowerCase();
  const isQuiz = rawType === "quiz";
  const isLive = (session.status || "").toLowerCase() === "live";
  const isScheduled = (session.status || "").toLowerCase() === "scheduled";
  const isCompleted = (session.status || "").toLowerCase() === "completed";

  const durationMins =
    session.est_duration_mins ||
    (session.duration_seconds ? Math.round(session.duration_seconds / 60) : 60);

  const totalMarks = session.total_marks ? Number(session.total_marks).toFixed(0) : "100";
  const negativeMarks = session.negative_marks ? Number(session.negative_marks).toFixed(2) : "0.00";
  const questionCount = session.question_count ?? (isQuiz ? 10 : 30);
  const activeAttemptId = session.active_session_id;

  const scheduledDateStr = session.starts_at
    ? new Date(session.starts_at).toLocaleString([], {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <div className="max-w-[1240px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6 text-slate-900 dark:text-[#F8FAFC]">
      
      {/* ── Top Navigation Bar ────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-[#1C2B4A] pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push(`/${role}/dashboard`)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0A1022] hover:bg-slate-100 dark:hover:bg-[#111A30] border border-slate-200 dark:border-[#1C2B4A] text-xs font-semibold text-slate-700 dark:text-[#A1AEC5] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Back to Sessions</span>
          </button>

          <span className="text-xs text-slate-400 dark:text-[#71819D]">/</span>

          <span className="text-xs font-medium text-slate-500 dark:text-[#71819D] truncate max-w-[200px] sm:max-w-xs">
            {session.mock_code || session.id.slice(0, 8)}
          </span>
        </div>

        {/* Status Pills */}
        <div className="flex items-center gap-2">
          {session.is_registered ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 border border-emerald-300 dark:bg-[#0D2E26] dark:text-[#10DCA0] dark:border-[#165846]">
              <CheckCircle2 size={12} className="text-emerald-600 dark:text-[#10DCA0]" />
              Registered
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 dark:bg-[#111A30] dark:text-[#A1AEC5] dark:border-[#1C2B4A]">
              Not Registered
            </span>
          )}

          {isLive ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 border border-emerald-300 dark:bg-[#0D2E26] dark:text-[#10DCA0] dark:border-[#165846]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10DCA0] animate-pulse" />
              Live Now
            </span>
          ) : isScheduled ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-700 border border-sky-200 dark:bg-[#1E294B] dark:text-[#38BDF8] dark:border-[#2B3E6E]">
              <Clock size={12} />
              Scheduled
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 dark:bg-[#111A30] dark:text-[#71819D] dark:border-[#1C2B4A]">
              Completed
            </span>
          )}
        </div>
      </div>

      {/* ── Error Banner ─────────────────────────────────────────────────── */}
      {error && (
        <div className="p-4 rounded-xl bg-[#FB456B]/10 border border-[#FB456B]/30 flex items-center justify-between text-xs text-[#FB456B] dark:text-[#FDA4AF] font-medium">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0 text-[#FB456B]" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-slate-500 hover:text-slate-900 dark:text-[#FDA4AF] dark:hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* ── Main Preview Header Card ─────────────────────────────────────── */}
      <div className="bg-white dark:bg-[#0A1022] border border-slate-200 dark:border-[#1C2B4A] rounded-2xl p-6 sm:p-8 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded border ${
              isQuiz
                ? "bg-purple-100 text-purple-700 border-purple-200 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD] dark:border-[#7C3AED]/30"
                : "bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-[#4F35E8]/15 dark:text-[#A5B4FC] dark:border-[#4F35E8]/30"
            }`}
          >
            {isQuiz ? "Interactive Quiz Session" : "Full-Length Mock Test"}
          </span>

          {session.classes?.name && (
            <span className="text-[10px] font-semibold text-slate-600 dark:text-[#A1AEC5] bg-slate-100 dark:bg-[#111A30] border border-slate-200 dark:border-[#1C2B4A] px-2.5 py-0.5 rounded">
              {session.classes.name}
            </span>
          )}

          {session.subjects?.name && (
            <span className="text-[10px] font-semibold text-slate-600 dark:text-[#A1AEC5] bg-slate-100 dark:bg-[#111A30] border border-slate-200 dark:border-[#1C2B4A] px-2.5 py-0.5 rounded">
              {session.subjects.name}
            </span>
          )}

          {session.venue && (
            <span className="text-[10px] text-slate-600 dark:text-[#A1AEC5] bg-slate-100 dark:bg-[#111A30] border border-slate-200 dark:border-[#1C2B4A] px-2.5 py-0.5 rounded flex items-center gap-1">
              <MapPin size={11} className="text-purple-600 dark:text-purple-400" />
              {session.venue}
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {session.title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A1AEC5] max-w-3xl leading-relaxed">
            {session.description || "Comprehensive examination session designed to evaluate conceptual mastery, time management, and examination readiness under timed proctored conditions."}
          </p>
        </div>

        {/* Scheduled Start Time Alert */}
        {isScheduled && scheduledDateStr && (
          <div className="mt-3 p-3.5 rounded-xl bg-sky-50 dark:bg-[#111A30] border border-sky-200 dark:border-[#1C2B4A] flex items-center gap-3 text-xs text-sky-800 dark:text-[#38BDF8]">
            <Calendar size={16} className="shrink-0 text-sky-600 dark:text-[#38BDF8]" />
            <div>
              <span className="font-semibold text-slate-900 dark:text-white">Scheduled Start: </span>
              <span>{scheduledDateStr}</span>
              <span className="text-slate-500 dark:text-[#A1AEC5] ml-1.5">(Pre-register now to confirm your examination seat)</span>
            </div>
          </div>
        )}
      </div>

      {/* ── Key Metrics Grid (Stat Cards) ─────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        
        {/* Metric 1: Duration */}
        <div className="bg-white dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] rounded-xl p-4 space-y-1 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#71819D]">
            <Clock size={13} className="text-sky-600 dark:text-[#38BDF8]" />
            <span>Time Allowed</span>
          </div>
          <p className="text-lg sm:text-xl font-bold font-mono text-slate-900 dark:text-white">{durationMins} Mins</p>
          <p className="text-[10px] text-slate-500 dark:text-[#A1AEC5]">Server-synchronized timer</p>
        </div>

        {/* Metric 2: Total Marks */}
        <div className="bg-white dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] rounded-xl p-4 space-y-1 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#71819D]">
            <Award size={13} className="text-emerald-600 dark:text-[#10DCA0]" />
            <span>Total Marks</span>
          </div>
          <p className="text-lg sm:text-xl font-bold font-mono text-slate-900 dark:text-white">{totalMarks} Marks</p>
          <p className="text-[10px] text-slate-500 dark:text-[#A1AEC5]">{questionCount} total questions</p>
        </div>

        {/* Metric 3: Negative Marks */}
        <div className="bg-white dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] rounded-xl p-4 space-y-1 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#71819D]">
            <AlertCircle size={13} className="text-[#FB456B]" />
            <span>Negative Marking</span>
          </div>
          <p className="text-lg sm:text-xl font-bold font-mono text-[#FB456B]">-{negativeMarks}</p>
          <p className="text-[10px] text-slate-500 dark:text-[#A1AEC5]">Per incorrect response</p>
        </div>

        {/* Metric 4: Difficulty / Proctored */}
        <div className="bg-white dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] rounded-xl p-4 space-y-1 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#71819D]">
            <Shield size={13} className="text-indigo-600 dark:text-[#6945F5]" />
            <span>Proctoring</span>
          </div>
          <p className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white capitalize">{session.difficulty_level || "Standard"}</p>
          <p className="text-[10px] text-slate-500 dark:text-[#A1AEC5]">Anti-cheat telemetry active</p>
        </div>

      </div>

      {/* ── Examination Guidelines & Rules ───────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left 2 Cols: Instructions & Rules */}
        <div className="lg:col-span-2 bg-white dark:bg-[#0A1022] border border-slate-200 dark:border-[#1C2B4A] rounded-2xl p-6 sm:p-7 space-y-5 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-[#1C2B4A] pb-3">
            <BookOpen size={16} className="text-[#4F35E8]" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">Examination Instructions & Code of Conduct</h2>
          </div>

          <div className="space-y-3.5 text-xs text-slate-600 dark:text-[#A1AEC5] leading-relaxed">
            <div className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-[#111A30] border border-slate-200 dark:border-[#1C2B4A] flex items-center justify-center font-bold text-[10px] text-indigo-600 dark:text-[#38BDF8] shrink-0 mt-0.5">
                1
              </span>
              <p>
                <strong className="text-slate-900 dark:text-white">Continuous Examination Timer:</strong> The countdown timer will start immediately upon clicking &quot;Start Assessment&quot; and will not pause if you close or refresh your browser.
              </p>
            </div>

            <div className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-[#111A30] border border-slate-200 dark:border-[#1C2B4A] flex items-center justify-center font-bold text-[10px] text-indigo-600 dark:text-[#38BDF8] shrink-0 mt-0.5">
                2
              </span>
              <p>
                <strong className="text-slate-900 dark:text-white">Auto-Save Telemetry:</strong> Every response, question flag, and review status is streamed directly to the examination server. You may review and modify your answers at any point prior to final submission.
              </p>
            </div>

            <div className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-[#111A30] border border-slate-200 dark:border-[#1C2B4A] flex items-center justify-center font-bold text-[10px] text-indigo-600 dark:text-[#38BDF8] shrink-0 mt-0.5">
                3
              </span>
              <p>
                <strong className="text-slate-900 dark:text-white">Seamless Navigation:</strong> You can navigate freely between questions, use voluntary fullscreen, adjust font sizing, and bookmark questions to review later.
              </p>
            </div>

            <div className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-[#111A30] border border-slate-200 dark:border-[#1C2B4A] flex items-center justify-center font-bold text-[10px] text-indigo-600 dark:text-[#38BDF8] shrink-0 mt-0.5">
                4
              </span>
              <p>
                <strong className="text-slate-900 dark:text-white">Auto-Submit on Expiration:</strong> When the allowed duration expires, your responses will be automatically submitted and scored without requiring manual confirmation.
              </p>
            </div>
          </div>

          {session.instructions && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#111A30] border border-slate-200 dark:border-[#1C2B4A] space-y-1 mt-4">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-[#38BDF8] block">
                Educator Specific Instructions
              </span>
              <p className="text-xs text-slate-600 dark:text-[#A1AEC5] leading-relaxed whitespace-pre-line">
                {session.instructions}
              </p>
            </div>
          )}
        </div>

        {/* Right 1 Col: Execution Action Hub */}
        <div className="bg-white dark:bg-[#0A1022] border border-slate-200 dark:border-[#1C2B4A] rounded-2xl p-6 sm:p-7 space-y-5 flex flex-col justify-between shadow-sm">
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 dark:border-[#1C2B4A] pb-3">
              <Play size={16} className="text-[#10DCA0] fill-[#10DCA0]" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">Assessment Execution Hub</h2>
            </div>

            {/* Active Attempt Detected Notice */}
            {activeAttemptId && (
              <div className="p-3.5 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#F59E0B]">
                  <RotateCcw size={13} />
                  <span>Ongoing Attempt In Progress</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-[#A1AEC5] leading-relaxed">
                  You already have an active test session for this exam. You can resume your test with all previously saved answers intact.
                </p>
              </div>
            )}

            {/* Quiz Entry Key Input Box (If Quiz & Not Started) */}
            {isQuiz && !activeAttemptId && isLive && (
              <div className="space-y-2 pt-1">
                <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Key size={13} className="text-purple-600 dark:text-purple-400" />
                  <span>4-Character Quiz Entry Key</span>
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={entryKey}
                  onChange={(e) => {
                    setEntryKey(e.target.value.toUpperCase());
                    setKeyError(null);
                  }}
                  disabled={keyLocked || starting}
                  placeholder="e.g. 7A4K"
                  className="w-full text-center font-mono font-bold text-base tracking-widest uppercase bg-slate-50 dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] rounded-xl px-3 py-2 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder-[#71819D] focus:border-[#4F35E8] focus:ring-1 focus:ring-[#4F35E8]/30 focus:outline-none transition-all disabled:opacity-50"
                />
                {keyError ? (
                  <p className="text-[10px] text-[#FB456B] font-semibold flex items-center gap-1">
                    <AlertCircle size={11} className="shrink-0" />
                    <span>{keyError}</span>
                  </p>
                ) : (
                  <p className="text-[10px] text-slate-400 dark:text-[#71819D]">
                    Provided by your instructor or displayed on the venue screen.
                  </p>
                )}
              </div>
            )}

            {/* Registration Reminder if Not Registered */}
            {!session.is_registered && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#111A30] border border-slate-200 dark:border-[#1C2B4A] text-xs text-slate-600 dark:text-[#A1AEC5] space-y-1">
                <span className="font-semibold text-slate-900 dark:text-white block">Registration Required</span>
                <p className="text-[11px] leading-relaxed">
                  You must confirm your seat registration before initiating the examination player.
                </p>
              </div>
            )}
          </div>

          {/* Action Button Section */}
          <div className="space-y-3 pt-4">
            {activeAttemptId ? (
              // 1. Resume Attempt
              <button
                onClick={() => router.push(`/${role}/dashboard/execute/${activeAttemptId}`)}
                className="w-full py-3.5 bg-[#F59E0B] hover:bg-[#D97706] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
              >
                <RotateCcw size={16} />
                <span>Resume Assessment</span>
              </button>
            ) : !session.is_registered ? (
              // 2. Pre-Register First
              <button
                onClick={handleRegister}
                disabled={registering}
                className="w-full py-3.5 bg-[#4F35E8] hover:bg-[#6945F5] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/30 transition-all cursor-pointer disabled:opacity-50"
              >
                {registering ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Registering for Session...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    <span>Register for Assessment</span>
                  </>
                )}
              </button>
            ) : isLive ? (
              // 3. Live & Registered — Explicit Start
              <button
                onClick={handleStartAssessment}
                disabled={starting || (isQuiz && entryKey.trim().length !== 4)}
                className="w-full py-3.5 bg-[#4F35E8] hover:bg-[#6945F5] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/30 transition-all cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
              >
                {starting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>{statusText}</span>
                  </>
                ) : (
                  <>
                    <Play size={16} className="fill-white" />
                    <span>Start Assessment</span>
                  </>
                )}
              </button>
            ) : isScheduled ? (
              // 4. Scheduled & Registered — Not live yet
              <div className="space-y-2">
                <button
                  disabled
                  className="w-full py-3.5 bg-slate-100 dark:bg-[#111A30] text-slate-400 dark:text-[#71819D] border border-slate-200 dark:border-[#1C2B4A] font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-not-allowed"
                >
                  <Clock size={15} />
                  <span>Assessment Not Live Yet</span>
                </button>
                <p className="text-[10px] text-center text-slate-400 dark:text-[#71819D]">
                  You are registered. Return when the session goes live to start.
                </p>
              </div>
            ) : (
              // 5. Completed / Closed
              <button
                disabled
                className="w-full py-3.5 bg-slate-100 dark:bg-[#111A30] text-slate-400 dark:text-[#71819D] border border-slate-200 dark:border-[#1C2B4A] font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-not-allowed"
              >
                <span>Assessment Closed</span>
              </button>
            )}
          </div>
        </div>

      </div>

      {/* Trial Expiry / Quota Lock Notification Modal */}
      <TrialExpiryModal
        isOpen={showExpiryModal}
        onClose={() => setShowExpiryModal(false)}
        role={role}
        isQuotaLocked={isQuotaLocked}
      />
    </div>
  );
}

