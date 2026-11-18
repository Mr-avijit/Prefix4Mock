// frontend/components/admin/subscriptions/sections/OverviewSection.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  GraduationCap,
  BookOpen,
  SlidersHorizontal,
  CreditCard,
  ShieldCheck,
  Clock,
  ArrowRight,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  FileText,
  User,
} from "lucide-react";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";
import {
  CurrentTrialPolicyResponse,
  FrequencyPolicy,
  SubscriptionPlan,
  AuditLog,
} from "@/types/admin-subscription";
import AuditDetailModal from "../modals/AuditDetailModal";

interface OverviewSectionProps {
  onNavigateTab: (tab: string) => void;
}

export default function OverviewSection({ onNavigateTab }: OverviewSectionProps) {
  const [studentTrial, setStudentTrial] = useState<CurrentTrialPolicyResponse | null>(null);
  const [aspirantTrial, setAspirantTrial] = useState<CurrentTrialPolicyResponse | null>(null);
  const [frequencyPolicies, setFrequencyPolicies] = useState<FrequencyPolicy[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [recentLogs, setRecentLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLog | null>(null);

  const loadOverviewData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [studentRes, aspirantRes, freqRes, plansRes, logsRes] = await Promise.all([
        AdminSubscriptionApiService.getCurrentTrialPolicy("student").catch(() => null),
        AdminSubscriptionApiService.getCurrentTrialPolicy("aspirant").catch(() => null),
        AdminSubscriptionApiService.listFrequencyPolicies().catch(() => []),
        AdminSubscriptionApiService.listSubscriptionPlans({ include_archived: true }).catch(() => []),
        AdminSubscriptionApiService.getAuditLogs({ limit: 5 }).catch(() => ({ total: 0, limit: 5, offset: 0, logs: [] })),
      ]);

      setStudentTrial(studentRes);
      setAspirantTrial(aspirantRes);
      setFrequencyPolicies(freqRes);
      setPlans(plansRes);
      setRecentLogs(logsRes.logs || []);
    } catch (err: any) {
      console.error("[OverviewSection] Failed to load overview:", err);
      setError(err?.message || "Failed to connect to administrative subscription services.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverviewData();
  }, []);

  const activePlansCount = plans.filter((p) => p.status === "active").length;
  const activeFreqCount = frequencyPolicies.filter((f) => f.isEnabled).length;

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 bg-muted/50 rounded-2xl border border-border" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 bg-muted/40 rounded-2xl border border-border" />
          <div className="h-64 bg-muted/40 rounded-2xl border border-border" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-center bg-card border border-border rounded-2xl space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-base font-bold text-foreground">Failed to Load Dashboard Data</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">{error}</p>
        </div>
        <button
          onClick={loadOverviewData}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm font-semibold rounded-xl hover:bg-primary/90 transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          Retry Request
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Student Trial */}
        <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Student Trial
            </span>
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            {studentTrial?.isConfigured && studentTrial.activeRevision ? (
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-black text-foreground">
                    Rev #{studentTrial.activeRevision.revisionNumber}
                  </span>
                  <span
                    className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                      studentTrial.activeRevision.isEnabled
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {studentTrial.activeRevision.isEnabled ? "Active" : "Disabled"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {studentTrial.activeRevision.durationDays}d • {studentTrial.activeRevision.mockQuota} Mocks • {studentTrial.activeRevision.quizQuota} Quizzes
                </p>
              </div>
            ) : (
              <div>
                <span className="text-lg font-bold text-muted-foreground italic">Unconfigured</span>
                <p className="text-xs text-muted-foreground mt-1">No policy revision published</p>
              </div>
            )}
          </div>
          <button
            onClick={() => onNavigateTab("trial-policies")}
            className="mt-4 pt-3 border-t border-border/60 text-xs font-semibold text-primary hover:text-primary/80 flex items-center gap-1 transition-colors"
          >
            Manage Student Policy <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Card 2: Aspirant Trial */}
        <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Aspirant Trial
            </span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            {aspirantTrial?.isConfigured && aspirantTrial.activeRevision ? (
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-black text-foreground">
                    Rev #{aspirantTrial.activeRevision.revisionNumber}
                  </span>
                  <span
                    className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                      aspirantTrial.activeRevision.isEnabled
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {aspirantTrial.activeRevision.isEnabled ? "Active" : "Disabled"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {aspirantTrial.activeRevision.durationDays}d • {aspirantTrial.activeRevision.mockQuota} Mocks • {aspirantTrial.activeRevision.quizQuota} Quizzes
                </p>
              </div>
            ) : (
              <div>
                <span className="text-lg font-bold text-muted-foreground italic">Unconfigured</span>
                <p className="text-xs text-muted-foreground mt-1">No policy revision published</p>
              </div>
            )}
          </div>
          <button
            onClick={() => onNavigateTab("trial-policies")}
            className="mt-4 pt-3 border-t border-border/60 text-xs font-semibold text-primary hover:text-primary/80 flex items-center gap-1 transition-colors"
          >
            Manage Aspirant Policy <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Card 3: Frequency Limits */}
        <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Frequency Limits
            </span>
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-center gap-2">
              <span className="text-2xl font-black text-foreground">
                {activeFreqCount} Active
              </span>
              <span className="text-xs text-muted-foreground">
                / {frequencyPolicies.length} Total
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Hourly, daily, weekly & monthly throttles
            </p>
          </div>
          <button
            onClick={() => onNavigateTab("frequency-limits")}
            className="mt-4 pt-3 border-t border-border/60 text-xs font-semibold text-primary hover:text-primary/80 flex items-center gap-1 transition-colors"
          >
            Configure Rate Limits <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Card 4: Subscription Plans */}
        <div className="bg-card border border-border rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Subscription Plans
            </span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CreditCard className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-center gap-2">
              <span className="text-2xl font-black text-foreground">
                {activePlansCount} Active
              </span>
              <span className="text-xs text-muted-foreground">
                / {plans.length} Total
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Student, Aspirant, & Expert plans
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-1 text-xs font-semibold">
            <button
              onClick={() => onNavigateTab("student-plans")}
              className="text-primary hover:text-primary/80 transition-colors flex items-center gap-0.5 cursor-pointer"
            >
              Student <ArrowRight className="w-3 h-3" />
            </button>
            <button
              onClick={() => onNavigateTab("aspirant-plans")}
              className="text-purple-600 dark:text-purple-400 hover:opacity-80 transition-colors flex items-center gap-0.5 cursor-pointer"
            >
              Aspirant <ArrowRight className="w-3 h-3" />
            </button>
            <button
              onClick={() => onNavigateTab("expert-plans")}
              className="text-emerald-600 dark:text-emerald-400 hover:opacity-80 transition-colors flex items-center gap-0.5 cursor-pointer"
            >
              Expert <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid: Operational Status & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Policy Status Breakdown */}
        <div className="lg:col-span-1 bg-card border border-border rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              Core Invariant Rules
            </h3>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary px-2 py-0.5 rounded-full">
              Production Rules
            </span>
          </div>

          <div className="space-y-3.5 text-xs text-muted-foreground">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
              <span>
                <strong className="text-foreground">Registration Isolation:</strong> Account registration does NOT start a trial. Trial clock starts only on the first submitted answer attempt.
              </span>
            </div>

            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
              <span>
                <strong className="text-foreground">Dual-Lock Rule:</strong> Exhausting either Mock quota OR Quiz quota immediately locks the entire trial for new starts.
              </span>
            </div>

            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
              <span>
                <strong className="text-foreground">Mid-Exam Guard:</strong> Time expiry halts ongoing test sessions, while quota exhaustion never terminates an in-flight test.
              </span>
            </div>

            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
              <span>
                <strong className="text-foreground">Least Privilege for Experts:</strong> Expert faculty require paid plans with strict limit validation; missing permissions fail closed.
              </span>
            </div>
          </div>

          <button
            onClick={() => onNavigateTab("user-migration")}
            className="mt-5 pt-3 border-t border-border/60 text-xs font-semibold text-primary hover:text-primary/80 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <span>Open User Trial Migration & Operations</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Column: Recent Administrative Audit Activity */}
        <div className="lg:col-span-2 bg-card border border-border rounded-2xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-border pb-4 mb-4">
              <div>
                <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary" />
                  Recent Administrative Governance Activity
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Latest transactional policy changes and plan updates
                </p>
              </div>
              <button
                onClick={() => onNavigateTab("audit-logs")}
                className="text-xs font-semibold text-primary hover:text-primary/80 transition-colors flex items-center gap-1"
              >
                Full Audit Trail <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentLogs.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-xs italic">
                No recent administrative activity recorded yet.
              </div>
            ) : (
              <div className="space-y-3">
                {recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 bg-muted/30 border border-border/60 rounded-xl flex items-center justify-between hover:bg-muted/50 transition-colors text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-background border border-border text-foreground">
                        <Clock className="w-4 h-4 text-muted-foreground" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground font-mono">
                            {log.action}
                          </span>
                          <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                            {log.resourceType}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-2">
                          <span className="flex items-center gap-1">
                            <User className="w-3 h-3" />
                            {log.actorEmail || log.actorUserId.slice(0, 8)}
                          </span>
                          <span>•</span>
                          <span>{new Date(log.createdAt).toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => setSelectedAuditLog(log)}
                      className="px-3 py-1.5 text-[11px] font-semibold text-foreground bg-background border border-border rounded-lg hover:bg-muted transition-colors shadow-2xs"
                    >
                      View Diff
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Audit Detail Modal */}
      <AuditDetailModal
        isOpen={!!selectedAuditLog}
        onClose={() => setSelectedAuditLog(null)}
        log={selectedAuditLog}
      />
    </div>
  );
}

