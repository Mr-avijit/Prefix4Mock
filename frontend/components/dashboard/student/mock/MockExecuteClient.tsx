"use client";

/**
 * MockExecuteClient
 * Master orchestrator for the execute page at /student/dashboard/execute/[sessionId]
 *
 * Handles three views:
 *  - "loading"   → Fetching and restoring session
 *  - "wizard"    → Open mock 6-step wizard (WizardView)
 *  - "running"   → Test interface (AssessmentPlayerClient — already exists)
 *  - "completed" → Redirect to Test Hub or inline result
 *  - "expired"   → Session expired screen
 *  - "error"     → Error screen
 *
 * Responsibilities:
 *  - Calls GET /api/student/mocks/session/[id] on mount for restore
 *  - Delegates to WizardView for wizard-state open mock sessions
 *  - Delegates to AssessmentPlayerClient for running sessions
 *  - Re-fetches questions from open/start when wizard completes
 *  - Provides role to child components (student | aspirant)
 */

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2, AlertCircle, Clock, ArrowLeft } from "lucide-react";
import WizardView from "@/components/dashboard/student/mock/WizardView";
import AssessmentPlayerClient from "@/components/shared/library/AssessmentPlayerClient";

type View = "loading" | "wizard" | "running" | "completed" | "expired" | "error";

interface MockExecuteClientProps {
  sessionId: string;
  role: "student" | "aspirant";
}

export default function MockExecuteClient({ sessionId, role }: MockExecuteClientProps) {
  const router = useRouter();
  const [view, setView] = useState<View>("loading");
  const [error, setError] = useState<string | null>(null);
  const [sessionType, setSessionType] = useState<"live" | "open">("live");
  const [wizardData, setWizardData] = useState<any>(null);

  useEffect(() => {
    restoreSession();
  }, [sessionId]);

  const restoreSession = async () => {
    try {
      const res = await fetch(`/api/student/mocks/session/${sessionId}`);
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to load session");
        setView("error");
        return;
      }

      const payload = data.data || data;
      const { state, mock_session_type, wizard_data, result_id } = payload;
      setSessionType(mock_session_type || "live");

      if (state === "completed") {
        setView("completed");
        return;
      }

      if (state === "expired") {
        setView("expired");
        return;
      }

      if (state === "wizard") {
        setWizardData(wizard_data || {});
        setView("wizard");
        return;
      }

      if (state === "running") {
        setView("running");
        return;
      }

      // Unknown state
      setError("Session is in an unknown state. Please return to the dashboard.");
      setView("error");

    } catch (e: any) {
      setError(e.message || "Network error. Please check your connection.");
      setView("error");
    }
  };

  // Called by WizardView when "Begin Mock Test" succeeds (open/start resolved)
  const handleWizardComplete = () => {
    setView("running");
  };

  // ── Views ────────────────────────────────────────────────────────────────────

  if (view === "loading") {
    return (
      <div className="fixed inset-0 z-[1000] bg-[#0d1527] flex flex-col items-center justify-center text-white">
        <Loader2 className="w-10 h-10 animate-spin text-amber-500 mb-4" />
        <p className="text-sm font-semibold tracking-wide animate-pulse text-slate-400">
          Restoring your session...
        </p>
      </div>
    );
  }

  if (view === "error") {
    return (
      <div className="fixed inset-0 z-[1000] bg-[#0d1527] flex flex-col items-center justify-center text-white p-6">
        <div className="max-w-md w-full text-center space-y-4 border border-rose-500/20 bg-rose-500/5 p-6 rounded-2xl">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold text-white">Session Error</h2>
          <p className="text-xs text-slate-400">{error}</p>
          <button
            onClick={() => router.push(`/${role}/dashboard`)}
            className="flex items-center gap-2 mx-auto px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft size={13} /> Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (view === "expired") {
    return (
      <div className="fixed inset-0 z-[1000] bg-[#0d1527] flex flex-col items-center justify-center text-white p-6">
        <div className="max-w-md w-full text-center space-y-4 border border-amber-500/20 bg-amber-500/5 p-6 rounded-2xl">
          <Clock className="w-12 h-12 text-amber-500 mx-auto" />
          <h2 className="text-lg font-bold text-white">Session Expired</h2>
          <p className="text-xs text-slate-400">
            This session has expired or timed out. Your answers up to the point of expiry have been saved.
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-2">
            <button
              onClick={() => router.push(`/${role}/mocks`)}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-md shadow-purple-600/30"
            >
              Go to Test Hub
            </button>
            <button
              onClick={() => router.push(`/${role}/dashboard`)}
              className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (view === "completed") {
    return (
      <div className="fixed inset-0 z-[1000] bg-[#0d1527] flex flex-col items-center justify-center text-white p-6">
        <div className="max-w-md w-full text-center space-y-4 border border-emerald-500/20 bg-emerald-500/5 p-6 rounded-2xl">
          <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mx-auto">
            <span className="text-3xl">✓</span>
          </div>
          <h2 className="text-lg font-bold text-white">Test Already Submitted</h2>
          <p className="text-xs text-slate-400">This test has already been completed. View your results in the Test Hub.</p>
          <div className="flex items-center justify-center gap-2.5 pt-2">
            <button
              onClick={() => router.push(`/${role}/mocks`)}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-md shadow-indigo-600/30"
            >
              Go to Test Hub
            </button>
            <button
              onClick={() => router.push(`/${role}/dashboard`)}
              className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (view === "wizard") {
    return (
      <WizardView
        sessionId={sessionId}
        initialWizardData={wizardData}
        userRole={role}
        onComplete={handleWizardComplete}
      />
    );
  }

  // Running — delegate to existing AssessmentPlayerClient (handles both live + open mock)
  if (view === "running") {
    return <AssessmentPlayerClient sessionId={sessionId} role={role} />;
  }

  return null;
}
