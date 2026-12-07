"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  Filter,
  Eye,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Lock,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "@/components/shared/AuthProvider";
import { isExplicitlyDeniedPayoutKycView } from "@/lib/auth/payoutPermissions";
import {
  AdminBankVerificationStatusFilter,
  AdminKycApiError,
  AdminKycQueueItem,
  AdminKycQueueResponse,
  AdminKycStatusFilter,
  AdminPreferredMethodFilter,
  MAX_ADMIN_KYC_OFFSET,
  fetchAdminKycDetail,
  fetchAdminKycQueue,
} from "@/lib/services/admin-partner-kyc.service";
import KycProfileDetailDrawer from "./KycProfileDetailDrawer";
import {
  BankStatusBadge,
  KycStatusBadge,
  MethodBadge,
  formatKycTimestamp,
} from "./kycStatusBadges";

export interface AdminPartnerKycConsoleProps {
  queueFetcher?: typeof fetchAdminKycQueue;
  detailFetcher?: typeof fetchAdminKycDetail;
  payoutCapabilities?: readonly string[] | null;
  authPending?: boolean;
  onBack?: () => void;
  initialQueueData?: AdminKycQueueResponse | null;
  initialLoading?: boolean;
  initialError?: AdminKycApiError | Error | null;
  initialSelectedProfileId?: string | null;
}

