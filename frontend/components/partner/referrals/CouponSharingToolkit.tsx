"use client";

import React, { useState } from "react";
import { Share2, Send, MessageSquare, Mail, Copy, Check, Info, Ticket } from "lucide-react";
import CouponSharingEmptyState from "./CouponSharingEmptyState";
import type { PartnerCouponData } from "../dashboard/types";

interface CouponSharingToolkitProps {
  coupons: PartnerCouponData[];
  copiedCode: string | null;
  onCopyCode: (code: string) => void;
  onNativeShare: (coupon: PartnerCouponData) => void;
  onCopyTemplate: (text: string, templateKey: string) => Promise<void>;
}

function getDiscountDescription(coupon: PartnerCouponData): string {
  if (coupon.discount_type === "percentage" && coupon.discount_value != null) {
    return `${coupon.discount_value}% discount`;
  }
  if (coupon.discount_value) {
    return `₹${(Number(coupon.discount_value) / 100).toFixed(2)} instant discount`;
  }
  return "exclusive student discount";
}

export default function CouponSharingToolkit({
  coupons,
  copiedCode,
  onCopyCode,
  onNativeShare,
  onCopyTemplate,
}: CouponSharingToolkitProps) {
  const [selectedCouponId, setSelectedCouponId] = useState<string>(
    coupons[0]?.coupon_id || coupons[0]?.id || ""
  );
  const [copiedTemplateKey, setCopiedTemplateKey] = useState<string | null>(null);

  const selectedCoupon =
    coupons.find((c) => (c.coupon_id || c.id) === selectedCouponId) || coupons[0] || null;

  const handleCopyBlock = async (text: string, key: string) => {
    await onCopyTemplate(text, key);
    setCopiedTemplateKey(key);
    setTimeout(() => setCopiedTemplateKey(null), 2000);
  };

  return (
    <section
      aria-label="Coupon Promotional Sharing Toolkit"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-5 shadow-xs dark:shadow-none"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            aria-hidden="true"
            className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF] flex items-center justify-center shrink-0"
          >
            <Share2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA] leading-snug">
              Coupon Promotional Sharing Toolkit
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
              Share verified promotional messages with prospective students. Candidates redeem
              assigned codes during checkout.
            </p>
          </div>
        </div>

        {selectedCoupon && (
          <button
            type="button"
            onClick={() => onNativeShare(selectedCoupon)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#8B35F5] hover:bg-[#7A28E2] transition-colors cursor-pointer shrink-0 self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Share Selected Code</span>
          </button>
        )}
      </div>

      {/* Empty or Assigned Coupons Content */}
      {!selectedCoupon ? (
        <CouponSharingEmptyState />
      ) : (
        <div className="space-y-4">
          {/* Active Coupon Summary & Selector Bar */}
          <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-slate-50/70 dark:bg-[#0D1322] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Ticket className="w-4 h-4 text-purple-600 dark:text-[#B66BFF] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-900 dark:text-[#F4F5FA] font-mono break-all">
                  {selectedCoupon.coupon_code || selectedCoupon.coupon_id}
                </span>
                <span className="text-[11px] text-slate-600 dark:text-[#9AA6BF] ml-2">
                  ({getDiscountDescription(selectedCoupon)})
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {coupons.length > 1 && (
                <select
                  aria-label="Select assigned coupon"
                  value={selectedCouponId}
                  onChange={(e) => setSelectedCouponId(e.target.value)}
                  className="px-3 py-1.5 text-xs font-mono font-semibold rounded-xl border border-slate-200 bg-white text-purple-700 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#12182A] dark:text-[#B66BFF] focus:outline-none focus:ring-2 focus:ring-purple-500/40 cursor-pointer"
                >
                  {coupons.map((c) => {
                    const id = c.coupon_id || c.id;
                    const cCode = c.coupon_code || id;
                    return (
                      <option key={id} value={id}>
                        {cCode} • {getDiscountDescription(c)}
                      </option>
                    );
                  })}
                </select>
              )}

              <button
                type="button"
                onClick={() => onCopyCode(selectedCoupon.coupon_code || selectedCoupon.coupon_id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 dark:border-[rgba(139,53,245,0.28)] dark:bg-[rgba(139,53,245,0.14)] dark:text-[#F4F5FA] dark:hover:bg-[rgba(139,53,245,0.25)] text-xs font-semibold transition-colors cursor-pointer"
              >
                {copiedCode === (selectedCoupon.coupon_code || selectedCoupon.coupon_id) ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                    <span>Code Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Ready-to-Share Message Templates */}
          {(() => {
            const code = selectedCoupon.coupon_code || selectedCoupon.coupon_id;
            const discountLabel = getDiscountDescription(selectedCoupon);
            const shortMessage = `🎓 Prepare smarter with Prefix4Mock! Use my partner coupon code *${code}* during checkout to get ${discountLabel} on mock test packages.`;
            const detailedMessage = `Hi there!\n\nI'm partnering with Prefix4Mock to help you prepare effectively for your competitive exams.\n\nUse promotional code **${code}** at checkout to unlock ${discountLabel} across all eligible test series and practice modules.\n\nHappy practicing and best of luck!`;

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Short Chat Template */}
                <div className="rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-slate-50/70 dark:bg-[#0D1322] p-4 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <MessageSquare
                          className="w-4 h-4 text-emerald-600 dark:text-[#10C997]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs font-bold text-slate-900 dark:text-[#F4F5FA] uppercase tracking-wider">
                          Quick Share (Chat / Social)
                        </h3>
                      </div>
                      <span className="text-[10px] font-medium text-slate-500 dark:text-[#68758F]">
                        WhatsApp • Telegram
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-white dark:bg-[#090D19] border border-slate-200 dark:border-[rgba(148,163,184,0.12)] text-xs text-slate-700 dark:text-[#F4F5FA] font-mono leading-relaxed select-all break-words">
                      {shortMessage}
                    </div>
                  </div>
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => handleCopyBlock(shortMessage, "short")}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#12182A] dark:text-[#F4F5FA] dark:hover:bg-[#182038] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {copiedTemplateKey === "short" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-purple-600 dark:text-[#B66BFF]" aria-hidden="true" />
                      )}
                      <span>{copiedTemplateKey === "short" ? "Copied" : "Copy Template"}</span>
                    </button>
                  </div>
                </div>

                {/* Detailed Email / Forum Template */}
                <div className="rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] bg-slate-50/70 dark:bg-[#0D1322] p-4 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Mail
                          className="w-4 h-4 text-sky-600 dark:text-[#38BDF8]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs font-bold text-slate-900 dark:text-[#F4F5FA] uppercase tracking-wider">
                          Detailed Message (Email / Forum)
                        </h3>
                      </div>
                      <span className="text-[10px] font-medium text-slate-500 dark:text-[#68758F]">
                        Email • Blog
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-white dark:bg-[#090D19] border border-slate-200 dark:border-[rgba(148,163,184,0.12)] text-xs text-slate-700 dark:text-[#F4F5FA] font-mono leading-relaxed select-all whitespace-pre-line max-h-36 overflow-y-auto break-words">
                      {detailedMessage}
                    </div>
                  </div>
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => handleCopyBlock(detailedMessage, "detailed")}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-[rgba(148,163,184,0.18)] dark:bg-[#12182A] dark:text-[#F4F5FA] dark:hover:bg-[#182038] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {copiedTemplateKey === "detailed" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-purple-600 dark:text-[#B66BFF]" aria-hidden="true" />
                      )}
                      <span>{copiedTemplateKey === "detailed" ? "Copied" : "Copy Template"}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="rounded-xl border border-purple-200 bg-purple-50/70 dark:border-[rgba(139,53,245,0.24)] dark:bg-[rgba(139,53,245,0.08)] p-3.5 flex items-start gap-2.5 text-xs">
            <Info
              className="w-4 h-4 text-purple-600 dark:text-[#B66BFF] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="text-slate-700 dark:text-[#9AA6BF] leading-relaxed">
              <strong className="font-semibold text-slate-900 dark:text-[#F4F5FA]">
                Coupon Assignment Policy:
              </strong>{" "}
              Promotional coupons are provisioned exclusively by platform administrators. Share
              only codes assigned to your profile.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
