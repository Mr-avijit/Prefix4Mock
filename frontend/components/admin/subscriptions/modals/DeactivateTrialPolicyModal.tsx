// frontend/components/admin/subscriptions/modals/DeactivateTrialPolicyModal.tsx
"use client";

import React, { useState } from "react";
import { AlertTriangle, X, Ban, RefreshCw } from "lucide-react";
import { RoleType, TrialPolicyRevision } from "@/types/admin-subscription";

interface DeactivateTrialPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
  isDeactivating: boolean;
  role: RoleType;
  currentRevision: TrialPolicyRevision | null;
}

export default function DeactivateTrialPolicyModal({
  isOpen,
  onClose,
  onConfirm,
  isDeactivating,
  role,
  currentRevision,
}: DeactivateTrialPolicyModalProps) {
  const [reason, setReason] = useState("");

  if (!isOpen) return null;

  const roleLabel = role === "student" ? "Student" : "Aspirant";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(reason || `Deactivated ${roleLabel} trial policy`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-destructive/5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-destructive/10 text-destructive">
              <Ban className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground">
                Deactivate {roleLabel} Trial Policy
              </h3>
              <p className="text-xs text-muted-foreground">
                Prevent new users from activating trial entitlements
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isDeactivating}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-200 text-xs leading-relaxed flex gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 text-amber-500 mt-0.5" />
            <div>
              <span className="font-semibold">Safe Deactivation Policy:</span> Deactivation atomically publishes a disabled revision (`is_enabled: false`). Existing active trial users will finish their current duration without interruption, but no new user attempts can initialize a trial.
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              Reason for Deactivation (Required for Audit Log)
            </label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Pausing Student trials during end-of-year semester upgrades..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 transition-all resize-none"
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={isDeactivating}
              className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isDeactivating || reason.trim().length < 3}
              className="px-5 py-2 text-sm font-semibold text-white bg-destructive hover:bg-destructive/90 rounded-xl shadow-sm transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {isDeactivating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Deactivating...
                </>
              ) : (
                <>
                  <Ban className="w-4 h-4" />
                  Confirm Deactivation
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

