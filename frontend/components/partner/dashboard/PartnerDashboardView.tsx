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
  Loader2,
  RefreshCw,
  Database,
  ArrowLeft,
  LogOut,
  Ban,
  PauseCircle,
  Check,
  TrendingUp,
  ArrowRight,
  Copy,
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
  fetchPartnerWorkspaceSnapshot,
  fetchPartnerReferralsPage,
  fetchPartnerAnalytics,
  fetchPartnerEarningsLedger,
  fetchPartnerPayoutEligibility,
  fetchPartnerPayoutHistory,
  PartnerWorkspaceApiError,
} from "@/lib/services/partner-workspace.service";

import PartnerHeader from "./PartnerHeader";
import PartnerProfileCard from "./PartnerProfileCard";
import PartnerActivityMetrics from "./PartnerActivityMetrics";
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
  const [performanceSummary, setPerformanceSummary] =
    useState<PartnerPerformanceSummaryData | null>(null);
  const [referralIdentity, setReferralIdentity] = useState<ReferralIdentityResponse | null>(null);
  const [partnerReferrals, setPartnerReferrals] =
    useState<ReferralPartnerMetricsResponse | null>(null);
  const [referralsLoading, setReferralsLoading] = useState(false);
  const [referralsError, setReferralsError] = useState<string | null>(null);
  const [referralPage, setReferralPage] = useState(1);

  const [analyticsRange, setAnalyticsRange] = useState<PartnerAnalyticsRange>("30d");
  const [analyticsGroupBy, setAnalyticsGroupBy] = useState<PartnerAnalyticsGroupBy>("day");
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
  const [copiedReferralQuickLink, setCopiedReferralQuickLink] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const analyticsAbortRef = useRef<AbortController | null>(null);
  const earningsAbortRef = useRef<AbortController | null>(null);
  const analyticsParamsRef = useRef<{
    range: PartnerAnalyticsRange;
    groupBy: PartnerAnalyticsGroupBy;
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

  // Fetch verified Partner Workspace Snapshot
  const fetchData = useCallback(
    async (pageToLoad = 1) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError(null);
      setErrorStatus(null);
      setReferralsError(null);
      setRestrictedFromApi(null);
      setIsSchemaSafeMode(false);
      setSchemaMessage(null);

      try {
        const snapshot = await fetchPartnerWorkspaceSnapshot({
          signal: controller.signal,
          referralPage: pageToLoad,
          referralLimit: 15,
          range: analyticsParamsRef.current.range,
          groupBy: analyticsParamsRef.current.groupBy,
        });

        if (controller.signal.aborted) return;

        if (snapshot.restrictedStatus) {
          setRestrictedFromApi(snapshot.restrictedStatus);
          setProfile(null);
          setCoupons([]);
          return;
        }

        if (snapshot.schemaSafeMode) {
          setIsSchemaSafeMode(true);
          setSchemaMessage(
            snapshot.schemaMessage ||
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
          setCoupons([]);
          setPerformanceSummary(null);
          setReferralIdentity(null);
          setPartnerReferrals(null);
          return;
        }

        setProfile(snapshot.profile);
        setCoupons(snapshot.coupons);
        setPerformanceSummary(snapshot.performanceSummary);
        setReferralIdentity(snapshot.referralIdentity);
        setPartnerReferrals(snapshot.partnerReferrals);
        setReferralsError(snapshot.referralsError);
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        if (err instanceof PartnerWorkspaceApiError) {
          setErrorStatus(err.status);
          setError(err.message);
        } else {
          setError(err?.message || "An error occurred while loading the partner dashboard.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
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
    async (nextRange: PartnerAnalyticsRange, nextGroupBy: PartnerAnalyticsGroupBy) => {
      analyticsAbortRef.current?.abort();
      const controller = new AbortController();
      analyticsAbortRef.current = controller;

      setAnalyticsLoading(true);
      setAnalyticsError(null);
      try {
        const updated = await fetchPartnerAnalytics(
          { range: nextRange, groupBy: nextGroupBy },
          { signal: controller.signal }
        );
        if (!controller.signal.aborted) {
          setPerformanceSummary(updated);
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
    setAnalyticsRange(nextRange);
    setAnalyticsGroupBy(suggestedGroup);
    void loadAnalyticsWindow(nextRange, suggestedGroup);
  };

  const handleAnalyticsGroupByChange = (nextGroupBy: PartnerAnalyticsGroupBy) => {
    analyticsParamsRef.current = { range: analyticsParamsRef.current.range, groupBy: nextGroupBy };
    setAnalyticsGroupBy(nextGroupBy);
    void loadAnalyticsWindow(analyticsParamsRef.current.range, nextGroupBy);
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

  const handleCopyQuickReferralLink = async () => {
    const link = referralIdentity?.referralLink;
    if (!link) return;
    try {
      await copyToClipboard(link);
      setCopiedReferralQuickLink(true);
      toast.success("Partner referral link copied!");
      setTimeout(() => setCopiedReferralQuickLink(false), 2000);
    } catch {
      toast.error("Failed to copy referral link.");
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

  const totalCouponRedemptions = coupons.reduce(
    (sum, c) => sum + (Number(c.times_redeemed) || 0),
    0
  );
  const activeCouponsCount = coupons.filter(
    (c) => (c.coupon_status || "active").toLowerCase() === "active"
  ).length;

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <Suspense fallback={null}>
        <PartnerTabUrlSync onTabFromUrl={handleTabFromUrl} />
      </Suspense>
      <Toaster position="top-right" />

      {/* Header */}
      <PartnerHeader
        partner={profile}
        mode={mode}
        onBackToExpert={onBackToExpert}
        onLogout={logout}
        onRefresh={() => fetchData(referralPage)}
        refreshing={loading}
      />

      {/* Schema-Safe Mode Banner */}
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

      {/* Loading Skeleton */}
      {loading ? (
        <div className="py-24 text-center space-y-3">
          <Loader2 className="w-8 h-8 text-purple-600 animate-spin mx-auto" />
          <p className="text-xs text-muted-foreground">Loading verified partner assets...</p>
        </div>
      ) : error ? (
        /* API / Auth Error State */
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
      ) : (
        /* Main Dashboard Content with Tabs */
        <div className="space-y-6">
          {/* Navigation Tabs Bar */}
          <div className="flex items-center gap-1 border-b border-border pb-px overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => handleSelectTab("overview")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 ${
                activeTab === "overview"
                  ? "border-purple-600 text-purple-600 dark:text-purple-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Overview</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("referrals")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 ${
                activeTab === "referrals"
                  ? "border-purple-600 text-purple-600 dark:text-purple-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Share2 className="w-4 h-4" />
              <span>
                Referrals ({partnerReferrals?.summary?.totalSignups ?? 0})
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("coupons")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 ${
                activeTab === "coupons"
                  ? "border-purple-600 text-purple-600 dark:text-purple-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Ticket className="w-4 h-4" />
              <span>My Coupons ({coupons.length})</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("performance")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 ${
                activeTab === "performance"
                  ? "border-purple-600 text-purple-600 dark:text-purple-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>Performance</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("earnings")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 ${
                activeTab === "earnings"
                  ? "border-purple-600 text-purple-600 dark:text-purple-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <ReceiptText className="w-4 h-4" />
              <span>Earnings Ledger</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab("profile")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 ${
                activeTab === "profile"
                  ? "border-purple-600 text-purple-600 dark:text-purple-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Profile &amp; Security</span>
            </button>
          </div>

          {/* Tab 1: Overview */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              <PartnerActivityMetrics
                partner={profile}
                coupons={coupons}
                referralMetrics={partnerReferrals}
                performanceSummary={performanceSummary}
              />

              {/* Workspace Quick Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => handleSelectTab("referrals")}
                  className="p-4 rounded-2xl border border-border bg-card hover:border-purple-500/40 text-left transition-all cursor-pointer flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-xs font-bold text-foreground block">
                      Share Referral Link
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      View clicks &amp; attributed signups
                    </span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-purple-600 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectTab("coupons")}
                  className="p-4 rounded-2xl border border-border bg-card hover:border-purple-500/40 text-left transition-all cursor-pointer flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-xs font-bold text-foreground block">
                      Manage Assigned Coupons
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {coupons.length} coupon{coupons.length === 1 ? "" : "s"} &bull;{" "}
                      {totalCouponRedemptions} redemptions
                    </span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-purple-600 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectTab("performance")}
                  className="p-4 rounded-2xl border border-border bg-card hover:border-purple-500/40 text-left transition-all cursor-pointer flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-xs font-bold text-foreground block">
                      Performance Funnel
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Conversion &amp; attribution readiness
                    </span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-purple-600 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectTab("profile")}
                  className="p-4 rounded-2xl border border-border bg-card hover:border-purple-500/40 text-left transition-all cursor-pointer flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-xs font-bold text-foreground block">
                      Profile &amp; Device Security
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Active sessions &amp; tenant identity
                    </span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-purple-600 shrink-0" />
                </button>
              </div>

              <PartnerProfileCard partner={profile} />

              {/* Quick Referral Link Card */}
              {referralIdentity?.referralLink && (
                <div className="p-5 rounded-2xl border border-border bg-card shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0 flex-1">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                      Official Partner Referral Link
                    </span>
                    <div className="font-mono text-xs text-foreground truncate">
                      {referralIdentity.referralLink}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyQuickReferralLink}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition-all shadow-xs cursor-pointer shrink-0"
                  >
                    {copiedReferralQuickLink ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedReferralQuickLink ? "Copied Link" : "Copy Link"}</span>
                  </button>
                </div>
              )}

              {/* Quick Coupon Sharing Card */}
              {coupons.length > 0 && (
                <div className="p-5 rounded-2xl border border-border bg-card shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                      Featured Promotional Asset
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-black text-purple-600 dark:text-purple-400">
                        {coupons[0].coupon_code || coupons[0].coupon_id}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        &bull;{" "}
                        {coupons[0].discount_type === "percentage"
                          ? `${coupons[0].discount_value}% off`
                          : "Special discount"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-stretch sm:self-auto justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyCode(coupons[0].coupon_code || coupons[0].coupon_id)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-foreground bg-secondary hover:bg-muted rounded-xl transition-all border border-border cursor-pointer shadow-xs"
                    >
                      {copiedCode === (coupons[0].coupon_code || coupons[0].coupon_id) ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Ticket className="w-3.5 h-3.5 text-purple-600" />
                      )}
                      <span>Copy Code</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(coupons[0])}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition-all shadow-xs cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Copy Promo Message</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Referrals & Tracking */}
          {activeTab === "referrals" && (
            <PartnerReferralsTab
              partner={profile}
              coupons={coupons}
              onCopyCode={handleCopyCode}
              onCopyMessage={handleCopyMessage}
              onNativeShare={handleNativeShare}
              copiedCode={copiedCode}
              referralIdentity={referralIdentity}
              partnerReferrals={partnerReferrals}
              referralsLoading={referralsLoading}
              referralsError={referralsError}
              onReferralPageChange={handleReferralPageChange}
              onRetryReferrals={() => handleReferralPageChange(referralPage)}
            />
          )}

          {/* Tab 3: My Coupons */}
          {activeTab === "coupons" && (
            <PartnerCouponsTab
              coupons={coupons}
              onCopyCode={handleCopyCode}
              onCopyMessage={handleCopyMessage}
              onNativeShare={handleNativeShare}
              onViewDetails={(c) => setSelectedCouponDetails(c)}
              copiedCode={copiedCode}
            />
          )}

          {/* Tab 4: Performance & Attribution Analytics */}
          {activeTab === "performance" && (
            <PartnerPerformanceTab
              partner={profile}
              coupons={coupons}
              performanceSummary={performanceSummary}
              loading={analyticsLoading}
              error={analyticsError}
              range={analyticsRange}
              groupBy={analyticsGroupBy}
              onRangeChange={handleAnalyticsRangeChange}
              onGroupByChange={handleAnalyticsGroupByChange}
              onRetry={() => void loadAnalyticsWindow(analyticsRange, analyticsGroupBy)}
            />
          )}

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
