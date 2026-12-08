"use client";

import React from "react";
import { Copy, Check, Calendar, Eye, MessageSquare, Mail } from "lucide-react";
import type { PartnerCouponData } from "../dashboard/types";
import {
  resolveCouponCode,
  formatCouponDiscount,
  formatCouponValidity,
  formatCouponUsage,
  getCouponStatusBadgeClass,
} from "./couponUtils";

interface CouponCardProps {
  coupon: PartnerCouponData;
  copiedCode: string | null;
  copiedDetailedId: string | null;
  onCopyCode: (code: string) => void;
  onQuickShare: (coupon: PartnerCouponData) => void;
  onDetailedShare: (coupon: PartnerCouponData) => void;
  onViewDetails: (coupon: PartnerCouponData) => void;
}

export default function CouponCard({
  coupon,
  copiedCode,
  copiedDetailedId,
  onCopyCode,
  onQuickShare,
  onDetailedShare,
  onViewDetails,
}: CouponCardProps) {
  const code = resolveCouponCode(coupon);
  const idKey = coupon.id || coupon.coupon_id;
  const isCopied = copiedCode === code;
  const isDetailedCopied = copiedDetailedId === idKey;
  const discountLabel = formatCouponDiscount(coupon);
  const status = coupon.coupon_status || "active";

  return (
    <article
      aria-label={`Coupon ${code}`}
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] hover:border-purple-400/60 dark:hover:border-[rgba(139,53,245,0.3)] bg-white dark:bg-[#101626] p-4 sm:p-5 flex flex-col justify-between space-y-4 shadow-xs dark:shadow-none transition-colors duration-200 motion-reduce:transition-none"
    >
      {/* Top Info */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-purple-200 bg-purple-50 text-purple-700 dark:border-[rgba(139,53,245,0.28)] dark:bg-[rgba(139,53,245,0.14)] dark:text-[#B66BFF] text-[10px] font-bold uppercase tracking-wider">
            {discountLabel}
          </span>
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${getCouponStatusBadgeClass(
              status
            )}`}
          >
            {status}
          </span>
        </div>

        {/* Monospace Coupon Code Box */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-[rgba(148,163,184,0.13)] dark:bg-[#090D19] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="font-mono text-sm font-bold text-slate-900 dark:text-[#F4F5FA] break-all select-all">
            {code}
          </span>
          <button
            type="button"
            onClick={() => onCopyCode(code)}
            aria-label={`Copy coupon code ${code}`}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-purple-600 hover:bg-purple-700 text-white transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            {isCopied ? (
              <>
                <Check className="w-3 h-3 text-emerald-200" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" aria-hidden="true" />
                <span>Copy Code</span>
              </>
            )}
          </button>
        </div>

        {(coupon.display_title || coupon.campaign_name) && (
          <p className="text-xs font-semibold text-slate-800 dark:text-[#F4F5FA] leading-snug">
            {coupon.display_title || coupon.campaign_name}
          </p>
        )}

        {/* Usage & Validity Metadata */}
        <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-[#9AA6BF]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Calendar className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-[#68758F]" aria-hidden="true" />
              <span className="truncate">{formatCouponValidity(coupon.starts_at, coupon.ends_at)}</span>
            </span>
            <span className="font-semibold text-slate-900 dark:text-[#F4F5FA] shrink-0 tabular-nums">
              {formatCouponUsage(coupon.times_redeemed, coupon.usage_limit)}
            </span>
          </div>

          {(coupon.usage_limit != null || coupon.per_user_limit != null) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-500 dark:text-[#68758F]">
              {coupon.usage_limit != null && <span>Total limit: {coupon.usage_limit}</span>}
              {coupon.per_user_limit != null && <span>Per user limit: {coupon.per_user_limit}</span>}
            </div>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="pt-3 border-t border-slate-200 dark:border-[rgba(148,163,184,0.1)] flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onViewDetails(coupon)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-[#9AA6BF] dark:hover:text-[#F4F5FA] transition-colors cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Details</span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onQuickShare(coupon)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#12182A] dark:text-[#F4F5FA] dark:hover:bg-[#182038] transition-colors cursor-pointer"
          >
            <MessageSquare className="w-3 h-3 text-emerald-600 dark:text-[#10C997]" aria-hidden="true" />
            <span>Quick Share</span>
          </button>

          <button
            type="button"
            onClick={() => onDetailedShare(coupon)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 dark:border-[rgba(139,53,245,0.28)] dark:bg-[rgba(139,53,245,0.14)] dark:text-[#B66BFF] dark:hover:bg-[rgba(139,53,245,0.24)] transition-colors cursor-pointer"
          >
            {isDetailedCopied ? (
              <Check className="w-3 h-3 text-emerald-500" aria-hidden="true" />
            ) : (
              <Mail className="w-3 h-3" aria-hidden="true" />
            )}
            <span>{isDetailedCopied ? "Copied" : "Detailed Message"}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
