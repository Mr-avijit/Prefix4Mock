// frontend/components/admin/subscriptions/sections/UserMigrationSection.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  Users,
  Search,
  Filter,
  RefreshCw,
  SlidersHorizontal,
  ShieldCheck,
  AlertTriangle,
  Play,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowUpRight,
  UserCheck,
  Ban,
  ChevronLeft,
  ChevronRight,
  Eye,
  Sliders,
  Sparkles,
  Layers,
  FileSpreadsheet,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  MigrationMetrics,
  UserMigrationItem,
  MigrationJob,
  RoleType,
} from "@/types/admin-subscription";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";
import TrialMigrationWizard from "../wizard/TrialMigrationWizard";
import UserTrialDetailModal from "../modals/UserTrialDetailModal";
import FrequencyLockModal from "../modals/FrequencyLockModal";

export default function UserMigrationSection() {
  const [activeSubTab, setActiveSubTab] = useState<"users" | "jobs">("users");

  // Metrics
  const [metrics, setMetrics] = useState<MigrationMetrics | null>(null);
  const [isLoadingMetrics, setIsLoadingMetrics] = useState<boolean>(false);

  // User Explorer State
  const [users, setUsers] = useState<UserMigrationItem[]>([]);
  const [totalUsers, setTotalUsers] = useState<number>(0);
  const [userPage, setUserPage] = useState<number>(1);
  const [userLimit] = useState<number>(10);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [filterRole, setFilterRole] = useState<string>("all");
  const [filterTrialStatus, setFilterTrialStatus] = useState<string>("all");
  const [isLoadingUsers, setIsLoadingUsers] = useState<boolean>(false);

  // Migration Jobs State
  const [jobs, setJobs] = useState<MigrationJob[]>([]);
  const [totalJobs, setTotalJobs] = useState<number>(0);
  const [jobPage, setJobPage] = useState<number>(1);
  const [jobLimit] = useState<number>(10);
  const [isLoadingJobs, setIsLoadingJobs] = useState<boolean>(false);
  const [cancellingJobId, setCancellingJobId] = useState<string | null>(null);

  // Modals & Wizard State
  const [isWizardOpen, setIsWizardOpen] = useState<boolean>(false);
  const [selectedUserIdForTrial, setSelectedUserIdForTrial] = useState<string | null>(null);
  const [selectedUserIdForFreq, setSelectedUserIdForFreq] = useState<string | null>(null);

  // Initial Load
  useEffect(() => {
    loadMetrics();
    loadUsers();
    loadJobs();
  }, []);

  // Reload users when filters or page changes
  useEffect(() => {
    loadUsers();
  }, [userPage, filterRole, filterTrialStatus]);

  // Reload jobs when jobPage changes
  useEffect(() => {
    loadJobs();
  }, [jobPage]);

  const loadMetrics = async () => {
    setIsLoadingMetrics(true);
    try {
      const data = await AdminSubscriptionApiService.getMigrationMetrics();
      setMetrics(data);
    } catch (err: any) {
      toast.error(err.message || "Failed to load migration metrics");
    } finally {
      setIsLoadingMetrics(false);
    }
  };

  const loadUsers = async () => {
    setIsLoadingUsers(true);
    try {
      const offset = (userPage - 1) * userLimit;
      const res = await AdminSubscriptionApiService.listMigrationUsers({
        role: filterRole,
        trial_status: filterTrialStatus,
        search: searchQuery.trim() || undefined,
        limit: userLimit,
        offset,
      });
      setUsers(res.users);
      setTotalUsers(res.total);
    } catch (err: any) {
      toast.error(err.message || "Failed to load users");
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUserPage(1);
    loadUsers();
  };

  const loadJobs = async () => {
    setIsLoadingJobs(true);
    try {
      const offset = (jobPage - 1) * jobLimit;
      const res = await AdminSubscriptionApiService.listMigrationJobs(
        jobLimit,
        offset
      );
      setJobs(res.jobs);
      setTotalJobs(res.total);
    } catch (err: any) {
      toast.error(err.message || "Failed to load migration jobs");
    } finally {
      setIsLoadingJobs(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    if (!confirm("Are you sure you want to cancel this migration job? Remaining unexecuted users will be safely preserved.")) {
      return;
    }
    setCancellingJobId(jobId);
    try {
      await AdminSubscriptionApiService.cancelMigrationJob(jobId);
      toast.success("Job cancellation requested");
      await loadJobs();
    } catch (err: any) {
      toast.error(err.message || "Failed to cancel job");
    } finally {
      setCancellingJobId(null);
    }
  };

  const totalUserPages = Math.ceil(totalUsers / userLimit) || 1;
  const totalJobPages = Math.ceil(totalJobs / jobLimit) || 1;

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case "active":
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-full">
            Active
          </span>
        );
      case "expired":
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-full">
            Expired
          </span>
        );
      case "exhausted":
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-500 px-2 py-0.5 rounded-full">
            Exhausted
          </span>
        );
      default:
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-secondary text-muted-foreground px-2 py-0.5 rounded-full">
            Uninitialized
          </span>
        );
    }
  };

  const getJobStatusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-500 px-2.5 py-0.5 rounded-full">
            Completed
          </span>
        );
      case "completed_with_errors":
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-500 px-2.5 py-0.5 rounded-full">
            Partial (With Errors)
          </span>
        );
      case "running":
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-500/10 text-blue-500 px-2.5 py-0.5 rounded-full flex items-center gap-1">
            <RefreshCw className="w-2.5 h-2.5 animate-spin" /> Running
          </span>
        );
      case "cancelled":
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-muted text-muted-foreground px-2.5 py-0.5 rounded-full">
            Cancelled
          </span>
        );
      case "failed":
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-destructive/10 text-destructive px-2.5 py-0.5 rounded-full">
            Failed
          </span>
        );
      default:
        return (
          <span className="text-[10px] font-bold uppercase tracking-wider bg-secondary text-muted-foreground px-2.5 py-0.5 rounded-full">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-card border border-border">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <Users className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-foreground">
              User Trial Migration & Administrative Operations
            </h2>
          </div>
          <p className="text-xs text-muted-foreground mt-1 max-w-xl">
            Execute selective cohort trial migrations, inspect user quotas, override balances with audit governance, and unlock temporal frequency limits.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              loadMetrics();
              loadUsers();
              loadJobs();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary rounded-xl transition-all border border-border cursor-pointer shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMetrics ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setIsWizardOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>New Migration Job</span>
          </button>
        </div>
      </div>

      {/* Operational Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        <div className="p-3 rounded-xl bg-card border border-border">
          <span className="text-[10px] font-bold text-muted-foreground uppercase">
            Total Users
          </span>
          <p className="text-lg font-black text-foreground mt-0.5 font-mono">
            {metrics?.total_users ?? "—"}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-card border border-border">
          <span className="text-[10px] font-bold text-blue-500 uppercase">
            Students
          </span>
          <p className="text-lg font-black text-foreground mt-0.5 font-mono">
            {metrics?.students_count ?? "—"}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-card border border-border">
          <span className="text-[10px] font-bold text-purple-500 uppercase">
            Aspirants
          </span>
          <p className="text-lg font-black text-foreground mt-0.5 font-mono">
            {metrics?.aspirants_count ?? "—"}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-card border border-border">
          <span className="text-[10px] font-bold text-emerald-500 uppercase">
            Active Trials
          </span>
          <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono">
            {metrics?.active_trials_count ?? "—"}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-card border border-border">
          <span className="text-[10px] font-bold text-amber-500 uppercase">
            Expired
          </span>
          <p className="text-lg font-black text-amber-600 dark:text-amber-400 mt-0.5 font-mono">
            {metrics?.expired_trials_count ?? "—"}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-card border border-border">
          <span className="text-[10px] font-bold text-rose-500 uppercase">
            Exhausted
          </span>
          <p className="text-lg font-black text-rose-600 dark:text-rose-400 mt-0.5 font-mono">
            {metrics?.exhausted_trials_count ?? "—"}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-card border border-border">
          <span className="text-[10px] font-bold text-muted-foreground uppercase">
            Uninitialized
          </span>
          <p className="text-lg font-black text-muted-foreground mt-0.5 font-mono">
            {metrics?.uninitialized_trials_count ?? "—"}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-card border border-border">
          <span className="text-[10px] font-bold text-primary uppercase">
            Migrated
          </span>
          <p className="text-lg font-black text-primary mt-0.5 font-mono">
            {metrics?.migrated_users_count ?? "—"}
          </p>
        </div>
      </div>

      {/* Sub-Tabs: User Explorer vs Migration Jobs */}
      <div className="border-b border-border">
        <nav className="flex space-x-2">
          <button
            onClick={() => setActiveSubTab("users")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-xl transition-all cursor-pointer border-b-2 ${
              activeSubTab === "users"
                ? "border-primary text-primary bg-primary/5"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>User Explorer ({totalUsers})</span>
          </button>
          <button
            onClick={() => setActiveSubTab("jobs")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-xl transition-all cursor-pointer border-b-2 ${
              activeSubTab === "jobs"
                ? "border-primary text-primary bg-primary/5"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Migration Jobs ({totalJobs})</span>
          </button>
        </nav>
      </div>

      {/* SUB-TAB 1: USER EXPLORER */}
      {activeSubTab === "users" && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="p-4 rounded-xl bg-card border border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
            <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search user by email or full name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-secondary border border-border rounded-xl text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-all cursor-pointer"
              >
                Search
              </button>
            </form>

            <div className="flex items-center gap-2">
              <select
                value={filterRole}
                onChange={(e) => {
                  setFilterRole(e.target.value);
                  setUserPage(1);
                }}
                className="px-3 py-2 text-xs bg-secondary border border-border rounded-xl text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">All Roles</option>
                <option value="student">Student</option>
                <option value="aspirant">Aspirant</option>
              </select>

              <select
                value={filterTrialStatus}
                onChange={(e) => {
                  setFilterTrialStatus(e.target.value);
                  setUserPage(1);
                }}
                className="px-3 py-2 text-xs bg-secondary border border-border rounded-xl text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/20"
              >
                <option value="all">All Trial Statuses</option>
                <option value="active">Active</option>
                <option value="uninitialized">Uninitialized</option>
                <option value="expired">Expired</option>
                <option value="exhausted">Exhausted</option>
              </select>
            </div>
          </div>

          {/* Users Table */}
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            {isLoadingUsers ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2">
                <RefreshCw className="w-6 h-6 text-primary animate-spin" />
                <span className="text-xs text-muted-foreground">
                  Querying candidate trial records...
                </span>
              </div>
            ) : users.length === 0 ? (
              <div className="py-16 text-center text-xs text-muted-foreground">
                No users found matching current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-secondary/60 text-muted-foreground font-semibold border-b border-border">
                    <tr>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Subscription</th>
                      <th className="py-3 px-4">Trial Status</th>
                      <th className="py-3 px-4">Mock Quota</th>
                      <th className="py-3 px-4">Quiz Quota</th>
                      <th className="py-3 px-4">Policy Rev</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-4">
                          <p className="font-bold text-foreground">{u.fullName || "—"}</p>
                          <p className="text-[11px] text-muted-foreground font-mono">{u.email}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold uppercase text-foreground">{u.role}</span>
                        </td>
                        <td className="py-3 px-4">
                          {u.isPaidSubscriber ? (
                            <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-500/10 text-blue-500 px-2 py-0.5 rounded-full">
                              Paid
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold uppercase tracking-wider bg-secondary text-muted-foreground px-2 py-0.5 rounded-full">
                              Free
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">{getStatusBadge(u.trialStatus)}</td>
                        <td className="py-3 px-4 font-mono">
                          {u.trial ? (
                            <span>
                              <strong>{u.trial.mockQuotaUsed}</strong> / {u.trial.mockQuotaTotal}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {u.trial ? (
                            <span>
                              <strong>{u.trial.quizQuotaUsed}</strong> / {u.trial.quizQuotaTotal}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {u.trial?.policyRevision ? (
                            <span>Rev #{u.trial.policyRevision.revisionNumber}</span>
                          ) : (
                            <span className="text-muted-foreground">Default</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedUserIdForTrial(u.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-muted-foreground hover:text-foreground bg-secondary hover:bg-secondary/80 rounded-lg transition-all border border-border cursor-pointer shadow-xs"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Trial Details</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedUserIdForFreq(u.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary/10 rounded-lg transition-all border border-primary/20 cursor-pointer shadow-xs"
                            >
                              <SlidersHorizontal className="w-3 h-3" />
                              <span>Frequency</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            <div className="p-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Showing {users.length > 0 ? (userPage - 1) * userLimit + 1 : 0} to{" "}
                {Math.min(userPage * userLimit, totalUsers)} of {totalUsers} users
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={userPage <= 1}
                  onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono">
                  {userPage} / {totalUserPages}
                </span>
                <button
                  type="button"
                  disabled={userPage >= totalUserPages}
                  onClick={() => setUserPage((p) => p + 1)}
                  className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: MIGRATION JOBS */}
      {activeSubTab === "jobs" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            {isLoadingJobs ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2">
                <RefreshCw className="w-6 h-6 text-primary animate-spin" />
                <span className="text-xs text-muted-foreground">
                  Loading migration jobs history...
                </span>
              </div>
            ) : jobs.length === 0 ? (
              <div className="py-16 text-center text-xs text-muted-foreground">
                No migration jobs recorded. Click "New Migration Job" to start one.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-secondary/60 text-muted-foreground font-semibold border-b border-border">
                    <tr>
                      <th className="py-3 px-4">Job ID</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Target Policy</th>
                      <th className="py-3 px-4">Strategy</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Progress</th>
                      <th className="py-3 px-4">Timeline</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {jobs.map((job) => (
                      <tr key={job.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-foreground">
                          {job.id.slice(0, 8)}...
                        </td>
                        <td className="py-3 px-4 font-bold uppercase text-foreground">
                          {job.sourceRole}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {job.targetPolicyRevision ? (
                            <span>
                              Rev #{job.targetPolicyRevision.revisionNumber} ({job.targetPolicyRevision.mockQuota}M/
                              {job.targetPolicyRevision.quizQuota}Q)
                            </span>
                          ) : (
                            <span className="text-muted-foreground">
                              {job.targetPolicyRevisionId.slice(0, 8)}...
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-muted-foreground">
                          {job.strategy}
                        </td>
                        <td className="py-3 px-4">{getJobStatusBadge(job.status)}</td>
                        <td className="py-3 px-4 font-mono">
                          <span className="font-bold text-foreground">
                            {job.processedUsers}
                          </span>{" "}
                          / {job.totalTargetUsers}
                          <span className="text-[10px] text-muted-foreground block">
                            (Succ: {job.successfulUsers}, Fail: {job.failedUsers})
                          </span>
                        </td>
                        <td className="py-3 px-4 text-muted-foreground font-mono text-[11px]">
                          {job.startedAt ? new Date(job.startedAt).toLocaleString() : "Queued"}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {(job.status === "running" || job.status === "queued") && (
                            <button
                              type="button"
                              onClick={() => handleCancelJob(job.id)}
                              disabled={cancellingJobId === job.id}
                              className="px-2.5 py-1 text-[11px] font-bold text-destructive hover:bg-destructive/10 rounded-lg transition-all border border-destructive/20 cursor-pointer"
                            >
                              {cancellingJobId === job.id ? "Cancelling..." : "Cancel"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            <div className="p-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Showing {jobs.length > 0 ? (jobPage - 1) * jobLimit + 1 : 0} to{" "}
                {Math.min(jobPage * jobLimit, totalJobs)} of {totalJobs} jobs
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={jobPage <= 1}
                  onClick={() => setJobPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono">
                  {jobPage} / {totalJobPages}
                </span>
                <button
                  type="button"
                  disabled={jobPage >= totalJobPages}
                  onClick={() => setJobPage((p) => p + 1)}
                  className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      {/* 7-Step Migration Wizard */}
      <TrialMigrationWizard
        isOpen={isWizardOpen}
        onClose={() => setIsWizardOpen(false)}
        onJobCreated={(job) => {
          loadJobs();
          loadMetrics();
          loadUsers();
        }}
      />

      {/* User Trial Detail & Override Modal */}
      <UserTrialDetailModal
        userId={selectedUserIdForTrial}
        isOpen={Boolean(selectedUserIdForTrial)}
        onClose={() => setSelectedUserIdForTrial(null)}
        onRefreshUser={() => {
          loadUsers();
          loadMetrics();
        }}
      />

      {/* Frequency Lock Inspection & Reset Modal */}
      <FrequencyLockModal
        userId={selectedUserIdForFreq}
        isOpen={Boolean(selectedUserIdForFreq)}
        onClose={() => setSelectedUserIdForFreq(null)}
        onResetComplete={() => {
          loadUsers();
        }}
      />
    </div>
  );
}

