// frontend/components/admin/subscriptions/wizard/TrialMigrationWizard.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Check,
  ChevronRight,
  ChevronLeft,
  Users,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Sparkles,
  ArrowRight,
  GraduationCap,
  Trophy,
  Filter,
  FileCheck2,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  RoleType,
  TrialPolicyRevision,
  MigrationStrategy,
  CohortFilters,
  MigrationPreviewResponse,
  MigrationJob,
} from "@/types/admin-subscription";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";

interface TrialMigrationWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onJobCreated?: (job: MigrationJob) => void;
}

const STEPS = [
  { id: 1, title: "Target Audience", desc: "Select role" },
  { id: 2, title: "Cohort Filters", desc: "Select user pool" },
  { id: 3, title: "Target Policy", desc: "Choose revision" },
  { id: 4, title: "Strategy", desc: "Adjustment logic" },
  { id: 5, title: "Dry-Run Preview", desc: "Validate impact" },
  { id: 6, title: "Confirm & Guard", desc: "Authorize job" },
  { id: 7, title: "Execution Status", desc: "Job progress" },
];

export default function TrialMigrationWizard({
  isOpen,
  onClose,
  onJobCreated,
}: TrialMigrationWizardProps) {
  // Wizard Step
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Form State
  const [selectedRole, setSelectedRole] = useState<RoleType>("student");
  const [trialStatusFilter, setTrialStatusFilter] = useState<
    "all" | "uninitialized" | "active" | "expired" | "exhausted"
  >("all");
  const [createdAfter, setCreatedAfter] = useState<string>("");
  const [createdBefore, setCreatedBefore] = useState<string>("");

  // Target Policy Revisions
  const [revisions, setRevisions] = useState<TrialPolicyRevision[]>([]);
  const [isLoadingRevisions, setIsLoadingRevisions] = useState<boolean>(false);
  const [selectedRevisionId, setSelectedRevisionId] = useState<string>("");

  // Strategy
  const [selectedStrategy, setSelectedStrategy] =
    useState<MigrationStrategy>("adjust_existing");
  const [acknowledgePrivilege, setAcknowledgePrivilege] =
    useState<boolean>(false);

  // Preview State
  const [isPreviewLoading, setIsPreviewLoading] = useState<boolean>(false);
  const [previewData, setPreviewData] =
    useState<MigrationPreviewResponse | null>(null);

  // Confirmation Safeguard
  const [confirmKeyword, setConfirmKeyword] = useState<string>("");
  const [jobDescription, setJobDescription] = useState<string>("");

  // Job Execution State
  const [isSubmittingJob, setIsSubmittingJob] = useState<boolean>(false);
  const [completedJob, setCompletedJob] = useState<MigrationJob | null>(null);

  // Fetch revisions when role changes or step 3 is reached
  useEffect(() => {
    if (isOpen) {
      loadRevisions(selectedRole);
    }
  }, [isOpen, selectedRole]);

  const loadRevisions = async (role: RoleType) => {
    setIsLoadingRevisions(true);
    try {
      const history = await AdminSubscriptionApiService.getTrialPolicyHistory(
        role
      );
      setRevisions(history);
      // Auto-select the active revision if available
      const active = history.find((r) => r.isCurrentActive || r.isEnabled);
      if (active) {
        setSelectedRevisionId(active.id);
      } else if (history.length > 0) {
        setSelectedRevisionId(history[0].id);
      }
    } catch (err: any) {
      toast.error(
        err.message || `Failed to load policy revisions for ${role}`
      );
    } finally {
      setIsLoadingRevisions(false);
    }
  };

  // Run Dry-Run Preview
  const runPreview = async () => {
    if (!selectedRevisionId) {
      toast.error("Please select a target policy revision");
      return;
    }
    setIsPreviewLoading(true);
    try {
      const cohortFilters: CohortFilters = {
        role: selectedRole,
        trial_status: trialStatusFilter,
        ...(createdAfter ? { created_after: createdAfter } : {}),
        ...(createdBefore ? { created_before: createdBefore } : {}),
      };

      const result =
        await AdminSubscriptionApiService.generateMigrationPreview({
          target_policy_revision_id: selectedRevisionId,
          strategy: selectedStrategy,
          cohort_filters: cohortFilters,
        });

      setPreviewData(result);
    } catch (err: any) {
      toast.error(err.message || "Failed to generate migration preview");
    } finally {
      setIsPreviewLoading(false);
    }
  };

  // Trigger preview when navigating to Step 5
  useEffect(() => {
    if (currentStep === 5) {
      runPreview();
    }
  }, [currentStep]);

  // Execute Migration Job
  const handleExecuteJob = async () => {
    if (confirmKeyword.trim().toUpperCase() !== "MIGRATE") {
      toast.error("Type 'MIGRATE' to confirm the execution");
      return;
    }

    if (
      selectedStrategy === "explicit_reinitialize" &&
      !acknowledgePrivilege
    ) {
      toast.error(
        "You must explicitly acknowledge trial reinitialization privileges"
      );
      return;
    }

    setIsSubmittingJob(true);
    try {
      const cohortFilters: CohortFilters = {
        role: selectedRole,
        trial_status: trialStatusFilter,
        ...(createdAfter ? { created_after: createdAfter } : {}),
        ...(createdBefore ? { created_before: createdBefore } : {}),
      };

      const { job, message } =
        await AdminSubscriptionApiService.createMigrationJob({
          target_policy_revision_id: selectedRevisionId,
          strategy: selectedStrategy,
          cohort_filters: cohortFilters,
          description:
            jobDescription.trim() ||
            `Migration of ${selectedRole} cohort using ${selectedStrategy}`,
        });

      setCompletedJob(job);
      toast.success(message || "Migration job successfully executed");
      setCurrentStep(7);
      if (onJobCreated) {
        onJobCreated(job);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to execute migration job");
    } finally {
      setIsSubmittingJob(false);
    }
  };

  const handleNext = () => {
    if (currentStep === 1) {
      // Validate Step 1
      setCurrentStep(2);
    } else if (currentStep === 2) {
      // Validate Step 2
      setCurrentStep(3);
    } else if (currentStep === 3) {
      if (!selectedRevisionId) {
        toast.error("Please select a target policy revision");
        return;
      }
      setCurrentStep(4);
    } else if (currentStep === 4) {
      if (
        selectedStrategy === "explicit_reinitialize" &&
        !acknowledgePrivilege
      ) {
        toast.error(
          "Please check the authorization box for trial reinitialization"
        );
        return;
      }
      setCurrentStep(5);
    } else if (currentStep === 5) {
      setCurrentStep(6);
    }
  };

  const handleBack = () => {
    if (currentStep > 1 && currentStep < 7) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Wizard Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-black tracking-widest bg-primary/15 text-primary px-2 py-0.5 rounded-full">
                  Step {currentStep} of {STEPS.length}
                </span>
                <span className="text-xs text-muted-foreground font-mono">
                  {STEPS[currentStep - 1]?.title}
                </span>
              </div>
              <h2 className="text-lg font-bold text-foreground">
                Trial Policy Migration Wizard
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper Progress Bar */}
        <div className="border-b border-border bg-secondary/30 px-6 py-3 overflow-x-auto no-scrollbar">
          <div className="flex items-center justify-between min-w-max gap-3">
            {STEPS.map((s) => {
              const isActive = s.id === currentStep;
              const isPast = s.id < currentStep;
              return (
                <div key={s.id} className="flex items-center gap-2">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                      isActive
                        ? "bg-primary text-white shadow-xs"
                        : isPast
                        ? "bg-emerald-500 text-white"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {isPast ? <Check className="w-3.5 h-3.5" /> : s.id}
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      isActive
                        ? "text-foreground font-bold"
                        : isPast
                        ? "text-muted-foreground"
                        : "text-muted-foreground/60"
                    }`}
                  >
                    {s.title}
                  </span>
                  {s.id < STEPS.length && (
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/40 ml-1" />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Wizard Step Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* STEP 1: TARGET AUDIENCE */}
          {currentStep === 1 && (
            <div className="space-y-6">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Select Target Cohort Audience
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Student and Aspirant trial policies are strictly independent.
                  Choose the candidate category to evaluate for this migration.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div
                  onClick={() => setSelectedRole("student")}
                  className={`p-5 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                    selectedRole === "student"
                      ? "border-primary bg-primary/5 shadow-xs"
                      : "border-border hover:border-muted-foreground/40 bg-card"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-500">
                      <GraduationCap className="w-6 h-6" />
                    </div>
                    {selectedRole === "student" && (
                      <CheckCircle2 className="w-5 h-5 text-primary" />
                    )}
                  </div>
                  <div className="mt-4">
                    <h4 className="text-sm font-bold text-foreground">
                      Student Cohort
                    </h4>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      University and high-school students preparing for core
                      academic examinations. Independent trial quota rules.
                    </p>
                  </div>
                </div>

                <div
                  onClick={() => setSelectedRole("aspirant")}
                  className={`p-5 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                    selectedRole === "aspirant"
                      ? "border-primary bg-primary/5 shadow-xs"
                      : "border-border hover:border-muted-foreground/40 bg-card"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-500">
                      <Trophy className="w-6 h-6" />
                    </div>
                    {selectedRole === "aspirant" && (
                      <CheckCircle2 className="w-5 h-5 text-primary" />
                    )}
                  </div>
                  <div className="mt-4">
                    <h4 className="text-sm font-bold text-foreground">
                      Aspirant Cohort
                    </h4>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      Competitive exam candidates (Civil Services, Banking,
                      Defense). Independent trial policies with distinct quota
                      pools.
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-secondary/50 border border-border flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="text-xs text-muted-foreground leading-relaxed">
                  <strong className="text-foreground">
                    Strict Separation Invariant:
                  </strong>{" "}
                  Expert accounts are excluded from free trial policies. Paid
                  subscribers are automatically protected from free trial
                  alterations.
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: COHORT FILTERS */}
          {currentStep === 2 && (
            <div className="space-y-6">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Define Cohort Selection Criteria
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Filter which {selectedRole} users will be evaluated for
                  migration. Paid subscribers are always filtered out
                  automatically.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    Trial Lifecycle Status
                  </label>
                  <select
                    value={trialStatusFilter}
                    onChange={(e: any) =>
                      setTrialStatusFilter(e.target.value)
                    }
                    className="w-full bg-secondary border border-border rounded-xl px-3.5 py-2.5 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="all">All Trial Statuses (Default)</option>
                    <option value="active">Active Trials Only</option>
                    <option value="uninitialized">
                      Uninitialized Trials (Never attempted an exam)
                    </option>
                    <option value="expired">
                      Expired Trials (Past expiry window)
                    </option>
                    <option value="exhausted">
                      Exhausted Trials (Quotas fully consumed)
                    </option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1.5">
                      User Created After (Optional)
                    </label>
                    <input
                      type="date"
                      value={createdAfter}
                      onChange={(e) => setCreatedAfter(e.target.value)}
                      className="w-full bg-secondary border border-border rounded-xl px-3.5 py-2.5 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1.5">
                      User Created Before (Optional)
                    </label>
                    <input
                      type="date"
                      value={createdBefore}
                      onChange={(e) => setCreatedBefore(e.target.value)}
                      className="w-full bg-secondary border border-border rounded-xl px-3.5 py-2.5 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-600 dark:text-amber-400 leading-relaxed">
                  <strong>Notice on Expired and Exhausted Trials:</strong>{" "}
                  Selecting expired or exhausted trials will only update their
                  total quota or reinitialize them depending on the selected
                  strategy. It will not silently grant unearned access.
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: TARGET POLICY SELECTION */}
          {currentStep === 3 && (
            <div className="space-y-6">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Select Target {selectedRole === "student" ? "Student" : "Aspirant"} Policy Revision
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Choose the published policy revision that target users will be
                  migrated to.
                </p>
              </div>

              {isLoadingRevisions ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2">
                  <RefreshCw className="w-6 h-6 text-primary animate-spin" />
                  <span className="text-xs text-muted-foreground">
                    Loading policy revision history...
                  </span>
                </div>
              ) : revisions.length === 0 ? (
                <div className="p-6 rounded-xl bg-amber-500/10 border border-amber-500/20 text-center">
                  <p className="text-xs font-bold text-amber-600 dark:text-amber-400">
                    No published policy revisions found for {selectedRole}.
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Please publish a trial policy revision in the Trial Policies
                    tab first.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {revisions.map((rev) => {
                    const isSelected = selectedRevisionId === rev.id;
                    return (
                      <div
                        key={rev.id}
                        onClick={() => setSelectedRevisionId(rev.id)}
                        className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isSelected
                            ? "border-primary bg-primary/5 shadow-xs"
                            : "border-border hover:border-muted-foreground/30 bg-card"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-secondary text-foreground font-mono text-xs font-bold">
                            Rev #{rev.revisionNumber}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-foreground">
                                {rev.durationDays} Days Duration
                              </span>
                              {rev.isCurrentActive && (
                                <span className="text-[10px] uppercase font-black bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-full">
                                  Current Active
                                </span>
                              )}
                              {!rev.isEnabled && (
                                <span className="text-[10px] uppercase font-black bg-destructive/10 text-destructive px-2 py-0.5 rounded-full">
                                  Disabled
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {rev.changeSummary || "No description provided"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 text-xs font-mono">
                          <div className="bg-secondary/80 px-2.5 py-1 rounded-md">
                            Mocks: <strong className="text-foreground">{rev.mockQuota}</strong>
                          </div>
                          <div className="bg-secondary/80 px-2.5 py-1 rounded-md">
                            Quizzes: <strong className="text-foreground">{rev.quizQuota}</strong>
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-5 h-5 text-primary ml-2" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* STEP 4: MIGRATION STRATEGY */}
          {currentStep === 4 && (
            <div className="space-y-6">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Select Migration Strategy
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Determine how existing active, uninitialized, or exhausted
                  trials should be adjusted.
                </p>
              </div>

              <div className="space-y-3">
                {/* Strategy A */}
                <div
                  onClick={() => setSelectedStrategy("new_policy_only")}
                  className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${
                    selectedStrategy === "new_policy_only"
                      ? "border-primary bg-primary/5 shadow-xs"
                      : "border-border hover:border-muted-foreground/30 bg-card"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black uppercase tracking-wider bg-secondary px-2 py-0.5 rounded-md text-foreground">
                          Strategy A
                        </span>
                        <h4 className="text-sm font-bold text-foreground">
                          New Policy Only (Future Assignment)
                        </h4>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        Associates the new policy revision with uninitialized
                        users or updates policy pointer without modifying active
                        quotas or remaining trial windows.
                      </p>
                    </div>
                    {selectedStrategy === "new_policy_only" && (
                      <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />
                    )}
                  </div>
                </div>

                {/* Strategy B */}
                <div
                  onClick={() => setSelectedStrategy("adjust_existing")}
                  className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${
                    selectedStrategy === "adjust_existing"
                      ? "border-primary bg-primary/5 shadow-xs"
                      : "border-border hover:border-muted-foreground/30 bg-card"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black uppercase tracking-wider bg-primary/10 text-primary px-2 py-0.5 rounded-md">
                          Strategy B (Recommended)
                        </span>
                        <h4 className="text-sm font-bold text-foreground">
                          Adjust Existing Trials (Proportional & Clamped)
                        </h4>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        Updates total quotas to the target policy while{" "}
                        <strong className="text-foreground">
                          strictly preserving consumed quotas
                        </strong>
                        . If consumed quota exceeds or equals the new total, the
                        trial is locked as exhausted. Never silently resets
                        progress.
                      </p>
                    </div>
                    {selectedStrategy === "adjust_existing" && (
                      <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />
                    )}
                  </div>
                </div>

                {/* Strategy C */}
                <div
                  onClick={() => setSelectedStrategy("explicit_reinitialize")}
                  className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${
                    selectedStrategy === "explicit_reinitialize"
                      ? "border-destructive bg-destructive/5 shadow-xs"
                      : "border-border hover:border-muted-foreground/30 bg-card"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black uppercase tracking-wider bg-destructive/15 text-destructive px-2 py-0.5 rounded-md">
                          Strategy C (Privileged Action)
                        </span>
                        <h4 className="text-sm font-bold text-foreground">
                          Explicit Trial Reinitialization
                        </h4>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        Completely restarts the trial clock and resets consumed
                        quotas to 0 for eligible cohort users. Intended solely for
                        major curriculum resets or support campaigns.
                      </p>
                    </div>
                    {selectedStrategy === "explicit_reinitialize" && (
                      <CheckCircle2 className="w-5 h-5 text-destructive shrink-0" />
                    )}
                  </div>

                  {selectedStrategy === "explicit_reinitialize" && (
                    <div className="mt-4 pt-3 border-t border-destructive/20 flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        id="ack_privilege"
                        checked={acknowledgePrivilege}
                        onChange={(e) =>
                          setAcknowledgePrivilege(e.target.checked)
                        }
                        className="mt-0.5 rounded border-destructive text-destructive focus:ring-destructive cursor-pointer"
                      />
                      <label
                        htmlFor="ack_privilege"
                        className="text-xs font-bold text-destructive leading-tight cursor-pointer"
                      >
                        I explicitly authorize resetting trial windows and
                        consumed quotas to 0 for all eligible users in this cohort.
                      </label>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: DRY-RUN PREVIEW */}
          {currentStep === 5 && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    100% Server-Side Dry-Run Preview
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    No database records are modified during preview validation.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={runPreview}
                  disabled={isPreviewLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary rounded-xl transition-all border border-border cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      isPreviewLoading ? "animate-spin" : ""
                    }`}
                  />
                  <span>Re-run Preview</span>
                </button>
              </div>

              {isPreviewLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2">
                  <RefreshCw className="w-6 h-6 text-primary animate-spin" />
                  <span className="text-xs text-muted-foreground">
                    Simulating migration impact across user database...
                  </span>
                </div>
              ) : previewData ? (
                <div className="space-y-4">
                  {/* Summary Metric Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl bg-secondary/40 border border-border">
                      <span className="text-[10px] font-bold text-muted-foreground uppercase">
                        Total Cohort
                      </span>
                      <p className="text-xl font-black text-foreground mt-1">
                        {previewData.total_cohort_users}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                      <span className="text-[10px] font-bold text-emerald-500 uppercase">
                        Eligible to Migrate
                      </span>
                      <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                        {previewData.eligible_for_migration}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20">
                      <span className="text-[10px] font-bold text-blue-500 uppercase">
                        Paid (Protected)
                      </span>
                      <p className="text-xl font-black text-blue-600 dark:text-blue-400 mt-1">
                        {previewData.ineligible_paid_subscribers}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-secondary/40 border border-border">
                      <span className="text-[10px] font-bold text-muted-foreground uppercase">
                        Already Target Rev
                      </span>
                      <p className="text-xl font-black text-muted-foreground mt-1">
                        {previewData.already_on_target_revision}
                      </p>
                    </div>
                  </div>

                  {/* Secondary Metrics */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-secondary/30 border border-border text-center">
                      <span className="text-[10px] font-bold text-muted-foreground">
                        Uninitialized
                      </span>
                      <p className="text-sm font-bold text-foreground">
                        {previewData.uninitialized_trial_users}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-secondary/30 border border-border text-center">
                      <span className="text-[10px] font-bold text-muted-foreground">
                        Expired
                      </span>
                      <p className="text-sm font-bold text-foreground">
                        {previewData.expired_trial_users}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-secondary/30 border border-border text-center">
                      <span className="text-[10px] font-bold text-muted-foreground">
                        Exhausted
                      </span>
                      <p className="text-sm font-bold text-foreground">
                        {previewData.exhausted_trial_users}
                      </p>
                    </div>
                  </div>

                  {/* Action Summary Banner */}
                  <div className="p-4 rounded-xl bg-primary/10 border border-primary/20 flex items-start gap-3">
                    <Sparkles className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
                        Action Plan Summary
                      </h4>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        {previewData.action_summary}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  No preview data generated yet. Click "Re-run Preview".
                </div>
              )}
            </div>
          )}

          {/* STEP 6: CONFIRM & GUARD */}
          {currentStep === 6 && (
            <div className="space-y-6">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Administrative Safeguards & Authorization
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Carefully review the proposed migration parameters before
                  queuing the bulk batch job.
                </p>
              </div>

              {/* Review Manifest */}
              <div className="p-4 rounded-xl bg-secondary/40 border border-border space-y-2.5 text-xs">
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span className="text-muted-foreground">Audience Role:</span>
                  <span className="font-bold text-foreground uppercase">
                    {selectedRole}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span className="text-muted-foreground">
                    Target Policy Revision:
                  </span>
                  <span className="font-bold text-foreground">
                    Revision #{previewData?.target_revision?.revision_number ?? "?"} (
                    {previewData?.target_revision?.mock_quota ?? "?"} Mocks /{" "}
                    {previewData?.target_revision?.quiz_quota ?? "?"} Quizzes)
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span className="text-muted-foreground">Strategy:</span>
                  <span className="font-bold text-primary font-mono">
                    {selectedStrategy}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span className="text-muted-foreground">
                    Users to be Processed:
                  </span>
                  <span className="font-bold text-emerald-500">
                    {previewData?.eligible_for_migration ?? 0} users
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    Job Description / Administrative Reference (Optional)
                  </label>
                  <input
                    type="text"
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    placeholder="e.g. Q4 Syllabus Update Trial Quota Adjustment"
                    className="w-full bg-secondary border border-border rounded-xl px-3.5 py-2.5 text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    Type <span className="text-destructive font-mono">MIGRATE</span> to
                    Authorize Execution
                  </label>
                  <input
                    type="text"
                    value={confirmKeyword}
                    onChange={(e) => setConfirmKeyword(e.target.value)}
                    placeholder="MIGRATE"
                    className="w-full bg-secondary border border-border rounded-xl px-3.5 py-2.5 text-xs text-foreground font-mono uppercase tracking-widest focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: EXECUTION STATUS */}
          {currentStep === 7 && (
            <div className="space-y-6 text-center py-6">
              {completedJob ? (
                <div className="space-y-4 max-w-md mx-auto">
                  <div className="w-16 h-16 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground">
                      Migration Job Completed
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1">
                      Job ID:{" "}
                      <span className="font-mono text-foreground font-bold">
                        {completedJob.id}
                      </span>
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-left">
                    <div className="p-3 rounded-xl bg-secondary/50 border border-border">
                      <span className="text-[10px] font-bold text-muted-foreground uppercase">
                        Target
                      </span>
                      <p className="text-base font-bold text-foreground mt-0.5">
                        {completedJob.totalTargetUsers}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                      <span className="text-[10px] font-bold text-emerald-500 uppercase">
                        Success
                      </span>
                      <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {completedJob.successfulUsers}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20">
                      <span className="text-[10px] font-bold text-destructive uppercase">
                        Failed
                      </span>
                      <p className="text-base font-bold text-destructive mt-0.5">
                        {completedJob.failedUsers}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed pt-2">
                    All snapshot differentials and operational audits have been
                    recorded. You can view individual processed users in the
                    Migration Jobs tab.
                  </p>
                </div>
              ) : (
                <div className="py-8">
                  <RefreshCw className="w-8 h-8 text-primary animate-spin mx-auto" />
                  <p className="text-xs text-muted-foreground mt-2">
                    Executing migration chunk batches...
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Wizard Footer Navigation Actions */}
        <div className="p-4 border-t border-border bg-muted/20 flex items-center justify-between">
          <div>
            {currentStep > 1 && currentStep < 7 && (
              <button
                type="button"
                onClick={handleBack}
                disabled={isSubmittingJob}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary rounded-xl transition-all border border-border cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {currentStep < 6 && (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-all shadow-xs cursor-pointer"
              >
                <span>Continue</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {currentStep === 6 && (
              <button
                type="button"
                onClick={handleExecuteJob}
                disabled={
                  isSubmittingJob ||
                  confirmKeyword.trim().toUpperCase() !== "MIGRATE" ||
                  (selectedStrategy === "explicit_reinitialize" &&
                    !acknowledgePrivilege)
                }
                className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all shadow-xs cursor-pointer"
              >
                {isSubmittingJob ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Executing Migration...</span>
                  </>
                ) : (
                  <>
                    <FileCheck2 className="w-4 h-4" />
                    <span>Execute Migration Job</span>
                  </>
                )}
              </button>
            )}

            {currentStep === 7 && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-6 py-2 text-xs font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-all cursor-pointer"
              >
                <span>Done</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

