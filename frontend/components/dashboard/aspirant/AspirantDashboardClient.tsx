"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Compass,
  Hourglass,
  Sliders,
  Award,
  ChevronRight,
  Calendar,
  CheckCircle,
  FileText,
  Bookmark,
  Zap,
  Shield,
  AlertCircle,
  Play,
  Loader2,
  Activity,
  Shuffle
} from "lucide-react";
import TestHubClient from "@/components/dashboard/student/mock/TestHubClient";

export default function AspirantDashboardClient() {
  const router = useRouter();
  
  // Local states
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [showMockModal, setShowMockModal] = useState(false);
  const [mockModalTab, setMockModalTab] = useState<"live" | "open">("live");
  const [mocks, setMocks] = useState<any[]>([]);
  const [loadingMocks, setLoadingMocks] = useState(false);
  const [startingSessionId, setStartingSessionId] = useState<string | null>(null);
  const [startingStatusText, setStartingStatusText] = useState("Preparing secure session...");
  const [startingOpenMock, setStartingOpenMock] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fetch Summary Data
  const fetchSummary = () => {
    setLoading(true);
    fetch("/api/aspirant/dashboard/summary")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load dashboard data");
        return res.json();
      })
      .then((json) => {
        setData(json);
        setLoading(false);
      })
      .catch((e) => {
        console.error(e);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  // Fetch Available Mocks
  const handleOpenMockModal = () => {
    setShowMockModal(true);
    setMockModalTab("live");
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
  };

  // Start Open Mock — creates session → redirects to execute page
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
      router.push(`/aspirant/dashboard/execute/${body.sessionId}`);
    } catch (e: any) {
      setErrorMsg(e.message || "Unable to start open mock.");
    } finally {
      setStartingOpenMock(false);
    }
  };

  // Start Mock Attempt
  const handleStartMock = async (mockId: string) => {
    setStartingSessionId(mockId);
    setStartingStatusText("Checking secure session...");
    setErrorMsg(null);

    await new Promise(r => setTimeout(r, 600));

    try {
      setStartingStatusText("Verifying entitlement & eligibility...");
      const res = await fetch("/api/student/mocks/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mockId })
      });

      const body = await res.json();

      if (res.status === 409 && body.sessionId) {
        // Active session already exists — redirect to it
        setStartingStatusText("Restoring your active session...");
        await new Promise(r => setTimeout(r, 600));
        router.push(`/aspirant/dashboard/execute/${body.sessionId}`);
        return;
      }

      if (!res.ok) {
        throw new Error(body.message || body.error || "Failed to initialize assessment.");
      }

      setStartingStatusText("Creating fresh test session...");
      await new Promise(r => setTimeout(r, 800));
      router.push(`/aspirant/dashboard/execute/${body.sessionId}`);
    } catch (e: any) {
      setErrorMsg(e.message || "Unable to start mock exam.");
      setStartingSessionId(null);
    }
  };

  // Skeleton Loader View
  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="flex items-center justify-between h-8 bg-slate-100 dark:bg-slate-900/60 rounded-lg w-full"></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-[120px] bg-slate-100 dark:bg-slate-900/40 rounded-xl border border-slate-200/40 dark:border-slate-800/40"></div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-[320px] bg-slate-100 dark:bg-slate-900/40 rounded-xl border border-slate-200/40 dark:border-slate-800/40"></div>
          <div className="h-[320px] bg-slate-100 dark:bg-slate-900/40 rounded-xl border border-slate-200/40 dark:border-slate-800/40"></div>
        </div>
      </div>
    );
  }

  const { stats, chartData, syllabusTracker, schedule, entitlement } = data || {};
  const hasAttempts = stats?.mocksTaken > 0;
  const isTrial = entitlement?.state === "FREE_TRIAL";
  const isPremium = entitlement?.state === "ACTIVE";

  return (
    <div className="space-y-5 relative">
      
      {/* ── Header Overview Bar ───────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/50 dark:border-slate-800/50 pb-4">
        <div>
          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-wider uppercase block">
            Aspirant Insights Center
          </span>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Competitive Exam Insights
          </h1>
        </div>

        <div className="flex items-center gap-3 select-none">
          {/* Target Exam code */}
          <span className="flex items-center gap-1.5 text-[10px] font-bold text-sky-500 bg-sky-500/10 px-2.5 py-1 rounded-full border border-sky-500/20">
            <Compass size={11} className="animate-spin" style={{ animationDuration: "12s" }} />
            TARGET: {stats?.targetExamCode || "UPSC"}
          </span>

          {/* Entitlement Badge */}
          {isTrial && (
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-amber-500 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
              Free Trial ({entitlement.trialDaysRemaining} days left)
            </span>
          )}
          {isPremium && (
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-500 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
              <Shield size={11} />
              Premium Active
            </span>
          )}
          {!isTrial && !isPremium && (
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-rose-500 bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/20">
              Trial Expired
            </span>
          )}

          {/* Primary Action Button */}
          <button
            onClick={handleOpenMockModal}
            className="flex items-center gap-1.5 px-4 py-1.5 bg-sky-655 hover:bg-sky-600 text-white rounded-lg text-xs font-bold shadow-md transition-all transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
          >
            <Play size={11} className="fill-white" />
            <span>Execute Mock</span>
          </button>
        </div>
      </div>

      {/* ── KPI Grid (Row 1) ────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">

        {/* KPI Card 1: Target Exam Name */}
        <div className="p-4 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[120px] hover:scale-[1.02] hover:border-sky-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-655 dark:bg-sky-500/15 dark:text-sky-400">
              <Compass size={15} />
            </div>
            <span className="text-xs font-black tracking-tight text-slate-800 dark:text-white leading-tight max-w-[150px] text-right truncate">
              {stats?.targetExam || "UPSC Exam"}
            </span>
          </div>
          <div className="space-y-0.5 mt-auto">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none block">
              Target Exam
            </span>
            <span className="text-[8px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase">
              Targeting next session
            </span>
          </div>
        </div>

        {/* KPI Card 2: Countdown Days */}
        <div className="p-4 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[120px] hover:scale-[1.02] hover:border-rose-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
              <Hourglass size={15} />
            </div>
            <span className="text-2xl font-black tracking-tight text-slate-800 dark:text-white leading-none">
              {stats?.daysRemaining || 0} Days
            </span>
          </div>
          <div className="space-y-0.5 mt-auto">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none block">
              Countdown to Exam
            </span>
            <span className="text-[8px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase">
              Remaining days to Prelims
            </span>
          </div>
        </div>

        {/* KPI Card 3: Syllabus Completed */}
        <div className="p-4 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[120px] hover:scale-[1.02] hover:border-indigo-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-650 dark:bg-indigo-500/15 dark:text-indigo-400">
              <Sliders size={15} />
            </div>
            <span className="text-2xl font-black tracking-tight text-slate-800 dark:text-white leading-none">
              {stats?.prepLevelPercent || 0}%
            </span>
          </div>
          <div className="space-y-0.5 mt-auto">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none block">
              Syllabus Progress
            </span>
            <span className="text-[8px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase">
              Based on overall mock accuracy
            </span>
          </div>
        </div>

        {/* KPI Card 4: Simulated Rank */}
        <div className="p-4 sm:p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[120px] hover:scale-[1.02] hover:border-amber-400/40 transition-all duration-200 shadow-sm relative group overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-650 dark:bg-amber-500/15 dark:text-amber-450">
              <Award size={15} />
            </div>
            <span className="text-lg font-black tracking-tight text-slate-800 dark:text-white leading-none">
              {stats?.simulatedAIR || "AIR —"}
            </span>
          </div>
          <div className="space-y-0.5 mt-auto">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none block">
              Simulated AIR Rank
            </span>
            <span className="text-[8px] font-bold text-slate-450 dark:text-slate-500 tracking-wider block uppercase">
              Score-based estimation
            </span>
          </div>
        </div>
      </div>

      {/* ── Analytics Grid (Row 2: Chart & Side Cards) ───────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Accuracy Progression Chart Card */}
        <div className="lg:col-span-2 p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl flex flex-col justify-between h-[320px]">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide">
              Accuracy Velocity
            </h3>
            <p className="text-xs text-slate-550 dark:text-slate-400 mt-0.5">
              Detailed GS mock test accuracy progression (%)
            </p>
          </div>

          <div className="flex-1 mt-6 relative w-full min-h-0 flex items-center justify-center">
            {hasAttempts ? (
              <AccuracyChart chartData={chartData} />
            ) : (
              <div className="text-center py-6">
                <Activity className="w-10 h-10 text-slate-450 dark:text-slate-600 mx-auto mb-3 animate-pulse" />
                <p className="text-slate-700 dark:text-slate-300 font-semibold text-sm">No performance data yet</p>
                <p className="text-xs text-slate-400 mt-1 max-w-[280px] leading-relaxed">
                  Complete your first competitive mock test to visualize and track your subject accuracy.
                </p>
                <button
                  onClick={handleOpenMockModal}
                  className="mt-4 px-4 py-1.5 bg-sky-655 hover:bg-sky-600 text-white rounded-lg text-xs font-bold transition-all shadow-md cursor-pointer"
                >
                  Execute Mock
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Syllabus tracker topics list */}
        <div className="p-5 border border-border bg-card/70 dark:bg-card/40 backdrop-blur-md rounded-xl space-y-4 h-[320px] flex flex-col justify-between">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide flex items-center gap-2">
            <Bookmark size={15} className="text-sky-500" />
            Syllabus Tracker
          </h3>

          <div className="flex-1 space-y-3 pt-2 overflow-y-auto no-scrollbar">
            {syllabusTracker && syllabusTracker.length > 0 ? (
              syllabusTracker.map((item: any, idx: number) => (
                <div key={idx} className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-500/5 border border-slate-200/40 dark:border-slate-800/30">
                  {idx === 0 ? <CheckCircle size={13} className="text-emerald-400 shrink-0" /> :
                   idx === 1 ? <Sliders size={13} className="text-sky-400 shrink-0" /> :
                               <FileText size={13} className="text-amber-405 shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">{item.subject}</p>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full mt-1.5 overflow-hidden">
                      <div className={`h-full rounded-full ${idx === 0 ? "bg-emerald-500" : idx === 1 ? "bg-sky-500" : "bg-amber-500"}`} style={{ width: `${item.progress}%` }} />
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 shrink-0">{item.progress}%</span>
                </div>
              ))
            ) : null}
          </div>
        </div>

      </div>

      {/* ── Test Hub ─────────────────────────────────────────────────── */}
      <TestHubClient />

      {/* ── Execute Mock Modal (Dual-tab) ─────────────────────────────── */}
      {showMockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setShowMockModal(false)}></div>
          
          <div className="relative max-w-lg w-full bg-[#0d1527]/90 border border-slate-800/80 rounded-2xl p-6 shadow-2xl backdrop-blur-xl flex flex-col max-h-[85vh] overflow-hidden text-slate-200">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Play className="w-4 h-4 fill-sky-400 text-sky-400" />
                  Execute Mock Assessment
                </h3>
                <p className="text-[10px] text-slate-450 mt-0.5">Choose a mock type to begin your session</p>
              </div>
              <button onClick={() => setShowMockModal(false)} className="h-8 w-8 rounded-lg hover:bg-slate-800/60 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>

            {/* Tab Switcher */}
            <div className="flex gap-2 mb-4">
              <button onClick={() => setMockModalTab("live")} className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${mockModalTab === "live" ? "bg-sky-600 text-white" : "bg-slate-800/60 text-slate-400 hover:text-slate-200"}`}>
                <Play className="w-3 h-3 fill-current inline mr-1.5" />Live Mock
              </button>
              <button onClick={() => setMockModalTab("open")} className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${mockModalTab === "open" ? "bg-amber-600 text-white" : "bg-slate-800/60 text-slate-400 hover:text-slate-200"}`}>
                <Shuffle className="w-3 h-3 inline mr-1.5" />Open Mock
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 mb-4 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" /><span>{errorMsg}</span>
              </div>
            )}

            {mockModalTab === "live" && (
              <div className="flex-1 overflow-y-auto pr-1 space-y-3 no-scrollbar">
                {loadingMocks ? (
                  <div className="py-12 flex flex-col items-center justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-sky-500 mb-2" />
                    <p className="text-xs text-slate-455">Loading assessments...</p>
                  </div>
                ) : mocks.length > 0 ? (
                  mocks.map((m) => (
                    <div key={m.id} className="p-4 rounded-xl border border-slate-800/80 bg-slate-900/40 hover:bg-slate-900/80 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[9px] font-black uppercase bg-sky-950 text-sky-455 border border-sky-900 px-2 py-0.5 rounded">{m.mock_code}</span>
                          <h4 className="text-xs font-bold text-white leading-tight">{m.title}</h4>
                        </div>
                        <p className="text-[10px] text-slate-405 line-clamp-2 max-w-sm">{m.description || "No description provided."}</p>
                        <div className="flex items-center gap-3 pt-1 text-[9px] font-bold text-slate-450">
                          <span>Duration: {Math.round(m.duration_seconds / 60)} mins</span>
                          <span>·</span>
                          <span>Total Marks: {m.total_marks}</span>
                        </div>
                      </div>
                      <button onClick={() => handleStartMock(m.id)} disabled={startingSessionId !== null} className="px-4 py-2 bg-sky-655 hover:bg-sky-600 disabled:opacity-50 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                        {startingSessionId === m.id ? (<><Loader2 className="w-3.5 h-3.5 animate-spin" /><span>Preparing...</span></>) : (<><Play className="w-3 h-3 fill-white" /><span>Start</span></>)}
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center space-y-2">
                    <Bookmark className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                    <p className="text-xs font-bold text-slate-350">No Live Mocks Available</p>
                    <p className="text-[10px] text-slate-455 max-w-[240px] mx-auto leading-relaxed">No live competitive mocks active right now. Try an Open Mock instead!</p>
                    <button onClick={() => setMockModalTab("open")} className="mt-3 px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg cursor-pointer">Try Open Mock</button>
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
                  <p className="text-[11px] text-slate-400 leading-relaxed max-w-xs">Configure your own competitive mock test. Choose category, exam, and difficulty through a guided 6-step wizard.</p>
                </div>
                <div className="grid grid-cols-2 gap-2.5 w-full max-w-xs text-[10px] text-slate-400">
                  {[["Questions", "30"],["Duration", "45 mins"],["+Marks", "+1.00"],["-Marks", "-0.25"]].map(([label, val]) => (
                    <div key={label} className="bg-slate-800/50 border border-slate-700/60 rounded-lg p-2.5">
                      <span className="block font-semibold text-slate-500">{label}</span>
                      <span className="font-bold text-white text-xs">{val}</span>
                    </div>
                  ))}
                </div>
                <button onClick={handleStartOpenMock} disabled={startingOpenMock} className="w-full max-w-xs py-3 bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-amber-600/20 disabled:opacity-60 cursor-pointer transition-all">
                  {startingOpenMock ? (<><Loader2 size={16} className="animate-spin" /> Setting up wizard...</>) : (<><Shuffle size={16} /> Start Open Mock Wizard</>)}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Secure Preparation Overlay ── */}
      {startingSessionId && (
        <div className="fixed inset-0 z-[2000] bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center text-center p-6 text-white transition-opacity duration-300">
          <div className="flex flex-col items-center max-w-sm mx-auto space-y-6">
            <div className="w-12 h-12 border-4 border-sky-655 border-t-transparent rounded-full animate-spin"></div>
            <div className="space-y-2">
              <h2 className="text-base font-bold tracking-tight text-white uppercase">Preparing your assessment...</h2>
              <p className="text-xs text-sky-400 font-semibold tracking-wide animate-pulse">{startingStatusText}</p>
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

// Accuracy SVG progression chart component (for GS mocks)
function AccuracyChart({ chartData }: { chartData: any[] }) {
  const defaultLabels = ["GS Mock 1", "GS Mock 2", "GS Mock 3", "GS Mock 4", "GS Mock 5", "GS Mock 6"];
  const displayData = defaultLabels.map((label, idx) => {
    if (idx < chartData.length) {
      return { label: chartData[idx].label, accuracy: chartData[idx].accuracy };
    }
    return { label, accuracy: 0 };
  });

  const svgW = 580;
  const svgH = 180;
  const padL = 40;
  const padR = 20;
  const padT = 20;
  const padB = 30;

  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  const maxVal = 100;
  const minVal = 0;

  const points = displayData.map((d, idx) => {
    const x = padL + (idx / (displayData.length - 1)) * chartW;
    const ratio = (d.accuracy - minVal) / (maxVal - minVal);
    const y = padT + chartH - ratio * chartH;
    return { x, y, accuracy: d.accuracy, label: d.label };
  });

  const pathD = points.length > 0
    ? `M ${points[0].x} ${points[0].y} ` + points.slice(1).map((p) => `L ${p.x} ${p.y}`).join(" ")
    : "";

  const areaD = points.length > 0
    ? `${pathD} L ${points[points.length - 1].x} ${padT + chartH} L ${points[0].x} ${padT + chartH} Z`
    : "";

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      className="w-full h-full text-slate-200 dark:text-slate-805 overflow-visible"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="aspirantScoreGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgb(14, 165, 233)" stopOpacity="0.25" />
          <stop offset="100%" stopColor="rgb(14, 165, 233)" stopOpacity="0.00" />
        </linearGradient>
      </defs>

      {/* Y Axis Guidelines */}
      {[25, 50, 75, 100].map((val) => {
        const ratio = val / maxVal;
        const y = padT + chartH - ratio * chartH;
        return (
          <g key={val} className="opacity-40 dark:opacity-20 text-slate-350 dark:text-slate-650">
            <line
              x1={padL}
              y1={y}
              x2={svgW - padR}
              y2={y}
              stroke="currentColor"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <text
              x={padL - 10}
              y={y + 3}
              textAnchor="end"
              className="fill-slate-400 dark:fill-slate-500 font-bold text-[9px]"
            >
              {val}%
            </text>
          </g>
        );
      })}

      {/* Gradient Area */}
      {areaD && <path d={areaD} fill="url(#aspirantScoreGrad)" />}

      {/* Score Line */}
      {pathD && (
        <path
          d={pathD}
          fill="none"
          stroke="rgb(14, 165, 233)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {/* Score Data Dots */}
      {points.map((pt, idx) => (
        <g key={idx} className="group/dot cursor-pointer">
          <circle
            cx={pt.x}
            cy={pt.y}
            r="4"
            fill="rgb(14, 165, 233)"
            className="stroke-white dark:stroke-slate-900 stroke-2 transition-all duration-150 group-hover/dot:r-5"
          />
          <text
            x={pt.x}
            y={pt.y - 10}
            textAnchor="middle"
            className="fill-slate-800 dark:fill-slate-200 font-extrabold text-[9px] opacity-0 group-hover/dot:opacity-100 transition-opacity"
          >
            {pt.accuracy}%
          </text>
          <text
            x={pt.x}
            y={svgH - 5}
            textAnchor="middle"
            className="fill-slate-400 dark:fill-slate-555 font-bold text-[9px]"
          >
            {pt.label}
          </text>
        </g>
      ))}
    </svg>
  );
}