export function AdminPartnerKycConsole({
  queueFetcher = fetchAdminKycQueue,
  detailFetcher = fetchAdminKycDetail,
  payoutCapabilities,
  authPending = false,
  onBack,
  initialQueueData = null,
  initialLoading,
  initialError = null,
  initialSelectedProfileId = null,
}: AdminPartnerKycConsoleProps) {
  const explicitlyDeniedOnClient = isExplicitlyDeniedPayoutKycView({
    payoutCapabilities,
  });

  // Filters & Pagination (strictly mapped to supported GET /api/admin/partners/kyc parameters)
  const [kycStatus, setKycStatus] = useState<AdminKycStatusFilter | "">("");
  const [bankStatus, setBankStatus] = useState<AdminBankVerificationStatusFilter | "">("");
  const [preferredMethod, setPreferredMethod] = useState<AdminPreferredMethodFilter | "">("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  // Queue state
  const [queueData, setQueueData] = useState<AdminKycQueueResponse | null>(initialQueueData);
  const [loading, setLoading] = useState(
    initialLoading !== undefined ? initialLoading : !explicitlyDeniedOnClient && !initialQueueData && !initialError
  );
  const [error, setError] = useState<AdminKycApiError | Error | null>(
    initialError ??
      (explicitlyDeniedOnClient
        ? new AdminKycApiError(
            "Access denied. Explicit PAYOUT_KYC_VIEW authorization is required to inspect Partner KYC records.",
            403,
            "INSUFFICIENT_PAYOUT_PERMISSION"
          )
        : null)
  );
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(initialSelectedProfileId);

  const loadQueue = useCallback(
    async (signal?: AbortSignal) => {
      if (explicitlyDeniedOnClient) {
        setLoading(false);
        setQueueData(null);
        setError(
          new AdminKycApiError(
            "Access denied. Explicit PAYOUT_KYC_VIEW authorization is required to inspect Partner KYC records.",
            403,
            "INSUFFICIENT_PAYOUT_PERMISSION"
          )
        );
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const res = await queueFetcher(
          {
            kycStatus,
            bankVerificationStatus: bankStatus,
            preferredMethod,
            page,
            limit,
          },
          { signal }
        );
        if (!signal?.aborted) {
          setQueueData(res);
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err : new Error("Failed to load Partner KYC queue."));
        setQueueData(null);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [explicitlyDeniedOnClient, queueFetcher, kycStatus, bankStatus, preferredMethod, page, limit]
  );

  useEffect(() => {
    if (authPending) return;
    const controller = new AbortController();
    loadQueue(controller.signal);
    return () => controller.abort();
  }, [authPending, loadQueue]);

  const handleResetFilters = () => {
    setKycStatus("");
    setBankStatus("");
    setPreferredMethod("");
    setPage(1);
  };

  const hasActiveFilters = Boolean(kycStatus || bankStatus || preferredMethod);
  const items: AdminKycQueueItem[] = queueData?.items ?? [];
  const pagination = queueData?.pagination ?? { page, limit, total: 0, totalPages: 0 };
  const canGoNext =
    pagination.totalPages > 0 &&
    page < pagination.totalPages &&
    page * limit <= MAX_ADMIN_KYC_OFFSET;

  const errorStatus = error instanceof AdminKycApiError ? error.status : undefined;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
        <button
          type="button"
          onClick={() => onBack?.()}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary/80 hover:bg-secondary rounded-xl transition-all border border-border cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Admin Modules</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider bg-blue-500/10 text-blue-700 dark:text-blue-300 px-2.5 py-1 rounded-full border border-blue-500/20">
            <Lock className="w-3 h-3" />
            <span>Read-Only Audit Mode</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-700 dark:text-amber-300 px-2.5 py-1 rounded-full border border-amber-500/20">
            PAYOUT_KYC_VIEW Protected
          </span>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-card border border-border">
        <div className="flex items-start gap-3.5">
          <div className="p-3 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-foreground tracking-tight">
              Partner KYC Verification Queue
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              Inspect masked Partner payout profiles, verification timestamps, and immutable KYC audit state.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => loadQueue()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border border-border bg-secondary/60 hover:bg-secondary text-foreground transition disabled:opacity-50 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Queue</span>
        </button>
      </div>

      {/* Supported Server Data Summary Strip (No fabricated multi-status KPI cards) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Total Matching Profiles
          </div>
          <div className="text-2xl font-black text-foreground mt-1">
            {loading ? "—" : error ? "Unavailable" : pagination.total}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Authoritative server `pagination.total` for active filter set
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Current Window
          </div>
          <div className="text-2xl font-black text-foreground mt-1">
            {loading
              ? "—"
              : pagination.totalPages > 0
                ? `Page ${pagination.page} / ${pagination.totalPages}`
                : "Page 1 / 0"}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Showing {items.length} of up to {pagination.limit} profiles per page
          </div>
        </div>

        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-xs text-amber-900 dark:text-amber-200">
          <div className="font-bold uppercase tracking-wider text-[10px]">
            API Scope & Governance Notice
          </div>
          <p className="mt-1 text-[11px] leading-relaxed opacity-90">
            Status-bucket summary cards and keyword search are omitted until dedicated summary/search API
            contracts and BDR-07 KYC policies are approved. Verify, reject, and reveal actions remain disabled.
          </p>
        </div>
      </div>

      {/* Filter Bar (Strictly Supported Parameters) */}
      <section aria-label="KYC Queue Filters" className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 text-xs font-bold text-foreground mb-3">
          <Filter className="w-3.5 h-3.5 text-blue-500" />
          <span>Queue Filters</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label htmlFor="kyc-status-filter" className="block text-[11px] font-medium text-muted-foreground mb-1">
              KYC Status
            </label>
            <select
              id="kyc-status-filter"
              value={kycStatus}
              onChange={(e) => {
                setKycStatus(e.target.value as AdminKycStatusFilter | "");
                setPage(1);
              }}
              className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            >
              <option value="">All KYC Statuses</option>
              <option value="unverified">Unverified</option>
              <option value="pending_review">Pending Review</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div>
            <label htmlFor="bank-status-filter" className="block text-[11px] font-medium text-muted-foreground mb-1">
              Bank Verification Status
            </label>
            <select
              id="bank-status-filter"
              value={bankStatus}
              onChange={(e) => {
                setBankStatus(e.target.value as AdminBankVerificationStatusFilter | "");
                setPage(1);
              }}
              className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            >
              <option value="">All Bank Statuses</option>
              <option value="unverified">Unverified</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="failed">Failed</option>
            </select>
          </div>

          <div>
            <label htmlFor="method-filter" className="block text-[11px] font-medium text-muted-foreground mb-1">
              Payout Method
            </label>
            <select
              id="method-filter"
              value={preferredMethod}
              onChange={(e) => {
                setPreferredMethod(e.target.value as AdminPreferredMethodFilter | "");
                setPage(1);
              }}
              className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            >
              <option value="">All Methods</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="upi">UPI</option>
            </select>
          </div>

          <div>
            <label htmlFor="page-limit-select" className="block text-[11px] font-medium text-muted-foreground mb-1">
              Rows Per Page
            </label>
            <select
              id="page-limit-select"
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
          </div>

          <div>
            <button
              type="button"
              onClick={handleResetFilters}
              disabled={!hasActiveFilters}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-border bg-secondary/60 hover:bg-secondary text-foreground transition disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Area: Error / Skeleton Loading / Empty / Queue */}
      {error && !loading && (
        <div
          role="alert"
          className="p-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-900 dark:text-rose-200 space-y-3"
        >
          <div className="flex items-start gap-3">
            {errorStatus === 403 || errorStatus === 401 ? (
              <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 space-y-1">
              <h2 className="text-sm font-bold">
                {errorStatus === 403
                  ? "Authorization Required (HTTP 403)"
                  : errorStatus === 401
                    ? "Session Authentication Required (HTTP 401)"
                    : errorStatus === 429
                      ? "Rate Limit Exceeded (HTTP 429)"
                      : errorStatus === 503
                        ? "Service Temporarily Unavailable (HTTP 503)"
                        : "Unable to Load Partner KYC Queue"}
              </h2>
              <p className="text-xs leading-relaxed opacity-90">{error.message}</p>
            </div>
          </div>

          {errorStatus !== 403 && (
            <button
              type="button"
              onClick={() => loadQueue()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-background border border-border hover:bg-secondary text-foreground transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {loading && (
        <div
          aria-busy="true"
          aria-label="Loading Partner KYC queue"
          className="rounded-2xl border border-border bg-card p-4 space-y-3"
        >
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-12 rounded-xl bg-secondary/70 animate-pulse" />
          ))}
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="rounded-2xl border border-border bg-card p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-secondary mx-auto flex items-center justify-center text-muted-foreground">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-bold text-foreground">No Partner KYC Profiles Found</h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {hasActiveFilters
              ? "No profiles match your selected KYC status, bank verification status, or payout method filters."
              : "No Partner payout profiles have been submitted yet."}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-border bg-secondary hover:bg-secondary/80 text-foreground transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Filters</span>
            </button>
          )}
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <>
          {/* Desktop Responsive Table */}
          <div className="hidden md:block rounded-2xl border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-secondary/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3 px-4">Partner</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Masked Destination</th>
                    <th className="py-3 px-4">KYC Status</th>
                    <th className="py-3 px-4">Bank Status</th>
                    <th className="py-3 px-4">Reviewed</th>
                    <th className="py-3 px-4">Updated</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {items.map((item) => (
                    <tr key={item.profileId} className="hover:bg-secondary/30 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-foreground">{item.partner.displayName}</div>
                        <div className="text-[11px] font-mono text-muted-foreground">
                          {item.partner.partnerCode} • {item.partner.status}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <MethodBadge method={item.preferredMethod} />
                      </td>
                      <td className="py-3.5 px-4 font-mono text-foreground">
                        {item.maskedDestination || "—"}
                      </td>
                      <td className="py-3.5 px-4">
                        <KycStatusBadge status={item.kycStatus} />
                      </td>
                      <td className="py-3.5 px-4">
                        <BankStatusBadge status={item.bankVerificationStatus} />
                      </td>
                      <td className="py-3.5 px-4 text-muted-foreground whitespace-nowrap">
                        {formatKycTimestamp(item.reviewedAt)}
                      </td>
                      <td className="py-3.5 px-4 text-muted-foreground whitespace-nowrap">
                        {formatKycTimestamp(item.updatedAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedProfileId(item.profileId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-background hover:bg-secondary text-foreground transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Inspect</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Responsive Cards */}
          <div className="md:hidden space-y-3">
            {items.map((item) => (
              <div
                key={item.profileId}
                className="rounded-2xl border border-border bg-card p-4 space-y-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-foreground">{item.partner.displayName}</div>
                    <div className="text-[11px] font-mono text-muted-foreground">
                      {item.partner.partnerCode} • {item.partner.status}
                    </div>
                  </div>
                  <MethodBadge method={item.preferredMethod} />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <KycStatusBadge status={item.kycStatus} />
                  <BankStatusBadge status={item.bankVerificationStatus} />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border/60 text-[11px]">
                  <span className="font-mono text-foreground">{item.maskedDestination || "—"}</span>
                  <span className="text-muted-foreground">{formatKycTimestamp(item.updatedAt)}</span>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedProfileId(item.profileId)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-border bg-secondary/60 hover:bg-secondary text-foreground transition cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Inspect Safe Detail</span>
                </button>
              </div>
            ))}
          </div>

          {/* Server-Side Pagination Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
            <span className="text-muted-foreground">
              Page <strong className="text-foreground">{pagination.page}</strong> of{" "}
              <strong className="text-foreground">{Math.max(pagination.totalPages, 1)}</strong> (
              {pagination.total} total)
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-secondary text-foreground font-semibold disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={!canGoNext}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-secondary text-foreground font-semibold disabled:opacity-40 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Read-Only KYC Detail Drawer */}
      <KycProfileDetailDrawer
        profileId={selectedProfileId}
        onClose={() => setSelectedProfileId(null)}
        detailFetcher={detailFetcher}
      />
    </div>
  );
}

export interface AdminPartnerKycClientProps {
  queueFetcher?: typeof fetchAdminKycQueue;
  detailFetcher?: typeof fetchAdminKycDetail;
  payoutCapabilitiesOverride?: readonly string[] | null;
  onBack?: () => void;
}

export default function AdminPartnerKycClient(props: AdminPartnerKycClientProps) {
  const router = useRouter();
  const auth = useAuth();
  const resolvedCapabilities =
    props.payoutCapabilitiesOverride !== undefined ? props.payoutCapabilitiesOverride : auth.payoutCapabilities;

  return (
    <AdminPartnerKycConsole
      queueFetcher={props.queueFetcher}
      detailFetcher={props.detailFetcher}
      payoutCapabilities={resolvedCapabilities}
      authPending={auth.isInitializing || auth.isLoading}
      onBack={props.onBack ?? (() => router.push("/admin/more"))}
    />
  );
}
