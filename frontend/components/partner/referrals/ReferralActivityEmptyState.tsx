"use client";

import React from "react";
import { Users } from "lucide-react";

export default function ReferralActivityEmptyState() {
  return (
    <div className="px-4 py-10 sm:py-12 flex flex-col items-center justify-center text-center space-y-2.5">
      <div
        aria-hidden="true"
        className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 text-slate-500 dark:bg-[#161E31] dark:border-[rgba(148,163,184,0.16)] dark:text-[#9AA6BF] flex items-center justify-center"
      >
        <Users className="w-5 h-5" />
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-sm font-bold text-slate-900 dark:text-[#F4F5FA]">
          No attributed signups recorded yet
        </h3>
        <p className="text-xs text-slate-600 dark:text-[#9AA6BF] leading-relaxed">
          Share your partner referral link to start tracking registrations.
        </p>
        <p className="text-[11px] text-slate-500 dark:text-[#68758F] leading-relaxed">
          New attributed signups will appear here with privacy-masked identities.
        </p>
      </div>
    </div>
  );
}
