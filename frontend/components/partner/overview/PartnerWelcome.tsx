"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, PauseCircle, ShieldAlert, Ban } from "lucide-react";
import { PartnerProfileData } from "../dashboard/types";

interface PartnerWelcomeProps {
  partner: PartnerProfileData | null;
  fallbackName?: string | null;
  lastUpdatedAt?: Date | null;
}

function getTimeAwareGreeting(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatRelativeTime(updatedAt: Date | null | undefined, nowMs: number): string {
  if (!updatedAt) return "Synced with backend";
  const diffSec = Math.max(0, Math.floor((nowMs - updatedAt.getTime()) / 1000));
  if (diffSec < 60) return "Last updated just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Last updated ${diffMin}m ago`;
  return `Updated ${updatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

export default function PartnerWelcome({
  partner,
  fallbackName,
  lastUpdatedAt,
}: PartnerWelcomeProps) {
  const [greeting, setGreeting] = useState<string>("Welcome");
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    const syncClock = () => {
      const d = new Date();
      setGreeting(getTimeAwareGreeting(d.getHours()));
      setNowMs(d.getTime());
    };
    syncClock();
    const timer = setInterval(syncClock, 60000);
    return () => clearInterval(timer);
  }, []);

  const displayName =
    partner?.displayName?.trim() || fallbackName?.trim() || "Partner";
  const verifiedStatus = partner?.status?.toLowerCase().trim() || null;

  const statusBadge =
    verifiedStatus === "active"
      ? {
          label: "ACTIVE PARTNER",
          dotColor: "bg-emerald-500 dark:bg-[#10C997]",
          containerClass:
            "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-[rgba(16,201,151,0.12)] dark:border-[rgba(16,201,151,0.3)] dark:text-[#10C997]",
          Icon: CheckCircle2,
        }
      : verifiedStatus === "paused"
      ? {
          label: "PAUSED PARTNER",
          dotColor: "bg-amber-500 dark:bg-[#E7A927]",
          containerClass:
            "bg-amber-50 border-amber-200 text-amber-800 dark:bg-[rgba(231,169,39,0.12)] dark:border-[rgba(231,169,39,0.3)] dark:text-[#E7A927]",
          Icon: PauseCircle,
        }
      : verifiedStatus === "suspended"
      ? {
          label: "SUSPENDED",
          dotColor: "bg-rose-500 dark:bg-rose-400",
          containerClass:
            "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-400",
          Icon: ShieldAlert,
        }
      : verifiedStatus === "terminated"
      ? {
          label: "TERMINATED",
          dotColor: "bg-slate-400",
          containerClass:
            "bg-slate-100 border-slate-200 text-slate-700 dark:bg-slate-500/10 dark:border-slate-500/30 dark:text-[#9AA6BF]",
          Icon: Ban,
        }
      : null;

  return (
    <section
      aria-label="Partner Overview Greeting"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
    >
      <div className="flex items-stretch gap-3 sm:gap-3.5 min-w-0">
        <div
          aria-hidden="true"
          className="w-1 rounded-full bg-purple-600 dark:bg-[#8B35F5] shrink-0 self-stretch"
        />
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight text-slate-900 dark:text-[#F4F5FA] leading-tight break-words">
            {greeting},{" "}
            <span className="text-purple-600 dark:text-[#B66BFF]">{displayName}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-[#9AA6BF] mt-1">
            Here&apos;s your partner activity at a glance.
          </p>
        </div>
      </div>

      {statusBadge && (
        <div className="flex flex-col sm:items-end gap-1.5 shrink-0 pl-4 sm:pl-0">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-bold tracking-wider uppercase w-fit ${statusBadge.containerClass}`}
          >
            <statusBadge.Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{statusBadge.label}</span>
          </span>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#68758F]">
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full ${statusBadge.dotColor}`}
            />
            <span>{nowMs > 0 ? formatRelativeTime(lastUpdatedAt, nowMs) : "Last updated just now"}</span>
          </div>
        </div>
      )}
    </section>
  );
}
