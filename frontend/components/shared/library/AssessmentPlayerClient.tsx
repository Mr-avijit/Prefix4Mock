"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Loader2, AlertCircle, CheckCircle, LayoutGrid, Clock } from "lucide-react";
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
  option_text: string;
}

interface Question {
  id: string;
  question_order: number;
  question_code: string;
  statement: string;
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
  const [submittedResult, setSubmittedResult] = useState<any>(null);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "offline">("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);

  // Time spent per question tracking
  const [timeSpent, setTimeSpent] = useState<Record<string, number>>({});
  const activeQuestionIdRef = useRef<string>("");

  // 1. Fetch Session Data
  useEffect(() => {
    fetch(`/api/student/mocks/session/${sessionId}`)
      .then(async (res) => {
        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || "Failed to load session details");
        }
        return res.json();
      })
      .then((raw) => {
        const data = raw.data || raw;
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
  }, [sessionId]);

  // 2. Countdown Timer Loop
  useEffect(() => {
    if (loading || submittedResult || timeRemaining <= 0) return;

    const interval = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleAutoSubmit();
          return 0;
        }
        return prev - 1;
      });

      // Increment time spent on the current active question
      const activeId = activeQuestionIdRef.current;
      if (activeId) {
        setTimeSpent((prev) => ({
          ...prev,
          [activeId]: (prev[activeId] || 0) + 1,
        }));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [loading, submittedResult, timeRemaining]);

  // 3. Save Answer to DB
  const saveAnswerToDB = (qId: string, selectedOptions: string[]) => {
    const qTimeSpent = timeSpent[qId] || 0;
    setSaveStatus("saving");

    fetch("/api/student/mocks/save-answer", {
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
      });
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

  // Submit test session
  const handleSubmitTest = async () => {
    setSubmitting(true);
    setShowSubmitModal(false);

    try {
      const totalTimeSpent = Object.values(timeSpent).reduce((a, b) => a + b, 0);

      const res = await fetch("/api/student/mocks/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          timeSpentSeconds: totalTimeSpent,
        }),
      });

      if (!res.ok) {
        throw new Error("Failed to submit exam session.");
      }

      const data = await res.json();
      setSubmittedResult(data.result);
    } catch (e: any) {
      alert(e.message || "Network failure during submission.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAutoSubmit = () => {
    alert("Time has elapsed! Your answers are being submitted automatically.");
    handleSubmitTest();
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

          <div className="space-y-3">
            <button
              onClick={() => router.push(`/${role}/dashboard`)}
              className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-purple-600/30 cursor-pointer"
            >
              Go to Dashboard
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
        onExitClick={() => setShowExitModal(true)}
        onSubmitClick={() => setShowSubmitModal(true)}
      />

      {/* 2. Main Workspace Layout */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left / Main Workspace Column */}
        <main className="flex-1 flex flex-col min-w-0 p-3 sm:p-5 lg:p-6 overflow-y-auto no-scrollbar space-y-4">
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
            onSelectOption={(optId) => handleSelectOption(currentQuestion.id, optId)}
            onToggleReview={() => handleToggleReview(currentQuestion.id)}
            onClearResponse={() => handleClearResponse(currentQuestion.id)}
            onPrev={handlePrev}
            onNext={handleNext}
            onSaveAndNext={handleSaveAndNext}
            onSkip={handleSkip}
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

      {/* Mobile Floating Triggers & Drawer (< 1024px) */}
      <div className="lg:hidden fixed bottom-4 right-4 z-40 flex items-center gap-2">
        <button
          onClick={() => setMobilePaletteOpen(true)}
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-purple-600 text-white font-bold text-xs shadow-xl shadow-purple-600/40 cursor-pointer"
        >
          <LayoutGrid size={15} />
          <span>Palette</span>
        </button>
      </div>

      {/* Mobile Palette Drawer Overlay */}
      {mobilePaletteOpen && (
        <div className="lg:hidden fixed inset-0 z-[1500] flex justify-end">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobilePaletteOpen(false)}
          />
          <div className="relative w-80 max-w-[85vw] h-full bg-white dark:bg-[#0E1830] border-l border-slate-200 dark:border-[#1C2B4A] p-4 overflow-y-auto space-y-4 z-10 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-[#1C2B4A]">
              <span className="font-bold text-xs text-slate-900 dark:text-white uppercase tracking-wider">
                Exam Controls
              </span>
              <button
                onClick={() => setMobilePaletteOpen(false)}
                className="text-slate-400 hover:text-slate-200 text-xs font-bold px-2 py-1"
              >
                ✕ Close
              </button>
            </div>

            <CircularTimer
              timeRemainingSeconds={timeRemaining}
              totalDurationSeconds={totalDuration}
            />

            <QuestionPalette
              questions={questions}
              currentIdx={currentIdx}
              answers={answers}
              markedForReview={markedForReview}
              visited={visited}
              onSelectQuestion={jumpToQuestion}
            />
          </div>
        </div>
      )}

      {/* Confirmation Modals */}
      <SubmitModal
        isOpen={showSubmitModal}
        onClose={() => setShowSubmitModal(false)}
        onSubmit={handleSubmitTest}
        isSubmitting={submitting}
        totalQuestions={questions.length}
        attemptedCount={answeredCount}
        markedCount={markedCount}
      />

      <ExitModal
        isOpen={showExitModal}
        onClose={() => setShowExitModal(false)}
        onConfirmExit={() => router.push(`/${role}/dashboard`)}
      />
    </div>
  );
}
