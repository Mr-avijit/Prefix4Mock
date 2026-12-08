"use client";

import React from "react";
import { Ticket, Info } from "lucide-react";

export default function CouponPageHeader() {
  return (
    <section
      aria-label="Coupon Management Header"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <div
          aria-hidden="true"
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-purple-50 border border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF] flex items-center justify-center shrink-0"
        >
          <Ticket className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F4F5FA] leading-tight">
            Coupon Management
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-[#9AA6BF] mt-0.5">
            View, manage and share coupons assigned to your partner account.
          </p>
        </div>
      </div>

      <div className="pl-14 sm:pl-0 shrink-0">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 bg-slate-50 text-slate-700 dark:border-[rgba(148,163,184,0.2)] dark:bg-[#101626] dark:text-[#9AA6BF] text-[11px] font-medium w-fit">
          <Info className="w-3.5 h-3.5 text-slate-500 dark:text-[#9AA6BF] shrink-0" aria-hidden="true" />
          <span>Admin-assigned coupons</span>
        </span>
      </div>
    </section>
  );
}
