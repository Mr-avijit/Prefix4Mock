"use client";

import React, { useMemo, useState } from "react";
import { Users, RefreshCw, AlertCircle, ChevronLeft, ChevronRight } from "lucide-react";
import ReferralActivityEmptyState from "./ReferralActivityEmptyState";
import ReferralActivityFilters, { AttributionStatusFilter } from "./ReferralActivityFilters";
import { SkeletonBlock } from "../overview/skeletons/SkeletonBlock";
import type { ReferralPartnerMetricsResponse } from "@/lib/services/referral.service";

interface ReferralActivityPanelProps {
  activeReferralCode: string | null;
  partnerReferrals: ReferralPartnerMetricsResponse | null;
  loading?: boolean;
  error?: string | null;
  onPageChange?: (page: number) => void;
  onRefresh?: () => void;
}

const STATUS_BADGE_MAP: Record<string, string> = {
  attributed:
    "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-[rgba(16,201,151,0.12)] dark:border-[rgba(16,201,151,0.3)] dark:text-[#10C997]",
  pending_verification:
    "bg-amber-50 border-amber-200 text-amber-800 dark:bg-[rgba(231,169,39,0.12)] dark:border-[rgba(231,169,39,0.3)] dark:text-[#E7A927]",
  invalid:
    "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-400",
  revoked:
    "bg-slate-100 border-slate-200 text-slate-700 dark:bg-slate-500/10 dark:border-slate-500/30 dark:text-[#9AA6BF]",
};

function formatDateLabel(raw: string | undefined | null): string {
  if (!raw) return "—";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString();
}

