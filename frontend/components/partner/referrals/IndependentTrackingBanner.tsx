"use client";

import React from "react";
import { Info } from "lucide-react";

export default function IndependentTrackingBanner() {
  return (
    <div
      role="note"
      aria-label="Independent Tracking"
      className="rounded-xl border border-purple-200 bg-purple-50/70 dark:border-[rgba(139,53,245,0.28)] dark:bg-[rgba(139,53,245,0.08)] p-3 sm:px-4 sm:py-3 flex items-start gap-2.5 text-xs"
    >
      <Info
        className="w-4 h-4 text-purple-600 dark:text-[#B66BFF] shrink-0 mt-0.5"
        aria-hidden="true"
      />
      <p className="text-slate-700 dark:text-[#9AA6BF] leading-relaxed">
        <strong className="font-semibold text-slate-900 dark:text-[#F4F5FA]">
          Independent Tracking:
        </strong>{" "}
        Referral links track student registration regardless of coupon usage. A candidate who joins
        via your link remains attributed to your profile even if they purchase a subscription later
        without entering a coupon code.
      </p>
    </div>
  );
}
