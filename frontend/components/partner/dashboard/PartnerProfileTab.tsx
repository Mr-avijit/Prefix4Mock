"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  UserCheck,
  ShieldCheck,
  Percent,
  Mail,
  Phone,
  Calendar,
  Lock,
  Building,
  HelpCircle,
  Info,
} from "lucide-react";
import toast from "react-hot-toast";
import { PartnerProfileData } from "./types";
import DeviceLoginHistoryView, {
  SessionRecord,
} from "@/components/shared/DeviceLoginHistoryView";

interface PartnerProfileTabProps {
  partner: PartnerProfileData | null;
}

export default function PartnerProfileTab({ partner }: PartnerProfileTabProps) {
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [isSessionsLoading, setIsSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);

  const fetchSessions = useCallback(async () => {
    setIsSessionsLoading(true);
    setSessionsError(null);
    try {
      const res = await fetch("/api/profile/sessions", {
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSessions(data.sessions || []);
      } else {
        setSessionsError(data.error || "Failed to load session history.");
      }
    } catch {
      setSessionsError("Network error loading session history.");
    } finally {
      setIsSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const res = await fetch(`/api/profile/sessions?id=${sessionId}`, {
        method: "DELETE",
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.success !== false) {
        toast.success("Device session revoked.");
        fetchSessions();
      } else {
        toast.error(data.error || "Failed to revoke session.");
      }
    } catch {
      toast.error("Network error revoking session.");
    }
  };

  const handleLogoutOtherDevices = async () => {
    try {
      const res = await fetch("/api/profile/sessions?all_others=true", {
        method: "DELETE",
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.success !== false) {
        toast.success("Logged out from all other devices.");
        fetchSessions();
      } else {
        toast.error(data.error || "Failed to log out other devices.");
      }
    } catch {
      toast.error("Failed to log out other devices.");
    }
  };

  if (!partner) return null;

  const shareRate =
    partner.sharePercentage !== undefined && partner.sharePercentage !== null
      ? `${Number(partner.sharePercentage).toFixed(2)}%`
      : "10.00%";

  const designationDate = partner.createdAt
    ? new Date(partner.createdAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "Verified Assignment";

  return (
    <div className="space-y-6">
      {/* Profile Overview Card */}
      <div className="p-6 rounded-2xl border border-border bg-card shadow-xs space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">Verified Partner Identity</h2>
              <p className="text-xs text-muted-foreground">
                Authoritative account registration details stored in platform registry.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <ShieldCheck className="w-3 h-3" />
            <span>Tenant Verified</span>
          </span>
        </div>

        {/* Identity Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          <div className="space-y-3">
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground font-medium">Partner Display Name</span>
              <span className="font-bold text-foreground">{partner.displayName}</span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground font-medium">Partner Moniker / Code</span>
              <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                {partner.partnerCode}
              </span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground font-medium">Partner Profile ID</span>
              <span className="font-mono text-[11px] text-muted-foreground">{partner.id}</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground font-medium">Registered Contact Email</span>
              <span className="font-medium text-foreground">{partner.contactEmail}</span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground font-medium">Contact Phone</span>
              <span className="font-medium text-foreground">
                {partner.contactPhone || "Not specified"}
              </span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground font-medium">Designation Date</span>
              <span className="font-medium text-foreground">{designationDate}</span>
            </div>
          </div>
        </div>

        {/* Commission Configuration Banner */}
        <div className="p-4 rounded-xl bg-purple-500/5 border border-purple-500/20 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-foreground flex items-center gap-2">
              <Percent className="w-4 h-4 text-purple-600" />
              <span>Configured Commission Rate: {shareRate}</span>
            </span>
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest bg-muted px-2 py-0.5 rounded-md border border-border">
              Configuration Only
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Your configured share rate is a system configuration. Actual Partner earnings and financial attribution are not currently activated. When platform revenue attribution is deployed, future transactions using your assigned promotional coupons will credit commission based on this configured rate.
          </p>
        </div>
      </div>

      {/* Device & Login History Section */}
      <DeviceLoginHistoryView
        sessions={sessions}
        isLoading={isSessionsLoading}
        error={sessionsError}
        onRetry={fetchSessions}
        onRevokeSession={handleRevokeSession}
        onLogoutOtherDevices={handleLogoutOtherDevices}
        mode="all"
        title="Device & Login History"
        description="Active devices and chronological login activity recorded for your Partner account."
      />

      {/* Security & Multi-Tenant Isolation Status */}
      <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-3">
        <div className="flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-emerald-600" />
          <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
            Strict Tenant Isolation Architecture
          </h3>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Your partner workspace runs under isolated authorization guards (<code className="font-mono text-purple-600 bg-purple-500/10 px-1 py-0.5 rounded">requirePartner</code>). Coupon associations and referral activity are bound strictly to your cryptographic session credentials. No client-supplied IDs can access foreign partner scopes.
        </p>
      </div>

      {/* Administrative Support Notice */}
      <div className="p-4 rounded-xl bg-muted/40 border border-border flex items-start gap-3">
        <HelpCircle className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground leading-relaxed">
          <strong className="text-foreground">Profile Assistance:</strong> Partner profile parameters, commission rates, and coupon allocations are governed by Prefix4Mock platform administration. To request updates to your display name, contact information, or coupon quota, contact administrative support.
        </div>
      </div>
    </div>
  );
}
