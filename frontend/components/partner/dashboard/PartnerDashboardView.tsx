"use client";

import React, { Suspense, useState, useEffect, useCallback, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Ticket,
  Share2,
  UserCheck,
  LayoutDashboard,
  ShieldAlert,
  AlertCircle,
  RefreshCw,
  Database,
  ArrowLeft,
  LogOut,
  Ban,
  PauseCircle,
  TrendingUp,
  ReceiptText,
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

import { useAuth } from "@/components/shared/AuthProvider";
import {
  PartnerTab,
  PartnerAnalyticsRange,
  PartnerAnalyticsGroupBy,
  PartnerEarningStatus,
  PartnerEarningsLedgerData,
  PartnerPayoutEligibilityData,
  PartnerPayoutHistoryData,
  PartnerProfileData,
  PartnerCouponData,
  PartnerPerformanceSummaryData,
} from "./types";
import type {
  ReferralIdentityResponse,
  ReferralPartnerMetricsResponse,
} from "@/lib/services/referral.service";
import {
  fetchPartnerOverviewIncremental,
  fetchPartnerReferralsPage,
  fetchPartnerAnalytics,
  fetchPartnerEarningsLedger,
  fetchPartnerPayoutEligibility,
  fetchPartnerPayoutHistory,
} from "@/lib/services/partner-workspace.service";

import PartnerHeader from "./PartnerHeader";
import PartnerOverviewPage, {
  PartnerOverviewSectionLoading,
} from "../overview/PartnerOverviewPage";
import { PartnerOverviewSkeleton } from "../overview/skeletons";
import PartnerCouponsTab from "./PartnerCouponsTab";
import PartnerReferralsTab from "./PartnerReferralsTab";
import PartnerPerformanceTab from "./PartnerPerformanceTab";
import PartnerEarningsTab from "./PartnerEarningsTab";
import PartnerProfileTab from "./PartnerProfileTab";
import CouponDetailsDialog from "./CouponDetailsDialog";

interface PartnerDashboardViewProps {
  mode: "partner_only" | "expert_partner";
  onBackToExpert?: () => void;
}

const VALID_PARTNER_TABS: readonly PartnerTab[] = [
  "overview",
  "referrals",
  "coupons",
  "performance",
  "earnings",
  "profile",
];

function normalizePartnerTab(raw: string | null): PartnerTab {
  if (!raw) return "overview";
  const lower = raw.toLowerCase().trim() as PartnerTab;
  return VALID_PARTNER_TABS.includes(lower) ? lower : "overview";
}

function PartnerTabUrlSync({ onTabFromUrl }: { onTabFromUrl: (tab: PartnerTab) => void }) {
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab");

  useEffect(() => {
    onTabFromUrl(normalizePartnerTab(rawTab));
  }, [rawTab, onTabFromUrl]);

  return null;
}

export default function PartnerDashboardView({
  mode,
  onBackToExpert,
}: PartnerDashboardViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, partnerStatus, partnerProfile, logout } = useAuth();

  // Tab State
  const [activeTab, setActiveTab] = useState<PartnerTab>("overview");

  // Data States
  const [profile, setProfile] = useState<PartnerProfileData | null>(null);
  const [coupons, setCoupons] = useState<PartnerCouponData[]>([]);
  const [couponsError, setCouponsError] = useState<string | null>(null);
  const [performanceSummary, setPerformanceSummary] =
    useState<PartnerPerformanceSummaryData | null>(null);
  const [referralIdentity, setReferralIdentity] = useState<ReferralIdentityResponse | null>(null);
  const [referralIdentityError, setReferralIdentityError] = useState<string | null>(null);
  const [partnerReferrals, setPartnerReferrals] =
    useState<ReferralPartnerMetricsResponse | null>(null);
  const [referralsLoading, setReferralsLoading] = useState(false);
  const [referralsError, setReferralsError] = useState<string | null>(null);
  const [referralPage, setReferralPage] = useState(1);

  const [analyticsRange, setAnalyticsRange] = useState<PartnerAnalyticsRange>("30d");
  const [analyticsGroupBy, setAnalyticsGroupBy] = useState<PartnerAnalyticsGroupBy>("day");
  const [customFrom, setCustomFrom] = useState<string | undefined>(undefined);
  const [customTo, setCustomTo] = useState<string | undefined>(undefined);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const [earningsLedger, setEarningsLedger] = useState<PartnerEarningsLedgerData | null>(null);
  const [payoutEligibility, setPayoutEligibility] = useState<PartnerPayoutEligibilityData | null>(null);
  const [payoutHistory, setPayoutHistory] = useState<PartnerPayoutHistoryData | null>(null);
  const [earningsLoading, setEarningsLoading] = useState(false);
  const [earningsError, setEarningsError] = useState<string | null>(null);
  const [earningsRange, setEarningsRange] = useState<PartnerAnalyticsRange>("all");
  const [earningsStatusFilter, setEarningsStatusFilter] = useState<
    PartnerEarningStatus | "all"
  >("all");
  const [earningsPage, setEarningsPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [sectionLoading, setSectionLoading] = useState<PartnerOverviewSectionLoading>({
    profile: true,
    coupons: true,
    performance: true,
    referralIdentity: true,
    referralMetrics: true,
  });
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [restrictedFromApi, setRestrictedFromApi] = useState<
    "paused" | "suspended" | "terminated" | null
  >(null);

  // Schema-Safe Mode State
  const [isSchemaSafeMode, setIsSchemaSafeMode] = useState(false);
  const [schemaMessage, setSchemaMessage] = useState<string | null>(null);

  // Modal & Copy States
  const [selectedCouponDetails, setSelectedCouponDetails] = useState<PartnerCouponData | null>(
    null
  );
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const analyticsAbortRef = useRef<AbortController | null>(null);
  const earningsAbortRef = useRef<AbortController | null>(null);
  const analyticsParamsRef = useRef<{
    range: PartnerAnalyticsRange;
    groupBy: PartnerAnalyticsGroupBy;
    from?: string;
    to?: string;
  }>({ range: "30d", groupBy: "day" });

  const handleTabFromUrl = useCallback((nextTab: PartnerTab) => {
    setActiveTab(nextTab);
  }, []);

  const handleSelectTab = (nextTab: PartnerTab) => {
    setActiveTab(nextTab);
    const targetUrl =
      nextTab === "overview"
        ? pathname || "/partner"
        : `${pathname || "/partner"}?tab=${encodeURIComponent(nextTab)}`;
    router.replace(targetUrl, { scroll: false });
  };

  // Fetch verified Partner Workspace Snapshot progressively so independent sections reveal as they settle
  const fetchData = useCallback(
    async (pageToLoad = 1) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setSectionLoading({
        profile: true,
        coupons: true,
        performance: true,
        referralIdentity: true,
        referralMetrics: true,
      });
      setError(null);
      setErrorStatus(null);
      setReferralsError(null);
      setReferralIdentityError(null);
      setCouponsError(null);
      setAnalyticsError(null);
      setRestrictedFromApi(null);
      setIsSchemaSafeMode(false);
      setSchemaMessage(null);

      try {
        await fetchPartnerOverviewIncremental(
          {
            signal: controller.signal,
            referralPage: pageToLoad,
            referralLimit: 15,
            range: analyticsParamsRef.current.range,
            groupBy: analyticsParamsRef.current.groupBy,
          },
          {
            onProfileResolved: (res) => {
              if (controller.signal.aborted) return;
              if (res.restrictedStatus) {
                setRestrictedFromApi(res.restrictedStatus);
                setProfile(null);
              } else if (res.schemaSafeMode) {
                setIsSchemaSafeMode(true);
                setSchemaMessage(
                  res.schemaMessage ||
                    "Database Migration 0063 is unapplied in this environment. Operating in Schema-Safe Mode."
                );
                if (partnerProfile) {
                  setProfile({
                    id: partnerProfile.id || "safe-mode",
                    partnerCode: partnerProfile.partnerCode || "PTR_SAFE_MODE",
                    displayName:
                      partnerProfile.displayName || user?.user_metadata?.full_name || "Partner",
                    contactEmail: user?.email || "",
                    contactPhone: null,
                    sharePercentage: Number(partnerProfile.sharePercentage || 10),
                    status: (partnerProfile.status as PartnerProfileData["status"]) || "active",
                    createdAt: new Date().toISOString(),
                  });
                }
              } else if (res.error) {
                setErrorStatus(res.errorStatus);
                setError(res.error);
              } else {
                setProfile(res.profile);
              }
              setSectionLoading((prev) => ({ ...prev, profile: false }));
            },
            onCouponsResolved: (res) => {
              if (controller.signal.aborted) return;
              if (res.schemaSafeMode) {
                setIsSchemaSafeMode(true);
              }
              setCoupons(res.coupons);
              setCouponsError(res.error);
              setSectionLoading((prev) => ({ ...prev, coupons: false }));
            },
            onPerformanceResolved: (res) => {
              if (controller.signal.aborted) return;
              setPerformanceSummary(res.performanceSummary);
              if (res.error) setAnalyticsError(res.error);
              setSectionLoading((prev) => ({ ...prev, performance: false }));
            },
            onReferralIdentityResolved: (res) => {
              if (controller.signal.aborted) return;
              setReferralIdentity(res.referralIdentity);
              setReferralIdentityError(res.error);
              setSectionLoading((prev) => ({ ...prev, referralIdentity: false }));
            },
            onReferralMetricsResolved: (res) => {
              if (controller.signal.aborted) return;
              setPartnerReferrals(res.partnerReferrals);
              setReferralsError(res.error);
              setSectionLoading((prev) => ({ ...prev, referralMetrics: false }));
            },
          }
        );

        if (!controller.signal.aborted) {
          setLastUpdatedAt(new Date());
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setSectionLoading({
            profile: false,
            coupons: false,
            performance: false,
            referralIdentity: false,
            referralMetrics: false,
          });
        }
      }
    },
    [partnerProfile, user]
  );

  useEffect(() => {
    fetchData(1);
    return () => {
      abortRef.current?.abort();
      analyticsAbortRef.current?.abort();
      earningsAbortRef.current?.abort();
    };
  }, [fetchData]);

  const loadAnalyticsWindow = useCallback(
    async (
      nextRange: PartnerAnalyticsRange,
      nextGroupBy: PartnerAnalyticsGroupBy,
      customRange?: { from: string; to: string }
    ) => {
      analyticsAbortRef.current?.abort();
      const controller = new AbortController();
      analyticsAbortRef.current = controller;

      setAnalyticsLoading(true);
      setAnalyticsError(null);
      try {
        const updated = await fetchPartnerAnalytics(
          customRange
            ? { from: customRange.from, to: customRange.to, groupBy: nextGroupBy }
            : { range: nextRange, groupBy: nextGroupBy },
          { signal: controller.signal }
        );
        if (!controller.signal.aborted) {
          setPerformanceSummary(updated);
          setLastUpdatedAt(new Date());
        }
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        setAnalyticsError(err?.message || "Failed to load partner performance analytics.");
      } finally {
        if (!controller.signal.aborted) {
          setAnalyticsLoading(false);
        }
      }
    },
    []
  );

  const handleAnalyticsRangeChange = (nextRange: PartnerAnalyticsRange) => {
    const suggestedGroup: PartnerAnalyticsGroupBy =
      nextRange === "all" ? "month" : analyticsParamsRef.current.groupBy;
    analyticsParamsRef.current = { range: nextRange, groupBy: suggestedGroup };
    setCustomFrom(undefined);
    setCustomTo(undefined);
    setAnalyticsRange(nextRange);
    setAnalyticsGroupBy(suggestedGroup);
    void loadAnalyticsWindow(nextRange, suggestedGroup);
  };

  const handleCustomRangeApply = (from: string, to: string) => {
    analyticsParamsRef.current = {
      range: analyticsParamsRef.current.range,
      groupBy: analyticsParamsRef.current.groupBy,
      from,
      to,
    };
    setCustomFrom(from);
    setCustomTo(to);
    void loadAnalyticsWindow(
      analyticsParamsRef.current.range,
      analyticsParamsRef.current.groupBy,
      { from, to }
    );
  };

  const handleAnalyticsGroupByChange = (nextGroupBy: PartnerAnalyticsGroupBy) => {
    const currentFrom = analyticsParamsRef.current.from;
    const currentTo = analyticsParamsRef.current.to;
    analyticsParamsRef.current = {
      range: analyticsParamsRef.current.range,
      groupBy: nextGroupBy,
      from: currentFrom,
      to: currentTo,
    };
    setAnalyticsGroupBy(nextGroupBy);
    void loadAnalyticsWindow(
      analyticsParamsRef.current.range,
      nextGroupBy,
      currentFrom && currentTo ? { from: currentFrom, to: currentTo } : undefined
    );
  };

  const loadEarningsLedger = useCallback(
    async (
      nextRange: PartnerAnalyticsRange,
      nextStatus: PartnerEarningStatus | "all",
      nextPage: number
    ) => {
      earningsAbortRef.current?.abort();
      const controller = new AbortController();
      earningsAbortRef.current = controller;

      setEarningsLoading(true);
      setEarningsError(null);
      try {
        const [data, eligRes, histRes] = await Promise.all([
          fetchPartnerEarningsLedger(
            { range: nextRange, status: nextStatus, page: nextPage, limit: 15 },
            { signal: controller.signal }
          ),
          fetchPartnerPayoutEligibility({ signal: controller.signal }).catch(() => null),
          fetchPartnerPayoutHistory({ page: 1, limit: 10 }, { signal: controller.signal }).catch(() => null),
        ]);
        if (!controller.signal.aborted) {
          setEarningsLedger(data);
          if (eligRes) setPayoutEligibility(eligRes);
          if (histRes) setPayoutHistory(histRes);
        }
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        setEarningsError(err?.message || "Failed to load partner earnings ledger.");
      } finally {
        if (!controller.signal.aborted) {
          setEarningsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (activeTab === "earnings" && !loading && !error && !isSchemaSafeMode && profile) {
      void loadEarningsLedger(earningsRange, earningsStatusFilter, earningsPage);
    }
  }, [
    activeTab,
    loading,
    error,
    isSchemaSafeMode,
    profile,
    earningsRange,
    earningsStatusFilter,
    earningsPage,
    loadEarningsLedger,
  ]);

  const handleReferralPageChange = async (nextPage: number) => {
    setReferralsLoading(true);
    setReferralsError(null);
    setReferralPage(nextPage);
    try {
      const updated = await fetchPartnerReferralsPage(nextPage, 15);
      setPartnerReferrals(updated);
    } catch (err: any) {
      setReferralsError(err?.message || "Failed to load referral activity records.");
    } finally {
      setReferralsLoading(false);
    }
  };

  // Copy Helpers
  const copyToClipboard = async (text: string) => {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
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
  };

  const handleCopyCode = async (code: string) => {
    try {
      await copyToClipboard(code);
      setCopiedCode(code);
      toast.success(`Coupon code ${code} copied!`);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      toast.error("Failed to copy coupon code.");
    }
  };

  const handleCopyMessage = async (coupon: PartnerCouponData) => {
    const code = coupon.coupon_code || coupon.coupon_id;
    const discountText =
      coupon.discount_type === "percentage"
        ? `${coupon.discount_value}% off`
        : coupon.discount_value
        ? `₹${(coupon.discount_value / 100).toFixed(2)} off`
        : "exclusive discount";

    const text = `🎓 Prepare with Prefix4Mock! Use coupon code ${code} at checkout to receive ${discountText} on your subscription package.`;

    try {
      await copyToClipboard(text);
      toast.success("Ready-to-share promo message copied!");
    } catch {
      toast.error("Failed to copy promo message.");
    }
  };

  const handleNativeShare = async (coupon: PartnerCouponData) => {
    const code = coupon.coupon_code || coupon.coupon_id;
    const discountText =
      coupon.discount_type === "percentage"
        ? `${coupon.discount_value}% off`
        : coupon.discount_value
        ? `₹${(coupon.discount_value / 100).toFixed(2)} off`
        : "exclusive discount";

    const text = `🎓 Prepare with Prefix4Mock! Use coupon code ${code} at checkout to receive ${discountText} on your subscription package.`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: "Prefix4Mock Partner Discount",
          text,
        });
        toast.success("Shared successfully!");
      } catch (err: any) {
        if (err.name !== "AbortError") {
          handleCopyMessage(coupon);
        }
      }
    } else {
      handleCopyMessage(coupon);
    }
  };

  // Inactive Partner Status Boundary Check
  const effectiveStatus = restrictedFromApi || profile?.status || partnerStatus;
  const isInactive =
    effectiveStatus === "paused" ||
    effectiveStatus === "suspended" ||
    effectiveStatus === "terminated";

  if (isInactive) {
    const isTerminated = effectiveStatus === "terminated";
    const isPaused = effectiveStatus === "paused";
    return (
      <div className="max-w-xl mx-auto py-20 px-4 text-center space-y-4">
        <Suspense fallback={null}>
          <PartnerTabUrlSync onTabFromUrl={handleTabFromUrl} />
        </Suspense>
        <Toaster position="top-right" />
        <div className="w-14 h-14 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
          {isTerminated ? (
            <Ban className="w-7 h-7" />
          ) : isPaused ? (
            <PauseCircle className="w-7 h-7" />
          ) : (
            <ShieldAlert className="w-7 h-7" />
          )}
        </div>
        <h2 className="text-lg font-bold text-foreground">Partner Workspace Restricted</h2>
        <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
          {isPaused
            ? "Your partner account is temporarily paused. Contact platform administrators for details."
            : isTerminated
            ? "Your partner contract has been permanently terminated."
            : "Your partner access is currently suspended. Please contact platform support."}
        </p>
        <div className="pt-2 flex items-center justify-center gap-3">
          {mode === "expert_partner" ? (
            <button
              type="button"
              onClick={onBackToExpert}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition-all shadow-xs cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Expert Studio</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary hover:bg-muted rounded-xl transition-all border border-border cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const isOverviewModeA = mode === "partner_only" && activeTab === "overview";
  const fallbackUserName =
    partnerProfile?.displayName ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    null;

  const modeBTabs: Array<{
    id: PartnerTab;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "overview", label: "Overview", Icon: LayoutDashboard },
    {
      id: "referrals",
      label: `Referrals (${partnerReferrals?.summary?.totalSignups ?? 0})`,
      Icon: Share2,
    },
    { id: "coupons", label: `My Coupons (${coupons.length})`, Icon: Ticket },
    { id: "performance", label: "Performance", Icon: TrendingUp },
    { id: "earnings", label: "Earnings Ledger", Icon: ReceiptText },
    { id: "profile", label: "Profile & Security", Icon: UserCheck },
  ];

  const renderModeBTabBar = () => (
    <div className="flex items-center gap-1 border-b border-border pb-px overflow-x-auto no-scrollbar">
      {modeBTabs.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => handleSelectTab(id)}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 ${
            activeTab === id
              ? "border-purple-600 text-purple-600 dark:text-purple-400"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Icon className="w-4 h-4" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div
      className={
        mode === "partner_only"
          ? "w-full space-y-6"
          : "max-w-6xl mx-auto px-4 py-6 space-y-6"
      }
    >
      <Suspense fallback={null}>
        <PartnerTabUrlSync onTabFromUrl={handleTabFromUrl} />
      </Suspense>
      <Toaster position="top-right" />

      {/* Header (shown in Expert+Partner overlay mode where Partner sidebar is not mounted) */}
      {mode === "expert_partner" && (
        <PartnerHeader
          partner={profile}
          mode={mode}
          onBackToExpert={onBackToExpert}
          onLogout={logout}
          onRefresh={() => fetchData(referralPage)}
          refreshing={loading}
        />
      )}

      {/* Overview renders progressive per-section skeletons directly */}
      {isOverviewModeA || activeTab === "overview" ? (
        <div className="space-y-6">
          {mode === "expert_partner" && renderModeBTabBar()}
          <PartnerOverviewPage
            partner={profile}
            fallbackName={fallbackUserName}
            coupons={coupons}
            referralIdentity={referralIdentity}
            referralMetrics={partnerReferrals}
            performanceSummary={performanceSummary}
            sectionLoading={sectionLoading}
            profileError={error}
            errorStatus={errorStatus}
            analyticsRange={analyticsRange}
            analyticsLoading={analyticsLoading}
            analyticsError={analyticsError}
            isSchemaSafeMode={isSchemaSafeMode}
            schemaMessage={schemaMessage}
            lastUpdatedAt={lastUpdatedAt}
            onRangeChange={handleAnalyticsRangeChange}
            onRetryAnalytics={() => void loadAnalyticsWindow(analyticsRange, analyticsGroupBy)}
            onRetryAll={() => void fetchData(referralPage)}
            onSignInAgain={() => router.push("/login")}
            onCopyText={copyToClipboard}
            onNavigateTab={handleSelectTab}
          />
        </div>
      ) : activeTab === "referrals" ? (
        <div
          className={
            mode === "partner_only"
              ? "w-full space-y-6"
              : "max-w-6xl mx-auto px-4 py-6 space-y-6"
          }
        >
          {mode === "expert_partner" && renderModeBTabBar()}
          <PartnerReferralsTab
            partner={profile}
            coupons={coupons}
            performanceSummary={performanceSummary}
            onCopyCode={handleCopyCode}
            onCopyMessage={handleCopyMessage}
            onNativeShare={handleNativeShare}
            onCopyText={copyToClipboard}
            copiedCode={copiedCode}
            referralIdentity={referralIdentity}
            partnerReferrals={partnerReferrals}
            sectionLoading={sectionLoading}
            referralsLoading={referralsLoading}
            referralsError={referralsError}
            referralIdentityError={referralIdentityError}
            profileError={error}
            errorStatus={errorStatus}
            isSchemaSafeMode={isSchemaSafeMode}
            schemaMessage={schemaMessage}
            onReferralPageChange={handleReferralPageChange}
            onRetryReferrals={() => handleReferralPageChange(referralPage)}
            onRetryAll={() => void fetchData(referralPage)}
            onSignInAgain={() => router.push("/login")}
          />
        </div>
      ) : activeTab === "coupons" ? (
        <div
          className={
            mode === "partner_only"
              ? "w-full space-y-6"
              : "max-w-6xl mx-auto px-4 py-6 space-y-6"
          }
        >
          {mode === "expert_partner" && renderModeBTabBar()}
          <PartnerCouponsTab
            coupons={coupons}
            performanceSummary={performanceSummary}
            sectionLoading={sectionLoading}
            couponsError={couponsError}
            profileError={error}
            errorStatus={errorStatus}
            isSchemaSafeMode={isSchemaSafeMode}
            schemaMessage={schemaMessage}
            onCopyCode={handleCopyCode}
            onCopyMessage={handleCopyMessage}
            onNativeShare={handleNativeShare}
            onViewDetails={(c) => setSelectedCouponDetails(c)}
            onCopyText={copyToClipboard}
            onRetryAll={() => void fetchData(referralPage)}
            onSignInAgain={() => router.push("/login")}
            copiedCode={copiedCode}
          />
        </div>
      ) : activeTab === "performance" ? (
        <div
          className={
            mode === "partner_only"
              ? "w-full space-y-6"
              : "max-w-6xl mx-auto px-4 py-6 space-y-6"
          }
        >
          {mode === "expert_partner" && renderModeBTabBar()}
          <PartnerPerformanceTab
            partner={profile}
            coupons={coupons}
            performanceSummary={performanceSummary}
            loading={analyticsLoading || sectionLoading.performance}
            error={error || analyticsError}
            range={analyticsRange}
            groupBy={analyticsGroupBy}
            lastUpdatedAt={lastUpdatedAt}
            customFrom={customFrom}
            customTo={customTo}
            onRangeChange={handleAnalyticsRangeChange}
            onCustomRangeApply={handleCustomRangeApply}
            onGroupByChange={handleAnalyticsGroupByChange}
            onNavigateCoupons={() => handleSelectTab("coupons")}
            onRetry={() => {
              if (error) {
                void fetchData(referralPage);
              } else if (customFrom && customTo) {
                void loadAnalyticsWindow(analyticsRange, analyticsGroupBy, {
                  from: customFrom,
                  to: customTo,
                });
              } else {
                void loadAnalyticsWindow(analyticsRange, analyticsGroupBy);
              }
            }}
          />
        </div>
      ) : loading ? (
        <PartnerOverviewSkeleton />
      ) : error ? (
        /* API / Auth Error State */
        <div className="max-w-6xl mx-auto px-4 py-6">
          <div className="p-8 text-center border border-destructive/20 rounded-2xl bg-destructive/5 space-y-3">
            <AlertCircle className="w-8 h-8 text-destructive mx-auto" />
            <h3 className="text-sm font-bold text-destructive">
              {errorStatus === 401
                ? "Session expired or authentication required"
                : "Failed to load partner workspace"}
            </h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">{error}</p>
            <div className="flex items-center justify-center gap-2">
              {errorStatus === 401 ? (
                <button
                  type="button"
                  onClick={() => router.push("/login")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition-all cursor-pointer shadow-xs"
                >
                  <span>Sign In Again</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => fetchData(referralPage)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-foreground bg-secondary hover:bg-muted rounded-xl transition-all border border-border cursor-pointer shadow-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Connection</span>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Secondary Tabs (Referrals, Coupons, Performance, Earnings, Profile) */
        <div
          className={
            mode === "partner_only"
              ? "max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-7 py-5 sm:py-6 space-y-6"
              : "space-y-6"
          }
        >
          {isSchemaSafeMode && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3.5 text-amber-900 dark:text-amber-200">
              <Database className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1 text-xs">
                <div className="font-bold uppercase tracking-wider">
                  Schema-Safe Mode Active (Migration 0063 Required)
                </div>
                <p className="mt-1 leading-relaxed opacity-90">
                  {schemaMessage} The partner interface is operating in schema-readiness mode.
                </p>
              </div>
            </div>
          )}

          {mode === "expert_partner" && renderModeBTabBar()}

          {/* Tab 5: Earnings Ledger & Reconciliation */}
          {activeTab === "earnings" && (
            <PartnerEarningsTab
              partner={profile}
              ledger={earningsLedger}
              payoutEligibility={payoutEligibility}
              payoutHistory={payoutHistory}
              loading={earningsLoading}
              error={earningsError}
              range={earningsRange}
              statusFilter={earningsStatusFilter}
              onRangeChange={(nextRange) => {
                setEarningsPage(1);
                setEarningsRange(nextRange);
              }}
              onStatusFilterChange={(nextStatus) => {
                setEarningsPage(1);
                setEarningsStatusFilter(nextStatus);
              }}
              onPageChange={(nextPage) => setEarningsPage(nextPage)}
              onRetry={() =>
                void loadEarningsLedger(earningsRange, earningsStatusFilter, earningsPage)
              }
            />
          )}

          {/* Tab 6: Profile & Security */}
          {activeTab === "profile" && <PartnerProfileTab partner={profile} />}
        </div>
      )}

      {/* Coupon Specification Dialog */}
      <CouponDetailsDialog
        coupon={selectedCouponDetails}
        isOpen={!!selectedCouponDetails}
        onClose={() => setSelectedCouponDetails(null)}
        onCopyCode={handleCopyCode}
        onCopyMessage={handleCopyMessage}
        copiedCode={copiedCode}
      />
    </div>
  );
}
