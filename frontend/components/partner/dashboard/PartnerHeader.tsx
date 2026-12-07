"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Handshake,
  ShieldCheck,
  PauseCircle,
  ShieldAlert,
  Ban,
  Copy,
  Check,
  ArrowLeft,
  LogOut,
  GraduationCap,
  RefreshCw,
} from "lucide-react";
import toast from "react-hot-toast";
import { PartnerProfileData } from "./types";

interface PartnerHeaderProps {
  partner: PartnerProfileData | null;
  mode: "partner_only" | "expert_partner";
  onBackToExpert?: () => void;
  onLogout?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}

const STATUS_CONFIG: Record<
  string,
  { label: string; color: string; icon: any }
> = {
  active: {
    label: "Active Partner",
    color: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    icon: ShieldCheck,
  },
  paused: {
    label: "Paused",
    color: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
    icon: PauseCircle,
  },
  suspended: {
    label: "Suspended",
    color: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
    icon: ShieldAlert,
  },
  terminated: {
    label: "Terminated",
    color: "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20",
    icon: Ban,
  },
};

export default function PartnerHeader({
  partner,
  mode,
  onBackToExpert,
  onLogout,
  onRefresh,
  refreshing = false,
}: PartnerHeaderProps) {
  const [copiedCode, setCopiedCode] = useState(false);

  const displayName = partner?.displayName || "Authorized Partner";
  const partnerCode = partner?.partnerCode || "PTR_VERIFIED";
  const statusKey = partner?.status || "active";
  const statusInfo = STATUS_CONFIG[statusKey] || STATUS_CONFIG.active;
  const StatusIcon = statusInfo.icon;

  const handleCopyCode = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(partnerCode);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = partnerCode;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand("copy");
        textArea.remove();
      }
      setCopiedCode(true);
      toast.success("Partner code copied to clipboard!");
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error("Failed to copy partner code.");
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Context Navigation Bar */}
      <div className="flex items-center justify-between pb-3 border-b border-border">
        {mode === "expert_partner" ? (
          <button
            type="button"
            onClick={onBackToExpert}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary/80 hover:bg-secondary rounded-xl transition-all border border-border cursor-pointer shadow-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>← Back to Expert Studio</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-purple-600 text-white flex items-center justify-center font-black text-xs">
              P4M
            </div>
            <span className="text-xs font-bold text-foreground">
              Prefix4Mock Partner Platform
            </span>
          </div>
        )}

        <div className="flex items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg border border-border transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh Partner Workspace"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-purple-600" : ""}`} />
              <span>Refresh</span>
            </button>
          )}
          {mode === "expert_partner" ? (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-purple-600 dark:text-purple-400 bg-purple-500/10 px-2.5 py-1 rounded-full border border-purple-500/20">
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Educator Role Active</span>
            </span>
          ) : (
            onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg border border-border transition-colors cursor-pointer"
                title="Sign out of Partner Portal"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Main SaaS Hero Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-purple-500/10 via-indigo-500/5 to-transparent border border-purple-500/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30 shrink-0">
            <Handshake className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-black text-foreground tracking-tight">
                {displayName}
              </h1>
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${statusInfo.color}`}
              >
                <StatusIcon className="w-3 h-3" />
                <span>{statusInfo.label}</span>
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
              Partner Workspace. Access assigned referral discount coupons, copy sharing messages, and review program configuration parameters.
            </p>
          </div>
        </div>

        {/* Partner Code Pill with Copy Action */}
        <div className="flex items-center gap-2 bg-background/80 backdrop-blur-xs p-2 rounded-xl border border-border shadow-xs self-stretch sm:self-auto justify-between sm:justify-end">
          <div className="px-2 text-left">
            <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest block">
              Partner Code
            </span>
            <span className="font-mono text-xs font-black text-purple-600 dark:text-purple-400">
              {partnerCode}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-lg transition-all cursor-pointer shadow-xs shrink-0"
            title="Copy Partner Code"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedCode ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
