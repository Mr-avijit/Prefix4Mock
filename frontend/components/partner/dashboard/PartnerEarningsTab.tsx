"use client";

import React, { useState } from "react";
import {
  Lock,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Info,
  Loader2,
  ReceiptText,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Filter,
  Calendar,
} from "lucide-react";
import {
  PartnerAnalyticsRange,
  PartnerEarningStatus,
  PartnerEarningsLedgerData,
  PartnerPayoutEligibilityData,
  PartnerPayoutHistoryData,
  PartnerProfileData,
} from "./types";

interface PartnerEarningsTabProps {
  partner: PartnerProfileData | null;
  ledger: PartnerEarningsLedgerData | null;
  payoutEligibility?: PartnerPayoutEligibilityData | null;
  payoutHistory?: PartnerPayoutHistoryData | null;
  loading?: boolean;
  error?: string | null;
  range: PartnerAnalyticsRange;
  statusFilter: PartnerEarningStatus | "all";
  onRangeChange: (nextRange: PartnerAnalyticsRange) => void;
  onStatusFilterChange: (nextStatus: PartnerEarningStatus | "all") => void;
  onPageChange: (nextPage: number) => void;
  onRetry: () => void;
}

const RANGE_OPTIONS: Array<{ value: PartnerAnalyticsRange; label: string }> = [
  { value: "all", label: "All time" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
];

const STATUS_OPTIONS: Array<{ value: PartnerEarningStatus | "all"; label: string }> = [
  { value: "all", label: "All Statuses" },
  { value: "pending", label: "Pending Maturity" },
  { value: "available", label: "Available (Recorded)" },
  { value: "reserved", label: "Reserved in Payout" },
  { value: "paid", label: "Paid Settled" },
  { value: "reversed", label: "Reversed" },
  { value: "cancelled_refunded", label: "Cancelled / Refunded" },
  { value: "disputed", label: "Disputed" },
];

/**
 * Pure integer-string BigInt paise -> INR formatting without IEEE-754 floating-point drift.
 */
export function formatPaiseToInrString(paiseRaw: string | null | undefined): string {
  const trimmed = typeof paiseRaw === "string" ? paiseRaw.trim() : "";
  if (!/^-?\d+$/.test(trimmed)) return "—";
  const neg = trimmed.startsWith("-");
  const digits = neg ? trimmed.slice(1) : trimmed;
  const padded = digits.padStart(3, "0");
  const whole = padded.slice(0, -2);
  const frac = padded.slice(-2);
  return `${neg ? "-" : ""}₹${whole}.${frac}`;
}

export default function PartnerEarningsTab({
  partner,
  ledger,
  payoutEligibility = null,
  payoutHistory = null,
  loading = false,
  error = null,
  range,
  statusFilter,
  onRangeChange,
  onStatusFilterChange,
  onPageChange,
  onRetry,
}: PartnerEarningsTabProps) {
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  if (error) {
    return (
      <div className="p-8 text-center border border-destructive/20 rounded-2xl bg-destructive/5 space-y-3">
        <AlertCircle className="w-8 h-8 text-destructive mx-auto" />
        <h3 className="text-sm font-bold text-destructive">Unable to load Partner Earnings Ledger</h3>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-foreground bg-secondary hover:bg-muted rounded-xl border border-border cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Ledger Read</span>
        </button>
      </div>
    );
  }

  const balances = ledger?.balances ?? null;
  const policyStatus = ledger?.policyStatus;
  const reconciliation = ledger?.reconciliation;
  const items = ledger?.items || [];
  const pagination = ledger?.pagination;

  return (
    <div className="space-y-6">
      {/* Toolbar: Range, Status Filter, Refresh */}
      <div className="p-4 rounded-2xl border border-border bg-card shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-purple-600" />
            <h2 className="text-sm font-bold text-foreground">
              Partner Earnings Ledger &amp; Audit Stream
            </h2>
          </div>
          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" />
            <span>
              Read-only ledger scoped to {partner?.partnerCode || "verified partner"} (UTC) &bull;
              Segregated from user_wallets (POL-019 / POL-025)
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Earnings date range"
            className="inline-flex items-center rounded-xl border border-border bg-muted/40 p-0.5"
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={loading}
                onClick={() => onRangeChange(opt.value)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                  range === opt.value
                    ? "bg-background text-purple-600 dark:text-purple-400 shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <Filter className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              aria-label="Filter earnings status"
              value={statusFilter}
              disabled={loading}
              onChange={(e) =>
                onStatusFilterChange(e.target.value as PartnerEarningStatus | "all")
              }
              className="px-2.5 py-1.5 text-xs rounded-xl bg-background border border-border text-foreground cursor-pointer"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-secondary hover:bg-muted text-foreground cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Loading State */}
      {loading && !ledger ? (
        <div className="py-16 text-center border border-border rounded-2xl bg-card space-y-3">
          <Loader2 className="w-7 h-7 text-purple-600 animate-spin mx-auto" />
          <p className="text-xs text-muted-foreground">
            Reading Partner Earnings Ledger and verifying reconciliation state...
          </p>
        </div>
      ) : (
        <>
          {/* Policy & Non-Withdrawable Readiness Banner */}
          <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
            <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold uppercase tracking-wider">
                {ledger?.policyBlocked
                  ? "Financial Policies Pending Governance Approval — Withdrawals Disabled"
                  : "Read-Only Ledger View — Self-Service Payout Requests Not Active"}
              </div>
              <p className="leading-relaxed opacity-90">
                {policyStatus?.statusReason ||
                  "Commission calculation and payout settlement remain locked pending formal business policy approval (POL-001..POL-025). Recorded entries reflect historical ledger rows only and do not represent a withdrawable balance."}
              </p>
              {policyStatus?.blockedPolicies && policyStatus.blockedPolicies.length > 0 && (
                <p className="text-[11px] font-mono opacity-85">
                  Blocked policies: {policyStatus.blockedPolicies.join(", ")}
                </p>
              )}
            </div>
          </div>

          {/* Recorded Balance Buckets (Rendered ONLY when actual recorded entries exist or policy approved) */}
          {balances === null ? (
            <div className="p-6 rounded-2xl border border-dashed border-border bg-card text-center space-y-2">
              <Lock className="w-7 h-7 text-muted-foreground/50 mx-auto" />
              <h3 className="text-sm font-bold text-foreground">
                Commission Ledger Inactive (Zero Recorded Balances)
              </h3>
              <p className="text-xs text-muted-foreground max-w-lg mx-auto leading-relaxed">
                No Partner commission entries have been accrued yet, and commission policies remain pending governance sign-off. Balance totals and withdrawable amounts are intentionally omitted rather than estimated.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Recorded Valid Total
                  </span>
                  <div className="text-xl font-black text-foreground">
                    {formatPaiseToInrString(balances.recordedTotalPaise)}
                  </div>
                  <span className="text-[10px] text-muted-foreground block">
                    Non-reversed historical ledger sum
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Pending Maturity
                  </span>
                  <div className="text-xl font-black text-amber-600 dark:text-amber-400">
                    {formatPaiseToInrString(balances.pendingMaturityPaise)}
                  </div>
                  <span className="text-[10px] text-muted-foreground block">
                    Awaiting hold period expiry
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Available (Recorded)
                  </span>
                  <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                    {formatPaiseToInrString(balances.availableRecordedPaise)}
                  </div>
                  <span className="text-[10px] text-muted-foreground block">
                    Matured ledger balance (not withdrawable yet)
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Reserved in Payout
                  </span>
                  <div className="text-xl font-black text-indigo-600 dark:text-indigo-400">
                    {formatPaiseToInrString(balances.reservedPaise)}
                  </div>
                  <span className="text-[10px] text-muted-foreground block">
                    Locked inside active payout request
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Paid Settled
                  </span>
                  <div className="text-xl font-black text-foreground">
                    {formatPaiseToInrString(balances.paidPaise)}
                  </div>
                  <span className="text-[10px] text-muted-foreground block">
                    Completed disbursements
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Reversed / Cancelled
                  </span>
                  <div className="text-xl font-black text-muted-foreground">
                    {formatPaiseToInrString(balances.reversedPaise)}
                  </div>
                  <span className="text-[10px] text-muted-foreground block">
                    Customer refunds &amp; disputes
                  </span>
                </div>

                <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1 sm:col-span-2">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Outstanding Clawback Liability
                  </span>
                  <div className="text-xl font-black text-destructive">
                    {formatPaiseToInrString(balances.outstandingClawbackPaise)}
                  </div>
                  <span className="text-[10px] text-muted-foreground block">
                    Unrecovered post-payout refund clawbacks owed prior to disbursement
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Read-Only Reconciliation Integrity Panel */}
          {reconciliation && (
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {reconciliation.operational && reconciliation.isClean ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                  )}
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Read-Only Ledger Reconciliation Status
                  </h3>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-border bg-muted text-muted-foreground">
                  {reconciliation.operational
                    ? `${reconciliation.discrepanciesCount} discrepancies (${reconciliation.criticalCount} critical, ${reconciliation.warningCount} warning)`
                    : "Reconciliation schema inactive"}
                </span>
              </div>

              {reconciliation.discrepancies.length > 0 ? (
                <div className="space-y-2">
                  {reconciliation.discrepancies.slice(0, 5).map((disc, idx) => (
                    <div
                      key={`${disc.code}-${disc.recordRef}-${idx}`}
                      className="p-3 rounded-xl border border-amber-500/20 bg-amber-500/5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="font-bold text-foreground">{disc.code}</span>
                        <span className="uppercase text-amber-700 dark:text-amber-300">
                          {disc.severity}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Expected: {disc.expectedCondition} &bull; Actual: {disc.actualCondition}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {reconciliation.operational
                    ? "Zero ledger, event-stream, reservation, reversal, or clawback discrepancies detected for your Partner account. No automatic mutations are performed by read queries."
                    : "Reconciliation checks await full ledger database table availability in this environment."}
                </p>
              )}
            </div>
          )}

          {/* Payout Eligibility & Policy Blocker Readiness Card (P8) */}
          {payoutEligibility && (
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Payout Eligibility &amp; Settlement Readiness
                  </h3>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                  {payoutEligibility.eligible ? "Eligible for Payout Request" : "Blocked Pending Prerequisites"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl border border-border bg-background/60 space-y-0.5">
                  <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                    Payout Destination
                  </span>
                  <div className="font-mono font-semibold text-foreground">
                    {payoutEligibility.kycReadiness.maskedDestination || "Not Submitted"}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    KYC: {payoutEligibility.kycReadiness.kycStatus || "missing"} &bull; Bank:{" "}
                    {payoutEligibility.kycReadiness.bankVerificationStatus || "missing"}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-border bg-background/60 space-y-0.5">
                  <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                    Recorded Available / Reserved
                  </span>
                  <div className="font-semibold text-foreground">
                    {payoutEligibility.payoutReadiness.availableRecordedPaise !== null
                      ? `${formatPaiseToInrString(payoutEligibility.payoutReadiness.availableRecordedPaise)} avail • ${formatPaiseToInrString(payoutEligibility.payoutReadiness.reservedRecordedPaise)}`
                      : "Pending Policy Activation"}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Active Payout: {payoutEligibility.payoutReadiness.activePayoutId ? "Yes" : "None"} &bull; Disputes:{" "}
                    {payoutEligibility.payoutReadiness.disputedCount}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-border bg-background/60 space-y-0.5">
                  <span className="text-[10px] text-muted-foreground uppercase font-semibold">
                    Governance Gates
                  </span>
                  <div className="font-semibold text-foreground">
                    {payoutEligibility.policyReadiness.approvedPoliciesCount} /{" "}
                    {payoutEligibility.policyReadiness.totalPoliciesCount} Policies
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Request endpoint:{" "}
                    {payoutEligibility.payoutReadiness.mutationEnabled ? "Enabled" : "Disabled (Fail-Closed)"}
                  </div>
                </div>
              </div>

              {payoutEligibility.blockers.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] font-semibold text-foreground">
                    Active Blockers ({payoutEligibility.blockers.length}):
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {payoutEligibility.blockers.map((blk) => (
                      <div
                        key={blk.code}
                        className="p-2.5 rounded-xl border border-amber-500/20 bg-amber-500/5 text-[11px]"
                      >
                        <span className="font-mono font-bold text-amber-800 dark:text-amber-200 uppercase">
                          [{blk.category}] {blk.code}:
                        </span>{" "}
                        <span className="text-muted-foreground">{blk.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Payout History & Remittance Readiness (P8) */}
          {payoutHistory && (
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Payout History &amp; Remittance Status
                </h3>
                <span className="text-[10px] text-muted-foreground">
                  {payoutHistory.remittanceAuthorized
                    ? "Remittance Available"
                    : "Remittance Locked (BDR-10)"}
                </span>
              </div>
              {payoutHistory.items.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No payout requests have been recorded for this Partner account. {payoutHistory.remittanceBlockedReason}
                </p>
              ) : (
                <div className="space-y-2">
                  {payoutHistory.items.map((po) => (
                    <div
                      key={po.id}
                      className="p-3 rounded-xl border border-border bg-background/60 text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-mono font-bold text-foreground">{po.payoutNumber}</span>{" "}
                        <span className="text-muted-foreground">({po.status})</span>
                        {po.maskedDestination && (
                          <span className="ml-2 font-mono text-muted-foreground">
                            {po.maskedDestination}
                          </span>
                        )}
                      </div>
                      <div className="font-mono font-semibold text-foreground">
                        {formatPaiseToInrString(po.netPayablePaise)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Recorded Ledger Entries & Event History Table */}
          <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground">
                  Recorded Commission Entries
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Payment references are privacy-masked; all monetary figures derive strictly from BigInt integer paise records.
                </p>
              </div>
              <span className="text-xs font-mono text-muted-foreground">
                {pagination?.total ?? 0} total entries
              </span>
            </div>

            {items.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <ReceiptText className="w-8 h-8 text-muted-foreground/40 mx-auto" />
                <p className="text-xs font-semibold text-foreground">
                  No recorded ledger entries match the current filters
                </p>
                <p className="text-[11px] text-muted-foreground max-w-md mx-auto">
                  While commission accrual policies are unapproved or before orders finalize, no earning entries are created.
                </p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/40 border-b border-border text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-3">Payment Ref</th>
                        <th className="px-4 py-3">Source</th>
                        <th className="px-4 py-3">Share</th>
                        <th className="px-4 py-3">Recorded Earned</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Created (UTC)</th>
                        <th className="px-4 py-3 text-right">Events</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {items.map((item) => {
                        const isExpanded = expandedRowId === item.id;
                        return (
                          <React.Fragment key={item.id}>
                            <tr className="hover:bg-muted/20 transition-colors">
                              <td className="px-4 py-3 font-mono font-semibold text-foreground">
                                {item.maskedPaymentRef}
                              </td>
                              <td className="px-4 py-3 text-muted-foreground">
                                {item.attributionSource}
                              </td>
                              <td className="px-4 py-3 text-foreground">
                                {item.sharePercentage}%
                              </td>
                              <td className="px-4 py-3 font-bold text-foreground">
                                {formatPaiseToInrString(item.earnedAmountPaise)}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  title={item.statusDescription}
                                  className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border bg-muted text-foreground border-border"
                                >
                                  {item.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-muted-foreground">
                                {item.createdAt ? item.createdAt.slice(0, 10) : "—"}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedRowId(isExpanded ? null : item.id)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-border bg-secondary hover:bg-muted cursor-pointer"
                                >
                                  <span>{item.events.length} events</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3 h-3" />
                                  ) : (
                                    <ChevronDown className="w-3 h-3" />
                                  )}
                                </button>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr className="bg-muted/20">
                                <td colSpan={7} className="px-4 py-3">
                                  <div className="space-y-2 text-[11px]">
                                    <div className="font-semibold text-foreground">
                                      Status Note: {item.statusDescription} (Available After:{" "}
                                      {item.availableAt ? item.availableAt.slice(0, 10) : "—"})
                                    </div>
                                    {item.events.length === 0 ? (
                                      <p className="text-muted-foreground">
                                        No append-only events recorded for this entry.
                                      </p>
                                    ) : (
                                      <div className="space-y-1">
                                        {item.events.map((ev) => (
                                          <div
                                            key={ev.id}
                                            className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg border border-border bg-background"
                                          >
                                            <div className="flex items-center gap-2">
                                              <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                                                {ev.eventType}
                                              </span>
                                              <span className="text-muted-foreground">
                                                {ev.reason}
                                              </span>
                                            </div>
                                            <div className="font-mono text-muted-foreground">
                                              {formatPaiseToInrString(ev.amountPaise)} &bull;{" "}
                                              {ev.createdAt ? ev.createdAt.slice(0, 10) : ""}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {pagination && pagination.totalPages > 1 && (
                  <div className="px-4 py-3 border-t border-border bg-muted/20 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      Page {pagination.page} of {pagination.totalPages} ({pagination.total} entries)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={pagination.page <= 1}
                        onClick={() => onPageChange(pagination.page - 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <button
                        type="button"
                        disabled={pagination.page >= pagination.totalPages}
                        onClick={() => onPageChange(pagination.page + 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40 cursor-pointer"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Governance Separation Notice */}
          <div className="p-4 rounded-xl bg-purple-500/5 border border-purple-500/20 flex items-start gap-3">
            <Info className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Ledger &amp; Wallet Separation (POL-019 / POL-025):</strong>{" "}
              Partner commission records live independently from personal Student/Expert{" "}
              <code className="font-mono">user_wallets</code> and payout bank/KYC credentials. Disbursement requests remain unavailable here until payout settlement governance is activated.
            </div>
          </div>
        </>
      )}
    </div>
  );
}
