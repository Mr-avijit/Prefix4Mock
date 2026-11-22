"use client";

import React, { useState } from "react";
import {
  Share2,
  Copy,
  Check,
  Tag,
  Ticket,
  Sparkles,
  MessageSquare,
  Mail,
  Info,
  ShieldCheck,
  Send,
} from "lucide-react";
import toast from "react-hot-toast";
import { PartnerProfileData, PartnerCouponData } from "./types";

interface PartnerReferralsTabProps {
  partner: PartnerProfileData | null;
  coupons: PartnerCouponData[];
  onCopyCode: (code: string) => void;
  onCopyMessage: (coupon: PartnerCouponData) => void;
  onNativeShare: (coupon: PartnerCouponData) => void;
  copiedCode: string | null;
}

export default function PartnerReferralsTab({
  partner,
  coupons,
  onCopyCode,
  onCopyMessage,
  onNativeShare,
  copiedCode,
}: PartnerReferralsTabProps) {
  const [selectedCouponId, setSelectedCouponId] = useState<string>(
    coupons[0]?.coupon_id || coupons[0]?.id || ""
  );

  const selectedCoupon =
    coupons.find((c) => (c.coupon_id || c.id) === selectedCouponId) || coupons[0] || null;

  const code = selectedCoupon ? selectedCoupon.coupon_code || selectedCoupon.coupon_id : "DISCOUNT10";
  const discountLabel = selectedCoupon
    ? selectedCoupon.discount_type === "percentage"
      ? `${selectedCoupon.discount_value}% discount`
      : selectedCoupon.discount_value
      ? `₹${(selectedCoupon.discount_value / 100).toFixed(2)} instant discount`
      : "exclusive student discount"
    : "special discount";

  // Pre-formatted messages
  const shortMessage = `🎓 Prepare smarter with Prefix4Mock! Use my partner coupon code *${code}* during checkout to get ${discountLabel} on mock test packages.`;
  const detailedMessage = `Hi there!\n\nI'm partnering with Prefix4Mock to help you prepare effectively for your competitive exams.\n\nUse promotional code **${code}** at checkout to unlock ${discountLabel} across all eligible test series and practice modules.\n\nHappy practicing and best of luck!`;

  const [copiedTemplate, setCopiedTemplate] = useState<string | null>(null);

  const handleCopyText = async (text: string, templateKey: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand("copy");
        textArea.remove();
      }
      setCopiedTemplate(templateKey);
      toast.success("Promotional text copied!");
      setTimeout(() => setCopiedTemplate(null), 2000);
    } catch {
      toast.error("Failed to copy message.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Referral Tools Overview Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-purple-500/10 via-indigo-500/5 to-transparent border border-purple-500/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30">
            <Share2 className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">
              Promotional Sharing Toolkit
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
              Equip your prospective students and candidates with verified promotional messages. Candidates redeem these codes directly during platform enrollment.
            </p>
          </div>
        </div>

        {selectedCoupon && (
          <div className="flex items-center gap-2 self-stretch sm:self-auto justify-between sm:justify-end">
            <button
              type="button"
              onClick={() => onNativeShare(selectedCoupon)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition-all shadow-md cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Share Selected Code</span>
            </button>
          </div>
        )}
      </div>

      {coupons.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-border rounded-2xl bg-card space-y-3">
          <Ticket className="w-10 h-10 text-muted-foreground/40 mx-auto" />
          <h3 className="text-sm font-bold text-foreground">No coupons available for sharing</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            Once platform administration assigns promotional discount coupons to your partner profile, your ready-to-share message templates will appear here.
          </p>
        </div>
      ) : (
        <>
          {/* Coupon Selector Dropdown if multiple coupons */}
          {coupons.length > 1 && (
            <div className="p-4 rounded-xl border border-border bg-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
              <span className="text-xs font-bold text-foreground">
                Select Active Coupon Asset:
              </span>
              <select
                value={selectedCouponId}
                onChange={(e) => setSelectedCouponId(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono font-bold rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 text-purple-600 dark:text-purple-400 cursor-pointer"
              >
                {coupons.map((c) => (
                  <option key={c.id || c.coupon_id} value={c.coupon_id || c.id}>
                    {c.coupon_code || c.coupon_id} &bull;{" "}
                    {c.discount_type === "percentage"
                      ? `${c.discount_value}% off`
                      : `₹${(Number(c.discount_value || 0) / 100).toFixed(2)} off`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Share Message Templates Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Template 1: Short Social Message */}
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                      Quick Share (Chat / Social)
                    </h3>
                  </div>
                  <span className="text-[10px] font-semibold text-muted-foreground">
                    WhatsApp &bull; Telegram &bull; SMS
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-muted/40 border border-border text-xs text-foreground font-mono leading-relaxed select-all">
                  {shortMessage}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => handleCopyText(shortMessage, "short")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-foreground bg-secondary hover:bg-muted rounded-xl transition-all border border-border cursor-pointer shadow-xs"
                >
                  {copiedTemplate === "short" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-purple-600" />
                  )}
                  <span>{copiedTemplate === "short" ? "Copied" : "Copy Template"}</span>
                </button>
              </div>
            </div>

            {/* Template 2: Detailed Email / Forum Message */}
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                      Detailed Message (Email / Forum)
                    </h3>
                  </div>
                  <span className="text-[10px] font-semibold text-muted-foreground">
                    Email &bull; Forum &bull; Blog
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-muted/40 border border-border text-xs text-foreground font-mono leading-relaxed select-all whitespace-pre-line max-h-36 overflow-y-auto">
                  {detailedMessage}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => handleCopyText(detailedMessage, "detailed")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-foreground bg-secondary hover:bg-muted rounded-xl transition-all border border-border cursor-pointer shadow-xs"
                >
                  {copiedTemplate === "detailed" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-purple-600" />
                  )}
                  <span>{copiedTemplate === "detailed" ? "Copied" : "Copy Template"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Transparent Attribution Notice */}
          <div className="p-4 rounded-xl bg-purple-500/5 border border-purple-500/20 flex items-start gap-3">
            <Info className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Referral Attribution Policy:</strong> Coupon discount application is fully operational for students at checkout. Real-time affiliate earnings tracking, conversion statistics, and automated order reconciliation will be enabled when platform revenue attribution is deployed in the live environment.
            </div>
          </div>
        </>
      )}
    </div>
  );
}
