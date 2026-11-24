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
  Coins,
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

      {/* Phase 15 Read-Only Financial Ledger Snapshot */}
      <div className="p-4 rounded-xl border border-purple-500/20 bg-purple-500/5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span className="text-xs font-bold text-foreground">Financial Ledger & Revenue Share Snapshot</span>
          </div>
          <span className="text-[10px] bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold px-2 py-0.5 rounded-full border border-rose-500/20 uppercase tracking-wider">
            Policy Unapproved
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-card border border-border">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase">Potential Earnings</span>
            <div className="text-lg font-black text-foreground mt-1">₹0.00</div>
            <span className="text-[9px] text-muted-foreground">Simulated / Audit Only</span>
          </div>

          <div className="p-3 rounded-lg bg-card border border-border">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase">Active Pending</span>
            <div className="text-lg font-black text-foreground mt-1">₹0.00</div>
            <span className="text-[9px] text-muted-foreground">14-day hold period</span>
          </div>

          <div className="p-3 rounded-lg bg-card border border-border">
            <span className="text-[10px] font-semibold text-emerald-600 uppercase">Available Balance</span>
            <div className="text-lg font-black text-emerald-600 mt-1">₹0.00</div>
            <span className="text-[9px] text-muted-foreground">Withdrawable liability</span>
          </div>

          <div className="p-3 rounded-lg bg-card border border-border">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase">Reversed Holds</span>
            <div className="text-lg font-black text-rose-600 mt-1">₹0.00</div>
            <span className="text-[9px] text-muted-foreground">Refund clawback holds</span>
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground">
          <strong className="text-foreground">Notice:</strong> Financial policies remain unapproved. All potential commission values are for forecasting and preview only. No funds can be withdrawn or disbursed until formal policy approval is granted.
        </p>
      </div>
    </div>
  );
}
