"use client";

import React from "react";
import { Copy, Check, MessageSquare, Mail, Eye } from "lucide-react";
import type { PartnerCouponData } from "../dashboard/types";
import {
  resolveCouponCode,
  formatCouponDiscount,
  formatCouponValidity,
  formatCouponUsage,
  getCouponStatusBadgeClass,
} from "./couponUtils";

interface CouponListProps {
  coupons: PartnerCouponData[];
  copiedCode: string | null;
  copiedDetailedId: string | null;
  onCopyCode: (code: string) => void;
  onQuickShare: (coupon: PartnerCouponData) => void;
  onDetailedShare: (coupon: PartnerCouponData) => void;
  onViewDetails: (coupon: PartnerCouponData) => void;
}

export default function CouponList({
  coupons,
  copiedCode,
  copiedDetailedId,
  onCopyCode,
  onQuickShare,
  onDetailedShare,
  onViewDetails,
}: CouponListProps) {
  return (
    <div
      aria-label="Assigned coupons list view"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] overflow-hidden shadow-xs dark:shadow-none"
    >
      {/* Desktop / Tablet Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-[#0B101D] border-b border-slate-200 dark:border-[rgba(148,163,184,0.12)] text-[11px] font-bold text-slate-500 dark:text-[#68758F] uppercase tracking-wider">
            <tr>
              <th className="px-4 py-3">Coupon Code</th>
              <th className="px-4 py-3">Discount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Validity</th>
              <th className="px-4 py-3">Usage / Limit</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-[rgba(148,163,184,0.1)]">
            {coupons.map((coupon) => {
              const code = resolveCouponCode(coupon);
              const idKey = coupon.id || coupon.coupon_id;
              const isCopied = copiedCode === code;
              const isDetailedCopied = copiedDetailedId === idKey;
              const status = coupon.coupon_status || "active";

              return (
                <tr
                  key={idKey}
                  className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
                >
                  <td className="px-4 py-3">
                    <div className="font-mono font-bold text-slate-900 dark:text-[#F4F5FA]">
                      {code}
                    </div>
                    {(coupon.display_title || coupon.campaign_name) && (
                      <div className="text-[11px] text-slate-500 dark:text-[#9AA6BF]">
                        {coupon.display_title || coupon.campaign_name}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold text-purple-700 dark:text-[#B66BFF]">
                    {formatCouponDiscount(coupon)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${getCouponStatusBadgeClass(
                        status
                      )}`}
                    >
                      {status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-[#9AA6BF]">
                    {formatCouponValidity(coupon.starts_at, coupon.ends_at)}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-[#F4F5FA] tabular-nums">
                    {formatCouponUsage(coupon.times_redeemed, coupon.usage_limit)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onCopyCode(code)}
                        title="Copy Code"
                        aria-label={`Copy coupon code ${code}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#12182A] dark:text-[#F4F5FA] dark:hover:bg-[#182038] text-[11px] font-semibold cursor-pointer"
                      >
                        {isCopied ? (
                          <Check className="w-3 h-3 text-emerald-500" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{isCopied ? "Copied" : "Copy"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onQuickShare(coupon)}
                        title="Quick Share"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#12182A] dark:text-[#F4F5FA] dark:hover:bg-[#182038] text-[11px] font-semibold cursor-pointer"
                      >
                        <MessageSquare className="w-3 h-3 text-emerald-500" aria-hidden="true" />
                        <span>Quick Share</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDetailedShare(coupon)}
                        title="Detailed Message"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 dark:border-[rgba(139,53,245,0.28)] dark:bg-[rgba(139,53,245,0.14)] dark:text-[#B66BFF] dark:hover:bg-[rgba(139,53,245,0.24)] text-[11px] font-semibold cursor-pointer"
                      >
                        {isDetailedCopied ? (
                          <Check className="w-3 h-3 text-emerald-500" aria-hidden="true" />
                        ) : (
                          <Mail className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{isDetailedCopied ? "Copied" : "Detailed"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewDetails(coupon)}
                        aria-label={`View details for ${code}`}
                        className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#12182A] dark:text-[#9AA6BF] dark:hover:text-[#F4F5FA] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Compact List (<768px) */}
      <div className="md:hidden divide-y divide-slate-200 dark:divide-[rgba(148,163,184,0.1)]">
        {coupons.map((coupon) => {
          const code = resolveCouponCode(coupon);
          const idKey = coupon.id || coupon.coupon_id;
          const isCopied = copiedCode === code;
          const status = coupon.coupon_status || "active";

          return (
            <div key={idKey} className="p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-slate-900 dark:text-[#F4F5FA] break-all">
                  {code}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider shrink-0 ${getCouponStatusBadgeClass(
                    status
                  )}`}
                >
                  {status}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-[#9AA6BF]">
                <span className="font-semibold text-purple-700 dark:text-[#B66BFF]">
                  {formatCouponDiscount(coupon)}
                </span>
                <span className="tabular-nums">
                  {formatCouponUsage(coupon.times_redeemed, coupon.usage_limit)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => onCopyCode(code)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-600 text-white text-[11px] font-semibold cursor-pointer"
                >
                  {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{isCopied ? "Copied" : "Copy Code"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onQuickShare(coupon)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-800 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#12182A] dark:text-[#F4F5FA] text-[11px] font-semibold cursor-pointer"
                >
                  <span>Quick Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDetailedShare(coupon)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-purple-200 bg-purple-50 text-purple-700 dark:border-[rgba(139,53,245,0.28)] dark:bg-[rgba(139,53,245,0.14)] dark:text-[#B66BFF] text-[11px] font-semibold cursor-pointer"
                >
                  <span>Detailed Message</span>
                </button>
                <button
                  type="button"
                  onClick={() => onViewDetails(coupon)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 dark:border-[rgba(148,163,184,0.18)] dark:text-[#9AA6BF] text-[11px] font-semibold cursor-pointer"
                >
                  <span>Details</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
