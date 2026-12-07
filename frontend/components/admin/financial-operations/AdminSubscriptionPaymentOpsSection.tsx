"use client";

import React, { useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Lock,
  RefreshCw,
  Search,
  Webhook,
  X,
} from "lucide-react";
import { formatPaiseToInrString } from "@/components/partner/dashboard/PartnerEarningsTab";
import {
  AdminSubscriptionOpsData,
  AdminSubscriptionRecoveryAlertItem,
  BillingVerificationStatus,
} from "@/lib/services/admin-financial-operations.service";

function StatusBadge({ status }: { status: BillingVerificationStatus }) {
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

const RECOVERY_CODE_OPTIONS = [
  "all",
  "STUCK_PENDING_PAYMENT",
  "PAYMENT_MISSING_WEBHOOK_EVENT",
  "FAILED_OR_DEAD_LETTER_WEBHOOK_JOB",
  "PAYMENT_SUCCESS_WITHOUT_ACTIVATION",
  "ACTIVATION_WITHOUT_VERIFIED_PAYMENT",
  "DUPLICATE_ACTIVE_SUBSCRIPTION",
  "RENEWAL_PAYMENT_MISMATCH",
  "INTERRUPTED_OR_UNCERTAIN_PAYMENT",
  "REFUND_ENTITLEMENT_MISMATCH",
  "OPEN_PAYMENT_RECON_FINDING",
] as const;

export interface AdminSubscriptionPaymentOpsSectionProps {
  data: AdminSubscriptionOpsData | null;
  loading: boolean;
  error: string | null;
  statusFilter: string;
  codeFilter: string;
  fromDate: string;
  toDate: string;
  searchFilter: string;
  page: number;
  onStatusFilterChange: (value: string) => void;
  onCodeFilterChange: (value: string) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onSearchFilterChange: (value: string) => void;
  onPageChange: (nextPage: number) => void;
  onRefresh: () => void;
}

export function AdminSubscriptionPaymentOpsSection({
  data,
  loading,
  error,
  statusFilter,
  codeFilter,
  fromDate,
  toDate,
  searchFilter,
  page,
  onStatusFilterChange,
  onCodeFilterChange,
  onFromDateChange,
  onToDateChange,
  onSearchFilterChange,
  onPageChange,
  onRefresh,
}: AdminSubscriptionPaymentOpsSectionProps) {
  const [inspectedAlert, setInspectedAlert] =
    useState<AdminSubscriptionRecoveryAlertItem | null>(null);

  return (
    <div className="space-y-6">
      {/* Safety Banner */}
      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-sm text-amber-800 dark:text-amber-200">
            <Activity className="w-4 h-4" />
            <span>
              Subscription Lifecycle, Gateway Webhooks &amp; Interrupted Transaction Recovery (Read-Only)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={data?.summary?.overallStatus || "NOT_VERIFIED"} />
            <StatusBadge status="BLOCKED" />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Automated capture retries, manual subscription repairs, and live gateway settlements remain disabled (BLOCKED) until gateway authorization &amp; policy sign-off.
        </p>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">
            Payment &amp; Lifecycle Operational Filters
          </h2>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-secondary text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Ops Scan</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
            <input
              type="text"
              aria-label="Search payments or alerts"
              placeholder="Order ref, gateway ref..."
              value={searchFilter}
              onChange={(e) => {
                onPageChange(1);
                onSearchFilterChange(e.target.value);
              }}
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-border bg-background text-xs"
            />
          </div>

          <select
            aria-label="Filter payment status"
            value={statusFilter}
            onChange={(e) => {
              onPageChange(1);
              onStatusFilterChange(e.target.value);
            }}
            className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs"
          >
            <option value="all">All Payment Statuses</option>
            <option value="created">created</option>
            <option value="pending">pending</option>
            <option value="authorized">authorized</option>
            <option value="paid">paid</option>
            <option value="failed">failed</option>
            <option value="partially_refunded">partially_refunded</option>
            <option value="refunded">refunded</option>
            <option value="cancelled">cancelled</option>
          </select>

          <select
            aria-label="Filter recovery alert code"
            value={codeFilter}
            onChange={(e) => {
              onPageChange(1);
              onCodeFilterChange(e.target.value);
            }}
            className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs"
          >
            {RECOVERY_CODE_OPTIONS.map((code) => (
              <option key={code} value={code}>
                {code === "all" ? "All Recovery Codes" : code}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="UTC From Date"
            value={fromDate}
            onChange={(e) => {
              onPageChange(1);
              onFromDateChange(e.target.value);
            }}
            className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs"
          />

          <input
            type="date"
            aria-label="UTC To Date"
            value={toDate}
            onChange={(e) => {
              onPageChange(1);
              onToDateChange(e.target.value);
            }}
            className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs"
          />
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
              <div className="text-xs text-muted-foreground">Payments &amp; Subscriptions</div>
              <div className="text-xl font-bold text-foreground">
                {data.summary.paymentsChecked} / {data.summary.subscriptionsChecked}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Failed: {data.summary.failedPaymentsCount} • Duplicate Active: {data.summary.duplicateActiveSubsCount}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-1">
              <div className="text-xs text-muted-foreground">Stuck Pending &amp; Uncertain</div>
              <div className="text-xl font-bold text-foreground">
                {data.summary.stuckPendingCount} / {data.summary.uncertainPaymentsCount}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Missing Webhooks: {data.summary.missingWebhookCount}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-1">
              <div className="text-xs text-muted-foreground">Webhook Queue &amp; Refunds</div>
              <div className="text-xl font-bold text-foreground">
                {data.summary.webhooksChecked} / {data.summary.refundsChecked}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Transitions audited: {data.summary.transitionsChecked}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-1">
              <div className="text-xs text-muted-foreground">Open Recovery Alerts</div>
              <div className="text-xl font-bold text-foreground">
                {data.summary.openAlertsCount}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Critical: {data.summary.criticalCount} • Warning: {data.summary.warningCount}
              </div>
            </div>
          </div>

          {data.unavailableData.length > 0 && (
            <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              Unavailable operational tables (marked NOT VERIFIED):{" "}
              <span className="font-mono">{data.unavailableData.join(", ")}</span>
            </div>
          )}

          {/* Payment Lifecycle Table */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Payment &amp; Subscription Lifecycle Monitor (Masked PII)
              </h3>
              <span className="text-xs text-muted-foreground">
                Showing {data.paymentLifecycles.length} of {data.pagination.total}
              </span>
            </div>

            {data.paymentLifecycles.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center border border-dashed border-border rounded-xl">
                No payment lifecycle records match the active filter criteria.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3">Order Ref</th>
                      <th className="py-2 pr-3">Account</th>
                      <th className="py-2 pr-3">Gateway</th>
                      <th className="py-2 pr-3 text-right">Amount</th>
                      <th className="py-2 pr-3">Payment / Transition</th>
                      <th className="py-2 pr-3">Subscription</th>
                      <th className="py-2 pr-3">Refund</th>
                      <th className="py-2">Integrity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.paymentLifecycles.map((row) => (
                      <tr key={row.id} className="border-b border-border/60">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-foreground">
                          <div>{row.orderRef}</div>
                          {row.gatewayPaymentRef && (
                            <div className="text-[11px] text-muted-foreground">
                              {row.gatewayPaymentRef}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-muted-foreground">
                          <div>{row.userRef}</div>
                          <div className="text-[11px]">{row.maskedEmail}</div>
                        </td>
                        <td className="py-2.5 pr-3 uppercase font-semibold">{row.gateway}</td>
                        <td className="py-2.5 pr-3 text-right font-mono font-semibold">
                          {formatPaiseToInrString(row.amountPaise)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="uppercase font-semibold">{row.paymentStatus}</span>
                          {row.latestTransitionState && (
                            <div className="text-[11px] text-muted-foreground">
                              Last: {row.latestTransitionState} ({row.transitionCount})
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 uppercase text-muted-foreground">
                          {row.subscriptionStatus || "none"}
                        </td>
                        <td className="py-2.5 pr-3 uppercase text-muted-foreground">
                          {row.refundStatus || "none"}
                        </td>
                        <td className="py-2.5">
                          <StatusBadge status={row.recoveryStatus} />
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

          {/* Interrupted / Recovery Alerts */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-foreground">
              Interrupted Transactions &amp; Recovery Alerts ({data.alerts.length})
            </h3>
            {data.alerts.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No interrupted payments, orphaned webhooks, or lifecycle discrepancies detected.
              </p>
            ) : (
              <div className="space-y-2">
                {data.alerts.map((al, idx) => (
                  <div
                    key={`${al.code}-${al.recordRef}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/20 px-3.5 py-2.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-mono font-semibold text-foreground">
                        [{al.severity.toUpperCase()}] {al.code} • {al.recordRef}
                      </div>
                      <div className="text-muted-foreground">{al.actualCondition}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedAlert(al)}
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

          {/* Webhook Processing Timeline */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Webhook className="w-4 h-4 text-muted-foreground" />
              <h3 className="text-sm font-semibold text-foreground">
                Webhook Processing Timeline ({data.webhookTimeline.length})
              </h3>
            </div>
            {data.webhookTimeline.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No gateway webhook deliveries recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3">Event ID</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Signature</th>
                      <th className="py-2 pr-3">Queue Job</th>
                      <th className="py-2">Received</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.webhookTimeline.map((ev) => (
                      <tr key={ev.eventId} className="border-b border-border/60">
                        <td className="py-2 pr-3 font-mono font-semibold text-foreground">
                          {ev.eventId}
                        </td>
                        <td className="py-2 pr-3 font-mono">{ev.eventType}</td>
                        <td className="py-2 pr-3">
                          <StatusBadge status={ev.signatureValid ? "PASSED" : "FAILED"} />
                        </td>
                        <td className="py-2 pr-3 uppercase text-muted-foreground">
                          {ev.jobStatus || (ev.processed ? "completed" : "queued")} (att: {ev.attemptCount})
                        </td>
                        <td className="py-2 font-mono text-muted-foreground">
                          {ev.receivedAt.slice(0, 19).replace("T", " ")} UTC
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}

      {inspectedAlert && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Recovery Alert Detail"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 space-y-3 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-foreground">
                Recovery Alert Detail (Read-Only)
              </h3>
              <button
                type="button"
                aria-label="Close recovery modal"
                onClick={() => setInspectedAlert(null)}
                className="p-1 rounded-lg hover:bg-accent cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <span className="text-muted-foreground">Code:</span>{" "}
              <strong className="font-mono">{inspectedAlert.code}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">Record:</span>{" "}
              <code className="font-mono">{inspectedAlert.recordRef}</code>
            </div>
            <div>
              <span className="text-muted-foreground">Expected:</span>{" "}
              <span>{inspectedAlert.expectedCondition}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Observed:</span>{" "}
              <span>{inspectedAlert.actualCondition}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
