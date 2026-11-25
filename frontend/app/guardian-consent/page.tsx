"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  XCircle,
  FileText,
  User,
  RefreshCw,
  ArrowRight,
  ShieldAlert,
} from "lucide-react";

function GuardianConsentContent() {
  const searchParams = useSearchParams();
  const rawToken = searchParams.get("token") || "";

  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [sessionData, setSessionData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionTaken, setActionTaken] = useState<"GRANT" | "DECLINE" | null>(null);
  const [affirmativeChecked, setAffirmativeChecked] = useState<boolean>(false);
  const [declineReason, setDeclineReason] = useState<string>("");
  const [showDeclineModal, setShowDeclineModal] = useState<boolean>(false);

  useEffect(() => {
    if (!rawToken) {
      setLoading(false);
      setError("No guardian authorization token provided. Please check the link sent to your email or SMS.");
      return;
    }

    const verifySession = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(`/api/guardian/consent-session?token=${encodeURIComponent(rawToken)}`);
        const data = await res.json();

        if (res.ok && data.success) {
          setSessionData(data.data);
        } else {
          setError(data.message || data.error || "Invalid or expired guardian authorization link.");
        }
      } catch (err: any) {
        setError("Network error while validating guardian consent link.");
      } finally {
        setLoading(false);
      }
    };

    verifySession();
  }, [rawToken]);

  const handleGrantConsent = async () => {
    if (!affirmativeChecked) {
      setError("You must check the affirmative confirmation box to grant consent.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/guardian/consent-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: rawToken,
          action: "GRANT",
          affirmativeAgreement: true,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setActionTaken("GRANT");
        setActionSuccess(data.message || "Guardian consent has been successfully recorded.");
      } else {
        setError(data.message || data.error || "Failed to record consent.");
      }
    } catch (err: any) {
      setError("Network error while submitting guardian consent.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeclineConsent = async () => {
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/guardian/consent-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: rawToken,
          action: "DECLINE",
          reason: declineReason || "Guardian declined consent request",
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setActionTaken("DECLINE");
        setShowDeclineModal(false);
        setActionSuccess(data.message || "Guardian consent request has been declined.");
      } else {
        setError(data.message || data.error || "Failed to decline consent.");
      }
    } catch (err: any) {
      setError("Network error while declining consent.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <RefreshCw size={28} className="animate-spin text-indigo-600 mb-3" />
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
          Validating Guardian Authorization Link...
        </h3>
        <p className="text-xs text-slate-500 mt-1">Checking secure token verification.</p>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto py-10 px-4 sm:px-6">
      {/* Header Badge */}
      <div className="text-center mb-8">
        <div className="w-14 h-14 mx-auto rounded-3xl bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400 mb-3 shadow-sm border border-indigo-100 dark:border-indigo-900/50">
          <ShieldCheck size={28} />
        </div>
        <h1 className="text-xl font-black text-slate-900 dark:text-white">
          Prefix4Mock Guardian Consent Portal
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Official parental & legal guardian consent authorization service.
        </p>
      </div>

      {/* Error View */}
      {error && !actionSuccess && (
        <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-3xl p-6 shadow-sm mb-6 space-y-3">
          <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-300 font-bold text-sm">
            <AlertCircle size={18} className="shrink-0" />
            <span>Authorization Link Issue</span>
          </div>
          <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">{error}</p>
          <div className="pt-2 text-[11px] text-slate-500">
            If you need a new authorization link, please have the student re-initiate guardian verification from their account profile.
          </div>
        </div>
      )}

      {/* Success View */}
      {actionSuccess && (
        <div className="bg-white dark:bg-[#0b1329] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm text-center space-y-4">
          <div
            className={`w-12 h-12 mx-auto rounded-2xl flex items-center justify-center ${
              actionTaken === "GRANT"
                ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600"
                : "bg-rose-50 dark:bg-rose-950/50 text-rose-600"
            }`}
          >
            {actionTaken === "GRANT" ? <CheckCircle2 size={24} /> : <XCircle size={24} />}
          </div>

          <h2 className="text-base font-black text-slate-900 dark:text-white">
            {actionTaken === "GRANT" ? "Consent Explicitly Granted" : "Consent Request Declined"}
          </h2>

          <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">{actionSuccess}</p>

          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
            Policy Version: <strong>{sessionData?.policyVersion || "POL-GUARDIAN-CONSENT-2026.1"}</strong> • Timestamp:{" "}
            {new Date().toLocaleString()}
          </div>

          <div className="pt-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 rounded-xl text-xs font-bold transition-colors"
            >
              Return to Prefix4Mock <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      )}

      {/* Main Review & Consent Screen */}
      {!actionSuccess && sessionData && (
        <div className="bg-white dark:bg-[#0b1329] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          {/* Identity Context */}
          <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
              Authorization Details
            </span>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Guardian Name</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{sessionData.guardianName}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Relationship</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 capitalize">
                  {sessionData.relationshipType?.replace("_", " ")}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Verified Contact</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{sessionData.maskedContact}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">Policy Version</span>
                <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400 font-bold">
                  {sessionData.policyVersion}
                </span>
              </div>
            </div>
          </div>

          {/* Terms & Purpose Section */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <FileText size={14} className="text-indigo-500" />
              Consent Terms & Educational Scope
            </h3>

            <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-2.5 leading-relaxed">
              <p>
                <strong>1. Purpose of Account:</strong> Allows the minor student to participate in academic mock exams, timed quizzes, syllabus performance analytics, and educational preparation roadmaps.
              </p>
              <p>
                <strong>2. Data Protection:</strong> The student's assessment answers, scores, and completion metrics are processed strictly for educational evaluation. No personal information is sold, rented, or used for behavioral advertising.
              </p>
              <p>
                <strong>3. Revocation Rights:</strong> You retain the legal right to revoke this consent at any time. Revocation can be initiated through your verified guardian channel or platform support.
              </p>
            </div>
          </div>

          {/* Affirmative Checkbox */}
          <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/50 cursor-pointer">
            <input
              type="checkbox"
              checked={affirmativeChecked}
              onChange={(e) => setAffirmativeChecked(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-snug">
              I confirm that I am the verified parent or legal guardian of this student, have reviewed the terms, and explicitly grant affirmative consent under policy version {sessionData.policyVersion}.
            </span>
          </label>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleGrantConsent}
              disabled={submitting || !affirmativeChecked}
              className="w-full sm:w-auto flex-1 px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2"
            >
              {submitting && <RefreshCw size={14} className="animate-spin" />}
              Grant Guardian Consent
            </button>

            <button
              type="button"
              onClick={() => setShowDeclineModal(true)}
              disabled={submitting}
              className="w-full sm:w-auto px-4 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors"
            >
              Decline Request
            </button>
          </div>
        </div>
      )}

      {/* Decline Confirmation Modal */}
      {showDeclineModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-[#0b1329] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-rose-600 font-bold text-sm">
              <ShieldAlert size={18} />
              <h4>Decline Guardian Consent</h4>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Are you sure you wish to decline consent for this student's account? Declining will be permanently recorded in the audit log.
            </p>

            <div>
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                Reason (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Parental decision or unapproved account"
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowDeclineModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeclineConsent}
                disabled={submitting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
              >
                {submitting ? "Processing..." : "Confirm Decline"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GuardianConsentPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <RefreshCw size={24} className="animate-spin text-indigo-600" />
        </div>
      }
    >
      <GuardianConsentContent />
    </Suspense>
  );
}
