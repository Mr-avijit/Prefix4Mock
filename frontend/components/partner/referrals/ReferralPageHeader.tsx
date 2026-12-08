"use client";

import React from "react";
import { CheckCircle2, PauseCircle, Ban } from "lucide-react";

interface ReferralPageHeaderProps {
  trackingStatus: "active" | "inactive" | "unknown";
}

export default function ReferralPageHeader({ trackingStatus }: ReferralPageHeaderProps) {
  return (
    <section
      aria-label="Referral Management Header"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
    >
      <div className="flex items-stretch gap-3 sm:gap-3.5 min-w-0">
        <div
          aria-hidden="true"
          className="w-1 rounded-full bg-purple-600 dark:bg-[#8B35F5] shrink-0 self-stretch"
        />
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-[26px] font-bold tracking-tight text-slate-900 dark:text-[#F4F5FA] leading-tight">
            Referral Management
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-[#9AA6BF] mt-1">
            Share your partner link and track attributed registrations.
          </p>
        </div>
      </div>

      {trackingStatus === "active" && (
        <div className="pl-4 sm:pl-0 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-[rgba(16,201,151,0.3)] dark:bg-[rgba(16,201,151,0.12)] dark:text-[#10C997] text-[11px] font-bold tracking-wider uppercase w-fit">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>TRACKING ACTIVE</span>
          </span>
        </div>
      )}

      {trackingStatus === "inactive" && (
        <div className="pl-4 sm:pl-0 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-200 bg-amber-50 text-amber-800 dark:border-[rgba(231,169,39,0.3)] dark:bg-[rgba(231,169,39,0.12)] dark:text-[#E7A927] text-[11px] font-bold tracking-wider uppercase w-fit">
            <PauseCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>TRACKING INACTIVE</span>
          </span>
        </div>
      )}

      {trackingStatus === "unknown" && (
        <div className="pl-4 sm:pl-0 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-[#9AA6BF] text-[11px] font-bold tracking-wider uppercase w-fit">
            <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>STATUS UNAVAILABLE</span>
          </span>
        </div>
      )}
    </section>
  );
}
