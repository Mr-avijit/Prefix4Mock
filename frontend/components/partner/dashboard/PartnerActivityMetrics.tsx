"use client";

import React from "react";
import {
  Ticket,
  Percent,
  ShieldCheck,
  Tag,
  Sparkles,
  BarChart3,
  Clock,
  Layers,
  Info,
} from "lucide-react";
import { PartnerProfileData, PartnerCouponData } from "./types";

interface PartnerActivityMetricsProps {
  partner: PartnerProfileData | null;
  coupons: PartnerCouponData[];
}

export default function PartnerActivityMetrics({
  partner,
  coupons,
}: PartnerActivityMetricsProps) {
  const totalCoupons = coupons.length;
  const activeCoupons = coupons.filter(
    (c) => (c.coupon_status || "active").toLowerCase() === "active"
  ).length;

  const shareRate =
    partner?.sharePercentage !== undefined && partner?.sharePercentage !== null
      ? `${Number(partner.sharePercentage).toFixed(2)}%`
      : "10.00%";

  return (
    <div className="space-y-4">
      {/* 4 Verified Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Assigned Coupons */}
        <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Assigned Coupons
            </span>
            <Ticket className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black text-foreground mt-2">{totalCoupons}</div>
          <span className="text-[10px] text-muted-foreground">Assigned referral codes</span>
        </div>

        {/* Active Codes */}
        <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Active Codes
            </span>
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-2">
            {activeCoupons}
          </div>
          <span className="text-[10px] text-muted-foreground">Ready for student redemption</span>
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

        {/* Attribution Engine State */}
        <div className="p-4 rounded-xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Attribution Engine
            </span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-sm font-bold text-amber-600 dark:text-amber-400 mt-3 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            <span>Ready for Activation</span>
          </div>
          <span className="text-[10px] text-muted-foreground">Awaiting live migration</span>
        </div>
      </div>

      {/* Analytics Activation Notice (Informational State) */}
      <div className="p-4 rounded-xl bg-muted/40 border border-border flex items-start gap-3">
        <Sparkles className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground leading-relaxed">
          <strong className="text-foreground">Performance Analytics Roadmap:</strong> Partner coupon tracking, referral conversion graphs, and revenue ledger analytics will become active once Migration 0063 is deployed. Real-time redemptions and commission calculations remain inactive in this phase.
        </div>
      </div>
    </div>
  );
}
