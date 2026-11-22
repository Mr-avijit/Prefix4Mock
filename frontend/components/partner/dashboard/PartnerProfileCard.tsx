"use client";

import React from "react";
import {
  UserCheck,
  Percent,
  Mail,
  Phone,
  Calendar,
  ShieldCheck,
  Info,
  Clock,
} from "lucide-react";
import { PartnerProfileData } from "./types";

interface PartnerProfileCardProps {
  partner: PartnerProfileData | null;
}

export default function PartnerProfileCard({ partner }: PartnerProfileCardProps) {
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
    <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
      <div className="p-4 border-b border-border bg-muted/30 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <UserCheck className="w-4 h-4 text-purple-600" />
          <h2 className="text-xs font-bold text-foreground uppercase tracking-wider">
            Partner Profile & Configuration
          </h2>
        </div>
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
          Read-Only Registry
        </span>
      </div>

      <div className="p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* Display Name */}
          <div className="p-3 rounded-xl border border-border bg-muted/15 space-y-1">
            <span className="text-muted-foreground text-[11px] block">Display Name</span>
            <span className="font-bold text-foreground truncate block">
              {partner.displayName}
            </span>
          </div>

          {/* Partner Code */}
          <div className="p-3 rounded-xl border border-border bg-muted/15 space-y-1">
            <span className="text-muted-foreground text-[11px] block">Partner Code</span>
            <span className="font-mono font-bold text-purple-600 dark:text-purple-400 block truncate">
              {partner.partnerCode}
            </span>
          </div>

          {/* Contact Email */}
          <div className="p-3 rounded-xl border border-border bg-muted/15 space-y-1">
            <span className="text-muted-foreground text-[11px] block">Contact Email</span>
            <span className="font-medium text-foreground block truncate">
              {partner.contactEmail}
            </span>
          </div>

          {/* Contact Phone */}
          <div className="p-3 rounded-xl border border-border bg-muted/15 space-y-1">
            <span className="text-muted-foreground text-[11px] block">Contact Phone</span>
            <span className="font-medium text-foreground block truncate">
              {partner.contactPhone || "Not specified"}
            </span>
          </div>
        </div>

        {/* Share Rate Configuration Box with Mandatory Disclaimer */}
        <div className="p-4 rounded-xl bg-purple-500/5 border border-purple-500/20 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Percent className="w-4 h-4 text-purple-600" />
              <span className="text-xs font-bold text-foreground">
                Configured Share Rate:{" "}
                <span className="text-purple-600 dark:text-purple-400 font-extrabold">
                  {shareRate}
                </span>
              </span>
            </div>
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest bg-muted px-2 py-0.5 rounded-md border border-border/80 self-start sm:self-auto">
              Configuration Only
            </span>
          </div>

          <div className="flex items-start gap-2 pt-1">
            <Info className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Your configured share rate is a system configuration. Actual Partner earnings and financial attribution are not currently activated. Historical snapshots are strictly isolated from future attribution.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
