"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  X,
  ShieldCheck,
  AlertTriangle,
  Lock,
  History,
  RefreshCw,
  FileCheck2,
  Building2,
  CheckCircle2,
  MinusCircle,
} from "lucide-react";
import {
  AdminKycApiError,
  AdminKycProfileDetail,
  fetchAdminKycDetail,
} from "@/lib/services/admin-partner-kyc.service";
import {
  BankStatusBadge,
  KycStatusBadge,
  MethodBadge,
  formatKycTimestamp,
} from "./kycStatusBadges";

export interface KycProfileDetailDrawerProps {
  profileId: string | null;
  onClose: () => void;
  detailFetcher?: typeof fetchAdminKycDetail;
  initialDetail?: AdminKycProfileDetail | null;
  initialLoading?: boolean;
  initialError?: AdminKycApiError | Error | null;
}

export default function KycProfileDetailDrawer({
  profileId,
  onClose,
  detailFetcher = fetchAdminKycDetail,
  initialDetail = null,
  initialLoading = false,
  initialError = null,
}: KycProfileDetailDrawerProps) {
  const [detail, setDetail] = useState<AdminKycProfileDetail | null>(initialDetail);
  const [loading, setLoading] = useState(initialLoading);
  const [error, setError] = useState<AdminKycApiError | Error | null>(initialError);
  const requestSeqRef = useRef(0);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const loadDetail = useCallback(
    async (targetId: string, signal?: AbortSignal) => {
      const seq = ++requestSeqRef.current;
      setLoading(true);
      setError(null);
      setDetail(null);

      try {
        const result = await detailFetcher(targetId, { signal });
        if (seq === requestSeqRef.current && !signal?.aborted) {
          setDetail(result);
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;
        if (seq === requestSeqRef.current) {
          setError(err instanceof Error ? err : new Error("Failed to load profile detail."));
        }
      } finally {
        if (seq === requestSeqRef.current && !signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [detailFetcher]
  );

  useEffect(() => {
    if (!profileId) {
      setDetail(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    loadDetail(profileId, controller.signal);
    return () => controller.abort();
  }, [profileId, loadDetail]);

  useEffect(() => {
    if (!profileId) return;

    closeButtonRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [profileId, onClose]);

  if (!profileId) return null;

  const statusCode = error instanceof AdminKycApiError ? error.status : undefined;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="kyc-detail-drawer-title"
        className="w-full max-w-xl bg-background border-l border-border h-full flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-border bg-card/50 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-500/20 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="kyc-detail-drawer-title" className="text-sm font-bold text-foreground truncate">
                  Partner KYC Profile Detail
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-500/10 text-slate-600 dark:text-slate-300 border border-slate-500/20">
                  <Lock className="w-2.5 h-2.5" />
                  <span>Read-Only View</span>
                </span>
              </div>
              <p className="text-[11px] font-mono text-muted-foreground mt-0.5 truncate">
                {profileId}
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close KYC detail drawer"
            className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-secondary transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {loading && (
            <div className="space-y-4" aria-busy="true" aria-label="Loading KYC profile details">
              <div className="h-20 rounded-xl bg-secondary/70 animate-pulse" />
              <div className="h-32 rounded-xl bg-secondary/70 animate-pulse" />
              <div className="h-28 rounded-xl bg-secondary/70 animate-pulse" />
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-900 dark:text-rose-200 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1 flex-1">
                  <div className="font-bold">
                    {statusCode ? `Unable to Load Profile (HTTP ${statusCode})` : "Unable to Load Profile"}
                  </div>
                  <p className="text-xs opacity-90 leading-relaxed">{error.message}</p>
                </div>
              </div>
              {statusCode !== 403 && statusCode !== 404 && (
                <button
                  type="button"
                  onClick={() => loadDetail(profileId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-background border border-border hover:bg-secondary text-foreground transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {!loading && !error && detail && (
            <>
              {/* Partner & Status Overview */}
              <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-foreground">{detail.partner.displayName}</div>
                    <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                      {detail.partner.partnerCode} • Partner status: {detail.partner.status}
                    </div>
                  </div>
                  <MethodBadge method={detail.preferredMethod} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/60">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                      KYC Status
                    </div>
                    <KycStatusBadge status={detail.kycStatus} />
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                      Bank Verification Status
                    </div>
                    <BankStatusBadge status={detail.bankVerificationStatus} />
                  </div>
                </div>
              </section>

              {/* Safe Masked Payout Destination */}
              <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <Building2 className="w-4 h-4 text-blue-500" />
                  <span>Masked Payout Destination</span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Masked Destination</dt>
                    <dd className="font-mono font-semibold text-foreground mt-0.5">
                      {detail.maskedDestination || "—"}
                    </dd>
                  </div>

                  {detail.accountHolderName ? (
                    <div>
                      <dt className="text-[11px] text-muted-foreground">Account Holder Name</dt>
                      <dd className="font-medium text-foreground mt-0.5">{detail.accountHolderName}</dd>
                    </div>
                  ) : null}

                  {detail.bankName ? (
                    <div>
                      <dt className="text-[11px] text-muted-foreground">Bank Name</dt>
                      <dd className="font-medium text-foreground mt-0.5">{detail.bankName}</dd>
                    </div>
                  ) : null}

                  <div>
                    <dt className="text-[11px] text-muted-foreground">Masked IFSC</dt>
                    <dd className="font-mono text-foreground mt-0.5">{detail.ifscMasked || "—"}</dd>
                  </div>
                </dl>
              </section>

              {/* Safe Tax & Indicator Metadata */}
              <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <FileCheck2 className="w-4 h-4 text-emerald-500" />
                  <span>Tax & Identity Indicators (Masked)</span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Masked PAN</dt>
                    <dd className="font-mono font-semibold text-foreground mt-0.5">
                      {detail.panMasked || "—"}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] text-muted-foreground">PAN On File</dt>
                    <dd className="mt-1">
                      <BooleanIndicator value={detail.hasPanOnFile} />
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] text-muted-foreground">GSTIN Provided</dt>
                    <dd className="mt-1">
                      <BooleanIndicator value={detail.hasGstin} />
                    </dd>
                  </div>
                </dl>

                {detail.hasRejectionReason && detail.rejectionReason && (
                  <div className="mt-2 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-800 dark:text-rose-200">
                    <div className="text-[10px] font-bold uppercase tracking-wider mb-1">
                      Recorded Rejection Reason
                    </div>
                    <p className="text-xs leading-relaxed">{detail.rejectionReason}</p>
                  </div>
                )}

                <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-border/60 text-[11px]">
                  <div>
                    <dt className="text-muted-foreground">Reviewed At</dt>
                    <dd className="text-foreground mt-0.5">{formatKycTimestamp(detail.reviewedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">KYC Verified At</dt>
                    <dd className="text-foreground mt-0.5">{formatKycTimestamp(detail.verifiedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Bank Verified At</dt>
                    <dd className="text-foreground mt-0.5">{formatKycTimestamp(detail.bankVerifiedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Last Updated</dt>
                    <dd className="text-foreground mt-0.5">{formatKycTimestamp(detail.updatedAt)}</dd>
                  </div>
                </dl>
              </section>

              {/* Recent Audit Events */}
              <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                    <History className="w-4 h-4 text-purple-500" />
                    <span>Recent Safe Audit Timeline</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground">
                    {detail.recentAuditEvents.length} events
                  </span>
                </div>

                {detail.recentAuditEvents.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-2">
                    No immutable KYC audit events recorded for this profile yet.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {detail.recentAuditEvents.map((ev) => (
                      <li
                        key={ev.id}
                        className="p-3 rounded-lg bg-secondary/40 border border-border/60 space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-foreground text-[11px]">
                            {ev.action}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {formatKycTimestamp(ev.createdAt)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          <span>Actor Role: {ev.actorRole}</span>
                          {ev.toKycStatus && (
                            <span>
                              • KYC: {ev.fromKycStatus ?? "none"} → {ev.toKycStatus}
                            </span>
                          )}
                          {ev.toBankStatus && (
                            <span>
                              • Bank: {ev.fromBankStatus ?? "none"} → {ev.toBankStatus}
                            </span>
                          )}
                          {ev.requestId && (
                            <span className="font-mono text-[10px]">• Req: {ev.requestId}</span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Read-Only Scope Guard Note */}
              <div className="p-3 rounded-xl border border-amber-500/25 bg-amber-500/5 text-amber-900 dark:text-amber-200 text-[11px] leading-relaxed">
                <strong>Policy-Neutral Read-Only Console:</strong> Verification, rejection, bank
                approval, and sensitive PII reveal remain disabled pending business/legal policy approval
                (BDR-07) and authorized operator activation.
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function BooleanIndicator({ value }: { value: boolean }) {
  if (value) {
    return (
      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Yes</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-muted-foreground font-medium">
      <MinusCircle className="w-3.5 h-3.5" />
      <span>No</span>
    </span>
  );
}
