"use client";

import React from "react";
import {
  Ticket,
  Percent,
  ShieldCheck,
  Users,
  MousePointerClick,
  TrendingUp,
  Info,
  Lock,
} from "lucide-react";
import {
  PartnerProfileData,
  PartnerCouponData,
  PartnerPerformanceSummaryData,
} from "./types";
import type { ReferralPartnerMetricsResponse } from "@/lib/services/referral.service";

interface PartnerActivityMetricsProps {
  partner: PartnerProfileData | null;
  coupons: PartnerCouponData[];
  referralMetrics?: ReferralPartnerMetricsResponse | null;
  performanceSummary?: PartnerPerformanceSummaryData | null;
}

export default function PartnerActivityMetrics({
  partner,
  coupons,
  referralMetrics = null,
  performanceSummary = null,
}: PartnerActivityMetricsProps) {
  const totalCoupons = coupons.length;
  const activeCoupons = coupons.filter(
    (c) => (c.coupon_status || "active").toLowerCase() === "active"
  ).length;
  const totalCouponRedemptions = coupons.reduce(
    (sum, c) => sum + (Number(c.times_redeemed) || 0),
    0
  );

  const shareRate =
    partner?.sharePercentage !== undefined && partner?.sharePercentage !== null
      ? `${Number(partner.sharePercentage).toFixed(2)}%`
      : "0.00%";

  const funnel = performanceSummary?.referralFunnel;
  const totalClicks = funnel?.totalClicks ?? referralMetrics?.summary?.totalClicks ?? null;
  const uniqueVisitors = funnel?.uniqueVisitors ?? null;
  const totalSignups =
    funnel?.attributedSignups ?? referralMetrics?.summary?.totalSignups ?? null;
  const conversionRate =
    funnel?.clickToSignupRatePercent ??
    referralMetrics?.summary?.conversionRatePercent ??
    null;

  const attributionOperational = Boolean(performanceSummary?.attributionOperational);
  const earningsOperational = Boolean(
    performanceSummary?.earningsOperational &&
      performanceSummary?.lifetimeEarnedPaise !== null &&
      performanceSummary?.lifetimeEarnedPaise !== undefined
  );

  const hasReferralTelemetry = totalClicks !== null || totalSignups !== null;

  return (
    <div className="space-y-4">
      {/* 4 Authoritative Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Assigned Coupons */}
        <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Assigned Coupons
            </span>
            <Ticket className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black text-foreground mt-2">{totalCoupons}</div>
          <span className="text-[10px] text-muted-foreground">
            {activeCoupons} active &bull; {totalCouponRedemptions} redemptions recorded
          </span>
        </div>

        {/* Referral Clicks */}
        <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Referral Clicks
            </span>
            <MousePointerClick className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-2xl font-black text-foreground mt-2">
            {totalClicks !== null ? totalClicks : "—"}
          </div>
          <span className="text-[10px] text-muted-foreground">
            {uniqueVisitors !== null
              ? `${uniqueVisitors} unique visitors (${performanceSummary?.dateRange?.preset || "period"})`
              : "Tracked via /api/referrals/partner"}
          </span>
        </div>

        {/* Referral Signups / Attributions */}
        <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Attributed Signups
            </span>
            <Users className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-2">
            {totalSignups !== null ? totalSignups : "—"}
          </div>
          <span className="text-[10px] text-muted-foreground">
            {hasReferralTelemetry && conversionRate !== null
              ? `${Number(conversionRate).toFixed(2)}% click-to-signup rate`
              : "Attribution metrics unavailable"}
          </span>
        </div>

        {/* Configured Share Rate */}
        <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Configured Rate
            </span>
            <Percent className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-2">
            {shareRate}
          </div>
          <span className="text-[10px] text-muted-foreground">System configuration only</span>
        </div>
      </div>

      {/* Authoritative Earnings & Attribution Visibility Boundary (POL-019 / POL-025) */}
      <div className="p-5 rounded-xl border border-purple-500/20 bg-purple-500/5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span className="text-xs font-bold text-foreground">
              Performance Summary &amp; Partner Earnings Visibility
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider ${
                attributionOperational
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                  : "bg-muted text-muted-foreground border-border"
              }`}
            >
              {attributionOperational ? (
                <>
                  <ShieldCheck className="w-3 h-3" />
                  <span>Analytics Telemetry Active</span>
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3" />
                  <span>Telemetry Unavailable</span>
                </>
              )}
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider ${
                earningsOperational
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                  : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20"
              }`}
            >
              {earningsOperational ? (
                <>
                  <ShieldCheck className="w-3 h-3" />
                  <span>Earnings Active</span>
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3" />
                  <span>Earnings Ledger Not Activated</span>
                </>
              )}
            </span>
          </div>
        </div>

        {earningsOperational && performanceSummary ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-card border border-border">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase">
                Paid Attributed Orders
              </span>
              <div className="text-lg font-black text-foreground mt-1">
                {performanceSummary.totalAttributedOrders}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-card border border-border">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase">
                Lifetime Earned
              </span>
              <div className="text-lg font-black text-foreground mt-1">
                ₹{(Number(performanceSummary.lifetimeEarnedPaise || 0) / 100).toFixed(2)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-card border border-border">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase">
                Pending Hold
              </span>
              <div className="text-lg font-black text-foreground mt-1">
                ₹{(Number(performanceSummary.pendingEarningsPaise || 0) / 100).toFixed(2)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-card border border-border">
              <span className="text-[10px] font-semibold text-muted-foreground uppercase">
                Paid Out
              </span>
              <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-1">
                ₹{(Number(performanceSummary.paidEarningsPaise || 0) / 100).toFixed(2)}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-card border border-border text-xs text-muted-foreground leading-relaxed">
            <Info className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p>
                <strong className="text-foreground">Separate Partner Earnings Policy (POL-019 / POL-025):</strong>{" "}
                Partner commissions live strictly in the segregated Partner earnings ledger and are never merged into personal Student or Expert <code className="font-mono">user_wallets</code>.
              </p>
              <p>
                {performanceSummary?.readiness?.statusReason ||
                  "Authoritative commission ledger aggregation remains disabled until formal business policy governance approval."}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
