"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { formatPaiseToInrString } from "@/components/partner/dashboard/PartnerEarningsTab";
import {
  AdminBillingIntegrityData,
  AdminBillingIntegrityFindingItem,
  BillingVerificationStatus,
} from "@/lib/services/admin-financial-operations.service";

function VerificationStatusBadge({ status }: { status: BillingVerificationStatus }) {
  if (status === "PASSED") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
        <CheckCircle2 className="w-3 h-3" />
        PASSED
      </span>
    );
  }
  if (status === "FAILED") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25">
        <AlertCircle className="w-3 h-3" />
        FAILED
      </span>
    );
  }
  if (status === "BLOCKED") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
        <Lock className="w-3 h-3" />
        BLOCKED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-slate-500/10 text-slate-700 dark:text-slate-300 border border-slate-500/25">
      <AlertTriangle className="w-3 h-3" />
      NOT VERIFIED
    </span>
  );
}

const FINDING_CODE_OPTIONS = [
  "all",
  "PAID_PAYMENT_MISSING_INVOICE",
  "DUPLICATE_INVOICE_FOR_PAYMENT",
  "DUPLICATE_INVOICE_NUMBER",
  "INVOICE_PAYMENT_USER_MISMATCH",
  "INVOICE_AMOUNT_MISMATCH",
  "INVOICE_MATH_MISMATCH",
  "INVOICE_PAYMENT_STATUS_MISMATCH",
  "REFUND_EXCEEDS_PAYMENT",
  "REFUND_STATUS_MISMATCH",
  "REFUND_REVERSAL_LINK_MISSING",
  "TAX_METADATA_UNAVAILABLE",
] as const;

export interface AdminBillingIntegritySectionProps {
  data: AdminBillingIntegrityData | null;
  loading: boolean;
  error: string | null;
  statusFilter: string;
  integrityFilter: string;
  findingCodeFilter: string;
  searchFilter: string;
  page: number;
  onStatusFilterChange: (value: string) => void;
  onIntegrityFilterChange: (value: string) => void;
  onFindingCodeFilterChange: (value: string) => void;
  onSearchFilterChange: (value: string) => void;
  onPageChange: (nextPage: number) => void;
  onRefresh: () => void;
}

