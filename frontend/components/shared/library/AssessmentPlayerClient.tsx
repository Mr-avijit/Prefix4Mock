"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Timer,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  CheckCircle,
  HelpCircle,
  Flag,
  Loader2,
  Check,
  AlertCircle
} from "lucide-react";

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

export default function AssessmentPlayerClient({ sessionId, role }: AssessmentPlayerClientProps) {
  const router = useRouter();
  
  // State variables
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mock, setMock] = useState<any>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [markedForReview, setMarkedForReview] = useState<Record<string, boolean>>({});
  const [visited, setVisited] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<any>(null);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "offline">("saved");

  // Time spent per question tracking
  const [timeSpent, setTimeSpent] = useState<Record<string, number>>({});
  const timerRef = useRef<NodeJS.Timeout | null>(null);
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
        setTimeRemaining(data.time_remaining ?? data.session?.timeRemainingSeconds ?? 3600);
        
        // Restore pre-saved answers from answers map and q.savedAnswer
        const initialAnswers: Record<string, string[]> = { ...(data.answers || data.session?.answers || {}) };
        const initialTimeSpent: Record<string, number> = { ...(data.question_timings || {}) };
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
          data.review_flags.forEach((qid: string) => { flags[qid] = true; });
          setMarkedForReview(flags);
        }
        if (data.visited_questions && Array.isArray(data.visited_questions)) {
          const vis: Record<string, boolean> = {};
          data.visited_questions.forEach((qid: string) => { vis[qid] = true; });
          setVisited(vis);
        }

        // Mark first question visited
        if (data.questions.length > 0) {
          setVisited({ [data.questions[0].id]: true });
          activeQuestionIdRef.current = data.questions[0].id;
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
          [activeId]: (prev[activeId] || 0) + 1
        }));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [loading, submittedResult, timeRemaining]);

  // 3. Tab Switch Blurs (Security Monitoring)
  useEffect(() => {
    if (loading || submittedResult) return;

    const handleBlur = () => {
      setTabSwitchCount((prev) => {
        const next = prev + 1;
        alert(`WARNING: Window tab switch detected. Your exam security profile is active (${next} warnings). Multiple switches may result in automatic submission.`);
        return next;
      });
    };

    window.addEventListener("blur", handleBlur);
    return () => window.removeEventListener("blur", handleBlur);
  }, [loading, submittedResult]);

  // 4. Save Answer to DB (Async Debounced or instant on selection)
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
        timeSpentSeconds: qTimeSpent
      })
    })
      .then((res) => {
        if (res.ok) {
          setSaveStatus("saved");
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

    // Support single choice for now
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
    const qId = questions[idx].id;
    setVisited((prev) => ({ ...prev, [qId]: true }));
    activeQuestionIdRef.current = qId;
    setCurrentIdx(idx);
  };

  const handleToggleReview = (qId: string) => {
    setMarkedForReview((prev) => ({ ...prev, [qId]: !prev[qId] }));
  };

  const handleClearResponse = (qId: string) => {
    setAnswers((prev) => ({ ...prev, [qId]: [] }));
    saveAnswerToDB(qId, []);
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
          timeSpentSeconds: totalTimeSpent
        })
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

  // Render Helpers
  const formatTimer = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    
    if (h > 0) {
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-[1000] bg-slate-950 flex flex-col items-center justify-center text-white">
        <Loader2 className="w-10 h-10 animate-spin text-indigo-500 mb-4" />
        <p className="text-sm font-semibold tracking-wide animate-pulse">Initializing Exam Player Environment...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="fixed inset-0 z-[1000] bg-slate-950 flex flex-col items-center justify-center text-white p-6">
        <div className="max-w-md w-full text-center space-y-4 border border-rose-500/20 bg-rose-500/5 p-6 rounded-2xl">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold text-white">Assessment Error</h2>
          <p className="text-xs text-slate-400">{error}</p>
          <button
            onClick={() => router.push(`/${role}/dashboard`)}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold"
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
      <div className="fixed inset-0 z-[1000] bg-slate-950 text-white flex flex-col items-center justify-center p-6 overflow-y-auto">
        <div className="max-w-md w-full bg-slate-900/60 border border-slate-800 p-8 rounded-2xl space-y-6 text-center backdrop-blur-md shadow-2xl">
          <div className={`p-4 rounded-full mx-auto w-16 h-16 flex items-center justify-center ${isPass ? "bg-emerald-500/10 text-emerald-450 border border-emerald-500/20" : "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20"}`}>
            <CheckCircle className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <h2 className="text-xl font-bold tracking-tight text-white">Assessment Completed</h2>
            <p className="text-xs text-slate-450 uppercase tracking-widest font-semibold">{mock?.title}</p>
          </div>

          {/* Results Details */}
          <div className="grid grid-cols-2 gap-4 border border-slate-800/80 p-4 rounded-xl bg-slate-950/40 text-left">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Total Score</span>
              <span className="text-lg font-bold text-white">{submittedResult.score} / {mock?.total_marks}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Accuracy Rate</span>
              <span className="text-lg font-bold text-white">{submittedResult.accuracy}%</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Correct Answers</span>
              <span className="text-lg font-bold text-emerald-400">{submittedResult.correctAnswers}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Attempted Questions</span>
              <span className="text-lg font-bold text-indigo-400">{submittedResult.attemptedQuestions} / {questions.length}</span>
            </div>
          </div>

          <div className="space-y-3">
            <button
              onClick={() => router.push(`/${role}/dashboard`)}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors"
            >
              Go to Dashboard
            </button>
            <p className="text-[10px] text-slate-500">Your results have been synced and saved in your academic record.</p>
          </div>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIdx];
  const totalAttempted = Object.values(answers).filter(a => a && a.length > 0).length;

  return (
    <div className="fixed inset-0 z-[1000] bg-[#0d1527] text-slate-200 flex flex-col font-sans select-none overflow-hidden">
      
      {/* Top Navbar Header */}
      <header className="h-14 border-b border-slate-800 bg-[#0f1a30]/80 backdrop-blur-md px-6 flex items-center justify-between shadow-md shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-2 w-2 rounded-full bg-indigo-500 animate-pulse"></div>
          <div>
            <h1 className="text-xs font-bold text-white tracking-wide truncate max-w-[200px] sm:max-w-md">{mock?.title}</h1>
            <p className="text-[9px] uppercase tracking-wider font-semibold text-slate-400">Secure Examination Console</p>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-6">
          {/* Autosave Status Pill */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-bold border border-slate-800 bg-slate-900/60 select-none">
            {saveStatus === "saved" && (
              <span className="flex items-center gap-1 text-emerald-400">
                <Check className="w-3 h-3 text-emerald-400 stroke-[3]" /> Saved
              </span>
            )}
            {saveStatus === "saving" && (
              <span className="flex items-center gap-1 text-amber-400">
                <Loader2 className="w-3 h-3 text-amber-400 animate-spin" /> Saving...
              </span>
            )}
            {saveStatus === "offline" && (
              <span className="flex items-center gap-1 text-rose-400">
                <AlertCircle className="w-3 h-3 text-rose-400" /> Offline
              </span>
            )}
          </div>

          {/* Timer element */}
          <div className="flex items-center gap-2 bg-slate-900 border border-slate-850 px-3 py-1.5 rounded-lg text-white font-mono font-bold text-xs select-none">
            <Timer className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className={timeRemaining < 60 ? "text-rose-500 animate-pulse" : ""}>{formatTimer(timeRemaining)}</span>
          </div>

          {/* Submit Button */}
          <button
            onClick={() => setShowSubmitModal(true)}
            className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer uppercase tracking-wider"
          >
            Submit Test
          </button>
        </div>
      </header>

      {/* Main Workspace Frame */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        
        {/* Left Side: Question Pane */}
        <main className="flex-1 flex flex-col min-w-0 p-6 overflow-y-auto no-scrollbar">
          <div className="max-w-3xl w-full mx-auto flex-1 flex flex-col justify-between">
            <div>
              {/* Question Header Status */}
              <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-6">
                <div>
                  <span className="text-[10px] font-bold uppercase text-indigo-400 tracking-wider">Question {currentIdx + 1} of {questions.length}</span>
                  <span className="text-[9px] font-bold text-slate-450 uppercase ml-3 bg-slate-850 px-2 py-0.5 rounded">Single Choice</span>
                </div>
                <div className="flex items-center gap-3 text-[10px] font-bold text-slate-400">
                  <span className="text-emerald-450">+{currentQuestion.marks} Mark(s)</span>
                  {currentQuestion.negative_marks > 0 && (
                    <span className="text-rose-400">-{currentQuestion.negative_marks} Neg.</span>
                  )}
                </div>
              </div>

              {/* Question statement */}
              <div className="space-y-6">
                <div className="text-sm md:text-base font-medium text-white leading-relaxed whitespace-pre-wrap">
                  {currentQuestion.statement}
                </div>

                {/* Options List */}
                <div className="space-y-3">
                  {currentQuestion.options.map((opt) => {
                    const isSelected = (answers[currentQuestion.id] || []).includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        onClick={() => handleSelectOption(currentQuestion.id, opt.id)}
                        className={`w-full text-left p-4 rounded-xl border transition-all flex items-center justify-between group cursor-pointer ${
                          isSelected
                            ? "bg-indigo-650/10 border-indigo-500 text-white shadow-[0_0_15px_rgba(99,102,241,0.05)]"
                            : "bg-slate-900/50 border-slate-800 text-slate-350 hover:bg-slate-900 hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center gap-4">
                          <span className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 transition-all ${
                            isSelected
                              ? "bg-indigo-600 text-white"
                              : "bg-slate-800 text-slate-400 group-hover:bg-slate-700"
                          }`}>
                            {opt.option_key}
                          </span>
                          <span className="text-xs md:text-sm font-medium">{opt.option_text}</span>
                        </div>

                        {isSelected && (
                          <div className="h-4 w-4 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Actions Row */}
            <div className="flex items-center justify-between border-t border-slate-800 pt-6 mt-12 shrink-0">
              <div className="flex items-center gap-3">
                <button
                  onClick={handlePrev}
                  disabled={currentIdx === 0}
                  className="px-3.5 py-2 border border-slate-800 bg-slate-900/50 hover:bg-slate-900 text-slate-300 disabled:opacity-40 disabled:pointer-events-none rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  onClick={handleNext}
                  disabled={currentIdx === questions.length - 1}
                  className="px-3.5 py-2 border border-slate-800 bg-slate-900/50 hover:bg-slate-900 text-slate-300 disabled:opacity-40 disabled:pointer-events-none rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => handleClearResponse(currentQuestion.id)}
                  disabled={!(answers[currentQuestion.id]?.length > 0)}
                  className="px-3.5 py-2 hover:bg-slate-900 text-slate-450 hover:text-slate-300 disabled:opacity-40 disabled:pointer-events-none rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  Clear Response
                </button>
                <button
                  onClick={() => handleToggleReview(currentQuestion.id)}
                  className={`px-3.5 py-2 border rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    markedForReview[currentQuestion.id]
                      ? "bg-purple-650/15 border-purple-500 text-purple-400"
                      : "border-slate-800 bg-slate-900/50 hover:bg-slate-900 text-slate-300 hover:border-slate-700"
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>{markedForReview[currentQuestion.id] ? "Marked for Review" : "Mark for Review"}</span>
                </button>
              </div>
            </div>

          </div>
        </main>

        {/* Right Side: Navigation Panel Drawer */}
        <aside className="w-80 border-l border-slate-800 bg-[#0f1a30]/30 backdrop-blur-sm p-6 hidden lg:flex flex-col justify-between shrink-0">
          <div className="space-y-6">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-450">Question Navigator</h3>
            
            {/* Grid selector */}
            <div className="grid grid-cols-5 gap-2.5">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIdx;
                const isAttempted = answers[q.id]?.length > 0;
                const isMarked = markedForReview[q.id];
                const isVisited = visited[q.id];

                let btnClass = "bg-slate-900 border-slate-800/80 text-slate-500";
                if (isCurrent) {
                  btnClass = "bg-indigo-600/10 border-indigo-500 text-white font-extrabold ring-1 ring-indigo-500/20";
                } else if (isMarked) {
                  btnClass = "bg-purple-600/20 border-purple-500 text-purple-400";
                } else if (isAttempted) {
                  btnClass = "bg-emerald-600/20 border-emerald-500 text-emerald-400";
                } else if (isVisited) {
                  btnClass = "bg-rose-600/20 border-rose-500/80 text-rose-400";
                }

                return (
                  <button
                    key={q.id}
                    onClick={() => jumpToQuestion(idx)}
                    className={`h-9 w-full border rounded-lg text-xs font-bold flex items-center justify-center transition-all cursor-pointer ${btnClass}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color legends code */}
          <div className="border-t border-slate-850 pt-5 space-y-3">
            <h4 className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Legend</h4>
            <div className="grid grid-cols-2 gap-2.5 text-[10px] text-slate-400 font-semibold">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded bg-slate-900 border border-slate-800"></span>
                <span>Unvisited</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded bg-rose-600/20 border border-rose-500"></span>
                <span>Not Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded bg-emerald-600/20 border border-emerald-500"></span>
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded bg-purple-600/20 border border-purple-500"></span>
                <span>Marked</span>
              </div>
            </div>
          </div>
        </aside>

      </div>

      {/* Confirmation Modal Submit Overlay */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/85 backdrop-blur-md" onClick={() => setShowSubmitModal(false)}></div>
          <div className="relative max-w-sm w-full bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-2xl backdrop-blur-xl text-center space-y-6">
            
            <div className="p-3 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 mx-auto w-12 h-12 flex items-center justify-center">
              <HelpCircle className="w-6 h-6" />
            </div>

            <div className="space-y-2">
              <h3 className="text-base font-bold text-white">Ready to submit your exam?</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Confirm your attempt summary. You will not be able to modify your answers after submitting.
              </p>
            </div>

            {/* Attempts summary grid */}
            <div className="grid grid-cols-2 gap-3 border border-slate-800/80 p-3.5 rounded-xl bg-slate-950/40 text-xs text-left">
              <div>
                <span className="text-slate-500 font-semibold block">Attempted</span>
                <span className="text-sm font-bold text-white">{totalAttempted} / {questions.length}</span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold block">Unattempted</span>
                <span className="text-sm font-bold text-slate-400">{questions.length - totalAttempted}</span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowSubmitModal(false)}
                className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-350 hover:text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Keep Writing
              </button>
              <button
                onClick={handleSubmitTest}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold cursor-pointer uppercase tracking-wider"
              >
                Submit Now
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Submitting progress indicator */}
      {submitting && (
        <div className="fixed inset-0 z-[3000] bg-black/90 backdrop-blur-md flex flex-col items-center justify-center text-white">
          <Loader2 className="w-10 h-10 animate-spin text-indigo-500 mb-4" />
          <p className="text-sm font-semibold tracking-wide animate-pulse">Evaluating answers server-side...</p>
        </div>
      )}

    </div>
  );
}
