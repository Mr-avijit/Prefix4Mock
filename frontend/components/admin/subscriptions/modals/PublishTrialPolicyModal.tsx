// frontend/components/admin/subscriptions/modals/PublishTrialPolicyModal.tsx
"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, X, ArrowRight, ShieldCheck, RefreshCw } from "lucide-react";
import { RoleType, TrialPolicyRevision, PublishTrialPolicyInput } from "@/types/admin-subscription";

interface PublishTrialPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  isPublishing: boolean;
  role: RoleType;
  currentRevision: TrialPolicyRevision | null;
  proposed: PublishTrialPolicyInput;
}

export default function PublishTrialPolicyModal({
  isOpen,
  onClose,
  onConfirm,
  isPublishing,
  role,
  currentRevision,
  proposed,
}: PublishTrialPolicyModalProps) {
  if (!isOpen) return null;

  const roleLabel = role === "student" ? "Student" : "Aspirant";
  const nextRevNumber = (currentRevision?.revisionNumber ?? 0) + 1;

  const diffRow = (label: string, oldVal: any, newVal: any, changed: boolean) => (
    <tr className={`border-b border-border/50 text-sm ${changed ? "bg-amber-500/5 font-medium" : ""}`}>
      <td className="py-2.5 px-3 text-muted-foreground">{label}</td>
      <td className="py-2.5 px-3 text-muted-foreground">
        {oldVal !== null && oldVal !== undefined ? String(oldVal) : <span className="italic text-muted-foreground/60">Not Configured</span>}
      </td>
      <td className="py-2.5 px-3">
        {changed ? (
          <span className="inline-flex items-center gap-1.5 text-primary font-semibold">
            {String(newVal)}
            <span className="text-[10px] uppercase tracking-wider bg-primary/10 text-primary px-1.5 py-0.5 rounded">
              Modified
            </span>
          </span>
        ) : (
          <span className="text-foreground">{String(newVal)}</span>
        )}
      </td>
    </tr>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground">
                Review & Publish {roleLabel} Trial Policy
              </h3>
              <p className="text-xs text-muted-foreground">
                Atomic revision upgrade to Revision #{nextRevNumber}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isPublishing}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Important Historical Invariant Banner */}
          <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-300 text-xs leading-relaxed flex gap-3">
            <ShieldCheck className="w-5 h-5 shrink-0 text-blue-500 mt-0.5" />
            <div>
              <span className="font-semibold">Immutable Historical Protection:</span> Existing active user trials will remain bound to their assigned revision and will not be altered or terminated. Only new qualifying first-time attempts will activate this Revision #{nextRevNumber}.
            </div>
          </div>

          {/* Diffs Table */}
          <div className="border border-border rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-muted/50 border-b border-border text-xs uppercase text-muted-foreground font-semibold">
                  <th className="py-2.5 px-3">Parameter</th>
                  <th className="py-2.5 px-3">Current Active</th>
                  <th className="py-2.5 px-3">Proposed (Rev #{nextRevNumber})</th>
                </tr>
              </thead>
              <tbody>
                {diffRow(
                  "Status",
                  currentRevision ? (currentRevision.isEnabled ? "Enabled" : "Disabled") : null,
                  proposed.is_enabled ? "Enabled" : "Disabled",
                  currentRevision?.isEnabled !== proposed.is_enabled
                )}
                {diffRow(
                  "Duration (Days)",
                  currentRevision?.durationDays,
                  `${proposed.duration_days} days`,
                  currentRevision?.durationDays !== proposed.duration_days
                )}
                {diffRow(
                  "Mock Quota",
                  currentRevision?.mockQuota,
                  `${proposed.mock_quota} attempts`,
                  currentRevision?.mockQuota !== proposed.mock_quota
                )}
                {diffRow(
                  "Quiz Quota",
                  currentRevision?.quizQuota,
                  `${proposed.quiz_quota} attempts`,
                  currentRevision?.quizQuota !== proposed.quiz_quota
                )}
              </tbody>
            </table>
          </div>

          {/* Change Summary */}
          <div>
            <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
              Change Summary / Audit Reason
            </label>
            <div className="p-3 bg-muted/40 border border-border rounded-lg text-sm text-foreground">
              {proposed.change_summary || <span className="italic text-muted-foreground">No notes provided</span>}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 border-t border-border bg-muted/20">
          <button
            type="button"
            onClick={onClose}
            disabled={isPublishing}
            className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPublishing}
            className="px-5 py-2 text-sm font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-all flex items-center gap-2 disabled:opacity-50"
          >
            {isPublishing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Publishing...
              </>
            ) : (
              <>
                Confirm & Publish Revision #{nextRevNumber}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

