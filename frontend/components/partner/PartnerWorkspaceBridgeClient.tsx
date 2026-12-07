"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/shared/AuthProvider";
import DashboardShell from "@/components/dashboard/layout/DashboardShell";
import PartnerDashboardView from "./dashboard/PartnerDashboardView";

const PARTNER_ROUTE_STATUSES = new Set([
  "active",
  "paused",
  "suspended",
  "terminated",
]);

export default function PartnerWorkspaceBridgeClient() {
  const router = useRouter();
  const {
    user,
    isLoading,
    isPartner,
    isExpert,
    partnerStatus,
    partnerDashboardEligible,
    availableDashboards,
    defaultDashboard,
  } = useAuth();

  const normalizedPartnerStatus =
    typeof partnerStatus === "string" ? partnerStatus.toLowerCase().trim() : null;

  const hasPartnerAccess =
    Boolean(user) &&
    (partnerDashboardEligible === true ||
      Boolean(availableDashboards?.includes("partner")) ||
      (isPartner && normalizedPartnerStatus === "active") ||
      (Boolean(normalizedPartnerStatus) &&
        PARTNER_ROUTE_STATUSES.has(normalizedPartnerStatus as string)));

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      router.replace("/login?redirect=/partner");
      return;
    }

    if (!hasPartnerAccess) {
      const fallback =
        defaultDashboard && defaultDashboard !== "/partner" ? defaultDashboard : "/";
      router.replace(fallback);
    }
  }, [isLoading, user, hasPartnerAccess, defaultDashboard, router]);

  if (isLoading || !user || !hasPartnerAccess) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="p-6 rounded-2xl border border-border bg-card shadow-xs text-center space-y-3 max-w-sm w-full">
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center mx-auto">
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
          </div>
          <p className="text-xs font-semibold text-foreground">
            {isLoading
              ? "Verifying Partner Workspace session..."
              : "Redirecting to authorized workspace..."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <DashboardShell role="partner">
      <PartnerDashboardView
        mode={isExpert ? "expert_partner" : "partner_only"}
        onBackToExpert={isExpert ? () => router.push("/expert/dashboard") : undefined}
      />
    </DashboardShell>
  );
}
