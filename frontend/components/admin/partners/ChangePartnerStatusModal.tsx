"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  ShieldAlert,
  ShieldCheck,
  PauseCircle,
  AlertTriangle,
  FileText,
  Loader2,
  AlertCircle,
  Ban,
} from "lucide-react";
import toast from "react-hot-toast";

type PartnerStatus = "active" | "paused" | "suspended" | "terminated";

interface Partner {
  id: string;
  partner_code: string;
  display_name: string;
  status: PartnerStatus;
}

interface ChangePartnerStatusModalProps {
  isOpen: boolean;
  partner: Partner | null;
  onClose: () => void;
  onSuccess: () => void;
}

const ALLOWED_TRANSITIONS: Record<PartnerStatus, PartnerStatus[]> = {
  active: ["paused", "suspended", "terminated"],
  paused: ["active", "suspended", "terminated"],
  suspended: ["active", "paused", "terminated"],
  terminated: [],
};

const STATUS_CONFIG: Record<
  PartnerStatus,
  { label: string; description: string; icon: any; color: string }
> = {
  active: {
    label: "Active",
    description: "Partner is active and authorized for Partner workspace access.",
    icon: ShieldCheck,
    color: "text-emerald-600 bg-emerald-500/10 border-emerald-500/20",
  },
  paused: {
    label: "Paused",
    description: "Partner access is temporarily halted. Can be resumed anytime.",
    icon: PauseCircle,
    color: "text-amber-600 bg-amber-500/10 border-amber-500/20",
  },
  suspended: {
    label: "Suspended",
    description: "Partner access is locked due to investigation or non-compliance.",
    icon: ShieldAlert,
    color: "text-rose-600 bg-rose-500/10 border-rose-500/20",
  },
  terminated: {
    label: "Terminated",
    description: "Contract is permanently terminated. Cannot be reactivated.",
    icon: Ban,
    color: "text-slate-600 bg-slate-500/10 border-slate-500/20",
  },
};

export default function ChangePartnerStatusModal({
  isOpen,
  partner,
  onClose,
  onSuccess,
}: ChangePartnerStatusModalProps) {
  const [selectedStatus, setSelectedStatus] = useState<PartnerStatus | "">("");
  const [reason, setReason] = useState("");
  const [confirmationCode, setConfirmationCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (partner) {
      setSelectedStatus("");
      setReason("");
      setConfirmationCode("");
      setFormError(null);
    }
  }, [partner, isOpen]);

  if (!isOpen || !partner) return null;

  const currentStatus = partner.status;
  const validTransitions = ALLOWED_TRANSITIONS[currentStatus] || [];
  const isTerminated = currentStatus === "terminated";
  const isSelectingTerminate = selectedStatus === "terminated";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedStatus) {
      setFormError("Please select a target status.");
      return;
    }

    if (isSelectingTerminate && confirmationCode.trim() !== partner.partner_code) {
      setFormError(
        `To confirm termination, please enter the exact partner code: ${partner.partner_code}`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/partners/${partner.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: selectedStatus,
          reason: reason.trim() || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || "Failed to update partner status.");
      }

      toast.success(`Partner status updated to ${selectedStatus}!`);
      onSuccess();
      onClose();
    } catch (err: any) {
      setFormError(err.message || "Failed to update partner status.");
      toast.error(err.message || "Status transition failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/40">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Manage Partner Lifecycle</h2>
              <p className="text-xs text-muted-foreground font-mono">
                {partner.display_name} ({partner.partner_code})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {formError && (
            <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Current Status Pill */}
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-muted/30 border border-border">
            <span className="text-xs font-semibold text-muted-foreground">Current Status:</span>
            <span
              className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${STATUS_CONFIG[currentStatus].color}`}
            >
              {STATUS_CONFIG[currentStatus].label}
            </span>
          </div>

          {isTerminated ? (
            <div className="p-4 rounded-xl bg-slate-500/10 border border-slate-500/30 text-center space-y-2">
              <Ban className="w-6 h-6 text-slate-500 mx-auto" />
              <div className="text-xs font-bold text-foreground">
                Terminal Status Enforced
              </div>
              <p className="text-[11px] text-muted-foreground">
                This partner contract has been permanently terminated. Per platform security and financial governance rules, terminated partners cannot be reactivated or transitioned to any other state.
              </p>
            </div>
          ) : (
            <>
              {/* Transition Selection */}
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-2">
                  Select New Status <span className="text-destructive">*</span>
                </label>
                <div className="space-y-2">
                  {validTransitions.map((statusKey) => {
                    const cfg = STATUS_CONFIG[statusKey];
                    const Icon = cfg.icon;
                    const isSelected = selectedStatus === statusKey;
                    return (
                      <button
                        key={statusKey}
                        type="button"
                        onClick={() => setSelectedStatus(statusKey)}
                        className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                          isSelected
                            ? "border-purple-500 bg-purple-500/5 ring-1 ring-purple-500/40"
                            : "border-border bg-background hover:bg-muted/40"
                        }`}
                      >
                        <div
                          className={`p-1.5 rounded-lg border shrink-0 mt-0.5 ${cfg.color}`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-foreground flex items-center justify-between">
                            <span>{cfg.label}</span>
                            {isSelected && (
                              <span className="text-[10px] font-black text-purple-600 uppercase">
                                Selected
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {cfg.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Termination Safety Gate */}
              {isSelectingTerminate && (
                <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/30 space-y-3">
                  <div className="flex items-start gap-2.5 text-destructive">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider">
                        Permanent Action Warning
                      </div>
                      <p className="text-[11px] mt-0.5 leading-relaxed text-destructive/90">
                        Terminating this partner is <strong>irreversible</strong>. The partner will permanently lose workspace access and coupon attribution. To proceed, type the exact partner code below:
                      </p>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={confirmationCode}
                    onChange={(e) => setConfirmationCode(e.target.value.toUpperCase())}
                    placeholder={`Type "${partner.partner_code}" to confirm`}
                    className="w-full px-3 py-2 text-xs font-mono font-bold rounded-lg bg-background border border-destructive/40 text-foreground focus:outline-none focus:ring-2 focus:ring-destructive/30"
                  />
                </div>
              )}

              {/* Reason Field */}
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">
                  Reason for Transition (Optional)
                </label>
                <div className="relative">
                  <FileText className="w-3.5 h-3.5 absolute left-3 top-3 text-muted-foreground" />
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Provide context for audit log..."
                    className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
                  />
                </div>
              </div>
            </>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-all border border-border cursor-pointer"
            >
              {isTerminated ? "Close" : "Cancel"}
            </button>
            {!isTerminated && (
              <button
                type="submit"
                disabled={
                  submitting ||
                  !selectedStatus ||
                  (isSelectingTerminate && confirmationCode.trim() !== partner.partner_code)
                }
                className={`inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-white rounded-xl transition-all shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  isSelectingTerminate
                    ? "bg-destructive hover:bg-destructive/90"
                    : "bg-purple-600 hover:bg-purple-700"
                }`}
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Updating...</span>
                  </>
                ) : (
                  <span>
                    {isSelectingTerminate ? "Confirm Permanent Termination" : "Apply Transition"}
                  </span>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
