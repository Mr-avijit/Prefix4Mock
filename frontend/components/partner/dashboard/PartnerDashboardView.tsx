"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Handshake,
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
  Sparkles,
  Info,
  LogOut,
  Ban,
  PauseCircle,
  Check,
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

import { useAuth } from "@/components/shared/AuthProvider";
import {
  PartnerTab,
  PartnerProfileData,
  PartnerCouponData,
  PartnerDashboardContextData,
} from "./types";

import PartnerHeader from "./PartnerHeader";
import PartnerProfileCard from "./PartnerProfileCard";
import PartnerActivityMetrics from "./PartnerActivityMetrics";
import PartnerCouponsTab from "./PartnerCouponsTab";
import PartnerReferralsTab from "./PartnerReferralsTab";
import PartnerProfileTab from "./PartnerProfileTab";
import CouponDetailsDialog from "./CouponDetailsDialog";

interface PartnerDashboardViewProps {
  mode: "partner_only" | "expert_partner";
  onBackToExpert?: () => void;
}

export default function PartnerDashboardView({
  mode,
  onBackToExpert,
}: PartnerDashboardViewProps) {
  const router = useRouter();
  const { user, isPartner, partnerStatus, partnerProfile, logout } = useAuth();

  // Tab State
  const [activeTab, setActiveTab] = useState<PartnerTab>("overview");

  // Data States
  const [profile, setProfile] = useState<PartnerProfileData | null>(null);
  const [coupons, setCoupons] = useState<PartnerCouponData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Schema-Safe Mode State (Migration 0063 readiness)
  const [isSchemaSafeMode, setIsSchemaSafeMode] = useState(false);
  const [schemaMessage, setSchemaMessage] = useState<string | null>(null);

  // Modal & Copy States
  const [selectedCouponDetails, setSelectedCouponDetails] = useState<PartnerCouponData | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Fetch verified Partner Data
  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setIsSchemaSafeMode(false);
    setSchemaMessage(null);

    try {
      const [profileRes, couponsRes] = await Promise.all([
        fetch("/api/partner/profile"),
        fetch("/api/partner/coupons"),
      ]);

      // Detect Schema Safe Mode (HTTP 503)
      if (profileRes.status === 503 || couponsRes.status === 503) {
        setIsSchemaSafeMode(true);
        setSchemaMessage(
          "Database Migration 0063 is unapplied in this environment. The Partner Dashboard is operating in Schema-Safe Mode."
        );
        // Fall back to AuthProvider context profile if available
        if (partnerProfile) {
          setProfile({
            id: partnerProfile.id || "safe-mode",
            partnerCode: partnerProfile.partnerCode || "PTR_SAFE_MODE",
            displayName: partnerProfile.displayName || user?.user_metadata?.full_name || "Partner",
            contactEmail: user?.email || "",
            contactPhone: null,
            sharePercentage: Number(partnerProfile.sharePercentage || 10),
            status: (partnerProfile.status as any) || "active",
            createdAt: new Date().toISOString(),
          });
        }
        setCoupons([]);
        return;
      }

      // Handle Authentication / Authorization Errors
      if (profileRes.status === 401 || profileRes.status === 403) {
        throw new Error("Partner authorization denied or session expired.");
      }

      const profileJson = await profileRes.json();
      const couponsJson = await couponsRes.json();

      if (!profileRes.ok || !profileJson.success) {
        throw new Error(profileJson.error || profileJson.message || "Failed to load partner profile.");
      }

      setProfile(profileJson.data);
      if (couponsJson.success && Array.isArray(couponsJson.data)) {
        setCoupons(couponsJson.data);
      } else {
        setCoupons([]);
      }
    } catch (err: any) {
      setError(err.message || "An error occurred while loading the partner dashboard.");
    } finally {
      setLoading(false);
    }
  }, [partnerProfile, user]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Copy Helpers
  const handleCopyCode = async (code: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(code);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = code;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand("copy");
        textArea.remove();
      }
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
  const effectiveStatus = profile?.status || partnerStatus;
  const isInactive =
    effectiveStatus === "paused" ||
    effectiveStatus === "suspended" ||
    effectiveStatus === "terminated";

  if (isInactive) {
    const isTerminated = effectiveStatus === "terminated";
    const isPaused = effectiveStatus === "paused";
    return (
      <div className="max-w-xl mx-auto py-20 px-4 text-center space-y-4">
        <Toaster position="top-right" />
        <div className="w-14 h-14 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
          {isTerminated ? <Ban className="w-7 h-7" /> : isPaused ? <PauseCircle className="w-7 h-7" /> : <ShieldAlert className="w-7 h-7" />}
        </div>
        <h2 className="text-lg font-bold text-foreground">
          Partner Workspace Restricted
        </h2>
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

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <Toaster position="top-right" />

      {/* Header */}
      <PartnerHeader
        partner={profile}
        mode={mode}
        onBackToExpert={onBackToExpert}
        onLogout={logout}
      />

      {/* Schema-Safe Mode Banner (Graceful Unmigrated State) */}
      {isSchemaSafeMode && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3.5 text-amber-900 dark:text-amber-200">
          <Database className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-xs">
            <div className="font-bold uppercase tracking-wider">
              Schema-Safe Mode Active (Migration 0063 Required)
            </div>
            <p className="mt-1 leading-relaxed opacity-90">
              {schemaMessage} The partner interface is operating securely in schema-readiness mode. Live coupon tracking and revenue attribution will populate once Migration 0063 is deployed.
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
        /* API Error State */
        <div className="p-8 text-center border border-destructive/20 rounded-2xl bg-destructive/5 space-y-3">
          <AlertCircle className="w-8 h-8 text-destructive mx-auto" />
          <h3 className="text-sm font-bold text-destructive">Failed to load partner workspace</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">{error}</p>
          <button
            type="button"
            onClick={() => fetchData()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-foreground bg-secondary hover:bg-muted rounded-xl transition-all border border-border cursor-pointer shadow-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Connection</span>
          </button>
        </div>
      ) : (
        /* Main Dashboard Content with Tabs */
        <div className="space-y-6">
          {/* Navigation Tabs Bar */}
          <div className="flex items-center gap-1 border-b border-border pb-px overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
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
              onClick={() => setActiveTab("coupons")}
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
              onClick={() => setActiveTab("referrals")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 ${
                activeTab === "referrals"
                  ? "border-purple-600 text-purple-600 dark:text-purple-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Share2 className="w-4 h-4" />
              <span>Referral Tools</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("profile")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold transition-all border-b-2 cursor-pointer shrink-0 ${
                activeTab === "profile"
                  ? "border-purple-600 text-purple-600 dark:text-purple-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Profile & Security</span>
            </button>
          </div>

          {/* Tab 1: Overview */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Activity Counters */}
              <PartnerActivityMetrics partner={profile} coupons={coupons} />

              {/* Profile Card */}
              <PartnerProfileCard partner={profile} />

              {/* Quick Referral Sharing Card */}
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

          {/* Tab 2: My Coupons */}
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

          {/* Tab 3: Referral Tools */}
          {activeTab === "referrals" && (
            <PartnerReferralsTab
              partner={profile}
              coupons={coupons}
              onCopyCode={handleCopyCode}
              onCopyMessage={handleCopyMessage}
              onNativeShare={handleNativeShare}
              copiedCode={copiedCode}
            />
          )}

          {/* Tab 4: Profile & Security */}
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
