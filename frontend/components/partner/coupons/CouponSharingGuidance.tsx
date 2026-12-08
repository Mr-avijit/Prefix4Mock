"use client";

import React from "react";
import { Share2, ArrowRight, ArrowDown, Info } from "lucide-react";

interface CouponSharingGuidanceProps {
  hasCoupons: boolean;
}

export default function CouponSharingGuidance({ hasCoupons }: CouponSharingGuidanceProps) {
  return (
    <section
      aria-label="Sharing guidance"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-4 shadow-xs dark:shadow-none"
    >
      {/* Header */}
      <div className="flex items-start gap-3.5 min-w-0">
        <div
          aria-hidden="true"
          className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF] flex items-center justify-center shrink-0"
        >
          <Share2 className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA] leading-snug">
            Sharing guidance
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
            Follow these steps to share assigned coupons with your students.
          </p>
        </div>
      </div>

      {/* Steps Row */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="flex-1 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-slate-50/70 dark:bg-[#0D1322] p-3.5 sm:p-4 flex items-center gap-3.5">
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-purple-100 text-purple-700 border border-purple-200 dark:bg-[rgba(139,53,245,0.2)] dark:text-[#B66BFF] dark:border-[rgba(139,53,245,0.3)] flex items-center justify-center text-xs font-bold shrink-0"
          >
            1
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-[#F4F5FA]">
              Select an assigned coupon
            </div>
            <p className="text-[11px] sm:text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
              View the list of coupons assigned to your partner account.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center shrink-0" aria-hidden="true">
          <ArrowRight className="w-4 h-4 text-purple-500 dark:text-[#B66BFF] hidden md:block" />
          <ArrowDown className="w-4 h-4 text-purple-500 dark:text-[#B66BFF] md:hidden" />
        </div>

        <div className="flex-1 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-slate-50/70 dark:bg-[#0D1322] p-3.5 sm:p-4 flex items-center gap-3.5">
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-purple-100 text-purple-700 border border-purple-200 dark:bg-[rgba(139,53,245,0.2)] dark:text-[#B66BFF] dark:border-[rgba(139,53,245,0.3)] flex items-center justify-center text-xs font-bold shrink-0"
          >
            2
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-[#F4F5FA]">
              Copy the code or share the approved message
            </div>
            <p className="text-[11px] sm:text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
              Use the copy option or platform-provided message to share with your students.
            </p>
          </div>
        </div>
      </div>

      {/* Footer Note */}
      <div className="rounded-xl border border-purple-200 bg-purple-50/70 dark:border-[rgba(139,53,245,0.24)] dark:bg-[rgba(139,53,245,0.08)] p-3 flex items-start gap-2.5 text-xs text-slate-700 dark:text-[#9AA6BF]">
        <Info className="w-4 h-4 text-purple-600 dark:text-[#B66BFF] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          {hasCoupons
            ? "Sharing actions (Copy Code, Quick Share, Detailed Message) are enabled for your assigned coupons above."
            : "Sharing actions (copy code, share via WhatsApp/Telegram, etc.) will become available once coupons are assigned to your account."}
        </span>
      </div>
    </section>
  );
}
