// frontend/components/admin/subscriptions/modals/FrequencyLockModal.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  SlidersHorizontal,
  Clock,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Unlock,
  CheckCircle2,
  Lock,
  Info,
} from "lucide-react";
import toast from "react-hot-toast";
import { UserFrequencyStatusResponse, FrequencyResetInput } from "@/types/admin-subscription";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";

interface FrequencyLockModalProps {
  userId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onResetComplete?: () => void;
}

export default function FrequencyLockModal({
  userId,
  isOpen,
  onClose,
  onResetComplete,
}: FrequencyLockModalProps) {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [frequencyData, setFrequencyData] =
    useState<UserFrequencyStatusResponse | null>(null);

  const [resetReason, setResetReason] = useState<string>("");
  const [isResetting, setIsResetting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && userId) {
      loadFrequencyStatus(userId);
    } else {
      setFrequencyData(null);
      setResetReason("");
    }
  }, [isOpen, userId]);

  const loadFrequencyStatus = async (uid: string) => {
    setIsLoading(true);
    try {
      const data = await AdminSubscriptionApiService.getUserFrequencyStatus(uid);
      setFrequencyData(data);
    } catch (err: any) {
      toast.error(err.message || "Failed to load user frequency status");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    if (!resetReason.trim() || resetReason.trim().length < 5) {
      toast.error("Please provide an audit justification reason (min 5 chars)");
      return;
    }

    setIsResetting(true);
    try {
      const payload: FrequencyResetInput = {
        reason: resetReason.trim(),
      };
      const res = await AdminSubscriptionApiService.resetUserFrequencyLock(
        userId,
        payload
      );
      toast.success(res.message || "Assessment frequency lock reset successfully");
      setResetReason("");
      await loadFrequencyStatus(userId);
      if (onResetComplete) onResetComplete();
    } catch (err: any) {
      toast.error(err.message || "Failed to reset frequency lock");
    } finally {
      setIsResetting(false);
    }
  };

  if (!isOpen) return null;

  const policy = frequencyData?.applicablePolicy;
  const windows = frequencyData?.windows;
  const lock = frequencyData?.lockStatus;

  const renderWindowCard = (
    title: string,
    windowData?: { count: number; limit: number | null; isExceeded: boolean }
  ) => {
    if (!windowData) return null;
    return (
      <div
        className={`p-3.5 rounded-xl border flex flex-col justify-between ${
          windowData.isExceeded
            ? "border-destructive/40 bg-destructive/5"
            : "border-border bg-card"
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase text-muted-foreground">
            {title}
          </span>
          {windowData.isExceeded ? (
            <span className="text-[10px] font-bold uppercase tracking-wider bg-destructive/10 text-destructive px-2 py-0.5 rounded-full">
              Exceeded
            </span>
          ) : (
            <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-full">
              OK
            </span>
          )}
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <p className="text-xl font-black text-foreground font-mono">
            {windowData.count}{" "}
            <span className="text-xs font-normal text-muted-foreground">
              / {windowData.limit !== null ? windowData.limit : "∞"} attempts
            </span>
          </p>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-foreground">
                  Assessment Frequency Limits & Lock Inspector
                </h3>
                {lock?.isLocked ? (
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-destructive/10 text-destructive px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Locked
                  </span>
                ) : (
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-500 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Unlocked
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Inspect 60m, 24h, 7d, 30d rolling windows and unlock rate-limited candidates.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2">
              <RefreshCw className="w-6 h-6 text-primary animate-spin" />
              <span className="text-xs text-muted-foreground">
                Analyzing rolling assessment windows...
              </span>
            </div>
          ) : !frequencyData ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              Frequency status could not be analyzed.
            </div>
          ) : (
            <div className="space-y-6">
              {/* Lock Banner */}
              {lock?.isLocked ? (
                <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 flex items-start gap-3">
                  <Lock className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-destructive uppercase tracking-wider">
                      Assessment Attempt Lock Active
                    </h4>
                    <p className="text-xs text-foreground mt-1">
                      Reason: <span className="font-semibold">{lock.lockReason}</span>
                    </p>
                    {lock.lockedAt && (
                      <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                        Locked at: {new Date(lock.lockedAt).toLocaleString()}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      No Frequency Lock in Effect
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Candidate attempt frequency is within all configured limits.
                      {lock?.resetAt && (
                        <span className="block text-[11px] font-mono mt-1">
                          Last administrative reset: {new Date(lock.resetAt).toLocaleString()}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              )}

              {/* Rolling Windows Grid */}
              <div>
                <h4 className="text-xs font-bold text-foreground mb-3">
                  Rolling Assessment Windows
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  {renderWindowCard("Past 1 Hour (60m)", windows?.pastHour)}
                  {renderWindowCard("Past 24 Hours", windows?.pastDay)}
                  {renderWindowCard("Past 7 Days", windows?.pastWeek)}
                  {renderWindowCard("Past 30 Days", windows?.pastMonth)}
                </div>
              </div>

              {/* Policy Context */}
              <div className="p-4 rounded-xl bg-secondary/30 border border-border space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span className="text-muted-foreground">Applicable Policy:</span>
                  <span className="font-bold text-foreground capitalize">
                    {policy ? `${policy.role} (${policy.appliesTo} users)` : "Default Global Policy"}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-muted-foreground">Count Scope:</span>
                  <span className="font-mono text-foreground">
                    {policy?.countScope === "separate_by_type" ? "Separate by Type" : "Combined"}
                  </span>
                </div>
              </div>

              {/* Administrative Reset Form */}
              <form onSubmit={handleResetLock} className="space-y-4 pt-2 border-t border-border">
                <div>
                  <h4 className="text-xs font-bold text-foreground">
                    Administrative Lock Reset
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Clear candidate frequency locks to permit new assessment attempts.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                  <p className="text-xs text-blue-600 dark:text-blue-400 leading-relaxed">
                    <strong>Audited Operation:</strong> Resetting frequency status updates the
                    lock boundary timestamp. It does NOT delete historical assessment attempt
                    logs or extend trial quotas.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    Audit Justification Reason <span className="text-destructive">*</span>
                  </label>
                  <textarea
                    rows={2}
                    value={resetReason}
                    onChange={(e) => setResetReason(e.target.value)}
                    placeholder="e.g. Unlocking candidate following verification of internet reconnection drop"
                    className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                    required
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isResetting || resetReason.trim().length < 5}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all shadow-xs cursor-pointer"
                  >
                    {isResetting ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Resetting Lock...</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Reset Assessment Lock</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

