"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Play, Shuffle, Loader2, AlertCircle, BookOpen, Shield, Zap } from "lucide-react";
import TestHubClient from "./TestHubClient";

export default function MocksHubClient() {
  const router = useRouter();
  
  const [showMockModal, setShowMockModal] = useState(false);
  const [mockModalTab, setMockModalTab] = useState<"live" | "open">("live");
  const [mocks, setMocks] = useState<any[]>([]);
  const [loadingMocks, setLoadingMocks] = useState(false);
  const [startingSessionId, setStartingSessionId] = useState<string | null>(null);
  const [startingStatusText, setStartingStatusText] = useState("Preparing secure session...");
  const [startingOpenMock, setStartingOpenMock] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleOpenMockModal = (tab: "live" | "open") => {
    setShowMockModal(true);
    setMockModalTab(tab);
    if (tab === "live") {
      setLoadingMocks(true);
      setErrorMsg(null);
      fetch("/api/student/mocks/available")
        .then(async (res) => {
          if (!res.ok) throw new Error("Failed to load live mocks");
          return res.json();
        })
        .then((json) => {
          setMocks(json.mocks || []);
          setLoadingMocks(false);
        })
        .catch((e) => {
          console.error(e);
          setErrorMsg("Failed to retrieve live mocks. Please try again.");
          setLoadingMocks(false);
        });
    }
  };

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
      router.push(`/student/dashboard/execute/${body.sessionId}`);
    } catch (e: any) {
      setErrorMsg(e.message || "Unable to start open mock.");
    } finally {
      setStartingOpenMock(false);
    }
  };

  const handleStartMock = async (mockId: string) => {
    setStartingSessionId(mockId);
    setStartingStatusText("Checking secure session...");
    setErrorMsg(null);

    await new Promise((r) => setTimeout(r, 600));

    try {
      setStartingStatusText("Verifying entitlement & eligibility...");
      const res = await fetch("/api/student/mocks/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mockId }),
      });

      const body = await res.json();

      if (res.status === 409 && body.sessionId) {
        setStartingStatusText("Restoring your active session...");
        await new Promise((r) => setTimeout(r, 600));
        router.push(`/student/dashboard/execute/${body.sessionId}`);
        return;
      }

      if (!res.ok) {
        throw new Error(body.message || body.error || "Failed to initialize assessment.");
      }

      setStartingStatusText("Creating fresh test session...");
      await new Promise((r) => setTimeout(r, 800));
      router.push(`/student/dashboard/execute/${body.sessionId}`);
    } catch (e: any) {
      setErrorMsg(e.message || "Unable to start mock exam.");
      setStartingSessionId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl border border-slate-200/50 dark:border-slate-800/50 bg-white dark:bg-card/40 backdrop-blur-md">
        <div className="space-y-1">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="text-indigo-500" size={20} />
            Test Hub & Assessment Center
          </h1>
          <p className="text-xs text-slate-505 dark:text-slate-400">
            Attempt assigned live mock exams or configure a customized open mock assessment to test your skills.
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <button
            onClick={() => handleOpenMockModal("live")}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-650 hover:bg-indigo-755 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer transition-all hover:scale-[1.02]"
          >
            <Play size={13} className="fill-white" />
            Live Mocks
          </button>
          <button
            onClick={() => handleOpenMockModal("open")}
            className="flex items-center gap-2 px-4 py-2 bg-amber-605 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer transition-all hover:scale-[1.02]"
          >
            <Shuffle size={13} />
            Open Mock Wizard
          </button>
        </div>
      </div>

      <TestHubClient />

      {showMockModal && (
        <div className="fixed inset-0 z-55 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setShowMockModal(false)}></div>
          
          <div className="relative max-w-lg w-full bg-[#0d1527]/90 border border-slate-800/80 rounded-2xl p-6 shadow-2xl backdrop-blur-xl flex flex-col max-h-[85vh] overflow-hidden text-slate-200">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Play className="w-4 h-4 fill-indigo-400 text-indigo-400" />
                  Execute Mock Assessment
                </h3>
                <p className="text-[10px] text-slate-455 mt-0.5">Select your preferred test format below</p>
              </div>
              <button
                onClick={() => setShowMockModal(false)}
                className="h-8 w-8 rounded-lg hover:bg-slate-800/60 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex gap-2 mb-4">
              <button
                onClick={() => setMockModalTab("live")}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  mockModalTab === "live" ? "bg-indigo-600 text-white" : "bg-slate-800/60 text-slate-400 hover:text-slate-200"
                }`}
              >
                <Play className="w-3 h-3 fill-current inline mr-1.5" />
                Live Mock
              </button>
              <button
                onClick={() => setMockModalTab("open")}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  mockModalTab === "open" ? "bg-amber-600 text-white" : "bg-slate-800/60 text-slate-400 hover:text-slate-200"
                }`}
              >
                <Shuffle className="w-3 h-3 inline mr-1.5" />
                Open Mock
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 mb-4 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {mockModalTab === "live" && (
              <div className="flex-1 overflow-y-auto pr-1 space-y-3 no-scrollbar">
                {loadingMocks ? (
                  <div className="py-12 flex flex-col items-center justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mb-2" />
                    <p className="text-xs text-slate-455">Retrieving active assessments...</p>
                  </div>
                ) : mocks.length > 0 ? (
                  mocks.map((m) => (
                    <div
                      key={m.id}
                      className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/40 hover:bg-slate-900/80 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[9px] font-black uppercase bg-indigo-950 text-indigo-400 border border-indigo-900 px-2 py-0.5 rounded">
                            {m.mock_code}
                          </span>
                          <h4 className="text-xs font-bold text-white leading-tight">{m.title}</h4>
                        </div>
                        <p className="text-[10px] text-slate-400 line-clamp-2 max-w-sm">{m.description || "No description provided."}</p>
                        <div className="flex items-center gap-3 pt-1 text-[9px] font-bold text-slate-450">
                          <span>Duration: {Math.round(m.duration_seconds / 60)} mins</span>
                          <span>·</span>
                          <span>Total Marks: {m.total_marks}</span>
                        </div>
                      </div>
                      <button
                        onClick={() => handleStartMock(m.id)}
                        disabled={startingSessionId !== null}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                      >
                        {startingSessionId === m.id ? (
                          <><Loader2 className="w-3.5 h-3.5 animate-spin" /><span>Preparing...</span></>
                        ) : (
                          <><Play className="w-3 h-3 fill-white" /><span>Start</span></>
                        )}
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center space-y-2">
                    <BookOpen className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                    <p className="text-xs font-bold text-slate-350">No Live Mocks Available</p>
                    <p className="text-[10px] text-slate-455 max-w-[240px] mx-auto leading-relaxed">
                      No live mock tests are currently assigned to your role. Try an Open Mock instead!
                    </p>
                    <button onClick={() => setMockModalTab("open")} className="mt-3 px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg cursor-pointer">
                      Try Open Mock
                    </button>
                  </div>
                )}
              </div>
            )}

            {mockModalTab === "open" && (
              <div className="flex-1 flex flex-col justify-center items-center text-center py-6 space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mx-auto">
                  <Shuffle size={24} className="text-amber-400" />
                </div>
                <div className="space-y-2">
                  <h4 className="text-sm font-bold text-white">Open / Custom Mock</h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed max-w-xs">
                    Configure your own mock test through a quick 6-step setup wizard.
                    Choose language, subject, difficulty, and get a dynamically generated question set.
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
                  className="w-full max-w-xs py-3 bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-amber-600/20 disabled:opacity-60 cursor-pointer transition-all"
                >
                  {startingOpenMock ? (
                    <><Loader2 size={16} className="animate-spin" /> Setting up wizard...</>
                  ) : (
                    <><Shuffle size={16} /> Start Open Mock Wizard</>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {startingSessionId && (
        <div className="fixed inset-0 z-[2000] bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center text-center p-6 text-white transition-opacity duration-300">
          <div className="flex flex-col items-center max-w-sm mx-auto space-y-6">
            <div className="w-12 h-12 border-4 border-indigo-650 border-t-transparent rounded-full animate-spin"></div>
            <div className="space-y-2">
              <h2 className="text-base font-bold tracking-tight text-white uppercase">Preparing your assessment...</h2>
              <p className="text-xs text-indigo-400 font-semibold tracking-wide animate-pulse">{startingStatusText}</p>
            </div>
            <p className="text-[10px] text-slate-500 leading-normal max-w-[250px]">
              Verifying login session, setting up browser security tokens, and matching eligibility credentials.
            </p>
          </div>
        </div>
      )}

    </div>
  );
}