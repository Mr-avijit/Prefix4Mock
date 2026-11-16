"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  AlertCircle,
  CheckCircle,
  LayoutGrid,
  Clock,
  Sliders,
  ChevronLeft,
  ChevronRight,
  X,
  Send
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import AssessmentHeader from "./assessment/AssessmentHeader";
import QuestionJourney from "./assessment/QuestionJourney";
import QuestionCard from "./assessment/QuestionCard";
import CircularTimer from "./assessment/CircularTimer";
import QuestionPalette from "./assessment/QuestionPalette";
import SubmitModal from "./assessment/SubmitModal";
import ExitModal from "./assessment/ExitModal";

interface Option {
  id: string;
  option_key: string;
  option_text?: string | null;
  image_url?: string | null;
  option_image_url?: string | null;
}

interface Question {
  id: string;
  question_order: number;
  question_code: string;
  statement?: string | null;
  statement_html?: string | null;
  image_url?: string | null;
  statement_image_url?: string | null;
  media_url?: string | null;
  question_type: string;
  marks: number;
  negative_marks: number;
  options: Option[];
  savedAnswer: { selected_option_ids: string[]; time_spent_seconds: number } | null;
}

interface AssessmentPlayerClientProps {
  sessionId: string;
  role: "student" | "aspirant";
}

