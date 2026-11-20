"use client";

import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  CheckCircle,
  AlertCircle,
  Lock,
  Sparkles,
  Layers,
  School,
  Save,
  Loader2,
  Info,
} from "lucide-react";
import {
  ExpertLibraryPolicy,
  LibraryClientService,
} from "@/lib/services/library.service";

export default function AdminExpertPolicyTab() {
  const [policy, setPolicy] = useState<ExpertLibraryPolicy>({
    default_mode: "free_only",
    allow_expert_uploads: true,
    require_moderation_for_free: false,
    require_moderation_for_premium: true,
    school_scoped_only: true,
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  useEffect(() => {
    async function loadPolicy() {
      try {
        setLoading(true);
        const data = await LibraryClientService.getExpertPolicy();
        setPolicy(data);
      } catch (err: any) {
        setFeedback({
          type: "error",
          message: err.message || "Failed to load current Expert Policy.",
        });
      } finally {
        setLoading(false);
      }
    }
    loadPolicy();
  }, []);

  const handleSave = async () => {
    try {
      setSaving(true);
      setFeedback(null);
      const updated = await LibraryClientService.updateExpertPolicy(policy);
      setPolicy(updated);
      setFeedback({
        type: "success",
        message: "Expert Library Policy updated and enforced server-side.",
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        message: err.message || "Failed to update Expert Library Policy.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
        <span className="text-xs">Loading institutional policy rules...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Intro Header */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl mt-0.5">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Expert Content & Monetization Governance
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Define the platform-level permissions, monetization boundaries, and moderation requirements for verified teachers and subject matter experts uploading study materials.
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
              : "bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Mode Selection Cards */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Content Classification Authority Modes
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Mode A: Free Only */}
          <div
            onClick={() => setPolicy({ ...policy, default_mode: "free_only" })}
            className={`p-5 rounded-2xl border cursor-pointer transition flex flex-col justify-between ${
              policy.default_mode === "free_only"
                ? "border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/20 ring-2 ring-emerald-500/30"
                : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900"
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="px-2.5 py-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold uppercase rounded-full">
                  Mode A
                </span>
                {policy.default_mode === "free_only" && (
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                )}
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Free Content Only
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                Experts can create and publish Free educational materials only. They cannot independently lock resources behind a paywall.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              Recommended Default
            </div>
          </div>

          {/* Mode B: Free + Premium */}
          <div
            onClick={() => setPolicy({ ...policy, default_mode: "free_and_premium" })}
            className={`p-5 rounded-2xl border cursor-pointer transition flex flex-col justify-between ${
              policy.default_mode === "free_and_premium"
                ? "border-amber-500 bg-amber-50/20 dark:bg-amber-950/20 ring-2 ring-amber-500/30"
                : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900"
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="px-2.5 py-1 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase rounded-full flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> Mode B
                </span>
                {policy.default_mode === "free_and_premium" && (
                  <CheckCircle className="w-4 h-4 text-amber-600" />
                )}
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Free + Premium
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                Authorized Experts may choose between Free or Premium. Premium items link directly to the platform&apos;s subscription plans.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              Requires Trust / Review
            </div>
          </div>

          {/* Mode C: Admin Controlled */}
          <div
            onClick={() => setPolicy({ ...policy, default_mode: "admin_controlled" })}
            className={`p-5 rounded-2xl border cursor-pointer transition flex flex-col justify-between ${
              policy.default_mode === "admin_controlled"
                ? "border-indigo-500 bg-indigo-50/20 dark:bg-indigo-950/20 ring-2 ring-indigo-500/30"
                : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900"
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="px-2.5 py-1 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold uppercase rounded-full">
                  Mode C
                </span>
                {policy.default_mode === "admin_controlled" && (
                  <CheckCircle className="w-4 h-4 text-indigo-600" />
                )}
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Admin Controlled
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                Experts can prepare and submit study materials, but all items require Admin review and approval before going live.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
              Strict Moderation Queue
            </div>
          </div>
        </div>
      </div>

      {/* Granular Policy Toggles */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
          Operational Security & Isolation Toggles
        </h3>

        <div className="space-y-3.5 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {/* Toggle 1: Allow Expert Uploads */}
          <div className="flex items-center justify-between pt-2">
            <div>
              <span className="font-bold text-slate-900 dark:text-white block">
                Enable Expert Content Uploads
              </span>
              <span className="text-[11px] text-slate-400">
                Global platform killswitch for expert educational document submissions.
              </span>
            </div>
            <input
              type="checkbox"
              checked={policy.allow_expert_uploads}
              onChange={(e) =>
                setPolicy({ ...policy, allow_expert_uploads: e.target.checked })
              }
              className="w-4 h-4 text-indigo-600 focus:ring-indigo-500 rounded"
            />
          </div>

          {/* Toggle 2: Moderation for Free */}
          <div className="flex items-center justify-between pt-3.5">
            <div>
              <span className="font-bold text-slate-900 dark:text-white block">
                Require Moderation for Free Content
              </span>
              <span className="text-[11px] text-slate-400">
                Submissions remain in draft status until an administrator approves them.
              </span>
            </div>
            <input
              type="checkbox"
              checked={policy.require_moderation_for_free}
              onChange={(e) =>
                setPolicy({ ...policy, require_moderation_for_free: e.target.checked })
              }
              className="w-4 h-4 text-indigo-600 focus:ring-indigo-500 rounded"
            />
          </div>

          {/* Toggle 3: Moderation for Premium */}
          <div className="flex items-center justify-between pt-3.5">
            <div>
              <span className="font-bold text-slate-900 dark:text-white block">
                Require Moderation for Premium Content
              </span>
              <span className="text-[11px] text-slate-400">
                Any resource requested as Premium must be verified by an administrator.
              </span>
            </div>
            <input
              type="checkbox"
              checked={policy.require_moderation_for_premium}
              onChange={(e) =>
                setPolicy({ ...policy, require_moderation_for_premium: e.target.checked })
              }
              className="w-4 h-4 text-indigo-600 focus:ring-indigo-500 rounded"
            />
          </div>

          {/* Toggle 4: School Scoping */}
          <div className="flex items-center justify-between pt-3.5">
            <div>
              <span className="font-bold text-slate-900 dark:text-white block">
                Strict School Scoping
              </span>
              <span className="text-[11px] text-slate-400">
                Ensures teachers can only target and distribute materials within their verified school.
              </span>
            </div>
            <input
              type="checkbox"
              checked={policy.school_scoped_only}
              onChange={(e) =>
                setPolicy({ ...policy, school_scoped_only: e.target.checked })
              }
              className="w-4 h-4 text-indigo-600 focus:ring-indigo-500 rounded"
            />
          </div>
        </div>

        {/* Informational Guidance */}
        <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-4">
          <Info className="w-4 h-4 text-indigo-500 flex-shrink-0 mt-0.5" />
          <span>
            These policy rules are enforced directly by the backend database service. An expert cannot bypass these restrictions by calling APIs directly or altering client requests.
          </span>
        </div>

        {/* Action Button */}
        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-sm transition flex items-center gap-1.5"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Policy Changes
          </button>
        </div>
      </div>
    </div>
  );
}
