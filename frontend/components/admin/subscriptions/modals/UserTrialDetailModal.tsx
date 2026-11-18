// frontend/components/admin/subscriptions/modals/UserTrialDetailModal.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  User,
  ShieldCheck,
  Clock,
  Calendar,
  AlertTriangle,
  RefreshCw,
  Edit3,
  Layers,
  History,
  CheckCircle2,
  Lock,
  ArrowRight,
  ExternalLink,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  UserTrialDetailResponse,
  UserTrialOverrideInput,
  IndividualUserMigrateInput,
  TrialPolicyRevision,
  MigrationStrategy,
} from "@/types/admin-subscription";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";

interface UserTrialDetailModalProps {
  userId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onRefreshUser?: () => void;
}

type ModalTab = "details" | "usage" | "history" | "override" | "migrate";

export default function UserTrialDetailModal({
  userId,
  isOpen,
  onClose,
  onRefreshUser,
}: UserTrialDetailModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>("details");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [trialDetails, setTrialDetails] =
    useState<UserTrialDetailResponse | null>(null);

  // Override Form
  const [overrideMockTotal, setOverrideMockTotal] = useState<number>(0);
  const [overrideQuizTotal, setOverrideQuizTotal] = useState<number>(0);
  const [overrideExpiresAt, setOverrideExpiresAt] = useState<string>("");
  const [overrideReason, setOverrideReason] = useState<string>("");
  const [isSubmittingOverride, setIsSubmittingOverride] =
    useState<boolean>(false);

  // Individual Migrate Form
  const [revisions, setRevisions] = useState<TrialPolicyRevision[]>([]);
  const [selectedRevisionId, setSelectedRevisionId] = useState<string>("");
  const [selectedStrategy, setSelectedStrategy] =
    useState<MigrationStrategy>("adjust_existing");
  const [migrateReason, setMigrateReason] = useState<string>("");
  const [isSubmittingMigrate, setIsSubmittingMigrate] =
    useState<boolean>(false);

  useEffect(() => {
    if (isOpen && userId) {
      loadDetails(userId);
    } else {
      setTrialDetails(null);
      setActiveTab("details");
    }
  }, [isOpen, userId]);

  const loadDetails = async (uid: string) => {
    setIsLoading(true);
    try {
      const data = await AdminSubscriptionApiService.getUserTrialDetails(uid);
      setTrialDetails(data);

      if (data.trial) {
        setOverrideMockTotal(data.trial.mockQuotaTotal);
        setOverrideQuizTotal(data.trial.quizQuotaTotal);
        if (data.trial.expiresAt) {
          const dt = new Date(data.trial.expiresAt);
          setOverrideExpiresAt(dt.toISOString().slice(0, 16));
        } else {
          setOverrideExpiresAt("");
        }
      }

      // Load revisions for user role
      if (data.user?.role) {
        const revs = await AdminSubscriptionApiService.getTrialPolicyHistory(
          data.user.role as any
        );
        setRevisions(revs);
        const active = revs.find((r) => r.isCurrentActive || r.isEnabled);
        if (active) setSelectedRevisionId(active.id);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to load user trial details");
    } finally {
      setIsLoading(false);
    }
  };

  const handleOverrideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    if (!overrideReason.trim() || overrideReason.trim().length < 5) {
      toast.error("Please provide an audit justification reason (min 5 chars)");
      return;
    }

    setIsSubmittingOverride(true);
    try {
      const payload: UserTrialOverrideInput = {
        mock_quota_total: Number(overrideMockTotal),
        quiz_quota_total: Number(overrideQuizTotal),
        expires_at: overrideExpiresAt ? new Date(overrideExpiresAt).toISOString() : undefined,
        reason: overrideReason.trim(),
      };

      await AdminSubscriptionApiService.overrideUserTrialQuota(userId, payload);
      toast.success("User trial quota updated successfully");
      setOverrideReason("");
      await loadDetails(userId);
      setActiveTab("details");
      if (onRefreshUser) onRefreshUser();
    } catch (err: any) {
      toast.error(err.message || "Failed to override user trial quota");
    } finally {
      setIsSubmittingOverride(false);
    }
  };

  const handleMigrateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    if (!selectedRevisionId) {
      toast.error("Please select a target policy revision");
      return;
    }

    if (!migrateReason.trim() || migrateReason.trim().length < 5) {
      toast.error("Please provide a migration reason (min 5 chars)");
      return;
    }

    setIsSubmittingMigrate(true);
    try {
      const payload: IndividualUserMigrateInput = {
        target_policy_revision_id: selectedRevisionId,
        strategy: selectedStrategy,
        reason: migrateReason.trim(),
      };

      const res = await AdminSubscriptionApiService.migrateIndividualUser(
        userId,
        payload
      );
      toast.success(res.message || "User migrated to target policy");
      setMigrateReason("");
      await loadDetails(userId);
      setActiveTab("details");
      if (onRefreshUser) onRefreshUser();
    } catch (err: any) {
      toast.error(err.message || "Failed to migrate user trial policy");
    } finally {
      setIsSubmittingMigrate(false);
    }
  };

  if (!isOpen) return null;

  const trial = trialDetails?.trial;
  const user = trialDetails?.user;

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case "active":
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-500 px-2.5 py-0.5 rounded-full">
            Active
          </span>
        );
      case "expired":
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-500 px-2.5 py-0.5 rounded-full">
            Expired
          </span>
        );
      case "exhausted":
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-500 px-2.5 py-0.5 rounded-full">
            Exhausted
          </span>
        );
      default:
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-secondary text-muted-foreground px-2.5 py-0.5 rounded-full">
            Uninitialized
          </span>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <User className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-foreground">
                  {user?.fullName || "User Trial Details"}
                </span>
                {getStatusBadge(trial?.status)}
                {user?.isPaidSubscriber && (
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-500/10 text-blue-500 px-2 py-0.5 rounded-full">
                    Paid Subscriber
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {user?.email} • Role:{" "}
                <span className="font-bold text-foreground capitalize">
                  {user?.role}
                </span>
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

        {/* Modal Navigation Tabs */}
        <div className="border-b border-border bg-secondary/30 px-6 py-2">
          <nav className="flex space-x-2">
            <button
              onClick={() => setActiveTab("details")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === "details"
                  ? "bg-primary text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              Overview & Quotas
            </button>
            <button
              onClick={() => setActiveTab("usage")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === "usage"
                  ? "bg-primary text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              Usage Logs ({trialDetails?.usageLogs?.length ?? 0})
            </button>
            <button
              onClick={() => setActiveTab("history")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === "history"
                  ? "bg-primary text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              Migration History ({trialDetails?.migrationHistory?.length ?? 0})
            </button>
            <button
              onClick={() => setActiveTab("override")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === "override"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
              }`}
            >
              Override Quota
            </button>
            <button
              onClick={() => setActiveTab("migrate")}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === "migrate"
                  ? "bg-primary text-white shadow-xs"
                  : "text-primary hover:bg-primary/10"
              }`}
            >
              Migrate Policy
            </button>
          </nav>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2">
              <RefreshCw className="w-6 h-6 text-primary animate-spin" />
              <span className="text-xs text-muted-foreground">
                Loading trial details...
              </span>
            </div>
          ) : !trialDetails ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              User trial details could not be found.
            </div>
          ) : (
            <>
              {/* TAB 1: DETAILS & QUOTAS */}
              {activeTab === "details" && (
                <div className="space-y-6">
                  {/* Quota Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Mock Quota */}
                    <div className="p-4 rounded-xl bg-secondary/40 border border-border space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-muted-foreground uppercase">
                          Mock Exam Quota
                        </span>
                        <span className="text-xs font-bold text-foreground font-mono">
                          {trial?.mockQuotaRemaining ?? 0} remaining
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between">
                        <p className="text-2xl font-black text-foreground font-mono">
                          {trial?.mockQuotaUsed ?? 0}{" "}
                          <span className="text-sm font-normal text-muted-foreground">
                            / {trial?.mockQuotaTotal ?? 0} used
                          </span>
                        </p>
                      </div>
                      {/* Simple Progress bar */}
                      <div className="w-full bg-secondary rounded-full h-2 overflow-hidden border border-border">
                        <div
                          className="bg-primary h-full transition-all duration-300"
                          style={{
                            width: `${
                              trial?.mockQuotaTotal && trial.mockQuotaTotal > 0
                                ? Math.min(
                                    100,
                                    (trial.mockQuotaUsed / trial.mockQuotaTotal) * 100
                                  )
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Quiz Quota */}
                    <div className="p-4 rounded-xl bg-secondary/40 border border-border space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-muted-foreground uppercase">
                          Practice Quiz Quota
                        </span>
                        <span className="text-xs font-bold text-foreground font-mono">
                          {trial?.quizQuotaRemaining ?? 0} remaining
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between">
                        <p className="text-2xl font-black text-foreground font-mono">
                          {trial?.quizQuotaUsed ?? 0}{" "}
                          <span className="text-sm font-normal text-muted-foreground">
                            / {trial?.quizQuotaTotal ?? 0} used
                          </span>
                        </p>
                      </div>
                      <div className="w-full bg-secondary rounded-full h-2 overflow-hidden border border-border">
                        <div
                          className="bg-emerald-500 h-full transition-all duration-300"
                          style={{
                            width: `${
                              trial?.quizQuotaTotal && trial.quizQuotaTotal > 0
                                ? Math.min(
                                    100,
                                    (trial.quizQuotaUsed / trial.quizQuotaTotal) * 100
                                  )
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Policy and Timeline Details */}
                  <div className="p-4 rounded-xl bg-card border border-border space-y-3 text-xs">
                    <h4 className="font-bold text-foreground border-b border-border pb-2">
                      Trial Lifecycle & Policy Binding
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="text-muted-foreground">Bound Policy Revision:</span>
                        <p className="font-mono text-foreground font-bold mt-0.5">
                          {trial?.policyRevision
                            ? `Rev #${trial.policyRevision.revisionNumber} (${trial.policyRevision.role})`
                            : "No Policy Bound"}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Duration Policy:</span>
                        <p className="font-mono text-foreground font-bold mt-0.5">
                          {trial?.policyRevision
                            ? `${trial.policyRevision.durationDays} Days`
                            : "N/A"}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Trial Started At:</span>
                        <p className="font-mono text-foreground mt-0.5">
                          {trial?.startedAt
                            ? new Date(trial.startedAt).toLocaleString()
                            : "Not Started (Uninitialized)"}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Trial Expires At:</span>
                        <p className="font-mono text-foreground mt-0.5">
                          {trial?.expiresAt
                            ? new Date(trial.expiresAt).toLocaleString()
                            : "N/A"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: USAGE LOGS */}
              {activeTab === "usage" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-foreground">
                      Quota Consumption Events
                    </h4>
                    <span className="text-[10px] text-muted-foreground">
                      Total: {trialDetails.usageLogs.length} events
                    </span>
                  </div>

                  {trialDetails.usageLogs.length === 0 ? (
                    <div className="p-6 text-center text-xs text-muted-foreground bg-secondary/30 rounded-xl border border-border">
                      No assessment quota usage logs recorded for this user yet.
                    </div>
                  ) : (
                    <div className="border border-border rounded-xl overflow-hidden">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-secondary/60 text-muted-foreground font-semibold border-b border-border">
                          <tr>
                            <th className="py-2.5 px-3">Date</th>
                            <th className="py-2.5 px-3">Type</th>
                            <th className="py-2.5 px-3">Assessment ID</th>
                            <th className="py-2.5 px-3">Attempt Type</th>
                            <th className="py-2.5 px-3 text-right">Quota</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {trialDetails.usageLogs.map((log) => (
                            <tr key={log.id} className="hover:bg-muted/30">
                              <td className="py-2 px-3 text-muted-foreground font-mono">
                                {new Date(log.createdAt).toLocaleString()}
                              </td>
                              <td className="py-2 px-3 font-bold uppercase text-foreground">
                                {log.assessmentType}
                              </td>
                              <td className="py-2 px-3 text-muted-foreground font-mono truncate max-w-[120px]">
                                {log.assessmentId || "N/A"}
                              </td>
                              <td className="py-2 px-3 text-muted-foreground">
                                {log.attemptType}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-primary">
                                -{log.quotaConsumed}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: MIGRATION HISTORY */}
              {activeTab === "history" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-foreground">
                      Policy Migration Audit History
                    </h4>
                    <span className="text-[10px] text-muted-foreground">
                      Total: {trialDetails.migrationHistory.length} migrations
                    </span>
                  </div>

                  {trialDetails.migrationHistory.length === 0 ? (
                    <div className="p-6 text-center text-xs text-muted-foreground bg-secondary/30 rounded-xl border border-border">
                      This user has not been part of any policy migration jobs.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {trialDetails.migrationHistory.map((item) => (
                        <div
                          key={item.id}
                          className="p-3.5 rounded-xl border border-border bg-card space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-muted-foreground">
                              Job: {item.migrationId.slice(0, 8)}...
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                item.status === "success"
                                  ? "bg-emerald-500/10 text-emerald-500"
                                  : "bg-destructive/10 text-destructive"
                              }`}
                            >
                              {item.status}
                            </span>
                          </div>
                          <div className="text-muted-foreground text-[11px]">
                            Processed: {new Date(item.processedAt).toLocaleString()}
                          </div>
                          {item.errorMessage && (
                            <div className="text-xs text-destructive font-mono bg-destructive/10 p-2 rounded-lg">
                              {item.errorMessage}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: CONTROLLED QUOTA OVERRIDE */}
              {activeTab === "override" && (
                <form onSubmit={handleOverrideSubmit} className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="text-xs text-amber-600 dark:text-amber-400 leading-relaxed">
                      <strong>Administrative Quota Override:</strong> Modifying
                      user quotas or expiry dates bypasses normal policy rules.
                      This action is recorded in the immutable audit log with your
                      admin identity and justification.
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-foreground mb-1">
                        Mock Quota Total
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={overrideMockTotal}
                        onChange={(e) =>
                          setOverrideMockTotal(Number(e.target.value))
                        }
                        className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-foreground mb-1">
                        Quiz Quota Total
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={overrideQuizTotal}
                        onChange={(e) =>
                          setOverrideQuizTotal(Number(e.target.value))
                        }
                        className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      Expiry Date & Time (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={overrideExpiresAt}
                      onChange={(e) => setOverrideExpiresAt(e.target.value)}
                      className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      Audit Justification Reason <span className="text-destructive">*</span>
                    </label>
                    <textarea
                      rows={3}
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="e.g. Compensating student for confirmed technical platform outage during live assessment"
                      className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                      required
                    />
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={isSubmittingOverride || overrideReason.trim().length < 5}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all shadow-xs cursor-pointer"
                    >
                      {isSubmittingOverride ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Saving Override...</span>
                        </>
                      ) : (
                        <>
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Apply Quota Override</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 5: MIGRATE INDIVIDUAL POLICY */}
              {activeTab === "migrate" && (
                <form onSubmit={handleMigrateSubmit} className="space-y-4">
                  <div>
                    <h4 className="text-xs font-bold text-foreground">
                      Migrate User to Different Policy Revision
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Select a published {user?.role} policy revision to apply to
                      this user individually.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      Target Policy Revision
                    </label>
                    <select
                      value={selectedRevisionId}
                      onChange={(e) => setSelectedRevisionId(e.target.value)}
                      className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                      required
                    >
                      {revisions.map((rev) => (
                        <option key={rev.id} value={rev.id}>
                          Rev #{rev.revisionNumber} — {rev.durationDays} Days (
                          {rev.mockQuota} Mocks, {rev.quizQuota} Quizzes){" "}
                          {rev.isCurrentActive ? "— [Active]" : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      Adjustment Strategy
                    </label>
                    <select
                      value={selectedStrategy}
                      onChange={(e) =>
                        setSelectedStrategy(e.target.value as MigrationStrategy)
                      }
                      className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="adjust_existing">
                        Adjust Existing (Retain consumed quota, update totals)
                      </option>
                      <option value="new_policy_only">
                        New Policy Only (Update policy pointer only)
                      </option>
                      <option value="explicit_reinitialize">
                        Explicit Reinitialize (Reset window and consumed quota)
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      Migration Reason <span className="text-destructive">*</span>
                    </label>
                    <textarea
                      rows={3}
                      value={migrateReason}
                      onChange={(e) => setMigrateReason(e.target.value)}
                      placeholder="e.g. Migrating aspirant to revised syllabus policy revision upon user request"
                      className="w-full bg-secondary border border-border rounded-xl px-3 py-2 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                      required
                    />
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={isSubmittingMigrate || migrateReason.trim().length < 5}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-primary hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all shadow-xs cursor-pointer"
                    >
                      {isSubmittingMigrate ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Migrating User...</span>
                        </>
                      ) : (
                        <>
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>Apply Policy Migration</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