export function AdminBillingIntegritySection({
  data,
  loading,
  error,
  statusFilter,
  integrityFilter,
  findingCodeFilter,
  searchFilter,
  page,
  onStatusFilterChange,
  onIntegrityFilterChange,
  onFindingCodeFilterChange,
  onSearchFilterChange,
  onPageChange,
  onRefresh,
}: AdminBillingIntegritySectionProps) {
  const [inspectedFinding, setInspectedFinding] =
    useState<AdminBillingIntegrityFindingItem | null>(null);

  return (
    <div className="space-y-6">
      {/* Read-Only & Tax Governance Status Banner */}
      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-sm text-amber-800 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4" />
            <span>
              Billing, Invoice &amp; Audit Integrity (Read-Only • Zero Auto-Repair)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <VerificationStatusBadge status={data?.summary?.overallStatus || "NOT_VERIFIED"} />
            <VerificationStatusBadge status="BLOCKED" />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {data?.taxGovernanceNote ||
            "GST invoice classification, seller GSTIN, and SAC rules are blocked/unavailable pending approval of POL-029, POL-030, and BDR-08."}
        </p>
      </div>

      {/* Filters & Refresh */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">
            Billing &amp; Invoice Verification Filters
          </h2>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-secondary text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Check</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
            <input
              type="text"
              aria-label="Search invoices or findings"
              placeholder="Search invoice, plan, ref..."
              value={searchFilter}
              onChange={(e) => {
                onPageChange(1);
                onSearchFilterChange(e.target.value);
              }}
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-border bg-background text-xs"
            />
          </div>

          <select
            aria-label="Filter invoice status"
            value={statusFilter}
            onChange={(e) => {
              onPageChange(1);
              onStatusFilterChange(e.target.value);
            }}
            className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs"
          >
            <option value="all">All Invoice Statuses</option>
            <option value="paid">paid</option>
            <option value="partially_refunded">partially_refunded</option>
            <option value="refunded">refunded</option>
            <option value="pending">pending</option>
            <option value="void">void</option>
            <option value="cancelled">cancelled</option>
          </select>

          <select
            aria-label="Filter integrity verification status"
            value={integrityFilter}
            onChange={(e) => {
              onPageChange(1);
              onIntegrityFilterChange(e.target.value);
            }}
            className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs"
          >
            <option value="all">All Integrity States</option>
            <option value="PASSED">PASSED</option>
            <option value="FAILED">FAILED</option>
            <option value="NOT_VERIFIED">NOT VERIFIED</option>
          </select>

          <select
            aria-label="Filter billing discrepancy code"
            value={findingCodeFilter}
            onChange={(e) => {
              onPageChange(1);
              onFindingCodeFilterChange(e.target.value);
            }}
            className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs"
          >
            {FINDING_CODE_OPTIONS.map((code) => (
              <option key={code} value={code}>
                {code === "all" ? "All Discrepancy Codes" : code}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="h-28 animate-pulse rounded-2xl bg-muted/40" />
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 text-xs text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      ) : data ? (
        <>
          {/* Summary KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-border bg-card p-4 space-y-1">
              <div className="text-xs text-muted-foreground">Invoices Checked</div>
              <div className="text-xl font-bold text-foreground">
                {data.summary.invoicesChecked}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Healthy: {data.summary.healthyInvoices} • Flagged: {data.summary.flaggedInvoices}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-1">
              <div className="text-xs text-muted-foreground">Payments &amp; Refunds</div>
              <div className="text-xl font-bold text-foreground">
                {data.summary.paymentsChecked} / {data.summary.refundsChecked}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Billed: {formatPaiseToInrString(data.summary.grossBilledPaise)} • Refunded:{" "}
                {formatPaiseToInrString(data.summary.totalRefundedPaise)}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-1">
              <div className="text-xs text-muted-foreground">Payment-Refund Consistency</div>
              <div className="pt-1">
                <VerificationStatusBadge status={data.paymentRefundConsistency.status} />
              </div>
              <div className="text-[11px] text-muted-foreground pt-1">
                Missing Inv: {data.paymentRefundConsistency.paidPaymentsMissingInvoice} • Overflow:{" "}
                {data.paymentRefundConsistency.refundOverflows}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-1">
              <div className="text-xs text-muted-foreground">Financial Audit Streams</div>
              <div className="pt-1">
                <VerificationStatusBadge status={data.auditIntegrity.status} />
              </div>
              <div className="text-[11px] text-muted-foreground pt-1">
                Passed: {data.auditIntegrity.passedCount} • Failed: {data.auditIntegrity.failedCount}{" "}
                • Blocked: {data.auditIntegrity.blockedCount}
              </div>
            </div>
          </div>

          {data.unavailableData.length > 0 && (
            <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              Unavailable verification sources (reported as NOT VERIFIED):{" "}
              <span className="font-mono">{data.unavailableData.join(", ")}</span>
            </div>
          )}

          {/* Invoice Integrity Table */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Invoice &amp; Payment Matching Register (Masked PII)
              </h3>
              <span className="text-xs text-muted-foreground">
                Showing {data.invoices.length} of {data.pagination.total}
              </span>
            </div>

            {data.invoices.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center border border-dashed border-border rounded-xl">
                No billing invoices match the current filter criteria.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3">Invoice No</th>
                      <th className="py-2 pr-3">Plan</th>
                      <th className="py-2 pr-3">Account</th>
                      <th className="py-2 pr-3 text-right">Final Amount</th>
                      <th className="py-2 pr-3 text-right">Refunded</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Integrity</th>
                      <th className="py-2 text-right">PDF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.invoices.map((inv) => (
                      <tr key={inv.id} className="border-b border-border/60">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-foreground">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-2.5 pr-3 text-foreground">{inv.planName}</td>
                        <td className="py-2.5 pr-3 text-muted-foreground">
                          <div>{inv.userRef}</div>
                          <div className="text-[11px]">{inv.maskedEmail}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-semibold">
                          {formatPaiseToInrString(inv.finalAmountPaise)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-muted-foreground">
                          {formatPaiseToInrString(inv.refundedPaise)}
                        </td>
                        <td className="py-2.5 pr-3 uppercase font-semibold">
                          {inv.invoiceStatus}
                        </td>
                        <td className="py-2.5 pr-3">
                          <VerificationStatusBadge status={inv.integrityStatus} />
                        </td>
                        <td className="py-2.5 text-right">
                          <a
                            href={`/api/admin/financial-operations/billing-integrity/invoices/${encodeURIComponent(
                              inv.id
                            )}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-secondary hover:bg-secondary/80 text-xs font-semibold text-foreground"
                          >
                            <Download className="w-3 h-3" />
                            <span>PDF</span>
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {data.pagination.totalPages > 1 && (
              <div className="flex items-center justify-end gap-2 pt-2 text-xs">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => onPageChange(Math.max(1, page - 1))}
                  className="px-3 py-1 rounded-lg border border-border disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <span className="text-muted-foreground">
                  Page {data.pagination.page} / {data.pagination.totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => onPageChange(page + 1)}
                  className="px-3 py-1 rounded-lg border border-border disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>

          {/* Discrepancies List */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-foreground">
              Billing &amp; Reconciliation Findings ({data.findings.length})
            </h3>
            {data.findings.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No discrepancies detected for the selected filter criteria.
              </p>
            ) : (
              <div className="space-y-2">
                {data.findings.map((f, idx) => (
                  <div
                    key={`${f.code}-${f.recordRef}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/20 px-3.5 py-2.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-mono font-semibold text-foreground">
                        [{f.severity.toUpperCase()}] {f.code} • {f.recordRef}
                      </div>
                      <div className="text-muted-foreground">{f.actualCondition}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedFinding(f)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-background text-xs font-semibold cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Inspect</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Audit Stream Integrity Matrix */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-foreground">
              Financial Audit Integrity Verification
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.auditIntegrity.checks.map((chk) => (
                <div
                  key={chk.tableName}
                  className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-foreground">
                      {chk.tableName}
                    </span>
                    <VerificationStatusBadge status={chk.status} />
                  </div>
                  <div className="text-muted-foreground">{chk.notes}</div>
                  <div className="text-[11px] text-muted-foreground">
                    Rows sampled: {chk.rowCount ?? "Unavailable"} • Anomalies: {chk.anomaliesDetected}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Append-only trigger:{" "}
                    {chk.appendOnlyTriggerVerified === null
                      ? "Not verified"
                      : chk.appendOnlyTriggerVerified
                        ? "Verified"
                        : "Not configured"}
                    {" • "}
                    RLS:{" "}
                    {chk.rlsEnabled === null
                      ? "Not verified"
                      : chk.rlsEnabled
                        ? "Enabled"
                        : "Disabled"}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}

      {inspectedFinding && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Billing Integrity Finding Inspection"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 space-y-3 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-foreground">
                Billing Finding Detail (Read-Only)
              </h3>
              <button
                type="button"
                aria-label="Close finding modal"
                onClick={() => setInspectedFinding(null)}
                className="p-1 rounded-lg hover:bg-accent cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <span className="text-muted-foreground">Code:</span>{" "}
              <strong className="font-mono">{inspectedFinding.code}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">Record:</span>{" "}
              <code className="font-mono">{inspectedFinding.recordRef}</code>
            </div>
            <div>
              <span className="text-muted-foreground">Expected:</span>{" "}
              <span>{inspectedFinding.expectedCondition}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Observed:</span>{" "}
              <span>{inspectedFinding.actualCondition}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
