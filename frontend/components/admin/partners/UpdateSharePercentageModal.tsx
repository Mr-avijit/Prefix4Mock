"use client";

import React, { useState, useEffect } from "react";
import { X, Percent, FileText, Loader2, AlertCircle, Info } from "lucide-react";
import toast from "react-hot-toast";

interface Partner {
  id: string;
  partner_code: string;
  display_name: string;
  share_percentage: number | string;
}

interface UpdateSharePercentageModalProps {
  isOpen: boolean;
  partner: Partner | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function UpdateSharePercentageModal({
  isOpen,
  partner,
  onClose,
  onSuccess,
}: UpdateSharePercentageModalProps) {
  const [sharePercentage, setSharePercentage] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (partner) {
      setSharePercentage(String(partner.share_percentage || "10.00"));
      setReason("");
      setFormError(null);
    }
  }, [partner, isOpen]);

  if (!isOpen || !partner) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const num = parseFloat(sharePercentage);
    if (isNaN(num) || num < 0 || num > 100) {
      setFormError("Share percentage must be a valid number between 0% and 100%.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/partners/${partner.id}/share-percentage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sharePercentage: num,
          reason: reason.trim() || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || "Failed to update share percentage.");
      }

      toast.success(`Share percentage updated to ${num.toFixed(2)}%!`);
      onSuccess();
      onClose();
    } catch (err: any) {
      setFormError(err.message || "Failed to update share percentage.");
      toast.error(err.message || "Update failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/40">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
              <Percent className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Configure Share %</h2>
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

          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">
              New Commission Share (%) <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <Percent className="w-3.5 h-3.5 absolute left-3 top-3 text-muted-foreground" />
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={sharePercentage}
                onChange={(e) => setSharePercentage(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 text-sm font-bold rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
                required
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">
              Reason / Audit Note (Optional)
            </label>
            <div className="relative">
              <FileText className="w-3.5 h-3.5 absolute left-3 top-3 text-muted-foreground" />
              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Q4 promotional tier adjustment"
                className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-muted/60 border border-border flex items-start gap-2.5">
            <Info className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              <strong>Forward-Looking Only:</strong> Updating this configuration will apply to future attributed coupon orders. Historical order attribution and earnings snapshots are never altered.
            </p>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-all border border-border cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 rounded-xl transition-all shadow-md cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <span>Update Share %</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
