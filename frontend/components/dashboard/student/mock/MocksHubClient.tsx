"use client";

import React, { useState, useEffect, useCallback } from "react";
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
  Sparkles,
  Layers,
  ArrowRight,
  ShieldCheck,
  RotateCcw,
  MapPin,
} from "lucide-react";
import TestHubClient from "./TestHubClient";

interface MocksHubClientProps {
  role?: "student" | "aspirant";
}

export default function MocksHubClient({ role = "student" }: MocksHubClientProps) {
  const router = useRouter();

  const [showMockModal, setShowMockModal] = useState(false);
  const [modalCategory, setModalCategory] = useState<"mock" | "quiz" | "open">("mock");
  const [statusFilter, setStatusFilter] = useState<"live" | "scheduled">("live");

  const [sessions, setSessions] = useState<any[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [registeringId, setRegisteringId] = useState<string | null>(null);

  const [startingSessionId, setStartingSessionId] = useState<string | null>(null);
  const [startingStatusText, setStartingStatusText] = useState("Preparing secure session...");
  const [startingOpenMock, setStartingOpenMock] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Quiz Entry Key Modal State
  const [selectedQuizForEntry, setSelectedQuizForEntry] = useState<any | null>(null);
  const [entryKeyInput, setEntryKeyInput] = useState("");
  const [keyError, setKeyError] = useState<string | null>(null);
  const [keyLocked, setKeyLocked] = useState(false);
  const [verifyingKey, setVerifyingKey] = useState(false);

  // 1. Fetch sessions for the active modal tab
  const fetchAvailableSessions = useCallback(async (type: "mock" | "quiz", status: "live" | "scheduled") => {
    setLoadingSessions(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/student/mocks/available?session_type=${type}&status=${status}`);
      if (!res.ok) throw new Error("Failed to load sessions");
      const json = await res.json();
      const list = json.data?.mocks || json.mocks || [];
      setSessions(list);
    } catch (e: any) {
      console.error(e);
      setErrorMsg("Failed to retrieve sessions. Please try again.");
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  const handleOpenMockModal = (category: "mock" | "quiz" | "open") => {
    setShowMockModal(true);
    setModalCategory(category);
    if (category !== "open") {
      fetchAvailableSessions(category, statusFilter);
    }
  };

  useEffect(() => {
    if (showMockModal && modalCategory !== "open") {
      fetchAvailableSessions(modalCategory, statusFilter);
    }
  }, [showMockModal, modalCategory, statusFilter, fetchAvailableSessions]);

  // 2. Pre-registration for scheduled sessions
  const handleRegister = async (mockId: string) => {
    setRegisteringId(mockId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/student/mocks/${mockId}/register`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || "Failed to register for session");
      }
      // Update local session state
      setSessions((prev) =>
        prev.map((s) => (s.id === mockId ? { ...s, is_registered: true } : s))
      );
    } catch (e: any) {
      setErrorMsg(e.message || "Registration failed.");
    } finally {
      setRegisteringId(null);
    }
  };

  // 3. Start Mock session (direct, no key required)
  const handleStartMock = async (mockId: string) => {
    setStartingSessionId(mockId);
    setStartingStatusText("Checking session availability...");
    setErrorMsg(null);

    await new Promise((r) => setTimeout(r, 400));

    try {
      // Ensure registration exists before starting mock
      const targetSession = sessions.find((s) => s.id === mockId);
      if (targetSession && !targetSession.is_registered) {
        setStartingStatusText("Registering for mock session...");
        const regRes = await fetch(`/api/student/mocks/${mockId}/register`, { method: "POST" });
        if (!regRes.ok) {
          const regData = await regRes.json();
          throw new Error(regData.message || regData.error || "Failed to register for session");
        }
        setSessions((prev) => prev.map((s) => s.id === mockId ? { ...s, is_registered: true } : s));
      }

      setStartingStatusText("Verifying eligibility & session state...");
      const res = await fetch("/api/student/mocks/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mockId }),
      });

      const body = await res.json();

      if (res.status === 409 && (body.sessionId || body.data?.session?.id)) {
        const activeId = body.sessionId || body.data?.session?.id;
        setStartingStatusText("Restoring active session...");
        await new Promise((r) => setTimeout(r, 400));
        router.push(`/${role}/dashboard/execute/${activeId}`);
        return;
      }

      if (!res.ok) {
        throw new Error(body.message || body.error || "Failed to start assessment.");
      }

      const activeId = body.session?.id || body.data?.session?.id;
      setStartingStatusText("Loading assessment environment...");
      await new Promise((r) => setTimeout(r, 400));
      router.push(`/${role}/dashboard/execute/${activeId}`);
    } catch (e: any) {
      setErrorMsg(e.message || "Unable to start mock exam.");
      setStartingSessionId(null);
    }
  };

  // 4. Start Quiz session with 4-character Entry Key verification
  const handleStartQuizWithKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuizForEntry) return;

    const trimmedKey = entryKeyInput.trim().toUpperCase();
    if (trimmedKey.length !== 4) {
      setKeyError("Entry Key must be exactly 4 alphanumeric characters.");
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

      const body = await res.json();

      if (res.status === 429) {
        setKeyLocked(true);
        setKeyError(body.error || "Too many failed attempts. Entry temporarily locked.");
        setVerifyingKey(false);
        return;
      }

      if (res.status === 403) {
        setKeyError(body.error || "Invalid Entry Key. Please verify and try again.");
        setVerifyingKey(false);
        return;
      }

      if (res.status === 409 && (body.sessionId || body.data?.session?.id)) {
        const activeId = body.sessionId || body.data?.session?.id;
        setSelectedQuizForEntry(null);
        setShowMockModal(false);
        router.push(`/${role}/dashboard/execute/${activeId}`);
        return;
      }

      if (!res.ok) {
        throw new Error(body.error || body.message || "Failed to verify entry key");
      }

      const activeId = body.session?.id || body.data?.session?.id;
      setSelectedQuizForEntry(null);
      setShowMockModal(false);
      router.push(`/${role}/dashboard/execute/${activeId}`);
    } catch (err: any) {
      setKeyError(err.message || "An unexpected error occurred during verification.");
      setVerifyingKey(false);
    }
  };

  // 5. Start Open Mock wizard
  const handleStartOpenMock = async () => {
    setStartingOpenMock(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/student/mocks/open/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.message || body.error || "Failed to create open mock session.");
      }
      setShowMockModal(false);
      router.push(`/${role}/dashboard/execute/${body.sessionId}`);
    } catch (e: any) {
      setErrorMsg(e.message || "Unable to start open mock.");
    } finally {
      setStartingOpenMock(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-card/40 backdrop-blur-md">
        <div className="space-y-1">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="text-indigo-500" size={20} />
            Assessment Center & Live Sessions
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Participate in timed Mock Exams, fast-paced Quiz Sessions, or configure custom practice sets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => handleOpenMockModal("mock")}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer transition-all hover:scale-[1.02]"
          >
            <Play size={13} className="fill-white" />
            Mock Exams
          </button>
          <button
            onClick={() => handleOpenMockModal("quiz")}
            className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer transition-all hover:scale-[1.02]"
          >
            <Sparkles size={13} />
            Quiz Sessions
          </button>
          <button
            onClick={() => handleOpenMockModal("open")}
            className="flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer transition-all hover:scale-[1.02]"
          >
            <Shuffle size={13} />
            Open Practice
          </button>
        </div>
      </div>

      <TestHubClient />

      {/* Main Execution / Discovery Modal */}
      {showMockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setShowMockModal(false)} />

          <div className="relative max-w-xl w-full bg-[#0d1527] border border-slate-800 rounded-2xl p-6 shadow-2xl flex flex-col max-h-[85vh] overflow-hidden text-slate-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Play className="w-4 h-4 fill-indigo-400 text-indigo-400" />
                  Live Assessment Hub
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Select a live exam, quiz session, or open practice
                </p>
              </div>
              <button
                onClick={() => setShowMockModal(false)}
                className="h-8 w-8 rounded-lg hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Top Category Tabs */}
            <div className="flex gap-2 mb-4 bg-slate-900/60 p-1 rounded-xl border border-slate-800/80">
              <button
                onClick={() => setModalCategory("mock")}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  modalCategory === "mock"
                    ? "bg-indigo-600 text-white shadow-md"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Mock Exams
              </button>
              <button
                onClick={() => setModalCategory("quiz")}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  modalCategory === "quiz"
                    ? "bg-purple-600 text-white shadow-md"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Quiz Sessions
              </button>
              <button
                onClick={() => setModalCategory("open")}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  modalCategory === "open"
                    ? "bg-amber-600 text-white shadow-md"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Shuffle className="w-3.5 h-3.5" />
                Open Practice
              </button>
            </div>

            {/* Status Filter Sub-Tabs for Mock & Quiz */}
            {modalCategory !== "open" && (
              <div className="flex gap-2 mb-3">
                <button
                  onClick={() => setStatusFilter("live")}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    statusFilter === "live"
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : "bg-slate-900/40 text-slate-400 hover:text-slate-300 border border-transparent"
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Live Now
                </button>
                <button
                  onClick={() => setStatusFilter("scheduled")}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    statusFilter === "scheduled"
                      ? "bg-blue-500/20 text-blue-300 border border-blue-500/40"
                      : "bg-slate-900/40 text-slate-400 hover:text-slate-300 border border-transparent"
                  }`}
                >
                  <Calendar className="w-3 h-3 text-blue-400" />
                  Upcoming & Scheduled
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 mb-4 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* List for Mocks and Quizzes */}
            {modalCategory !== "open" && (
              <div className="flex-1 overflow-y-auto pr-1 space-y-3 no-scrollbar min-h-[220px]">
                {loadingSessions ? (
                  <div className="py-12 flex flex-col items-center justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mb-2" />
                    <p className="text-xs text-slate-400">Loading {modalCategory === "mock" ? "Mock Exams" : "Quiz Sessions"}...</p>
                  </div>
                ) : sessions.length > 0 ? (
                  sessions.map((m) => (
                    <div
                      key={m.id}
                      className="p-4 rounded-xl border border-slate-800 bg-slate-900/50 hover:bg-slate-900/80 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded border font-mono ${
                              m.session_type === "quiz"
                                ? "bg-purple-950 text-purple-300 border-purple-800"
                                : "bg-indigo-950 text-indigo-300 border-indigo-800"
                            }`}
                          >
                            {m.session_type === "quiz" ? "QUIZ" : "MOCK"} #{m.mock_code}
                          </span>

                          {m.requires_entry_key && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300">
                              <Key className="w-2.5 h-2.5" /> Entry Key
                            </span>
                          )}

                          {m.is_registered && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                              <CheckCircle2 className="w-2.5 h-2.5" /> Registered
                            </span>
                          )}
                        </div>

                        <h4 className="text-xs font-bold text-white leading-snug">{m.title}</h4>
                        <p className="text-[10px] text-slate-400 line-clamp-2">{m.description || "No description provided."}</p>

                        {m.session_type === "quiz" && m.venue && (
                          <div className="flex items-center gap-1.5 text-[9px] text-purple-300 font-medium">
                            <MapPin className="w-2.5 h-2.5 text-purple-400 shrink-0" />
                            <span className="line-clamp-1">{m.venue}</span>
                          </div>
                        )}

                        <div className="flex items-center gap-3 pt-1 text-[9px] font-bold text-slate-400">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-500" />
                            {Math.round(m.duration_seconds / 60)} mins
                          </span>
                          <span>•</span>
                          <span>Marks: {m.total_marks}</span>
                          {m.scheduled_at && (
                            <>
                              <span>•</span>
                              <span>{new Date(m.scheduled_at).toLocaleDateString()}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Action Button */}
                      <div className="shrink-0 flex items-center justify-end">
                        {m.active_session_id ? (
                          <button
                            onClick={() => router.push(`/${role}/dashboard/execute/${m.active_session_id}`)}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer shadow-md"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Resume</span>
                          </button>
                        ) : m.status === "live" ? (
                          m.requires_entry_key ? (
                            <button
                              onClick={() => {
                                setSelectedQuizForEntry(m);
                                setEntryKeyInput("");
                                setKeyError(null);
                                setKeyLocked(false);
                              }}
                              className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer shadow-md"
                            >
                              <Key className="w-3 h-3" />
                              <span>Enter Key & Start</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => handleStartMock(m.id)}
                              disabled={startingSessionId !== null}
                              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer shadow-md"
                            >
                              {startingSessionId === m.id ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Starting...</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3 fill-white" />
                                  <span>Start Mock</span>
                                </>
                              )}
                            </button>
                          )
                        ) : (
                          // Scheduled status
                          m.is_registered ? (
                            <button
                              disabled
                              className="px-3.5 py-1.5 bg-slate-800 text-slate-400 font-bold text-xs rounded-lg flex items-center gap-1.5 cursor-not-allowed border border-slate-700"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Registered</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => handleRegister(m.id)}
                              disabled={registeringId === m.id}
                              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                            >
                              {registeringId === m.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Calendar className="w-3.5 h-3.5" />
                              )}
                              <span>Pre-Register</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center space-y-2">
                    <BookOpen className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                    <p className="text-xs font-bold text-slate-300">
                      No {statusFilter === "live" ? "Live" : "Scheduled"}{" "}
                      {modalCategory === "mock" ? "Mock Exams" : "Quiz Sessions"} Available
                    </p>
                    <p className="text-[11px] text-slate-400 max-w-[260px] mx-auto leading-relaxed">
                      Check back shortly or try custom practice via Open Mock!
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Open Mock Wizard Tab */}
            {modalCategory === "open" && (
              <div className="flex-1 flex flex-col justify-center items-center text-center py-6 space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mx-auto">
                  <Shuffle size={24} className="text-amber-400" />
                </div>
                <div className="space-y-1.5">
                  <h4 className="text-sm font-bold text-white">Open Practice Assessment</h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed max-w-xs">
                    Build a personalized mock exam dynamically matching your subject, class, and difficulty preferences.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 w-full max-w-xs text-[10px] text-slate-400">
                  {[
                    ["Questions", "30"],
                    ["Duration", "45 mins"],
                    ["+Marks", "+1.00"],
                    ["-Marks", "-0.25"],
                  ].map(([label, val]) => (
                    <div key={label} className="bg-slate-800/50 border border-slate-700/60 rounded-lg p-2.5">
                      <span className="block font-semibold text-slate-500">{label}</span>
                      <span className="font-bold text-white text-xs">{val}</span>
                    </div>
                  ))}
                </div>

                <button
                  onClick={handleStartOpenMock}
                  disabled={startingOpenMock}
                  className="w-full max-w-xs py-2.5 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-amber-600/20 disabled:opacity-60 cursor-pointer transition-all"
                >
                  {startingOpenMock ? (
                    <>
                      <Loader2 size={14} className="animate-spin" /> Initializing Wizard...
                    </>
                  ) : (
                    <>
                      <Shuffle size={14} /> Start Open Practice Wizard
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4-Character Quiz Entry Key Verification Modal */}
      {selectedQuizForEntry && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative max-w-sm w-full bg-[#0d1527] border border-purple-500/30 rounded-2xl p-6 shadow-2xl text-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-purple-400 font-bold text-sm">
                <Key className="w-4 h-4" />
                <span>Quiz Entry Key</span>
              </div>
              <button
                onClick={() => setSelectedQuizForEntry(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1">
              <h4 className="text-xs font-bold text-white line-clamp-1">{selectedQuizForEntry.title}</h4>
              <p className="text-[10px] text-slate-400">
                Please enter the 4-character access key provided by your instructor or host.
              </p>
            </div>

            <form onSubmit={handleStartQuizWithKey} className="space-y-4">
              <div>
                <input
                  type="text"
                  maxLength={4}
                  autoFocus
                  disabled={verifyingKey || keyLocked}
                  value={entryKeyInput}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
                    setEntryKeyInput(cleaned);
                    setKeyError(null);
                  }}
                  placeholder="A7K2"
                  className="w-full text-center text-2xl tracking-[0.4em] font-mono font-black py-3 bg-slate-900 border-2 border-purple-500/40 focus:border-purple-400 rounded-xl text-purple-300 placeholder-slate-700 focus:outline-none uppercase"
                />
              </div>

              {keyError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{keyError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedQuizForEntry(null)}
                  disabled={verifyingKey}
                  className="px-3 py-2 text-xs font-medium text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={verifyingKey || keyLocked || entryKeyInput.trim().length !== 4}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md"
                >
                  {verifyingKey ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Verifying...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5" /> Verify & Join
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Starting Assessment Transition Overlay */}
      {startingSessionId && (
        <div className="fixed inset-0 z-[2000] bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center text-center p-6 text-white transition-opacity duration-300">
          <div className="flex flex-col items-center max-w-sm mx-auto space-y-6">
            <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
            <div className="space-y-2">
              <h2 className="text-base font-bold tracking-tight text-white uppercase">Launching Assessment...</h2>
              <p className="text-xs text-indigo-400 font-semibold tracking-wide animate-pulse">{startingStatusText}</p>
            </div>
            <p className="text-[10px] text-slate-500 leading-normal max-w-[260px]">
              Synchronizing exam questions, initializing tamper detection, and locking session timer.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
