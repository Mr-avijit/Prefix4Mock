// frontend/components/admin/subscriptions/modals/ArchivePlanModal.tsx
"use client";

import React from "react";
import { Archive, X, RefreshCw, AlertTriangle, ShieldCheck } from "lucide-react";
import { SubscriptionPlan } from "@/types/admin-subscription";

interface ArchivePlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  isArchiving: boolean;
  plan: SubscriptionPlan | null;
}

export default function ArchivePlanModal({
  isOpen,
  onClose,
  onConfirm,
  isArchiving,
  plan,
}: ArchivePlanModalProps) {
  if (!isOpen || !plan) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-amber-500/5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Archive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground">
                Archive Subscription Plan
              </h3>
              <p className="text-xs text-muted-foreground font-mono">
                Code: {plan.code}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isArchiving}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-200 text-xs leading-relaxed flex gap-3">
            <ShieldCheck className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            <div>
              <span className="font-semibold">Non-Destructive Archival Guarantee:</span> Archiving is strictly soft deactivation. The plan will be hidden from new subscriber checkouts, but existing subscriber accounts ({plan.activeSubscribersCount || 0} subscribers) and historical billing records will remain completely intact.
            </div>
          </div>

          <div className="p-4 bg-muted/40 border border-border rounded-xl space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Plan Name:</span>
              <span className="font-semibold text-foreground">{plan.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Target Role:</span>
              <span className="capitalize text-foreground">{plan.visibilityType}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Price & Duration:</span>
              <span className="text-foreground">₹{plan.price} / {plan.durationDays} days</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Active Subscribers:</span>
              <span className="font-semibold text-foreground">{plan.activeSubscribersCount ?? 0}</span>
            </div>
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed">
            Are you sure you want to archive this plan? You can reactivate an archived plan at any time by toggling its status back to Active.
          </p>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 border-t border-border bg-muted/20">
          <button
            type="button"
            onClick={onClose}
            disabled={isArchiving}
            className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isArchiving}
            className="px-5 py-2 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-sm transition-all flex items-center gap-2 disabled:opacity-50"
          >
            {isArchiving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Archiving...
              </>
            ) : (
              <>
                <Archive className="w-4 h-4" />
                Confirm Archival
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

