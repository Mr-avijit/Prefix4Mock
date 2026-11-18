// frontend/components/admin/subscriptions/sections/TrialPolicySection.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  GraduationCap,
  BookOpen,
  ShieldCheck,
  Ban,
  Upload,
  RefreshCw,
  History,
  AlertTriangle,
  CheckCircle2,
  Clock,
  User,
  Info,
} from "lucide-react";
import toast from "react-hot-toast";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";
import {
  RoleType,
  CurrentTrialPolicyResponse,
  TrialPolicyRevision,
  PublishTrialPolicyInput,
} from "@/types/admin-subscription";
import PublishTrialPolicyModal from "../modals/PublishTrialPolicyModal";
import DeactivateTrialPolicyModal from "../modals/DeactivateTrialPolicyModal";

export default function TrialPolicySection() {
  const [selectedRole, setSelectedRole] = useState<RoleType>("student");
  const [currentPolicy, setCurrentPolicy] = useState<CurrentTrialPolicyResponse | null>(null);
  const [history, setHistory] = useState<TrialPolicyRevision[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Form State
  const [isEnabled, setIsEnabled] = useState(true);
  const [durationDays, setDurationDays] = useState<string>("");
  const [mockQuota, setMockQuota] = useState<string>("");
  const [quizQuota, setQuizQuota] = useState<string>("");
  const [changeSummary, setChangeSummary] = useState<string>("");
  const [formValidationErrors, setFormValidationErrors] = useState<string[]>([]);

  // Modals
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadPolicyData = async (role: RoleType, isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    try {
      const [currentRes, historyRes] = await Promise.all([
        AdminSubscriptionApiService.getCurrentTrialPolicy(role),
        AdminSubscriptionApiService.getTrialPolicyHistory(role),
      ]);

      setCurrentPolicy(currentRes);
      setHistory(historyRes);

      // If configured, prefill form with active policy values so admin can make iterative adjustments
      if (currentRes.isConfigured && currentRes.activeRevision) {
        const rev = currentRes.activeRevision;
        setIsEnabled(rev.isEnabled);
        setDurationDays(String(rev.durationDays));
        setMockQuota(String(rev.mockQuota));
        setQuizQuota(String(rev.quizQuota));
        setChangeSummary("");
      } else {
        // Explicitly clear form for unconfigured state; NEVER invent default values
        setIsEnabled(true);
        setDurationDays("");
        setMockQuota("");
        setQuizQuota("");
        setChangeSummary("");
      }
    } catch (err: any) {
      console.error("[TrialPolicySection] Load error:", err);
      toast.error(err?.message || "Failed to load trial policy data.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPolicyData(selectedRole);
  }, [selectedRole]);

  const validateForm = (): boolean => {
    const errors: string[] = [];
    const parsedDuration = parseInt(durationDays, 10);
    const parsedMock = parseInt(mockQuota, 10);
    const parsedQuiz = parseInt(quizQuota, 10);

    if (isNaN(parsedDuration) || parsedDuration < 1 || parsedDuration > 365) {
      errors.push("Trial duration must be an integer between 1 and 365 days.");
    }

    if (isNaN(parsedMock) || parsedMock < 0) {
      errors.push("Mock quota must be a non-negative integer (0 or greater).");
    }

    if (isNaN(parsedQuiz) || parsedQuiz < 0) {
      errors.push("Quiz quota must be a non-negative integer (0 or greater).");
    }

    if (isEnabled && (parsedMock === 0 && parsedQuiz === 0)) {
      errors.push("An enabled trial policy must configure at least one qualifying attempt (Mock Quota > 0 or Quiz Quota > 0).");
    }

    setFormValidationErrors(errors);
    return errors.length === 0;
  };

  const handleOpenPublishReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error("Please resolve the validation errors before publishing.");
      return;
    }
    setShowPublishModal(true);
  };

  const handleConfirmPublish = async () => {
    setIsSubmitting(true);
    try {
      const payload: PublishTrialPolicyInput = {
        role: selectedRole,
        duration_days: parseInt(durationDays, 10),
        mock_quota: parseInt(mockQuota, 10),
        quiz_quota: parseInt(quizQuota, 10),
        is_enabled: isEnabled,
        change_summary: changeSummary.trim() || undefined,
      };

      await AdminSubscriptionApiService.publishTrialPolicy(payload);
      toast.success(`Successfully published new ${selectedRole} trial revision!`);
      setShowPublishModal(false);
      await loadPolicyData(selectedRole, true);
    } catch (err: any) {
      console.error("[TrialPolicySection] Publish error:", err);
      toast.error(err?.message || "Failed to publish revision.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDeactivation = async (reason: string) => {
    setIsSubmitting(true);
    try {
      await AdminSubscriptionApiService.deactivateTrialPolicy({
        role: selectedRole,
        reason,
      });
      toast.success(`${selectedRole.toUpperCase()} trial policy successfully deactivated.`);
      setShowDeactivateModal(false);
      await loadPolicyData(selectedRole, true);
    } catch (err: any) {
      console.error("[TrialPolicySection] Deactivation error:", err);
      toast.error(err?.message || "Failed to deactivate trial policy.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const proposedPayload: PublishTrialPolicyInput = {
    role: selectedRole,
    duration_days: parseInt(durationDays, 10) || 0,
    mock_quota: parseInt(mockQuota, 10) || 0,
    quiz_quota: parseInt(quizQuota, 10) || 0,
    is_enabled: isEnabled,
    change_summary: changeSummary.trim() || undefined,
  };

  return (
    <div className="space-y-6">
      {/* Role Selection Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-1.5 bg-muted/40 border border-border rounded-2xl">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedRole("student")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all ${
              selectedRole === "student"
                ? "bg-card text-foreground shadow-sm border border-border"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <GraduationCap className="w-4 h-4 text-blue-500" />
            Student Trial Policy
          </button>
          <button
            type="button"
            onClick={() => setSelectedRole("aspirant")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all ${
              selectedRole === "aspirant"
                ? "bg-card text-foreground shadow-sm border border-border"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <BookOpen className="w-4 h-4 text-amber-500" />
            Aspirant Trial Policy
          </button>
        </div>

        <div className="flex items-center gap-2 px-3">
          <button
            onClick={() => loadPolicyData(selectedRole, true)}
            disabled={refreshing}
            className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors text-xs flex items-center gap-1.5"
            title="Refresh Policy"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Active Policy Card & Editable Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (5 Cols): Current Active Status & Invariants */}
        <div className="lg:col-span-5 space-y-6">
          {/* Active Policy Status Card */}
          <div className="bg-card border border-border rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Currently Active Policy
                </span>
                <h3 className="text-base font-bold text-foreground mt-0.5">
                  {selectedRole === "student" ? "Student" : "Aspirant"} Trial
                </h3>
              </div>
              {currentPolicy?.isConfigured && currentPolicy.activeRevision ? (
                <span
                  className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full flex items-center gap-1.5 ${
                    currentPolicy.activeRevision.isEnabled
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-destructive/10 text-destructive"
                  }`}
                >
                  {currentPolicy.activeRevision.isEnabled ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Active
                    </>
                  ) : (
                    <>
                      <Ban className="w-3.5 h-3.5" />
                      Disabled
                    </>
                  )}
                </span>
              ) : (
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-muted text-muted-foreground">
                  Unconfigured
                </span>
              )}
            </div>

            {loading ? (
              <div className="h-40 bg-muted/40 rounded-xl animate-pulse" />
            ) : currentPolicy?.isConfigured && currentPolicy.activeRevision ? (
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-muted/30 border border-border/60 rounded-xl">
                    <span className="text-muted-foreground block mb-0.5">Revision</span>
                    <span className="text-base font-black text-foreground">
                      #{currentPolicy.activeRevision.revisionNumber}
                    </span>
                  </div>
                  <div className="p-3 bg-muted/30 border border-border/60 rounded-xl">
                    <span className="text-muted-foreground block mb-0.5">Duration</span>
                    <span className="text-base font-black text-foreground">
                      {currentPolicy.activeRevision.durationDays} Days
                    </span>
                  </div>
                  <div className="p-3 bg-muted/30 border border-border/60 rounded-xl">
                    <span className="text-muted-foreground block mb-0.5">Mock Quota</span>
                    <span className="text-base font-black text-foreground">
                      {currentPolicy.activeRevision.mockQuota} attempts
                    </span>
                  </div>
                  <div className="p-3 bg-muted/30 border border-border/60 rounded-xl">
                    <span className="text-muted-foreground block mb-0.5">Quiz Quota</span>
                    <span className="text-base font-black text-foreground">
                      {currentPolicy.activeRevision.quizQuota} attempts
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-muted/20 border border-border/60 rounded-xl text-xs space-y-1">
                  <div className="text-muted-foreground flex justify-between">
                    <span>Published On:</span>
                    <span className="text-foreground font-medium">
                      {new Date(currentPolicy.activeRevision.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  {currentPolicy.activeRevision.createdBy && (
                    <div className="text-muted-foreground flex justify-between">
                      <span>Publisher:</span>
                      <span className="text-foreground font-medium">
                        {currentPolicy.activeRevision.createdBy.email}
                      </span>
                    </div>
                  )}
                  {currentPolicy.activeRevision.changeSummary && (
                    <div className="pt-1.5 border-t border-border/40 text-muted-foreground italic">
                      "{currentPolicy.activeRevision.changeSummary}"
                    </div>
                  )}
                </div>

                {/* Deactivate Button if enabled */}
                {currentPolicy.activeRevision.isEnabled && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setShowDeactivateModal(true)}
                      className="w-full py-2.5 px-4 text-xs font-bold text-destructive bg-destructive/10 hover:bg-destructive/15 rounded-xl transition-colors flex items-center justify-center gap-2"
                    >
                      <Ban className="w-4 h-4" />
                      Deactivate Active Policy
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 text-center space-y-2 border border-dashed border-border rounded-xl">
                <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
                <h4 className="font-bold text-sm text-foreground">No Active Policy Configured</h4>
                <p className="text-xs text-muted-foreground">
                  No trial policy has been published for {selectedRole} users. Enter the quota parameters in the form to publish Revision #1.
                </p>
              </div>
            )}
          </div>

          {/* Historical Invariants Reminder */}
          <div className="bg-muted/30 border border-border rounded-2xl p-5 space-y-2.5 text-xs text-muted-foreground">
            <h4 className="font-bold text-foreground flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              Trial Execution Invariants
            </h4>
            <p className="leading-relaxed">
              • <strong>Role Independence:</strong> Modifying the {selectedRole} trial policy will NEVER modify or leak into the other role's configuration.
            </p>
            <p className="leading-relaxed">
              • <strong>Attempt Trigger:</strong> Account signup does not consume trial time or quota. The trial begins on the user's first qualifying assessment start.
            </p>
            <p className="leading-relaxed">
              • <strong>Dual-Lock:</strong> If either Mock quota reaches 0 OR Quiz quota reaches 0, the entire trial is locked for new sessions.
            </p>
          </div>
        </div>

        {/* Right Column (7 Cols): Configuration Form */}
        <div className="lg:col-span-7 bg-card border border-border rounded-2xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="border-b border-border pb-4 mb-5">
              <h3 className="font-bold text-foreground text-base">
                Configure & Publish New Revision
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Prepare an atomic policy revision. Changes will not be applied until you review and confirm.
              </p>
            </div>

            {formValidationErrors.length > 0 && (
              <div className="mb-5 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Please resolve the following:
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {formValidationErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <form onSubmit={handleOpenPublishReview} className="space-y-4">
              {/* Enabled State Switch */}
              <div className="p-4 rounded-xl border border-border bg-muted/20 flex items-center justify-between">
                <div>
                  <span className="font-bold text-sm text-foreground block">
                    Enable Trial Policy
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Allow qualifying first attempts to initialize trial entitlements
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    onChange={(e) => setIsEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-muted peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {/* Duration and Quotas */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                    Duration (Days) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    required
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    placeholder="e.g. 14"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 text-center font-bold"
                  />
                  <span className="text-[11px] text-muted-foreground mt-1 block text-center">
                    1 - 365 days
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                    Mock Quota *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={mockQuota}
                    onChange={(e) => setMockQuota(e.target.value)}
                    placeholder="e.g. 2"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 text-center font-bold"
                  />
                  <span className="text-[11px] text-muted-foreground mt-1 block text-center">
                    Attempts allowance
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                    Quiz Quota *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={quizQuota}
                    onChange={(e) => setQuizQuota(e.target.value)}
                    placeholder="e.g. 5"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 text-center font-bold"
                  />
                  <span className="text-[11px] text-muted-foreground mt-1 block text-center">
                    Attempts allowance
                  </span>
                </div>
              </div>

              {/* Change Summary */}
              <div>
                <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                  Change Summary / Audit Log Reason
                </label>
                <textarea
                  rows={3}
                  value={changeSummary}
                  onChange={(e) => setChangeSummary(e.target.value)}
                  placeholder="e.g. Updated mock allowance to 3 for upcoming midterm exam preparation..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 resize-none"
                />
              </div>

              {/* Submit Review Button */}
              <div className="pt-3 flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-all flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  Review & Publish Revision
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Historical Revisions Panel */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              {selectedRole === "student" ? "Student" : "Aspirant"} Policy Revision History
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Chronological immutable record of all published policy revisions
            </p>
          </div>
          <span className="text-xs text-muted-foreground font-mono">
            {history.length} Revisions Published
          </span>
        </div>

        {history.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground text-xs italic">
            No historical revisions found for this role.
          </div>
        ) : (
          <div className="border border-border rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted/50 border-b border-border font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-3 px-4">Rev #</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Mock Quota</th>
                  <th className="py-3 px-4">Quiz Quota</th>
                  <th className="py-3 px-4">Change Summary</th>
                  <th className="py-3 px-4">Published Date</th>
                  <th className="py-3 px-4">Published By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {history.map((rev) => (
                  <tr
                    key={rev.id}
                    className={`hover:bg-muted/30 transition-colors ${
                      rev.isCurrentActive ? "bg-primary/5 font-semibold" : ""
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 font-mono">
                        <span>Rev #{rev.revisionNumber}</span>
                        {rev.isCurrentActive && (
                          <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-primary/20 text-primary">
                            Current Active
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                          rev.isEnabled
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {rev.isEnabled ? "Enabled" : "Disabled"}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono">{rev.durationDays}d</td>
                    <td className="py-3 px-4 font-mono">{rev.mockQuota} attempts</td>
                    <td className="py-3 px-4 font-mono">{rev.quizQuota} attempts</td>
                    <td className="py-3 px-4 max-w-xs truncate text-muted-foreground">
                      {rev.changeSummary || "—"}
                    </td>
                    <td className="py-3 px-4 text-muted-foreground">
                      {new Date(rev.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-muted-foreground font-mono">
                      {rev.createdBy?.email || "Admin"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modals */}
      <PublishTrialPolicyModal
        isOpen={showPublishModal}
        onClose={() => setShowPublishModal(false)}
        onConfirm={handleConfirmPublish}
        isPublishing={isSubmitting}
        role={selectedRole}
        currentRevision={currentPolicy?.activeRevision || null}
        proposed={proposedPayload}
      />

      <DeactivateTrialPolicyModal
        isOpen={showDeactivateModal}
        onClose={() => setShowDeactivateModal(false)}
        onConfirm={handleConfirmDeactivation}
        isDeactivating={isSubmitting}
        role={selectedRole}
        currentRevision={currentPolicy?.activeRevision || null}
      />
    </div>
  );
}

