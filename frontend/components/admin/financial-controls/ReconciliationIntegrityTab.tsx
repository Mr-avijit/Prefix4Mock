"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  Info,
  CheckCircle2,
  Clock,
  Play,
  RefreshCw,
  Search,
  Filter,
  FileText,
  Lock,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  X,
  Eye,
  Sliders,
  DollarSign,
  ArrowRight,
} from "lucide-react";
import toast from "react-hot-toast";

interface ReconciliationOverview {
  totalRuns: number;
  lastRunAt: string | null;
  lastRunStatus: string | null;
  openDiscrepanciesTotal: number;
  criticalDiscrepanciesCount: number;
  warningDiscrepanciesCount: number;
  infoDiscrepanciesCount: number;
  discrepanciesByCategory: Record<string, number>;
  settlementReadiness: {
    totalPartners: number;
    eligibleCount: number;
    blockedCount: number;
    policyApprovalBlockedCount: number;
    totalDiagnosticPotentialPaise: string;
    totalActualPayablePaise: string;
  };
}

interface DiscrepancyItem {
  id: string;
  run_id: string;
  category: string;
  severity: "critical" | "warning" | "info";
  entity_type: string;
  entity_id: string;
  partner_id?: string | null;
  payment_id?: string | null;
  earning_id?: string | null;
  refund_id?: string | null;
  expected_value?: string | null;
  actual_value?: string | null;
  difference_paise: string;
  difference_formatted: string;
  reason_code: string;
  diagnostic_details: Record<string, any>;
  resolution_status: "open" | "under_review" | "resolved" | "ignored_with_reason";
  review_notes?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

interface RunItem {
  id: string;
  run_type: string;
  status: string;
  payments_checked: number;
  attributions_checked: number;
  earnings_checked: number;
  events_checked: number;
  refunds_checked: number;
  partners_checked: number;
  discrepancies_count: number;
  critical_count: number;
  warning_count: number;
  info_count: number;
  duration_ms: number;
  started_at: string;
  completed_at?: string | null;
}

interface SettlementItem {
  partner_id: string;
  partner_code: string;
  display_name: string;
  partner_status: string;
  eligibility_status: "eligible" | "blocked";
  is_settlement_ready: boolean;
  blocked_reasons: string[];
  actual_payable_paise: string;
  actual_payable_formatted: string;
  diagnostic_potential_payable_paise: string;
  diagnostic_potential_payable_formatted: string;
  hold_paise: string;
  hold_formatted: string;
  reversed_paise: string;
  reversed_formatted: string;
  total_earned_paise: string;
  total_earned_formatted: string;
  kyc_bank_verified: boolean;
  unresolved_discrepancies_count: number;
  criteria: {
    policy_approved: boolean;
    partner_active: boolean;
    bank_details_valid: boolean;
    maturation_complete: boolean;
    no_pending_disputes: boolean;
  };
}

export default function ReconciliationIntegrityTab() {
  const [subTab, setSubTab] = useState<"discrepancies" | "runs" | "settlement">("discrepancies");

  // Overview
  const [overview, setOverview] = useState<ReconciliationOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Trigger Run State
  const [triggerModalOpen, setTriggerModalOpen] = useState(false);
  const [selectedRunType, setSelectedRunType] = useState<string>("full");
  const [selectedBatchSize, setSelectedBatchSize] = useState<number>(100);
  const [runningReconciliation, setRunningReconciliation] = useState(false);

  // Discrepancies State
  const [discrepancies, setDiscrepancies] = useState<DiscrepancyItem[]>([]);
  const [discTotal, setDiscTotal] = useState(0);
  const [discPage, setDiscPage] = useState(1);
  const [discTotalPages, setDiscTotalPages] = useState(1);
  const [filterSeverity, setFilterSeverity] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [loadingDiscrepancies, setLoadingDiscrepancies] = useState(false);

  // Review Modal State
  const [reviewModalDisc, setReviewModalDisc] = useState<DiscrepancyItem | null>(null);
  const [reviewNewStatus, setReviewNewStatus] = useState<string>("under_review");
  const [reviewNotes, setReviewNotes] = useState("");
  const [savingReview, setSavingReview] = useState(false);

  // Runs State
  const [runs, setRuns] = useState<RunItem[]>([]);
  const [runsTotal, setRunsTotal] = useState(0);
  const [runsPage, setRunsPage] = useState(1);
  const [loadingRuns, setLoadingRuns] = useState(false);

  // Settlement Readiness State
  const [settlementList, setSettlementList] = useState<SettlementItem[]>([]);
  const [loadingSettlement, setLoadingSettlement] = useState(false);

  // Fetch Overview
  const fetchOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const res = await fetch("/api/admin/financial-controls/reconciliation/overview");
      const data = await res.json();
      if (data.success) {
        setOverview(data.data);
      }
    } catch (err: any) {
      toast.error("Failed to fetch reconciliation overview");
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  // Fetch Discrepancies
  const fetchDiscrepancies = useCallback(async () => {
    setLoadingDiscrepancies(true);
    try {
      const params = new URLSearchParams({
        page: discPage.toString(),
        limit: "20",
      });
      if (filterSeverity) params.append("severity", filterSeverity);
      if (filterStatus) params.append("status", filterStatus);
      if (filterCategory) params.append("category", filterCategory);

      const res = await fetch(`/api/admin/financial-controls/discrepancies?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setDiscrepancies(data.data.discrepancies || []);
        setDiscTotal(data.data.total || 0);
        setDiscTotalPages(data.data.totalPages || 1);
      }
    } catch (err: any) {
      toast.error("Failed to load discrepancies");
    } finally {
      setLoadingDiscrepancies(false);
    }
  }, [discPage, filterSeverity, filterStatus, filterCategory]);

  // Fetch Runs
  const fetchRuns = useCallback(async () => {
    setLoadingRuns(true);
    try {
      const params = new URLSearchParams({
        page: runsPage.toString(),
        limit: "20",
      });
      const res = await fetch(`/api/admin/financial-controls/reconciliation/runs?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setRuns(data.data.runs || []);
        setRunsTotal(data.data.total || 0);
      }
    } catch (err: any) {
      toast.error("Failed to load runs history");
    } finally {
      setLoadingRuns(false);
    }
  }, [runsPage]);

  // Fetch Settlement Readiness
  const fetchSettlement = useCallback(async () => {
    setLoadingSettlement(true);
    try {
      const res = await fetch("/api/admin/financial-controls/settlement/readiness");
      const data = await res.json();
      if (data.success) {
        setSettlementList(data.data || []);
      }
    } catch (err: any) {
      toast.error("Failed to load settlement assessment");
    } finally {
      setLoadingSettlement(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (subTab === "discrepancies") fetchDiscrepancies();
    if (subTab === "runs") fetchRuns();
    if (subTab === "settlement") fetchSettlement();
  }, [subTab, fetchDiscrepancies, fetchRuns, fetchSettlement]);

  // Trigger Run Handler
  const handleTriggerRun = async () => {
    setRunningReconciliation(true);
    try {
      const res = await fetch("/api/admin/financial-controls/reconciliation/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          runType: selectedRunType,
          batchSize: selectedBatchSize,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(
          `Reconciliation run completed (${data.data.status}) with ${data.data.discrepancies_count} findings in ${data.data.duration_ms}ms!`
        );
        setTriggerModalOpen(false);
        fetchOverview();
        if (subTab === "discrepancies") fetchDiscrepancies();
        if (subTab === "runs") fetchRuns();
        if (subTab === "settlement") fetchSettlement();
      } else {
        toast.error(data.error || "Reconciliation run failed");
      }
    } catch (err: any) {
      toast.error("Network error triggering reconciliation run");
    } finally {
      setRunningReconciliation(false);
    }
  };

  // Submit Discrepancy Status Review
  const handleSaveReview = async () => {
    if (!reviewModalDisc) return;
    if (!reviewNotes.trim()) {
      toast.error("Review notes are required for discrepancy audit documentation");
      return;
    }

    setSavingReview(true);
    try {
      const res = await fetch(
        `/api/admin/financial-controls/discrepancies/${reviewModalDisc.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: reviewNewStatus,
            notes: reviewNotes,
          }),
        }
      );
      const data = await res.json();
      if (data.success) {
        toast.success(`Discrepancy updated to '${reviewNewStatus}'`);
        setReviewModalDisc(null);
        setReviewNotes("");
        fetchDiscrepancies();
        fetchOverview();
      } else {
        toast.error(data.error || "Failed to update discrepancy status");
      }
    } catch (err: any) {
      toast.error("Network error saving discrepancy review");
    } finally {
      setSavingReview(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-card border border-border shadow-xs">
        <div>
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            Financial Reconciliation, Integrity & Settlement Readiness
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Diagnostic anomaly detection, ledger verification, and fail-closed settlement readiness assessment.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              fetchOverview();
              if (subTab === "discrepancies") fetchDiscrepancies();
              if (subTab === "runs") fetchRuns();
              if (subTab === "settlement") fetchSettlement();
            }}
            disabled={loadingOverview}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-secondary hover:bg-secondary/80 text-foreground border border-border transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setTriggerModalOpen(true)}
            className="px-4 py-1.5 text-xs font-bold rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Run Reconciliation
          </button>
        </div>
      </div>

      {/* KPI Overview Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Reconciliation Executions */}
        <div className="p-4 rounded-2xl bg-card border border-border shadow-xs">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
            Reconciliation Runs
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-foreground">{overview?.totalRuns ?? 0}</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-secondary text-foreground uppercase">
              {overview?.lastRunStatus ?? "None"}
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground mt-1 block">
            Last run: {overview?.lastRunAt ? new Date(overview.lastRunAt).toLocaleTimeString() : "Never"}
          </span>
        </div>

        {/* KPI 2: Active Discrepancies */}
        <div className="p-4 rounded-2xl bg-card border border-border shadow-xs">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
            Open Discrepancies
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-foreground">
              {overview?.openDiscrepanciesTotal ?? 0}
            </span>
            <div className="flex items-center gap-1 text-[10px] font-bold">
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500/10 text-rose-600 border border-rose-500/20">
                {overview?.criticalDiscrepanciesCount ?? 0} Crit
              </span>
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20">
                {overview?.warningDiscrepanciesCount ?? 0} Warn
              </span>
            </div>
          </div>
          <span className="text-[11px] text-muted-foreground mt-1 block">
            {overview?.infoDiscrepanciesCount ?? 0} Informational Gates
          </span>
        </div>

        {/* KPI 3: Actual Payable Commission (FAIL-CLOSED) */}
        <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 shadow-xs">
          <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider block flex items-center gap-1.5">
            <Lock className="w-3 h-3 text-emerald-600" />
            Actual Payable Liability
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
              ₹0.00
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
              FAIL-CLOSED
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground mt-1 block">
            Guaranteed ₹0.00 while policy unapproved
          </span>
        </div>

        {/* KPI 4: Settlement Readiness Status */}
        <div className="p-4 rounded-2xl bg-card border border-border shadow-xs">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
            Settlement Readiness
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-amber-600 dark:text-amber-400">
              0 / {overview?.settlementReadiness?.totalPartners ?? 0}
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
              POLICY BLOCKED
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground mt-1 block">
            {overview?.settlementReadiness?.policyApprovalBlockedCount ?? 0} partners awaiting policy
          </span>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-border pb-2 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setSubTab("discrepancies")}
          className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
            subTab === "discrepancies"
              ? "bg-purple-600 text-white shadow-xs"
              : "bg-secondary text-foreground hover:bg-secondary/80"
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5" />
          Discrepancy Explorer ({discTotal})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("runs")}
          className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
            subTab === "runs"
              ? "bg-purple-600 text-white shadow-xs"
              : "bg-secondary text-foreground hover:bg-secondary/80"
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          Run History ({runsTotal})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("settlement")}
          className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
            subTab === "settlement"
              ? "bg-purple-600 text-white shadow-xs"
              : "bg-secondary text-foreground hover:bg-secondary/80"
          }`}
        >
          <DollarSign className="w-3.5 h-3.5" />
          Partner Settlement Readiness Audit ({settlementList.length})
        </button>
      </div>

      {/* ===================================================================== */}
      {/* VIEW A: DISCREPANCIES EXPLORER */}
      {/* ===================================================================== */}
      {subTab === "discrepancies" && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-card border border-border text-xs">
            <span className="font-bold text-muted-foreground flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> Filter by:
            </span>
            <select
              value={filterSeverity}
              onChange={(e) => {
                setFilterSeverity(e.target.value);
                setDiscPage(1);
              }}
              className="px-2.5 py-1 rounded-lg bg-secondary border border-border text-foreground"
            >
              <option value="">All Severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info / Policy Gate</option>
            </select>
            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setDiscPage(1);
              }}
              className="px-2.5 py-1 rounded-lg bg-secondary border border-border text-foreground"
            >
              <option value="">All Statuses</option>
              <option value="open">Open</option>
              <option value="under_review">Under Review</option>
              <option value="resolved">Resolved</option>
              <option value="ignored_with_reason">Ignored with Reason</option>
            </select>
            <select
              value={filterCategory}
              onChange={(e) => {
                setFilterCategory(e.target.value);
                setDiscPage(1);
              }}
              className="px-2.5 py-1 rounded-lg bg-secondary border border-border text-foreground"
            >
              <option value="">All Categories</option>
              <option value="PAYMENT_ATTRIBUTION_MISMATCH">Payment Attribution</option>
              <option value="ATTRIBUTION_INTEGRITY_MISMATCH">Attribution Integrity</option>
              <option value="LEDGER_STREAM_INTEGRITY">Ledger Stream & Sequence</option>
              <option value="REFUND_REVERSAL_MISMATCH">Refund Reversal</option>
              <option value="SETTLEMENT_READINESS_GATE">Settlement Readiness</option>
            </select>
          </div>

          {/* Discrepancies Table */}
          <div className="rounded-2xl border border-border overflow-hidden bg-card shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-secondary/50 font-bold text-muted-foreground uppercase tracking-wider text-[10px]">
                    <th className="p-3">Severity</th>
                    <th className="p-3">Category / Reason</th>
                    <th className="p-3">Entity</th>
                    <th className="p-3">Expected vs Actual</th>
                    <th className="p-3">Variance</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loadingDiscrepancies ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-muted-foreground">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-600" />
                        Loading discrepancies...
                      </td>
                    </tr>
                  ) : discrepancies.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-muted-foreground">
                        <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-2" />
                        No discrepancies found matching the current criteria.
                      </td>
                    </tr>
                  ) : (
                    discrepancies.map((d) => (
                      <tr key={d.id} className="hover:bg-secondary/30 transition-colors">
                        <td className="p-3">
                          {d.severity === "critical" && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 border border-rose-500/20 inline-flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" /> Critical
                            </span>
                          )}
                          {d.severity === "warning" && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20 inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> Warning
                            </span>
                          )}
                          {d.severity === "info" && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 border border-blue-500/20 inline-flex items-center gap-1">
                              <Info className="w-3 h-3" /> Policy Gate
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-foreground text-[11px]">{d.reason_code}</div>
                          <div className="text-[10px] text-muted-foreground font-mono">{d.category}</div>
                        </td>
                        <td className="p-3">
                          <span className="text-[10px] font-bold uppercase text-purple-600 dark:text-purple-400 block">
                            {d.entity_type}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground truncate max-w-[120px] block">
                            {d.entity_id}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-[11px]">
                          <div className="text-emerald-600 dark:text-emerald-400">
                            Exp: {d.expected_value ?? "—"}
                          </div>
                          <div className="text-rose-600 dark:text-rose-400">
                            Act: {d.actual_value ?? "—"}
                          </div>
                        </td>
                        <td className="p-3 font-bold font-mono">
                          {d.difference_paise !== "0" ? d.difference_formatted : "₹0.00"}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              d.resolution_status === "open"
                                ? "bg-rose-500/10 text-rose-600"
                                : d.resolution_status === "under_review"
                                ? "bg-amber-500/10 text-amber-600"
                                : d.resolution_status === "resolved"
                                ? "bg-emerald-500/10 text-emerald-600"
                                : "bg-secondary text-muted-foreground"
                            }`}
                          >
                            {d.resolution_status.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setReviewModalDisc(d);
                              setReviewNewStatus(d.resolution_status);
                              setReviewNotes(d.review_notes || "");
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-secondary hover:bg-secondary/80 text-foreground border border-border cursor-pointer inline-flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" /> Audit Review
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {discTotalPages > 1 && (
              <div className="flex items-center justify-between p-3 border-t border-border bg-card text-xs">
                <span className="text-muted-foreground">
                  Page {discPage} of {discTotalPages} ({discTotal} discrepancies)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    disabled={discPage <= 1}
                    onClick={() => setDiscPage((p) => Math.max(1, p - 1))}
                    className="p-1 rounded-lg border border-border hover:bg-secondary disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    disabled={discPage >= discTotalPages}
                    onClick={() => setDiscPage((p) => Math.min(discTotalPages, p + 1))}
                    className="p-1 rounded-lg border border-border hover:bg-secondary disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW B: RUN HISTORY */}
      {/* ===================================================================== */}
      {subTab === "runs" && (
        <div className="rounded-2xl border border-border overflow-hidden bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-secondary/50 font-bold text-muted-foreground uppercase tracking-wider text-[10px]">
                  <th className="p-3">Run ID</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Payments</th>
                  <th className="p-3">Attributions</th>
                  <th className="p-3">Ledger Events</th>
                  <th className="p-3">Findings</th>
                  <th className="p-3">Duration</th>
                  <th className="p-3 text-right">Started At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loadingRuns ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-muted-foreground">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-600" />
                      Loading run history...
                    </td>
                  </tr>
                ) : runs.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-muted-foreground">
                      No reconciliation runs executed yet. Click &quot;Run Reconciliation&quot; above to initiate an audit run.
                    </td>
                  </tr>
                ) : (
                  runs.map((r) => (
                    <tr key={r.id} className="hover:bg-secondary/30 transition-colors">
                      <td className="p-3 font-mono font-bold text-[11px]">{r.id.slice(0, 8)}...</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-600 uppercase">
                          {r.run_type}
                        </span>
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            r.status === "completed"
                              ? "bg-emerald-500/10 text-emerald-600"
                              : r.status === "completed_with_discrepancies"
                              ? "bg-amber-500/10 text-amber-600"
                              : "bg-rose-500/10 text-rose-600"
                          }`}
                        >
                          {r.status.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="p-3 font-bold">{r.payments_checked}</td>
                      <td className="p-3 font-bold">{r.attributions_checked}</td>
                      <td className="p-3 font-bold">{r.events_checked}</td>
                      <td className="p-3">
                        <div className="font-bold flex items-center gap-1 text-[11px]">
                          <span>{r.discrepancies_count} Total</span>
                          {r.critical_count > 0 && (
                            <span className="text-rose-600 font-bold">({r.critical_count} crit)</span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 font-mono">{r.duration_ms} ms</td>
                      <td className="p-3 text-right text-muted-foreground">
                        {new Date(r.started_at).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW C: SETTLEMENT READINESS AUDIT */}
      {/* ===================================================================== */}
      {subTab === "settlement" && (
        <div className="rounded-2xl border border-border overflow-hidden bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-secondary/50 font-bold text-muted-foreground uppercase tracking-wider text-[10px]">
                  <th className="p-3">Partner Code / Name</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">KYC & Bank Verified</th>
                  <th className="p-3">Hold Paused</th>
                  <th className="p-3">Actual Payable</th>
                  <th className="p-3">Diagnostic Potential</th>
                  <th className="p-3">Settlement Gate State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loadingSettlement ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-muted-foreground">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-600" />
                      Assessing partner settlement readiness...
                    </td>
                  </tr>
                ) : settlementList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-muted-foreground">
                      No partner accounts registered in the financial ecosystem.
                    </td>
                  </tr>
                ) : (
                  settlementList.map((s) => (
                    <tr key={s.partner_id} className="hover:bg-secondary/30 transition-colors">
                      <td className="p-3">
                        <div className="font-bold text-foreground text-[11px]">{s.partner_code}</div>
                        <div className="text-[10px] text-muted-foreground">{s.display_name}</div>
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            s.partner_status === "active"
                              ? "bg-emerald-500/10 text-emerald-600"
                              : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          {s.partner_status}
                        </span>
                      </td>
                      <td className="p-3">
                        {s.kyc_bank_verified ? (
                          <span className="text-emerald-600 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                          </span>
                        ) : (
                          <span className="text-amber-600 font-bold flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5" /> Missing
                          </span>
                        )}
                      </td>
                      <td className="p-3 font-mono font-semibold">{s.hold_formatted}</td>
                      <td className="p-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {s.actual_payable_formatted}
                      </td>
                      <td className="p-3 font-mono font-bold text-purple-600 dark:text-purple-400">
                        {s.diagnostic_potential_payable_formatted}
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          {s.blocked_reasons.map((r) => (
                            <span
                              key={r}
                              className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20"
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: TRIGGER RECONCILIATION RUN */}
      {/* ===================================================================== */}
      {triggerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Play className="w-4 h-4 text-purple-600" />
                Initiate Financial Reconciliation Run
              </h3>
              <button
                type="button"
                onClick={() => setTriggerModalOpen(false)}
                className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-muted-foreground block mb-1">Reconciliation Scope</label>
                <select
                  value={selectedRunType}
                  onChange={(e) => setSelectedRunType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground font-semibold"
                >
                  <option value="full">Full Ecosystem (All Subsystems)</option>
                  <option value="payment">Payments Only (Captures vs Attributions)</option>
                  <option value="attribution">Attributions Only (Integrity & Policies)</option>
                  <option value="ledger">Ledger Stream & Sequence (Events vs Snapshots)</option>
                  <option value="refund">Refunds Only (Reversals & Simulations)</option>
                  <option value="partner">Partners & Settlement Readiness Only</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">Batch Sizing</label>
                <select
                  value={selectedBatchSize}
                  onChange={(e) => setSelectedBatchSize(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground font-semibold"
                >
                  <option value={50}>50 Entities (Fast)</option>
                  <option value={100}>100 Entities (Standard)</option>
                  <option value={200}>200 Entities (Deep Audit)</option>
                </select>
              </div>

              <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-[11px] text-purple-900 dark:text-purple-200">
                <span className="font-bold">Strict Audit Guarantee:</span> Reconciliation runs are strictly read-only diagnostics. They evaluate discrepancies and identify anomalies without mutating balances or releasing payments.
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setTriggerModalOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-secondary hover:bg-secondary/80 text-foreground cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTriggerRun}
                disabled={runningReconciliation}
                className="px-4 py-1.5 text-xs font-bold rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {runningReconciliation ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Executing Audit...
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" /> Execute Run
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: DISCREPANCY AUDIT REVIEW MODAL */}
      {/* ===================================================================== */}
      {reviewModalDisc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Eye className="w-4 h-4 text-purple-600" />
                Discrepancy Audit Review
              </h3>
              <button
                type="button"
                onClick={() => setReviewModalDisc(null)}
                className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-secondary/50 border border-border">
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold uppercase">Reason Code</span>
                  <div className="font-bold text-foreground">{reviewModalDisc.reason_code}</div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold uppercase">Category</span>
                  <div className="font-mono text-[10px]">{reviewModalDisc.category}</div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold uppercase">Expected</span>
                  <div className="font-mono text-emerald-600 font-bold">{reviewModalDisc.expected_value ?? "—"}</div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold uppercase">Actual</span>
                  <div className="font-mono text-rose-600 font-bold">{reviewModalDisc.actual_value ?? "—"}</div>
                </div>
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">Resolution Status</label>
                <select
                  value={reviewNewStatus}
                  onChange={(e) => setReviewNewStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground font-semibold"
                >
                  <option value="under_review">Under Review (Investigating)</option>
                  <option value="resolved">Resolved (Addressed in External Records)</option>
                  <option value="ignored_with_reason">Ignored with Reason (Expected Anomaly)</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">Audit Review Notes (Required)</label>
                <textarea
                  rows={3}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Document reason for status transition, audit findings, or operational reference..."
                  className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground font-sans focus:outline-hidden focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-900 dark:text-amber-200">
                <span className="font-bold">Audit Boundary Notice:</span> Updating the review status updates the audit record and reviewer log only. It does <span className="underline font-bold">NOT</span> alter financial balances or release payments.
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewModalDisc(null)}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-secondary hover:bg-secondary/80 text-foreground cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveReview}
                disabled={savingReview}
                className="px-4 py-1.5 text-xs font-bold rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {savingReview ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Save Audit Status
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
