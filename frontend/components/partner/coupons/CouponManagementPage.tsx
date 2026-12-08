"use client";

import React, { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { AlertCircle, Database, RefreshCw } from "lucide-react";

import CouponPageHeader from "./CouponPageHeader";
import CouponMetrics from "./CouponMetrics";
import CouponToolbar, { CouponStatusFilter } from "./CouponToolbar";
import CouponGrid from "./CouponGrid";
import CouponList from "./CouponList";
import CouponEmptyState from "./CouponEmptyState";
import CouponSharingGuidance from "./CouponSharingGuidance";
import {
  CouponHeaderSkeleton,
  CouponMetricsSkeleton,
  CouponToolbarSkeleton,
  CouponListSkeleton,
  CouponGuidanceSkeleton,
} from "./skeletons";
import { buildDetailedCouponMessage, resolveCouponCode } from "./couponUtils";

import type { PartnerCouponData, PartnerPerformanceSummaryData } from "../dashboard/types";
import type { PartnerOverviewSectionLoading } from "../overview/PartnerOverviewPage";

export interface CouponManagementPageProps {
  coupons: PartnerCouponData[];
  performanceSummary?: PartnerPerformanceSummaryData | null;
  sectionLoading?: PartnerOverviewSectionLoading;
  couponsError?: string | null;
  profileError?: string | null;
  errorStatus?: number | null;
  isSchemaSafeMode?: boolean;
  schemaMessage?: string | null;
  copiedCode: string | null;
  onCopyCode: (code: string) => void;
  onCopyMessage: (coupon: PartnerCouponData) => void;
  onNativeShare: (coupon: PartnerCouponData) => void;
  onViewDetails: (coupon: PartnerCouponData) => void;
  onCopyText?: (text: string) => Promise<void>;
  onRetryAll?: () => void;
  onSignInAgain?: () => void;
}

const DEFAULT_IDLE_SECTIONS: PartnerOverviewSectionLoading = {
  profile: false,
  coupons: false,
  performance: false,
  referralIdentity: false,
  referralMetrics: false,
};

async function copyStringWithFallback(text: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.position = "fixed";
  textArea.style.left = "-999999px";
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();
  document.execCommand("copy");
  textArea.remove();
}

export default function CouponManagementPage({
  coupons,
  performanceSummary = null,
  sectionLoading = DEFAULT_IDLE_SECTIONS,
  couponsError = null,
  profileError = null,
  errorStatus = null,
  isSchemaSafeMode = false,
  schemaMessage = null,
  copiedCode,
  onCopyCode,
  onCopyMessage,
  onViewDetails,
  onCopyText,
  onRetryAll,
  onSignInAgain,
}: CouponManagementPageProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<CouponStatusFilter>("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [copiedDetailedId, setCopiedDetailedId] = useState<string | null>(null);

  const hasDraftStatus = useMemo(
    () => coupons.some((c) => (c.coupon_status || "").toLowerCase() === "draft"),
    [coupons]
  );

  const filteredCoupons = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return coupons.filter((coupon) => {
      const code = resolveCouponCode(coupon).toLowerCase();
      const title = (coupon.display_title || coupon.campaign_name || "").toLowerCase();
      const matchesSearch = !q || code.includes(q) || title.includes(q);
      const status = (coupon.coupon_status || "").toLowerCase();
      const matchesStatus = statusFilter === "all" || status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [coupons, searchTerm, statusFilter]);

  // Fatal initial profile failure (e.g. 401 session expired or full API outage)
  if (!sectionLoading.profile && profileError) {
    return (
      <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-7 py-6">
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-[#18121B] p-6 sm:p-8 text-center space-y-3"
        >
          <AlertCircle
            className="w-8 h-8 text-rose-500 dark:text-rose-400 mx-auto"
            aria-hidden="true"
          />
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
            {errorStatus === 401
              ? "Session expired or authentication required"
              : "Unable to load coupon management"}
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#9AA6BF] max-w-md mx-auto">
            {profileError}
          </p>
          <div className="pt-1 flex items-center justify-center gap-2">
            {errorStatus === 401 && onSignInAgain ? (
              <button
                type="button"
                onClick={onSignInAgain}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8B35F5] hover:bg-[#7A28E2] rounded-xl transition-colors cursor-pointer"
              >
                <span>Sign In Again</span>
              </button>
            ) : (
              onRetryAll && (
                <button
                  type="button"
                  onClick={onRetryAll}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-[#F4F5FA] bg-white dark:bg-[#12182A] hover:bg-slate-100 dark:hover:bg-[#182038] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-xl transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retry Connection</span>
                </button>
              )
            )}
          </div>
        </div>
      </div>
    );
  }

  const handleClearFilters = () => {
    setSearchTerm("");
    setStatusFilter("all");
  };

  const handleDetailedShare = async (coupon: PartnerCouponData) => {
    const text = buildDetailedCouponMessage(coupon);
    const idKey = coupon.id || coupon.coupon_id;
    try {
      if (onCopyText) {
        await onCopyText(text);
      } else {
        await copyStringWithFallback(text);
      }
      setCopiedDetailedId(idKey);
      toast.success("Detailed promotional message copied!");
      setTimeout(() => setCopiedDetailedId(null), 2000);
    } catch {
      toast.error("Failed to copy detailed message.");
    }
  };

  const isHeaderLoading = sectionLoading.profile && sectionLoading.coupons;
  const isCouponsLoading = sectionLoading.coupons;
  const isMetricsLoading = sectionLoading.coupons && sectionLoading.performance;
  const isFilteredEmpty = coupons.length > 0 && filteredCoupons.length === 0;

  return (
    <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-5">
      {/* Schema-Safe Advisory */}
      {isSchemaSafeMode && (
        <div className="rounded-2xl border border-amber-300/80 dark:border-[rgba(231,169,39,0.35)] bg-amber-50 dark:bg-[#211A10] p-4 flex items-start gap-3 text-xs">
          <Database
            className="w-5 h-5 text-amber-600 dark:text-[#E7A927] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1 min-w-0">
            <div className="font-bold uppercase tracking-wider text-amber-800 dark:text-[#E7A927]">
              Schema-Safe Mode Active
            </div>
            <p className="text-amber-900/80 dark:text-[#9AA6BF] leading-relaxed">
              {schemaMessage ||
                "Partner coupon schema dependencies are temporarily unavailable. Operating in read-only schema-safe mode."}
            </p>
          </div>
        </div>
      )}

      {/* 1. Page Header */}
      {isHeaderLoading ? <CouponHeaderSkeleton /> : <CouponPageHeader />}

      {/* 2. Summary Metrics */}
      {isMetricsLoading ? (
        <CouponMetricsSkeleton />
      ) : (
        <CouponMetrics
          coupons={coupons}
          performanceSummary={performanceSummary}
          hasError={Boolean(couponsError)}
        />
      )}

      {/* 3. Search & Filters Toolbar */}
      {isCouponsLoading ? (
        <CouponToolbarSkeleton />
      ) : (
        <CouponToolbar
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onClearFilters={handleClearFilters}
          hasDraftStatus={hasDraftStatus}
        />
      )}

      {/* 4. Coupons Listing / Error / Empty State */}
      {isCouponsLoading ? (
        <CouponListSkeleton />
      ) : couponsError ? (
        <section
          role="alert"
          className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-[#18121B] p-6 sm:p-8 text-center space-y-3"
        >
          <AlertCircle
            className="w-7 h-7 text-rose-500 dark:text-rose-400 mx-auto"
            aria-hidden="true"
          />
          <h2 className="text-sm font-bold text-slate-900 dark:text-[#F4F5FA]">
            Unable to load assigned coupons
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#9AA6BF] max-w-md mx-auto">
            {couponsError}
          </p>
          {onRetryAll && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onRetryAll}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-[#F4F5FA] bg-white dark:bg-[#12182A] hover:bg-slate-100 dark:hover:bg-[#182038] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-xl transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}
        </section>
      ) : filteredCoupons.length === 0 ? (
        <CouponEmptyState isFiltered={isFilteredEmpty} onClearFilters={handleClearFilters} />
      ) : viewMode === "grid" ? (
        <CouponGrid
          coupons={filteredCoupons}
          copiedCode={copiedCode}
          copiedDetailedId={copiedDetailedId}
          onCopyCode={onCopyCode}
          onQuickShare={onCopyMessage}
          onDetailedShare={handleDetailedShare}
          onViewDetails={onViewDetails}
        />
      ) : (
        <CouponList
          coupons={filteredCoupons}
          copiedCode={copiedCode}
          copiedDetailedId={copiedDetailedId}
          onCopyCode={onCopyCode}
          onQuickShare={onCopyMessage}
          onDetailedShare={handleDetailedShare}
          onViewDetails={onViewDetails}
        />
      )}

      {/* 5. Sharing Guidance */}
      {isCouponsLoading ? (
        <CouponGuidanceSkeleton />
      ) : (
        <CouponSharingGuidance hasCoupons={coupons.length > 0} />
      )}
    </div>
  );
}
