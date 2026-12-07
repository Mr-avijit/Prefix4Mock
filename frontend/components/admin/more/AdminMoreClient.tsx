"use client";

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Ticket, CreditCard, FileText, ArrowLeft, Wallet, Compass, Handshake, Coins, ShieldCheck, Scale } from "lucide-react";
import GradientCard from "@/components/ui/gradient-card";
import { useAuth } from "@/components/shared/AuthProvider";
import {
  hasAnyFinancialOpsPermission,
  hasPayoutKycViewPermission,
} from "@/lib/auth/payoutPermissions";
import AdminSubscriptionDashboard from "@/components/admin/subscriptions/AdminSubscriptionDashboard";
import AdminWalletView from "@/components/admin/wallet/AdminWalletView";
import PartnerManagementClient from "@/components/admin/partners/PartnerManagementClient";
import AdminFinancialControlCenter from "@/components/admin/financial-controls/AdminFinancialControlCenter";

export default function AdminMoreClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { payoutCapabilities } = useAuth();
  const canViewPartnerKyc = hasPayoutKycViewPermission({ payoutCapabilities });
  const canAccessFinancialOps = hasAnyFinancialOpsPermission({ payoutCapabilities });
  const currentTab = searchParams.get("tab") || searchParams.get("view");

  if (currentTab === "subscriptions") {
    return (
      <div className="space-y-6">
        {/* Navigation Breadcrumb & Back Action */}
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <button
            type="button"
            onClick={() => router.push("/admin/more")}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary/80 hover:bg-secondary rounded-xl transition-all border border-border cursor-pointer shadow-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>← Back to More Modules</span>
          </button>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider bg-purple-500/10 text-purple-600 dark:text-purple-400 px-2.5 py-1 rounded-full border border-purple-500/20">
              Subscription Management Workspace
            </span>
          </div>
        </div>

        {/* Embedded Subscription Management Workspace */}
        <AdminSubscriptionDashboard onBack={() => router.push("/admin/more")} />
      </div>
    );
  }

  if (currentTab === "wallet") {
    return (
      <div className="space-y-6">
        {/* Navigation Breadcrumb & Back Action */}
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <button
            type="button"
            onClick={() => router.push("/admin/more")}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary/80 hover:bg-secondary rounded-xl transition-all border border-border cursor-pointer shadow-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>← Back to More Modules</span>
          </button>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2.5 py-1 rounded-full border border-emerald-500/20">
              Unified Wallet & Financial Ledger Workspace
            </span>
          </div>
        </div>

        {/* Embedded Admin Wallet Workspace */}
        <AdminWalletView onBack={() => router.push("/admin/more")} />
      </div>
    );
  }

  if (currentTab === "partners") {
    return (
      <div className="space-y-6">
        {/* Navigation Breadcrumb & Back Action */}
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <button
            type="button"
            onClick={() => router.push("/admin/more")}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary/80 hover:bg-secondary rounded-xl transition-all border border-border cursor-pointer shadow-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>← Back to More Modules</span>
          </button>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider bg-purple-500/10 text-purple-600 dark:text-purple-400 px-2.5 py-1 rounded-full border border-purple-500/20">
              Partner Revenue Sharing Workspace
            </span>
          </div>
        </div>

        {/* Embedded Partner Management Workspace */}
        <PartnerManagementClient onBack={() => router.push("/admin/more")} />
      </div>
    );
  }

  if (currentTab === "financial-controls") {
    return (
      <div className="space-y-6">
        {/* Navigation Breadcrumb & Back Action */}
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <button
            type="button"
            onClick={() => router.push("/admin/more")}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary/80 hover:bg-secondary rounded-xl transition-all border border-border cursor-pointer shadow-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>← Back to More Modules</span>
          </button>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider bg-purple-500/10 text-purple-600 dark:text-purple-400 px-2.5 py-1 rounded-full border border-purple-500/20">
              Financial Controls & Ledger Audit Center
            </span>
          </div>
        </div>

        {/* Embedded Financial Controls & Ledger Center */}
        <AdminFinancialControlCenter onBack={() => router.push("/admin/more")} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        {/* Card 1: Coupon Management */}
        <GradientCard
          title="Coupon Management"
          description="Create and manage promotional discount coupons, set validity rules and usage limit thresholds."
          href="/admin/coupons"
          badge="Admin Tool"
          badgeColor="amber"
          icon={Ticket}
          colorTheme="amber"
        />

        {/* Card 2: Subscription Management */}
        <GradientCard
          title="Subscription Management"
          description="Orchestrate pricing tiers, duration, permissions, and monitor active user subscription lifecycles."
          href="/admin/more?tab=subscriptions"
          badge="Admin Tool"
          badgeColor="purple"
          icon={CreditCard}
          colorTheme="purple"
        />

        {/* Card 3: School Management */}
        <GradientCard
          title="School Management"
          description="Oversee and manage school records, district/block classifications, and administrative directory data."
          href="/admin/content"
          badge="Admin Tool"
          badgeColor="blue"
          icon={FileText}
          colorTheme="blue"
        />

        {/* Card 4: Wallet */}
        <GradientCard
          title="Wallet"
          description="Manage balances, transactions and financial operations."
          href="/admin/wallet"
          badge="Admin Tool"
          badgeColor="emerald"
          icon={Wallet}
          colorTheme="emerald"
        />

        {/* Card 5: Study Roadmaps */}
        <GradientCard
          title="Study Roadmaps"
          description="Author and govern structured preparation roadmaps and track candidate milestone goals."
          href="/admin/roadmaps"
          badge="Admin Tool"
          badgeColor="blue"
          icon={Compass}
          colorTheme="blue"
        />

        {/* Card 6: Partner Management & Revenue Sharing */}
        <GradientCard
          title="Partner Management"
          description="Designate partners, configure revenue share percentage, assign coupons, and oversee partner lifecycle."
          href="/admin/partners"
          badge="Admin Tool"
          badgeColor="purple"
          icon={Handshake}
          colorTheme="purple"
        />

        {/* Card 7: Financial Controls & Ledger Audit */}
        <GradientCard
          title="Financial Controls & Ledger"
          description="Audit payment attributions, append-only ledger events, refund reversals, and simulate commission policies."
          href="/admin/more?tab=financial-controls"
          badge="Audit Tool"
          badgeColor="purple"
          icon={Coins}
          colorTheme="purple"
        />

        {/* Card 8: Unified Admin Financial Operations (strictly gated by financial RBAC capabilities) */}
        {canAccessFinancialOps && (
          <GradientCard
            title="Financial Operations"
            description="Read-only operational workspace uniting KYC inspection, ledger reconciliation, audit history, and policy readiness."
            href="/admin/financial-operations"
            badge="Financial RBAC"
            badgeColor="emerald"
            icon={Scale}
            colorTheme="emerald"
          />
        )}

        {/* Card 9: Partner KYC Queue (strictly gated by PAYOUT_KYC_VIEW capability) */}
        {canViewPartnerKyc && (
          <GradientCard
            title="Partner KYC Console"
            description="Read-only operational queue for masked Partner KYC and bank verification status inspection."
            href="/admin/partners/kyc"
            badge="PAYOUT_KYC_VIEW"
            badgeColor="blue"
            icon={ShieldCheck}
            colorTheme="blue"
          />
        )}
      </div>
    </div>
  );
}

