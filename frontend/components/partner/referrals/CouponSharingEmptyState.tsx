"use client";

import React from "react";
import { Ticket } from "lucide-react";

export default function CouponSharingEmptyState() {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 dark:border-[rgba(148,163,184,0.16)] bg-slate-50/70 dark:bg-[#0D1322] py-10 sm:py-12 px-4 flex flex-col items-center justify-center text-center space-y-2.5">
      <div
        aria-hidden="true"
        className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 text-slate-500 dark:bg-[#161E31] dark:border-[rgba(148,163,184,0.16)] dark:text-[#9AA6BF] flex items-center justify-center"
      >
        <Ticket className="w-5 h-5" />
      </div>
      <h3 className="text-sm font-bold text-slate-900 dark:text-[#F4F5FA]">
        No coupons available for sharing
      </h3>
      <p className="text-xs text-slate-600 dark:text-[#9AA6BF] max-w-md leading-relaxed">
        Once platform administration assigns promotional discount coupons to your partner profile,
        your ready-to-share message templates will appear here.
      </p>
    </div>
  );
}