export default function ReferralActivityPanel({
  activeReferralCode,
  partnerReferrals,
  loading = false,
  error = null,
  onPageChange,
  onRefresh,
}: ReferralActivityPanelProps) {
  const [statusFilter, setStatusFilter] = useState<AttributionStatusFilter>("all");

  const attributions = useMemo(
    () => partnerReferrals?.attributions ?? [],
    [partnerReferrals?.attributions]
  );

  const filteredAttributions = useMemo(() => {
    if (statusFilter === "all") return attributions;
    return attributions.filter((item) => item.status === statusFilter);
  }, [attributions, statusFilter]);

  return (
    <section
      aria-label="Referral Conversion & Attribution Activity"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] overflow-hidden shadow-xs dark:shadow-none"
    >
      {/* Header Row */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-[rgba(148,163,184,0.1)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Users
            className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-purple-600 dark:text-[#B66BFF] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA] leading-snug">
              Referral Conversion &amp; Attribution Activity
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5 break-words">
              Verified click counts and privacy-masked student signups attributed to{" "}
              {activeReferralCode ? (
                <span className="font-mono font-semibold text-slate-900 dark:text-[#F4F5FA]">
                  {activeReferralCode}
                </span>
              ) : (
                "your partner profile"
              )}
              .
            </p>
          </div>
        </div>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh Referral Activity"
            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#12182A] dark:text-[#F4F5FA] dark:hover:bg-[#182038] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500/60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Refresh Activity</span>
          </button>
        )}
      </div>

      {/* Body States */}
      {error ? (
        <div role="alert" className="p-6 sm:p-8 text-center space-y-3">
          <AlertCircle
            className="w-7 h-7 text-rose-500 dark:text-rose-400 mx-auto"
            aria-hidden="true"
          />
          <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-[rgba(148,163,184,0.2)] dark:bg-[#12182A] dark:text-[#F4F5FA] dark:hover:bg-[#182038] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Loading Attributions</span>
            </button>
          )}
        </div>
      ) : loading ? (
        <div
          aria-busy="true"
          aria-label="Refreshing attribution activity"
          className="p-4 sm:p-6 space-y-3"
        >
          <span className="sr-only">Refreshing referral activity...</span>
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.1)] bg-slate-50/60 dark:bg-[#0D1322]"
            >
              <SkeletonBlock className="h-4 w-40 rounded" />
              <SkeletonBlock className="h-5 w-24 rounded-full" />
            </div>
          ))}
        </div>
      ) : attributions.length === 0 ? (
        <ReferralActivityEmptyState />
      ) : (
        <>
          <ReferralActivityFilters
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            totalOnPage={attributions.length}
            filteredCount={filteredAttributions.length}
          />

          {filteredAttributions.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-[#F4F5FA]">
                No records match the selected status filter on this page.
              </p>
              <button
                type="button"
                onClick={() => setStatusFilter("all")}
                className="text-xs font-semibold text-purple-600 dark:text-[#B66BFF] hover:underline cursor-pointer"
              >
                Reset status filter
              </button>
            </div>
          ) : (
            <>
              {/* Desktop / Tablet Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0B101D] border-b border-slate-200 dark:border-[rgba(148,163,184,0.12)] text-[11px] font-bold text-slate-500 dark:text-[#68758F] uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-3">Student (Masked)</th>
                      <th className="px-5 py-3">Referral Code</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Captured</th>
                      <th className="px-5 py-3">Attributed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[rgba(148,163,184,0.1)]">
                    {filteredAttributions.map((attr) => {
                      const badgeCls =
                        STATUS_BADGE_MAP[attr.status] || STATUS_BADGE_MAP.revoked;
                      return (
                        <tr
                          key={attr.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                        >
                          <td className="px-5 py-3 font-medium text-slate-900 dark:text-[#F4F5FA]">
                            {attr.maskedUser || "Referred Learner"}
                          </td>
                          <td className="px-5 py-3 font-mono text-purple-700 dark:text-[#B66BFF] font-semibold">
                            {attr.referralCode}
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${badgeCls}`}
                            >
                              {attr.status.replace(/_/g, " ")}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-slate-600 dark:text-[#9AA6BF]">
                            {formatDateLabel(attr.capturedAt)}
                          </td>
                          <td className="px-5 py-3 text-slate-600 dark:text-[#9AA6BF]">
                            {formatDateLabel(attr.attributedAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards (<640px) */}
              <div className="sm:hidden divide-y divide-slate-200 dark:divide-[rgba(148,163,184,0.1)]">
                {filteredAttributions.map((attr) => {
                  const badgeCls =
                    STATUS_BADGE_MAP[attr.status] || STATUS_BADGE_MAP.revoked;
                  return (
                    <div key={attr.id} className="p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-[#F4F5FA] break-all">
                          {attr.maskedUser || "Referred Learner"}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider shrink-0 ${badgeCls}`}
                        >
                          {attr.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] font-semibold text-purple-700 dark:text-[#B66BFF] break-all">
                        {attr.referralCode}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#9AA6BF]">
                        <span>Captured: {formatDateLabel(attr.capturedAt)}</span>
                        <span>Attributed: {formatDateLabel(attr.attributedAt)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Pagination */}
          {partnerReferrals && partnerReferrals.total > partnerReferrals.limit && onPageChange && (
            <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-[rgba(148,163,184,0.1)] bg-slate-50/70 dark:bg-[#0B101D] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="text-slate-600 dark:text-[#9AA6BF]">
                Page {partnerReferrals.page} of{" "}
                {Math.max(1, Math.ceil(partnerReferrals.total / partnerReferrals.limit))} (
                {partnerReferrals.total} total)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={partnerReferrals.page <= 1}
                  onClick={() => onPageChange(partnerReferrals.page - 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#12182A] dark:text-[#F4F5FA] dark:hover:bg-[#182038] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={
                    partnerReferrals.page >=
                    Math.ceil(partnerReferrals.total / partnerReferrals.limit)
                  }
                  onClick={() => onPageChange(partnerReferrals.page + 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#12182A] dark:text-[#F4F5FA] dark:hover:bg-[#182038] disabled:opacity-40 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
