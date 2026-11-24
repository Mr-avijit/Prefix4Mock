"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldAlert,
  Coins,
  History,
  RotateCcw,
  Send,
  Sliders,
  Search,
  Filter,
  RefreshCw,
  Eye,
  AlertCircle,
  CheckCircle2,
  Clock,
  ArrowRight,
  TrendingUp,
  FileText,
  Percent,
  Play,
  Info,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ShieldCheck,
  Ban,
  Receipt,
  X,
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import ReconciliationIntegrityTab from "./ReconciliationIntegrityTab";
import PolicyGovernanceTab from "./PolicyGovernanceTab";

interface OverviewMetrics {
  totalAttributions: number;
  attributedPayments: number;
  unattributedPayments: number;
  policyUnapprovedRecords: number;
  potentialCommissionPaise: string;
  actualPayableCommissionPaise: string;
  potentialCommissionFormatted: string;
  actualPayableCommissionFormatted: string;
  pendingMaturationEarnings: number;
  availableMaturedEarnings: number;
  refundReversalsCount: number;
  outbox: {
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    dead_letter: number;
    total: number;
  };
  policyStatus: string;
  policyVersion: string;
}

interface AdminFinancialControlCenterProps {
  onBack?: () => void;
}

export default function AdminFinancialControlCenter({ onBack }: AdminFinancialControlCenterProps) {
  const [activeTab, setActiveTab] = useState<
    "overview" | "reconciliation" | "attributions" | "ledger" | "refunds" | "outbox" | "policy"
  >("overview");

  // Overview Data
  const [overview, setOverview] = useState<OverviewMetrics | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  // Attributions Tab Data
  const [attributions, setAttributions] = useState<any[]>([]);
  const [attrTotal, setAttrTotal] = useState(0);
  const [attrPage, setAttrPage] = useState(1);
  const [attrTotalPages, setAttrTotalPages] = useState(1);
  const [attrSourceFilter, setAttrSourceFilter] = useState("");
  const [attrStatusFilter, setAttrStatusFilter] = useState("");
  const [loadingAttributions, setLoadingAttributions] = useState(false);
  const [selectedAttribution, setSelectedAttribution] = useState<any | null>(null);

  // Ledger Tab Data
  const [ledgerEvents, setLedgerEvents] = useState<any[]>([]);
  const [ledgerTotal, setLedgerTotal] = useState(0);
  const [ledgerPage, setLedgerPage] = useState(1);
  const [loadingLedger, setLoadingLedger] = useState(false);

  // Refunds Tab Data
  const [refundReversals, setRefundReversals] = useState<any[]>([]);
  const [refundTotal, setRefundTotal] = useState(0);
  const [refundPage, setRefundPage] = useState(1);
  const [loadingRefunds, setLoadingRefunds] = useState(false);

  // Policy Review & Simulation Data
  const [policyMatrix, setPolicyMatrix] = useState<any | null>(null);
  const [simGross, setSimGross] = useState(1180);
  const [simShare, setSimShare] = useState(20);
  const [simGst, setSimGst] = useState(18);
  const [simRenewal, setSimRenewal] = useState(false);
  const [simRefund, setSimRefund] = useState(0);
  const [simResult, setSimResult] = useState<any | null>(null);
  const [simulating, setSimulating] = useState(false);

  // Outbox trigger state
  const [processingOutbox, setProcessingOutbox] = useState(false);
  const [processingMaturation, setProcessingMaturation] = useState(false);

  // Fetch Overview
  const fetchOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const res = await fetch("/api/admin/financial-controls/overview");
      const data = await res.json();
      if (data.success) {
        setOverview(data.data);
      } else {
        toast.error(data.error || "Failed to load financial overview");
      }
    } catch (err: any) {
      toast.error("Network error loading overview");
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  // Fetch Attributions
  const fetchAttributions = useCallback(async () => {
    setLoadingAttributions(true);
    try {
      const query = new URLSearchParams({
        page: String(attrPage),
        limit: "15",
        ...(attrSourceFilter && { source: attrSourceFilter }),
        ...(attrStatusFilter && { status: attrStatusFilter }),
      });
      const res = await fetch(`/api/admin/financial-controls/attributions?${query}`);
      const data = await res.json();
      if (data.success) {
        setAttributions(data.data.items || []);
        setAttrTotal(data.data.total || 0);
        setAttrTotalPages(data.data.totalPages || 1);
      }
    } catch (err: any) {
      toast.error("Failed to load attributions");
    } finally {
      setLoadingAttributions(false);
    }
  }, [attrPage, attrSourceFilter, attrStatusFilter]);

  // Fetch Ledger Events
  const fetchLedger = useCallback(async () => {
    setLoadingLedger(true);
    try {
      const query = new URLSearchParams({
        page: String(ledgerPage),
        limit: "15",
      });
      const res = await fetch(`/api/admin/financial-controls/ledger?${query}`);
      const data = await res.json();
      if (data.success) {
        setLedgerEvents(data.data.items || []);
        setLedgerTotal(data.data.total || 0);
      }
    } catch (err: any) {
      toast.error("Failed to load ledger events");
    } finally {
      setLoadingLedger(false);
    }
  }, [ledgerPage]);

  // Fetch Refunds
  const fetchRefunds = useCallback(async () => {
    setLoadingRefunds(true);
    try {
      const query = new URLSearchParams({
        page: String(refundPage),
        limit: "15",
      });
      const res = await fetch(`/api/admin/financial-controls/refunds?${query}`);
      const data = await res.json();
      if (data.success) {
        setRefundReversals(data.data.items || []);
        setRefundTotal(data.data.total || 0);
      }
    } catch (err: any) {
      toast.error("Failed to load refund reversals");
    } finally {
      setLoadingRefunds(false);
    }
  }, [refundPage]);

  // Fetch Policy Matrix
  const fetchPolicy = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/financial-controls/policy");
      const data = await res.json();
      if (data.success) {
        setPolicyMatrix(data.data);
      }
    } catch (err: any) {
      toast.error("Failed to load policy matrix");
    }
  }, []);

  // Run Simulation
  const handleSimulate = async () => {
    setSimulating(true);
    try {
      const res = await fetch("/api/admin/financial-controls/policy/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grossAmountINR: simGross,
          sharePercentage: simShare,
          gstRatePercent: simGst,
          isRenewal: simRenewal,
          refundAmountINR: simRefund,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSimResult(data.data);
      } else {
        toast.error(data.error || "Simulation failed");
      }
    } catch (err: any) {
      toast.error("Simulation request error");
    } finally {
      setSimulating(false);
    }
  };

  // Trigger Outbox Batch
  const handleTriggerOutbox = async () => {
    setProcessingOutbox(true);
    try {
      const res = await fetch("/api/admin/financial-controls/outbox/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 50 }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Processed: ${data.data.processed}, Succeeded: ${data.data.succeeded}, Failed: ${data.data.failed}`);
        fetchOverview();
      } else {
        toast.error(data.error || "Outbox processing failed");
      }
    } catch (err: any) {
      toast.error("Network error triggering outbox");
    } finally {
      setProcessingOutbox(false);
    }
  };

  // Trigger Maturation Batch
  const handleTriggerMaturation = async () => {
    setProcessingMaturation(true);
    try {
      const res = await fetch("/api/admin/financial-controls/maturation/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 50 }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Maturation Batch: Processed: ${data.data.processed}, Matured: ${data.data.matured}, Skipped: ${data.data.skipped}`);
        fetchOverview();
      } else {
        toast.error(data.error || "Maturation processing failed");
      }
    } catch (err: any) {
      toast.error("Network error triggering maturation");
    } finally {
      setProcessingMaturation(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (activeTab === "attributions") fetchAttributions();
    if (activeTab === "ledger") fetchLedger();
    if (activeTab === "refunds") fetchRefunds();
    if (activeTab === "policy") {
      fetchPolicy();
      handleSimulate();
    }
  }, [activeTab, fetchAttributions, fetchLedger, fetchRefunds, fetchPolicy]);

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-gradient-to-r from-purple-950/40 via-card to-background border border-purple-500/20 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Coins className="w-5 h-5 text-purple-500" />
              Financial Controls & Ledger Audit Center
            </h1>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-600 dark:text-rose-400 px-2.5 py-0.5 rounded-full border border-rose-500/20 flex items-center gap-1">
              <ShieldAlert className="w-3 h-3" />
              Policy Unapproved
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Real-time audit snapshots, append-only event ledger explorer, refund reversal tracking, and safe policy simulation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchOverview}
            disabled={loadingOverview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-secondary hover:bg-secondary/80 text-foreground border border-border transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? "animate-spin" : ""}`} />
            Refresh Data
          </button>
        </div>
      </div>

      {/* Strict Policy Gate Warning Notice */}
      <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-3">
        <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Strict Financial Boundary Active (Phase 13 / 14 / 15):</span> Commission business policies are currently <span className="underline font-bold">UNAPPROVED</span>. The system generates deterministic attribution audit snapshots and simulates theoretical commissions, but <span className="font-bold">ZERO active balance liabilities</span> or payable payouts are activated.
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-1 border-b border-border overflow-x-auto pb-1 text-xs font-semibold">
        <button
          onClick={() => setActiveTab("overview")}
          className={`px-4 py-2 rounded-t-xl transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === "overview"
              ? "bg-card text-purple-600 dark:text-purple-400 border-b-2 border-purple-500 shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          Subsystem Overview
        </button>
        <button
          onClick={() => setActiveTab("reconciliation")}
          className={`px-4 py-2 rounded-t-xl transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === "reconciliation"
              ? "bg-card text-purple-600 dark:text-purple-400 border-b-2 border-purple-500 shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Reconciliation & Integrity
        </button>
        <button
          onClick={() => setActiveTab("attributions")}
          className={`px-4 py-2 rounded-t-xl transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === "attributions"
              ? "bg-card text-purple-600 dark:text-purple-400 border-b-2 border-purple-500 shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          Attribution Audit
        </button>
        <button
          onClick={() => setActiveTab("ledger")}
          className={`px-4 py-2 rounded-t-xl transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === "ledger"
              ? "bg-card text-purple-600 dark:text-purple-400 border-b-2 border-purple-500 shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <History className="w-3.5 h-3.5" />
          Append-Only Ledger
        </button>
        <button
          onClick={() => setActiveTab("refunds")}
          className={`px-4 py-2 rounded-t-xl transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === "refunds"
              ? "bg-card text-purple-600 dark:text-purple-400 border-b-2 border-purple-500 shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Refund Reversals
        </button>
        <button
          onClick={() => setActiveTab("outbox")}
          className={`px-4 py-2 rounded-t-xl transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === "outbox"
              ? "bg-card text-purple-600 dark:text-purple-400 border-b-2 border-purple-500 shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Send className="w-3.5 h-3.5" />
          Referral Outbox
        </button>
        <button
          onClick={() => setActiveTab("policy")}
          className={`px-4 py-2 rounded-t-xl transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === "policy"
              ? "bg-card text-purple-600 dark:text-purple-400 border-b-2 border-purple-500 shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          Policy Governance & Approval
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB: RECONCILIATION & INTEGRITY */}
      {/* ========================================================================= */}
      {activeTab === "reconciliation" && <ReconciliationIntegrityTab />}

      {/* ========================================================================= */}
      {/* TAB 1: OVERVIEW & SUBSYSTEM KPIS */}
      {/* ========================================================================= */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* KPI 1 */}
            <div className="p-4 rounded-2xl bg-card border border-border shadow-xs">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                Total Payment Attributions
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-black text-foreground">
                  {overview?.totalAttributions ?? 0}
                </span>
                <span className="text-xs text-muted-foreground">
                  {overview?.attributedPayments ?? 0} partner attributed
                </span>
              </div>
              <div className="mt-2 text-[11px] text-muted-foreground flex items-center justify-between">
                <span>Organic: {overview?.unattributedPayments ?? 0}</span>
                <span>Unapproved: {overview?.policyUnapprovedRecords ?? 0}</span>
              </div>
            </div>

            {/* KPI 2: Potential Commission (Simulated) */}
            <div className="p-4 rounded-2xl bg-purple-500/5 border border-purple-500/20 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider block">
                  Potential Commission (Audited)
                </span>
                <span className="text-[9px] bg-purple-500/10 text-purple-600 dark:text-purple-400 px-1.5 py-0.5 rounded font-bold">
                  SIMULATION
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-black text-foreground">
                  {overview?.potentialCommissionFormatted ?? "₹0.00"}
                </span>
              </div>
              <p className="mt-2 text-[10px] text-muted-foreground">
                Theoretical commission accrued across historical orders.
              </p>
            </div>

            {/* KPI 3: Actual Payable Commission */}
            <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">
                  Actual Payable Liability
                </span>
                <span className="text-[9px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5 rounded font-bold">
                  LIVE STATUS
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-black text-foreground">
                  {overview?.actualPayableCommissionFormatted ?? "₹0.00"}
                </span>
              </div>
              <p className="mt-2 text-[10px] text-emerald-600/80 dark:text-emerald-400/80 font-medium">
                Protected at ₹0.00 while business policy is unapproved.
              </p>
            </div>

            {/* KPI 4: Outbox Health */}
            <div className="p-4 rounded-2xl bg-card border border-border shadow-xs">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                Referral Outbox Queue
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-black text-foreground">
                  {overview?.outbox.pending ?? 0}
                </span>
                <span className="text-xs text-muted-foreground">
                  {overview?.outbox.dead_letter ?? 0} dead-letter
                </span>
              </div>
              <div className="mt-2 text-[11px] text-muted-foreground flex items-center justify-between">
                <span>Completed: {overview?.outbox.completed ?? 0}</span>
                <span>Failed: {overview?.outbox.failed ?? 0}</span>
              </div>
            </div>
          </div>

          {/* Quick Actions Panel */}
          <div className="p-5 rounded-2xl bg-card border border-border shadow-xs">
            <h3 className="text-sm font-bold text-foreground">Administrative Batch Processors (Manual Triggers)</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Execute controlled batch processing without background workers or infinite daemon polling.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleTriggerMaturation}
                disabled={processingMaturation}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-purple-600 hover:bg-purple-700 text-white transition-all cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Play className={`w-3.5 h-3.5 ${processingMaturation ? "animate-spin" : ""}`} />
                Process Ledger Maturation Batch
              </button>

              <button
                type="button"
                onClick={handleTriggerOutbox}
                disabled={processingOutbox}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-secondary hover:bg-secondary/80 text-foreground border border-border transition-all cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Send className={`w-3.5 h-3.5 ${processingOutbox ? "animate-spin" : ""}`} />
                Process Referral Outbox Queue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: ATTRIBUTION AUDIT TABLE */}
      {/* ========================================================================= */}
      {activeTab === "attributions" && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-card border border-border">
            <div className="flex items-center gap-3">
              <select
                value={attrSourceFilter}
                onChange={(e) => {
                  setAttrSourceFilter(e.target.value);
                  setAttrPage(1);
                }}
                className="text-xs px-3 py-1.5 rounded-lg bg-secondary border border-border text-foreground font-medium"
              >
                <option value="">All Attribution Sources</option>
                <option value="partner_coupon">Partner Coupon</option>
                <option value="referral_attribution">Referral Attribution</option>
                <option value="organic">Organic Purchase</option>
              </select>

              <select
                value={attrStatusFilter}
                onChange={(e) => {
                  setAttrStatusFilter(e.target.value);
                  setAttrPage(1);
                }}
                className="text-xs px-3 py-1.5 rounded-lg bg-secondary border border-border text-foreground font-medium"
              >
                <option value="">All Approval Statuses</option>
                <option value="unapproved">Unapproved</option>
                <option value="approved">Approved</option>
              </select>
            </div>

            <div className="text-xs text-muted-foreground font-semibold">
              Showing {attributions.length} of {attrTotal} records
            </div>
          </div>

          {/* Table */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <th className="p-3.5">Payment ID</th>
                    <th className="p-3.5">Partner</th>
                    <th className="p-3.5">Source</th>
                    <th className="p-3.5">Gross Paid</th>
                    <th className="p-3.5">Net Base (Excl. 18% GST)</th>
                    <th className="p-3.5">Share %</th>
                    <th className="p-3.5">Approval Status</th>
                    <th className="p-3.5">Date</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loadingAttributions ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-muted-foreground">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-500" />
                        Loading attribution records...
                      </td>
                    </tr>
                  ) : attributions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-muted-foreground">
                        No payment attribution records found matching filters.
                      </td>
                    </tr>
                  ) : (
                    attributions.map((row) => (
                      <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                        <td className="p-3.5 font-mono text-[11px]">
                          {row.payment_id.slice(0, 8)}...
                        </td>
                        <td className="p-3.5 font-semibold text-foreground">
                          {row.partner_name || "—"}
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              row.attribution_source === "partner_coupon"
                                ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20"
                                : row.attribution_source === "referral_attribution"
                                ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                                : "bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20"
                            }`}
                          >
                            {row.attribution_source.replace("_", " ")}
                          </span>
                        </td>
                        <td className="p-3.5 font-medium">{row.gross_order_formatted}</td>
                        <td className="p-3.5 font-medium text-emerald-600 dark:text-emerald-400">
                          {row.net_revenue_formatted}
                        </td>
                        <td className="p-3.5 font-semibold">{row.partner_share_percentage}%</td>
                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              row.policy_approval_status === "approved"
                                ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                                : "bg-amber-500/10 text-amber-600 border border-amber-500/20"
                            }`}
                          >
                            {row.policy_approval_status}
                          </span>
                        </td>
                        <td className="p-3.5 text-muted-foreground">
                          {new Date(row.created_at).toLocaleDateString()}
                        </td>
                        <td className="p-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedAttribution(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-secondary hover:bg-secondary/80 text-foreground border border-border cursor-pointer transition-all"
                          >
                            <Eye className="w-3 h-3" />
                            Details
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {attrTotalPages > 1 && (
              <div className="p-3 border-t border-border flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={attrPage <= 1}
                  onClick={() => setAttrPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded bg-secondary disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <span>
                  Page {attrPage} of {attrTotalPages}
                </span>
                <button
                  type="button"
                  disabled={attrPage >= attrTotalPages}
                  onClick={() => setAttrPage((p) => Math.min(attrTotalPages, p + 1))}
                  className="px-3 py-1 rounded bg-secondary disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: APPEND-ONLY LEDGER */}
      {/* ========================================================================= */}
      {activeTab === "ledger" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-card border border-border text-xs text-muted-foreground">
            Authoritative, append-only chronological transition log. Balances and lifecycles are immutably derived from event history.
          </div>

          <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <th className="p-3.5">Event ID</th>
                    <th className="p-3.5">Partner</th>
                    <th className="p-3.5">Type</th>
                    <th className="p-3.5">Amount</th>
                    <th className="p-3.5">Bucket</th>
                    <th className="p-3.5">Idempotency Key</th>
                    <th className="p-3.5">Reason</th>
                    <th className="p-3.5">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loadingLedger ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-muted-foreground">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-500" />
                        Loading ledger events...
                      </td>
                    </tr>
                  ) : ledgerEvents.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-muted-foreground">
                        No ledger events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    ledgerEvents.map((evt) => (
                      <tr key={evt.id} className="hover:bg-muted/30 transition-colors">
                        <td className="p-3.5 font-mono text-[11px]">{evt.id.slice(0, 8)}...</td>
                        <td className="p-3.5 font-semibold text-foreground">{evt.partner_name}</td>
                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              evt.event_type === "matured"
                                ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                                : evt.event_type === "reversed_refund"
                                ? "bg-rose-500/10 text-rose-600 border border-rose-500/20"
                                : "bg-purple-500/10 text-purple-600 border border-purple-500/20"
                            }`}
                          >
                            {evt.event_type}
                          </span>
                        </td>
                        <td className="p-3.5 font-medium">{evt.amount_formatted}</td>
                        <td className="p-3.5 font-mono text-[11px]">{evt.balance_bucket}</td>
                        <td className="p-3.5 font-mono text-[11px] text-muted-foreground">
                          {evt.idempotency_key}
                        </td>
                        <td className="p-3.5 max-w-xs truncate text-muted-foreground">
                          {evt.reason}
                        </td>
                        <td className="p-3.5 text-muted-foreground">
                          {new Date(evt.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: REFUND REVERSALS */}
      {/* ========================================================================= */}
      {activeTab === "refunds" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-card border border-border text-xs text-muted-foreground">
            Confirmed Razorpay refund reversals. In unapproved policies, reversals are tracked as audit records with zero financial balance impact.
          </div>

          <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <th className="p-3.5">Reversal ID</th>
                    <th className="p-3.5">Partner</th>
                    <th className="p-3.5">Payment ID</th>
                    <th className="p-3.5">Type</th>
                    <th className="p-3.5">Reversed Commission</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Reason</th>
                    <th className="p-3.5">Processed Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loadingRefunds ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-muted-foreground">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-500" />
                        Loading refund reversals...
                      </td>
                    </tr>
                  ) : refundReversals.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-muted-foreground">
                        No refund reversal records found.
                      </td>
                    </tr>
                  ) : (
                    refundReversals.map((rev) => (
                      <tr key={rev.id} className="hover:bg-muted/30 transition-colors">
                        <td className="p-3.5 font-mono text-[11px]">{rev.id.slice(0, 8)}...</td>
                        <td className="p-3.5 font-semibold text-foreground">{rev.partner_name}</td>
                        <td className="p-3.5 font-mono text-[11px]">{rev.payment_id.slice(0, 8)}...</td>
                        <td className="p-3.5 font-medium">{rev.reversal_type}</td>
                        <td className="p-3.5 font-bold text-rose-600 dark:text-rose-400">
                          {rev.reversed_commission_formatted}
                        </td>
                        <td className="p-3.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/10 text-amber-600 border border-amber-500/20">
                            {rev.status}
                          </span>
                        </td>
                        <td className="p-3.5 max-w-sm truncate text-muted-foreground">{rev.reason}</td>
                        <td className="p-3.5 text-muted-foreground">
                          {new Date(rev.processed_at).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: REFERRAL OUTBOX */}
      {/* ========================================================================= */}
      {activeTab === "outbox" && (
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-card border border-border shadow-xs flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-foreground">Referral Attribution Outbox (Decoupled Queue)</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Handles resilient, retry-safe signup attributions without blocking student registration flows.
              </p>
            </div>
            <button
              type="button"
              onClick={handleTriggerOutbox}
              disabled={processingOutbox}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold rounded-xl bg-purple-600 hover:bg-purple-700 text-white transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              <Send className={`w-3.5 h-3.5 ${processingOutbox ? "animate-spin" : ""}`} />
              Process Outbox Now
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="p-3.5 rounded-xl bg-card border border-border text-center">
              <span className="text-[10px] font-bold text-muted-foreground uppercase">Pending</span>
              <div className="text-xl font-bold mt-1 text-foreground">{overview?.outbox.pending ?? 0}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-card border border-border text-center">
              <span className="text-[10px] font-bold text-muted-foreground uppercase">Processing</span>
              <div className="text-xl font-bold mt-1 text-foreground">{overview?.outbox.processing ?? 0}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-card border border-border text-center">
              <span className="text-[10px] font-bold text-emerald-600 uppercase">Completed</span>
              <div className="text-xl font-bold mt-1 text-emerald-600">{overview?.outbox.completed ?? 0}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-card border border-border text-center">
              <span className="text-[10px] font-bold text-amber-600 uppercase">Retrying / Failed</span>
              <div className="text-xl font-bold mt-1 text-amber-600">{overview?.outbox.failed ?? 0}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-card border border-border text-center">
              <span className="text-[10px] font-bold text-rose-600 uppercase">Dead Letter (3+ Failures)</span>
              <div className="text-xl font-bold mt-1 text-rose-600">{overview?.outbox.dead_letter ?? 0}</div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 6: POLICY GOVERNANCE, APPROVAL WORKFLOW & SIMULATION */}
      {/* ========================================================================= */}
      {activeTab === "policy" && (
        <div className="space-y-6">
          <PolicyGovernanceTab />

          {/* Policy Simulator Form */}
          <div className="p-5 rounded-2xl bg-card border border-purple-500/20 shadow-xs">
            <div className="flex items-center gap-2 mb-3">
              <Sliders className="w-4 h-4 text-purple-500" />
              <h3 className="text-sm font-bold text-foreground">Interactive Commission Policy Simulator</h3>
              <span className="text-[9px] bg-purple-500/10 text-purple-600 dark:text-purple-400 px-2 py-0.5 rounded font-bold uppercase">
                Zero Side-Effects
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Gross Order Amount (INR)
                </label>
                <input
                  type="number"
                  value={simGross}
                  onChange={(e) => setSimGross(Number(e.target.value))}
                  className="w-full text-xs px-3 py-2 rounded-xl bg-secondary border border-border text-foreground font-semibold"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Partner Share Percentage (%)
                </label>
                <input
                  type="number"
                  value={simShare}
                  onChange={(e) => setSimShare(Number(e.target.value))}
                  className="w-full text-xs px-3 py-2 rounded-xl bg-secondary border border-border text-foreground font-semibold"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Statutory GST Rate (%)
                </label>
                <input
                  type="number"
                  value={simGst}
                  onChange={(e) => setSimGst(Number(e.target.value))}
                  className="w-full text-xs px-3 py-2 rounded-xl bg-secondary border border-border text-foreground font-semibold"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Simulated Refund (INR, Optional)
                </label>
                <input
                  type="number"
                  value={simRefund}
                  onChange={(e) => setSimRefund(Number(e.target.value))}
                  className="w-full text-xs px-3 py-2 rounded-xl bg-secondary border border-border text-foreground font-semibold"
                />
              </div>

              <div className="flex items-center gap-2 mt-5">
                <input
                  type="checkbox"
                  id="simRenewal"
                  checked={simRenewal}
                  onChange={(e) => setSimRenewal(e.target.checked)}
                  className="rounded border-border"
                />
                <label htmlFor="simRenewal" className="text-xs font-semibold text-foreground cursor-pointer">
                  Is Subscription Renewal?
                </label>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={handleSimulate}
                  disabled={simulating}
                  className="w-full py-2 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs transition-all shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {simulating ? "Calculating..." : "Re-Calculate Simulation"}
                </button>
              </div>
            </div>

            {/* Simulation Results Breakdown */}
            {simResult && (
              <div className="mt-5 p-4 rounded-xl bg-purple-500/5 border border-purple-500/20 text-xs space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase font-bold">Gross Paid</span>
                    <div className="font-bold text-sm text-foreground">{simResult.grossAmountFormatted}</div>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase font-bold">18% GST Deducted</span>
                    <div className="font-bold text-sm text-rose-600">{simResult.gstDeductedFormatted}</div>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase font-bold">Verified Net Base</span>
                    <div className="font-bold text-sm text-emerald-600">{simResult.netRevenueFormatted}</div>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground uppercase font-bold">Simulated Commission</span>
                    <div className="font-black text-sm text-purple-600 dark:text-purple-400">
                      {simResult.simulatedCommissionFormatted}
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-card border border-border text-[11px] text-muted-foreground">
                  <span className="font-bold text-foreground">Formula Trace:</span> Net Revenue = (Gross × 100) / (100 + {simResult.gstRatePercent}) = {simResult.netRevenueFormatted}. Partner Commission ({simResult.sharePercentage}%) = {simResult.simulatedCommissionFormatted}.
                </div>

                {simResult.refundSimulation && (
                  <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-900 dark:text-rose-200">
                    <span className="font-bold">Refund Impact Simulation:</span> Refund amount {simResult.refundSimulation.refundAmountFormatted} would trigger simulated commission clawback of {simResult.refundSimulation.simulatedCommissionReversalFormatted}. Notice: {simResult.refundSimulation.policyNotice}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 30-Item Decision Matrix Table */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
            <div className="p-4 border-b border-border">
              <h3 className="text-sm font-bold text-foreground">Authoritative Phase 13 Financial Decision Matrix (30 Policies)</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Every business decision requires formal executive sign-off before financial activation.
              </p>
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[11px] font-bold text-muted-foreground uppercase tracking-wider sticky top-0 bg-card">
                    <th className="p-3">#</th>
                    <th className="p-3">Decision Topic</th>
                    <th className="p-3">Approval Status</th>
                    <th className="p-3">Recommended Policy</th>
                    <th className="p-3">Rationale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {policyMatrix?.policies?.map((pol: any) => (
                    <tr key={pol.id} className="hover:bg-muted/30 transition-colors">
                      <td className="p-3 font-mono font-bold text-muted-foreground">{pol.id}</td>
                      <td className="p-3 font-semibold text-foreground">{pol.title}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-500/10 text-amber-600 border border-amber-500/20">
                          {pol.status}
                        </span>
                      </td>
                      <td className="p-3 font-medium text-foreground">{pol.recommendation}</td>
                      <td className="p-3 text-muted-foreground">{pol.rationale}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Attribution Detail Modal */}
      {selectedAttribution && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-card border border-border rounded-2xl shadow-xl overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Receipt className="w-4 h-4 text-purple-500" />
                Payment Attribution Audit Detail
              </h3>
              <button
                type="button"
                onClick={() => setSelectedAttribution(null)}
                className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-secondary/50 border border-border">
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold uppercase">Payment ID</span>
                  <div className="font-mono font-bold">{selectedAttribution.payment_id}</div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold uppercase">Partner</span>
                  <div className="font-bold">{selectedAttribution.partner_name}</div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold uppercase">Attribution Source</span>
                  <div className="font-bold uppercase text-purple-600">
                    {selectedAttribution.attribution_source}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold uppercase">Policy Approval Status</span>
                  <div className="font-bold uppercase text-amber-600">
                    {selectedAttribution.policy_approval_status}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-card border border-border space-y-1.5">
                <span className="text-[10px] text-muted-foreground font-bold uppercase">Conflict Resolution Trace</span>
                <p className="text-foreground leading-relaxed">{selectedAttribution.decision_reason}</p>
              </div>

              <div className="grid grid-cols-3 gap-3 p-3 rounded-xl bg-purple-500/5 border border-purple-500/20">
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold uppercase">Gross Paid</span>
                  <div className="font-bold text-foreground">{selectedAttribution.gross_order_formatted}</div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold uppercase">Net Revenue Base</span>
                  <div className="font-bold text-emerald-600">{selectedAttribution.net_revenue_formatted}</div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground font-bold uppercase">Partner Share</span>
                  <div className="font-bold text-purple-600">{selectedAttribution.partner_share_percentage}%</div>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedAttribution(null)}
                className="px-4 py-1.5 text-xs font-bold rounded-xl bg-secondary hover:bg-secondary/80 text-foreground border border-border cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