export default function AssessmentPlayerClient({
  sessionId,
  role,
}: AssessmentPlayerClientProps) {
  const router = useRouter();

  // State variables
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mock, setMock] = useState<any>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [totalDuration, setTotalDuration] = useState(3600);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [markedForReview, setMarkedForReview] = useState<Record<string, boolean>>({});
  const [visited, setVisited] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [isAutoSubmitting, setIsAutoSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<any>(null);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "offline">("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);

  // Guard against duplicate concurrent submissions
  const submittingRef = useRef<boolean>(false);
  const pendingSavePromiseRef = useRef<Promise<any> | null>(null);

  // Time spent per question tracking
  const [timeSpent, setTimeSpent] = useState<Record<string, number>>({});
  const timeSpentRef = useRef<Record<string, number>>({});
  const activeQuestionIdRef = useRef<string>("");

  // Shared completion workflow (timer expiry, server expiry, manual submit)
  const executeSubmission = useCallback(async (isAuto = false) => {
    if (submittingRef.current || submittedResult) return;
    submittingRef.current = true;
    setSubmitting(true);
    setIsAutoSubmitting(isAuto);
    if (isAuto) {
      setShowSubmitModal(false);
    }
    setSubmissionError(null);

    try {
      // 1. Flush any pending autosave with bounded timeout (2500ms)
      if (pendingSavePromiseRef.current) {
        await Promise.race([
          pendingSavePromiseRef.current,
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]).catch(() => {});
      }

      // If auto-submitting on timer expiry, provide a graceful visual duration for the overlay
      if (isAuto) {
        await new Promise((resolve) => setTimeout(resolve, 800));
      }

      // 2. Compute total elapsed time from ref
      const totalTimeSpent = Object.values(timeSpentRef.current).reduce((a, b) => a + b, 0);

      // 3. Submit atomically to authoritative endpoint
      const res = await fetch(`/api/${role}/mocks/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          timeSpentSeconds: totalTimeSpent,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || errJson.error || "Failed to submit exam session.");
      }

      const resBody = await res.json();
      const resultData = resBody.data?.result || resBody.data || resBody.result || resBody;
      setSubmittedResult(resultData);
      setShowSubmitModal(false);

      // Notify any active dashboards to refresh analytics immediately
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("prefix4mock_assessment_submitted"));
      }
    } catch (err: any) {
      console.error("[executeSubmission] Error:", err);
      submittingRef.current = false;
      setShowSubmitModal(false);
      setSubmissionError(err.message || "Network failure during submission.");
      setSubmitting(false);
      setIsAutoSubmitting(false);
    }
  }, [sessionId, submittedResult, role]);

  const executeSubmissionRef = useRef(executeSubmission);
  executeSubmissionRef.current = executeSubmission;

  // 1. Fetch Session Data
  useEffect(() => {
    fetch(`/api/${role}/mocks/session/${sessionId}`)
      .then(async (res) => {
        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || "Failed to load session details");
        }
        return res.json();
      })
      .then((raw) => {
        const data = raw.data || raw;

        // Terminal state handling: already submitted
        if (data.state === "completed") {
          setMock(data.mock);
          setSubmittedResult(data.result || {
            score: data.result?.score ?? 0,
            percentage: data.result?.percentage ?? 0,
            accuracy: data.result?.accuracy ?? 0,
            totalMarks: data.mock?.total_marks ?? 0,
            attemptedQuestions: data.result?.attemptedQuestions ?? 0,
            correctAnswers: data.result?.correctAnswers ?? 0,
          });
          setLoading(false);
          return;
        }

        // Terminal state handling: server expired
        if (data.state === "expired") {
          setMock(data.mock);
          setTimeRemaining(0);
          setLoading(false);
          executeSubmission(true);
          return;
        }

        setMock(data.mock);
        setQuestions(data.questions || []);

        const remaining = data.time_remaining ?? data.session?.timeRemainingSeconds ?? 3600;
        setTimeRemaining(remaining);
        const duration =
          data.mock?.duration_seconds ||
          (data.mock?.est_duration_mins ? data.mock.est_duration_mins * 60 : 3600);
        setTotalDuration(duration);

        // Restore pre-saved answers from answers map and q.savedAnswer
        const initialAnswers: Record<string, string[]> = {
          ...(data.answers || data.session?.answers || {}),
        };
        const initialTimeSpent: Record<string, number> = {
          ...(data.question_timings || {}),
        };

        (data.questions || []).forEach((q: any) => {
          if (q.savedAnswer?.selected_option_ids?.length && !initialAnswers[q.id]) {
            initialAnswers[q.id] = q.savedAnswer.selected_option_ids;
          }
          if (q.savedAnswer?.time_spent_seconds && !initialTimeSpent[q.id]) {
            initialTimeSpent[q.id] = q.savedAnswer.time_spent_seconds;
          } else if (initialTimeSpent[q.id] === undefined) {
            initialTimeSpent[q.id] = 0;
          }
        });

        setAnswers(initialAnswers);
        setTimeSpent(initialTimeSpent);
        timeSpentRef.current = initialTimeSpent;

        // Restore review flags and visited questions
        if (data.review_flags && Array.isArray(data.review_flags)) {
          const flags: Record<string, boolean> = {};
          data.review_flags.forEach((qid: string) => {
            flags[qid] = true;
          });
          setMarkedForReview(flags);
        }

        if (data.visited_questions && Array.isArray(data.visited_questions)) {
          const vis: Record<string, boolean> = {};
          data.visited_questions.forEach((qid: string) => {
            vis[qid] = true;
          });
          setVisited(vis);
        }

        // Restore active question or default to first question
        if (data.questions && data.questions.length > 0) {
          const targetQId = data.current_question_id || data.session?.current_question_id;
          const foundIdx = targetQId ? data.questions.findIndex((q: any) => q.id === targetQId) : -1;
          const activeIndex = foundIdx !== -1 ? foundIdx : 0;
          const activeQ = data.questions[activeIndex];

          setCurrentIdx(activeIndex);
          activeQuestionIdRef.current = activeQ.id;
          setVisited((prev) => ({ ...prev, [activeQ.id]: true }));
        }

        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || "Failed to initialize test execution.");
        setLoading(false);
      });
  }, [sessionId, role, executeSubmission]);

  // 2. Countdown Timer Loop
  useEffect(() => {
    if (loading || submittedResult || timeRemaining <= 0 || submitting) return;

    const interval = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          executeSubmissionRef.current(true);
          return 0;
        }
        return prev - 1;
      });

      // Increment time spent on the current active question
      const activeId = activeQuestionIdRef.current;
      if (activeId) {
        setTimeSpent((prev) => {
          const next = {
            ...prev,
            [activeId]: (prev[activeId] || 0) + 1,
          };
          timeSpentRef.current = next;
          return next;
        });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [loading, submittedResult, timeRemaining, submitting]);

  // 3. Save Answer to DB
  const saveAnswerToDB = (qId: string, selectedOptions: string[]) => {
    if (submittingRef.current || submittedResult) return;
    const qTimeSpent = timeSpent[qId] || 0;
    setSaveStatus("saving");

    const savePromise = fetch(`/api/${role}/mocks/save-answer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId,
        questionId: qId,
        selectedOptionIds: selectedOptions,
        timeSpentSeconds: qTimeSpent,
      }),
    })
      .then((res) => {
        if (res.ok) {
          setSaveStatus("saved");
          setLastSavedAt(new Date());
        } else {
          setSaveStatus("offline");
          console.warn("Failed to backup answer on backend");
        }
      })
      .catch((e) => {
        setSaveStatus("offline");
        console.error("Error backing up answer:", e);
      })
      .finally(() => {
        if (pendingSavePromiseRef.current === savePromise) {
          pendingSavePromiseRef.current = null;
        }
      });

    pendingSavePromiseRef.current = savePromise;
  };

  const handleSelectOption = (qId: string, optId: string) => {
    const currentSelected = answers[qId] || [];
    let updated: string[];

    if (currentSelected.includes(optId)) {
      updated = [];
    } else {
      updated = [optId];
    }

    setAnswers((prev) => ({ ...prev, [qId]: updated }));
    saveAnswerToDB(qId, updated);
  };

  // Navigations
  const handleNext = () => {
    if (currentIdx < questions.length - 1) {
      const nextId = questions[currentIdx + 1].id;
      setVisited((prev) => ({ ...prev, [nextId]: true }));
      activeQuestionIdRef.current = nextId;
      setCurrentIdx((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentIdx > 0) {
      const prevId = questions[currentIdx - 1].id;
      setVisited((prev) => ({ ...prev, [prevId]: true }));
      activeQuestionIdRef.current = prevId;
      setCurrentIdx((prev) => prev - 1);
    }
  };

  const jumpToQuestion = (idx: number) => {
    if (idx >= 0 && idx < questions.length) {
      const qId = questions[idx].id;
      setVisited((prev) => ({ ...prev, [qId]: true }));
      activeQuestionIdRef.current = qId;
      setCurrentIdx(idx);
      setMobilePaletteOpen(false);
    }
  };

  const handleToggleReview = (qId: string) => {
    setMarkedForReview((prev) => ({ ...prev, [qId]: !prev[qId] }));
  };

  // Mobile bottom sheet body scroll lock & Escape key handler
  useEffect(() => {
    if (mobilePaletteOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobilePaletteOpen) {
        setMobilePaletteOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobilePaletteOpen]);

  const handleClearResponse = (qId: string) => {
    setAnswers((prev) => ({ ...prev, [qId]: [] }));
    saveAnswerToDB(qId, []);
  };

  const handleSaveAndNext = () => {
    handleNext();
  };

  const handleSkip = () => {
    handleNext();
  };

  // ── Render Views ─────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="fixed inset-0 z-[1000] bg-slate-900 dark:bg-[#070D1C] flex flex-col items-center justify-center text-white">
        <Loader2 className="w-10 h-10 animate-spin text-purple-500 mb-4" />
        <p className="text-sm font-semibold tracking-wide animate-pulse text-slate-400">
          Initializing Secure Examination Console...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="fixed inset-0 z-[1000] bg-slate-900 dark:bg-[#070D1C] flex flex-col items-center justify-center text-white p-6">
        <div className="max-w-md w-full text-center space-y-4 border border-rose-500/20 bg-rose-500/5 p-6 rounded-2xl">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold text-white">Assessment Error</h2>
          <p className="text-xs text-slate-400">{error}</p>
          <button
            onClick={() => router.push(`/${role}/dashboard`)}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (submittedResult) {
    const isPass = submittedResult.percentage >= 50;
    return (
      <div className="fixed inset-0 z-[1000] bg-slate-50 dark:bg-[#070D1C] text-slate-900 dark:text-white flex flex-col items-center justify-center p-6 overflow-y-auto">
        <div className="max-w-md w-full bg-white dark:bg-[#0E1830] border border-slate-200 dark:border-[#1C2B4A] p-8 rounded-2xl space-y-6 text-center shadow-2xl">
          <div
            className={`p-4 rounded-full mx-auto w-16 h-16 flex items-center justify-center ${
              isPass
                ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/30"
                : "bg-purple-500/10 text-purple-400 border border-purple-500/30"
            }`}
          >
            <CheckCircle className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Assessment Completed
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-widest font-semibold">
              {mock?.title}
            </p>
          </div>

          {/* Results Details */}
          <div className="grid grid-cols-2 gap-4 border border-slate-200 dark:border-[#1C2B4A] p-4 rounded-xl bg-slate-50 dark:bg-[#0A1022] text-left">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Score</span>
              <span className="text-lg font-bold text-slate-900 dark:text-white">
                {submittedResult.score} / {mock?.total_marks}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Accuracy Rate</span>
              <span className="text-lg font-bold text-slate-900 dark:text-white">
                {submittedResult.accuracy}%
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Correct Answers</span>
              <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                {submittedResult.correctAnswers}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Attempted</span>
              <span className="text-lg font-bold text-purple-600 dark:text-purple-400">
                {submittedResult.attemptedQuestions} / {questions.length}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              onClick={() => router.push(`/${role}/mocks`)}
              className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-purple-600/30 cursor-pointer"
            >
              Go to Test Hub
            </button>
            <button
              onClick={() => router.push(`/${role}/dashboard`)}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-all cursor-pointer"
            >
              Return to Dashboard
            </button>
            <p className="text-[10px] text-slate-400">
              Your results have been synced and saved in your academic record.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIdx] || {
    id: "empty",
    question_order: 1,
    question_code: "Q1",
    statement: "No question data available.",
    question_type: "single_choice",
    marks: 1,
    negative_marks: 0.25,
    options: [],
  };

  const answeredCount = Object.values(answers).filter((a) => a && a.length > 0).length;
  const markedCount = Object.values(markedForReview).filter(Boolean).length;

  return (
    <div className="fixed inset-0 z-[1000] bg-slate-100 dark:bg-[#070D1C] text-slate-900 dark:text-slate-200 flex flex-col font-sans overflow-hidden transition-colors">
      {/* 1. Master Examination Header */}
      <AssessmentHeader
        title={mock?.title || "General Science & Polity — Live Mock 77217B"}
        sessionType={mock?.session_type === "quiz" ? "Live Quiz" : "Live Assessment"}
        saveStatus={saveStatus}
        lastSavedAt={lastSavedAt}
        isSubmitting={submitting}
        onExitClick={() => setShowExitModal(true)}
        onSubmitClick={() => setShowSubmitModal(true)}
      />

      {/* 2. Main Workspace Layout */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left / Main Workspace Column */}
        <main className="flex-1 flex flex-col min-w-0 p-3 sm:p-5 lg:p-6 pb-24 lg:pb-6 overflow-y-auto no-scrollbar space-y-4">
          {/* Question Progress Journey Card */}
          <QuestionJourney
            questions={questions}
            currentIdx={currentIdx}
            answers={answers}
            markedForReview={markedForReview}
            visited={visited}
            onSelectQuestion={jumpToQuestion}
          />

          {/* Question Content & Options Card */}
          <QuestionCard
            question={currentQuestion}
            questionNumber={currentIdx + 1}
            totalQuestions={questions.length}
            sectionName={mock?.subject_name || "General Awareness"}
            selectedOptionIds={answers[currentQuestion.id] || []}
            isMarkedForReview={Boolean(markedForReview[currentQuestion.id])}
            timeSpentSeconds={timeSpent[currentQuestion.id] || 0}
            timeRemainingSeconds={timeRemaining}
            totalDurationSeconds={totalDuration}
            onSelectOption={(optId) => handleSelectOption(currentQuestion.id, optId)}
            onToggleReview={() => handleToggleReview(currentQuestion.id)}
            onClearResponse={() => handleClearResponse(currentQuestion.id)}
            onPrev={handlePrev}
            onNext={handleNext}
            onSaveAndNext={handleSaveAndNext}
            onSkip={handleSkip}
            onSubmitClick={() => setShowSubmitModal(true)}
            isSubmitting={submitting}
            isFirstQuestion={currentIdx === 0}
            isLastQuestion={currentIdx === questions.length - 1}
          />
        </main>

        {/* Right / Sidebar Column (Desktop) */}
        <aside className="w-80 sm:w-84 lg:w-88 xl:w-96 shrink-0 p-3 sm:p-4 lg:p-5 pl-0 flex flex-col min-h-0 h-full max-h-full space-y-3 hidden lg:flex overflow-hidden">
          {/* Circular Countdown Timer */}
          <div className="shrink-0">
            <CircularTimer
              timeRemainingSeconds={timeRemaining}
              totalDurationSeconds={totalDuration}
            />
          </div>

          {/* Question Palette with Grid, Summary & Legend */}
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <QuestionPalette
              questions={questions}
              currentIdx={currentIdx}
              answers={answers}
              markedForReview={markedForReview}
              visited={visited}
              onSelectQuestion={jumpToQuestion}
            />
          </div>
        </aside>
      </div>

      {/* ── MOBILE BOTTOM STICKY NAVIGATION BAR (< lg) ── */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#070D1C]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#1C2B4A] px-3.5 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] shadow-2xl flex items-center justify-between gap-2.5 select-none">
        {/* Previous Button */}
        <button
          type="button"
          onClick={handlePrev}
          disabled={currentIdx === 0}
          className="flex-1 min-w-0 flex items-center justify-center gap-1 py-2.5 px-2 rounded-xl border border-slate-200 dark:border-[#1C2B4A] bg-slate-50 dark:bg-[#0A1022] hover:bg-slate-100 dark:hover:bg-[#111A30] text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
        >
          <ChevronLeft size={15} />
          <span>Previous</span>
        </button>

        {/* Save & Next OR Submit Test when isLastQuestion */}
        {currentIdx === questions.length - 1 ? (
          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            disabled={submitting}
            className="flex-[1.5] min-w-0 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-gradient-to-r from-rose-600 via-pink-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white font-bold text-xs shadow-lg shadow-rose-600/30 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <Loader2 size={14} className="animate-spin text-white" />
                <span>Submitting...</span>
              </>
            ) : (
              <>
                <Send size={13} className="rotate-45" />
                <span>Submit Test</span>
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSaveAndNext}
            className="flex-[1.5] min-w-0 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-purple-600/30 transition-all cursor-pointer"
          >
            <span>Save & Next</span>
            <ChevronRight size={15} />
          </button>
        )}

        {/* Palette Button (Opens Exam Controls Bottom Sheet) */}
        <button
          type="button"
          onClick={() => setMobilePaletteOpen(true)}
          className="flex-1 min-w-0 flex items-center justify-center gap-1 py-2.5 px-2 rounded-xl border border-purple-500/40 bg-purple-500/10 dark:bg-purple-950/40 hover:bg-purple-500/20 text-purple-600 dark:text-purple-300 font-bold text-xs transition-colors cursor-pointer shadow-xs"
        >
          <LayoutGrid size={14} className="text-purple-500 shrink-0" />
          <span>Palette</span>
        </button>
      </div>

      {/* ── MOBILE EXAM CONTROLS BOTTOM SHEET (< lg) ── */}
      <AnimatePresence>
        {mobilePaletteOpen && (
          <div className="lg:hidden fixed inset-0 z-[1500] flex flex-col justify-end">
            {/* Dark Blurred Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => setMobilePaletteOpen(false)}
            />

            {/* Bottom Sheet Modal (Responsive: Max-w-xl on tablets, centered) */}
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="relative w-full md:max-w-xl md:mx-auto max-h-[92vh] h-auto bg-white dark:bg-[#070D1C] border-t border-x border-slate-200 dark:border-[#1C2B4A] rounded-t-[28px] shadow-2xl flex flex-col z-10 overflow-hidden"
            >
              {/* Drag Handle */}
              <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-3 mb-2 shrink-0" />

              {/* Sheet Header */}
              <div className="px-5 py-2.5 flex items-center justify-between border-b border-slate-100 dark:border-[#1C2B4A]/60 shrink-0">
                <div className="flex items-center gap-2">
                  <Sliders size={16} className="text-purple-500 dark:text-purple-400" />
                  <span className="font-bold text-sm text-slate-900 dark:text-white">
                    Exam Controls
                  </span>
                </div>
                <button
                  onClick={() => setMobilePaletteOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  aria-label="Close Exam Controls"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Sheet Scrollable Body */}
              <div className="overflow-y-auto no-scrollbar p-4 space-y-4 flex-1">
                {/* 1. Large Circular Countdown Timer */}
                <div className="w-full flex items-center justify-center">
                  <CircularTimer
                    timeRemainingSeconds={timeRemaining}
                    totalDurationSeconds={totalDuration}
                  />
                </div>

                {/* 2. Question Palette (2x2 filters, 5-col circular buttons, 3+2 status grid) */}
                <QuestionPalette
                  questions={questions}
                  currentIdx={currentIdx}
                  answers={answers}
                  markedForReview={markedForReview}
                  visited={visited}
                  isMobileSheet={true}
                  onSelectQuestion={(idx) => {
                    jumpToQuestion(idx);
                    setMobilePaletteOpen(false);
                  }}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Confirmation Modals */}
      <SubmitModal
        isOpen={showSubmitModal}
        onClose={() => setShowSubmitModal(false)}
        onSubmit={() => executeSubmission(false)}
        isSubmitting={submitting}
        totalQuestions={questions.length}
        attemptedCount={answeredCount}
        markedCount={markedCount}
      />

      <ExitModal
        isOpen={showExitModal}
        onClose={() => setShowExitModal(false)}
        onConfirmExit={() => router.push(`/${role}/mocks`)}
      />

      {/* Non-blocking Auto-submit Progress Overlay */}
      {isAutoSubmitting && (
        <div className="fixed inset-0 z-[2500] bg-black/80 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center text-white">
          <div className="max-w-md w-full bg-slate-900 border border-purple-500/30 p-8 rounded-2xl shadow-2xl flex flex-col items-center space-y-4 animate-in fade-in zoom-in-95">
            <Loader2 className="w-10 h-10 animate-spin text-purple-400" />
            <h3 className="text-lg font-bold">Time Expired — Submitting Exam</h3>
            <p className="text-xs text-slate-400">
              Your assessment countdown has ended. We are safely syncing your answers and finalizing your submission. Please wait a moment.
            </p>
          </div>
        </div>
      )}

      {/* Submission Failure Recovery Dialog */}
      {submissionError && (
        <div className="fixed inset-0 z-[2600] bg-black/80 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center text-white">
          <div className="max-w-md w-full bg-slate-900 border border-rose-500/30 p-8 rounded-2xl shadow-2xl flex flex-col items-center space-y-4">
            <AlertCircle className="w-12 h-12 text-rose-500" />
            <h3 className="text-lg font-bold">Submission Failed</h3>
            <p className="text-xs text-rose-300">{submissionError}</p>
            <div className="flex items-center gap-3 w-full pt-2">
              <button
                type="button"
                onClick={() => {
                  setSubmissionError(null);
                  executeSubmission(isAutoSubmitting);
                }}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-lg shadow-rose-600/30"
              >
                Retry Submission
              </button>
              <button
                type="button"
                onClick={() => router.push(`/${role}/mocks`)}
                className="py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Exit to Test Hub
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
