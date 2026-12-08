"use client";

import React from "react";
import { AlertCircle, Database, RefreshCw } from "lucide-react";
import {
  PartnerAnalyticsRange,
  PartnerCouponData,
  PartnerPerformanceSummaryData,
  PartnerProfileData,
  PartnerTab,
} from "../dashboard/types";
import type {
  ReferralIdentityResponse,
  ReferralPartnerMetricsResponse,
} from "@/lib/services/referral.service";
import PartnerWelcome from "./PartnerWelcome";
import PartnerIdentityCard from "./PartnerIdentityCard";
import PartnerKpiGrid from "./PartnerKpiGrid";
import ReferralActivityCard from "./ReferralActivityCard";
import GetStartedCard from "./GetStartedCard";
import EarningsPolicyStatus from "./EarningsPolicyStatus";
import {
  WelcomeSectionSkeleton,
  PartnerProfileSkeleton,
  KPIGridSkeleton,
  ReferralActivitySkeleton,
  GetStartedSkeleton,
  EarningsStatusSkeleton,
} from "./skeletons";

export interface PartnerOverviewSectionLoading {
  profile: boolean;
  coupons: boolean;
  performance: boolean;
  referralIdentity: boolean;
  referralMetrics: boolean;
}

interface PartnerOverviewPageProps {
  partner: PartnerProfileData | null;
  fallbackName?: string | null;
  coupons: PartnerCouponData[];
  referralIdentity: ReferralIdentityResponse | null;
  referralMetrics: ReferralPartnerMetricsResponse | null;
  performanceSummary: PartnerPerformanceSummaryData | null;
  sectionLoading: PartnerOverviewSectionLoading;
  profileError?: string | null;
  errorStatus?: number | null;
  analyticsRange: PartnerAnalyticsRange;
  analyticsLoading?: boolean;
  analyticsError?: string | null;
  isSchemaSafeMode?: boolean;
  schemaMessage?: string | null;
  lastUpdatedAt?: Date | null;
  onRangeChange: (nextRange: PartnerAnalyticsRange) => void;
  onRetryAnalytics: () => void;
  onRetryAll: () => void;
  onSignInAgain?: () => void;
  onCopyText: (value: string) => Promise<void>;
  onNavigateTab: (tab: PartnerTab) => void;
}

function formatRangeSuffix(range: PartnerAnalyticsRange): string {
  switch (range) {
    case "7d":
      return "7 days";
    case "90d":
      return "90 days";
    case "all":
      return "all time";
    default:
      return "30 days";
  }
}

export default function PartnerOverviewPage({
  partner,
  fallbackName,
  coupons,
  referralIdentity,
  referralMetrics,
  performanceSummary,
  sectionLoading,
  profileError = null,
  errorStatus = null,
  analyticsRange,
  analyticsLoading = false,
  analyticsError = null,
  isSchemaSafeMode = false,
  schemaMessage = null,
  lastUpdatedAt = null,
  onRangeChange,
  onRetryAnalytics,
  onRetryAll,
  onSignInAgain,
  onCopyText,
  onNavigateTab,
}: PartnerOverviewPageProps) {
  if (!sectionLoading.profile && profileError) {
    return (
      <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-7 py-6">
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-[#18121B] p-6 sm:p-8 text-center space-y-3"
        >
          <AlertCircle className="w-8 h-8 text-rose-500 dark:text-rose-400 mx-auto" aria-hidden="true" />
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA]">
            {errorStatus === 401
              ? "Session expired or authentication required"
              : "Unable to load partner workspace"}
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#9AA6BF] max-w-md mx-auto">{profileError}</p>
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
              <button
                type="button"
                onClick={onRetryAll}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-[#F4F5FA] bg-white dark:bg-[#12182A] hover:bg-slate-100 dark:hover:bg-[#182038] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-xl transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry Connection</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isWelcomeLoading = sectionLoading.profile;
  const isIdentityLoading = sectionLoading.profile || sectionLoading.referralIdentity;
  const isKpiLoading =
    sectionLoading.coupons || sectionLoading.performance || sectionLoading.referralMetrics;
  const isActivityLoading = sectionLoading.performance;
  const isGetStartedLoading = sectionLoading.referralIdentity;
  const isPolicyLoading = sectionLoading.profile || sectionLoading.performance;

  return (
    <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-5">
      {/* Schema-Safe Mode Advisory */}
      {isSchemaSafeMode && (
        <div className="rounded-2xl border border-amber-300/80 dark:border-[rgba(231,169,39,0.35)] bg-amber-50 dark:bg-[#211A10] p-4 flex items-start gap-3 text-xs">
          <Database className="w-5 h-5 text-amber-600 dark:text-[#E7A927] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 min-w-0">
            <div className="font-bold uppercase tracking-wider text-amber-800 dark:text-[#E7A927]">
              Schema-Safe Mode Active
            </div>
            <p className="text-amber-900/80 dark:text-[#9AA6BF] leading-relaxed">
              {schemaMessage ||
                "Partner workspace telemetry dependencies are currently unavailable. Operating in read-only schema-safe mode."}
            </p>
          </div>
        </div>
      )}

      {/* 1. Welcome Greeting Section */}
      {isWelcomeLoading ? (
        <WelcomeSectionSkeleton />
      ) : (
        <PartnerWelcome
          partner={partner}
          fallbackName={fallbackName}
          lastUpdatedAt={lastUpdatedAt}
        />
      )}

      {/* 2. Partner Profile & Referral Sharing Card */}
      {isIdentityLoading ? (
        <PartnerProfileSkeleton />
      ) : (
        <PartnerIdentityCard
          partner={partner}
          referralIdentity={referralIdentity}
          onCopyText={onCopyText}
        />
      )}

      {/* 3. Four-Card Performance KPI Row */}
      {isKpiLoading ? (
        <KPIGridSkeleton />
      ) : (
        <PartnerKpiGrid
          coupons={coupons}
          referralMetrics={referralMetrics}
          performanceSummary={performanceSummary}
          analyticsRangeLabel={formatRangeSuffix(analyticsRange)}
        />
      )}

      {/* 4 & 5. Referral Activity Chart & Get Started Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <div className="lg:col-span-7 min-w-0">
          {isActivityLoading ? (
            <ReferralActivitySkeleton />
          ) : (
            <ReferralActivityCard
              trends={performanceSummary?.trends || []}
              range={analyticsRange}
              onRangeChange={onRangeChange}
              analyticsLoading={analyticsLoading}
              analyticsError={analyticsError}
              onRetry={onRetryAnalytics}
            />
          )}
        </div>

        <div className="lg:col-span-5 min-w-0">
          {isGetStartedLoading ? (
            <GetStartedSkeleton />
          ) : (
            <GetStartedCard
              referralLink={referralIdentity?.referralLink}
              onCopyReferralLink={onCopyText}
              onNavigateTab={onNavigateTab}
            />
          )}
        </div>
      </div>

      {/* 6. Earnings & Policy Governance Panel */}
      {isPolicyLoading ? (
        <EarningsStatusSkeleton />
      ) : (
        <EarningsPolicyStatus
          partner={partner}
          performanceSummary={performanceSummary}
        />
      )}
    </div>
  );
}
