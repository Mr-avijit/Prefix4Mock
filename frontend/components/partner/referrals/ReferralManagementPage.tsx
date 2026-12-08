"use client";

import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AlertCircle, Database, RefreshCw } from "lucide-react";

import ReferralPageHeader from "./ReferralPageHeader";
import PartnerReferralLinkCard from "./PartnerReferralLinkCard";
import ReferralPerformanceSummary from "./ReferralPerformanceSummary";
import ReferralActivityPanel from "./ReferralActivityPanel";
import CouponSharingToolkit from "./CouponSharingToolkit";
import {
  ReferralHeaderSkeleton,
  ReferralLinkSkeleton,
  ReferralMetricsSkeleton,
  ReferralActivitySkeleton,
  CouponToolkitSkeleton,
} from "./skeletons";

import {
  FrontendReferralService,
  ReferralIdentityResponse,
  ReferralPartnerMetricsResponse,
} from "@/lib/services/referral.service";
import type {
  PartnerCouponData,
  PartnerPerformanceSummaryData,
  PartnerProfileData,
} from "../dashboard/types";
import type { PartnerOverviewSectionLoading } from "../overview/PartnerOverviewPage";

export interface ReferralManagementPageProps {
  partner: PartnerProfileData | null;
  coupons: PartnerCouponData[];
  performanceSummary?: PartnerPerformanceSummaryData | null;
  referralIdentity?: ReferralIdentityResponse | null;
  partnerReferrals?: ReferralPartnerMetricsResponse | null;
  sectionLoading?: PartnerOverviewSectionLoading;
  referralsLoading?: boolean;
  referralsError?: string | null;
  referralIdentityError?: string | null;
  profileError?: string | null;
  errorStatus?: number | null;
  isSchemaSafeMode?: boolean;
  schemaMessage?: string | null;
  copiedCode: string | null;
  onCopyCode: (code: string) => void;
  onCopyMessage: (coupon: PartnerCouponData) => void;
  onNativeShare: (coupon: PartnerCouponData) => void;
  onCopyText?: (text: string) => Promise<void>;
  onReferralPageChange?: (page: number) => void;
  onRetryReferrals?: () => void;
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

export default function ReferralManagementPage({
  partner,
  coupons,
  performanceSummary = null,
  referralIdentity: propReferralIdentity,
  partnerReferrals = null,
  sectionLoading = DEFAULT_IDLE_SECTIONS,
  referralsLoading = false,
  referralsError = null,
  referralIdentityError = null,
  profileError = null,
  errorStatus = null,
  isSchemaSafeMode = false,
  schemaMessage = null,
  copiedCode,
  onCopyCode,
  onNativeShare,
  onCopyText,
  onReferralPageChange,
  onRetryReferrals,
  onRetryAll,
  onSignInAgain,
}: ReferralManagementPageProps) {
  const [fallbackReferralIdentity, setFallbackReferralIdentity] =
    useState<ReferralIdentityResponse | null>(null);

  const referralIdentity =
    propReferralIdentity !== undefined ? propReferralIdentity : fallbackReferralIdentity;

  useEffect(() => {
    if (propReferralIdentity !== undefined) return;
    let active = true;
    FrontendReferralService.getMyReferralIdentity()
      .then((data) => {
        if (active && data) setFallbackReferralIdentity(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [propReferralIdentity]);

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
              : "Unable to load referral management"}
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

  // Resolve official code & link safely without fabricating deactivated links
  const canonicalFallbackCode = partner?.partnerCode
    ? `REF-${partner.partnerCode.toUpperCase().replace(/[^A-Z0-9]/g, "")}`
    : null;

  const activeReferralCode =
    referralIdentity?.referralCode?.code || canonicalFallbackCode;

  const hasExplicitDisabledCode =
    referralIdentity?.hasReferralCode === false ||
    (referralIdentity?.referralCode?.status !== undefined &&
      referralIdentity.referralCode.status.toLowerCase() !== "active");

  const origin = typeof window !== "undefined" ? window.location.origin : "https://prefix4mock.com";
  const resolvedReferralLink =
    hasExplicitDisabledCode || referralIdentityError
      ? null
      : referralIdentity?.referralLink ||
        (activeReferralCode ? `${origin}/join?ref=${activeReferralCode}` : null);

  // Determine confirmed tracking status strictly from backend data
  const refStatus = referralIdentity?.referralCode?.status?.toLowerCase();
  const partnerActive = partner?.status?.toLowerCase() === "active";
  const trackingConfirmedActive =
    refStatus === "active" ||
    (Boolean(performanceSummary?.attributionOperational) &&
      partnerActive &&
      referralIdentity?.hasReferralCode !== false &&
      !referralIdentityError);

  const trackingStatus: "active" | "inactive" | "unknown" = trackingConfirmedActive
    ? "active"
    : hasExplicitDisabledCode || partner?.status === "paused"
    ? "inactive"
    : "unknown";

  const handleCopyReferralLink = async (url: string) => {
    try {
      if (onCopyText) {
        await onCopyText(url);
      } else {
        await copyStringWithFallback(url);
      }
      toast.success("Referral link copied to clipboard!");
    } catch {
      toast.error("Failed to copy referral link.");
    }
  };

  const handleCopyTemplate = async (text: string) => {
    try {
      if (onCopyText) {
        await onCopyText(text);
      } else {
        await copyStringWithFallback(text);
      }
      toast.success("Promotional text copied!");
    } catch {
      toast.error("Failed to copy message.");
    }
  };

  const isHeaderLoading = sectionLoading.profile && sectionLoading.referralIdentity;
  const isLinkLoading = sectionLoading.referralIdentity;
  const isMetricsLoading = sectionLoading.referralMetrics && sectionLoading.performance;
  const isActivityLoading = sectionLoading.referralMetrics;
  const isCouponsLoading = sectionLoading.coupons;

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
                "Referral telemetry dependencies are currently unavailable. Operating in read-only schema-safe mode."}
            </p>
          </div>
        </div>
      )}

      {/* 1. Page Header */}
      {isHeaderLoading ? (
        <ReferralHeaderSkeleton />
      ) : (
        <ReferralPageHeader trackingStatus={trackingStatus} />
      )}

      {/* 2. Partner Referral Link + Independent Tracking Card */}
      {isLinkLoading ? (
        <ReferralLinkSkeleton />
      ) : (
        <PartnerReferralLinkCard
          referralLink={resolvedReferralLink}
          trackingConfirmedActive={trackingConfirmedActive}
          error={referralIdentityError}
          onRetry={onRetryAll}
          onCopyLink={handleCopyReferralLink}
        />
      )}

      {/* 3. Referral Performance Summary (3 KPI Cards) */}
      {isMetricsLoading ? (
        <ReferralMetricsSkeleton />
      ) : (
        <ReferralPerformanceSummary
          partnerReferrals={partnerReferrals}
          referralIdentity={referralIdentity}
          performanceSummary={performanceSummary}
          hasError={Boolean(referralsError)}
        />
      )}

      {/* 4. Referral Conversion & Attribution Activity */}
      {isActivityLoading ? (
        <ReferralActivitySkeleton />
      ) : (
        <ReferralActivityPanel
          activeReferralCode={activeReferralCode}
          partnerReferrals={partnerReferrals}
          loading={referralsLoading}
          error={referralsError}
          onPageChange={onReferralPageChange}
          onRefresh={onRetryReferrals}
        />
      )}

      {/* 5. Coupon Promotional Sharing Toolkit */}
      {isCouponsLoading ? (
        <CouponToolkitSkeleton />
      ) : (
        <CouponSharingToolkit
          coupons={coupons}
          copiedCode={copiedCode}
          onCopyCode={onCopyCode}
          onNativeShare={onNativeShare}
          onCopyTemplate={handleCopyTemplate}
        />
      )}
    </div>
  );
}
