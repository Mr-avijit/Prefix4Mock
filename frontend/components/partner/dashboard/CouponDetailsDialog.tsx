"use client";

import React from "react";
import {
  X,
  Ticket,
  Copy,
  Check,
  Tag,
  Calendar,
  Percent,
  Clock,
  ShieldCheck,
  Share2,
  Info,
} from "lucide-react";
import { PartnerCouponData } from "./types";

interface CouponDetailsDialogProps {
  coupon: PartnerCouponData | null;
  isOpen: boolean;
  onClose: () => void;
  onCopyCode: (code: string) => void;
  onCopyMessage: (coupon: PartnerCouponData) => void;
  copiedCode: string | null;
}

export default function CouponDetailsDialog({
  coupon,
  isOpen,
  onClose,
  onCopyCode,
  onCopyMessage,
  copiedCode,
}: CouponDetailsDialogProps) {
  if (!isOpen || !coupon) return null;

  const code = coupon.coupon_code || coupon.coupon_id;
  const isCopied = copiedCode === code;
  const discountText =
    coupon.discount_type === "percentage"
      ? `${coupon.discount_value}% Discount`
      : coupon.discount_value
      ? `₹${(coupon.discount_value / 100).toFixed(2)} Off`
      : "Special Promotional Discount";

  const status = coupon.coupon_status || "active";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="coupon-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/40">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <h2 id="coupon-dialog-title" className="text-base font-bold text-foreground">
                Coupon Specification
              </h2>
              <p className="text-xs text-muted-foreground">
                Verified platform promotional asset details.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto max-h-[75vh]">
          {/* Coupon Code Hero */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-purple-500/10 via-indigo-500/5 to-transparent border border-purple-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                Promotional Code
              </span>
              <span className="font-mono text-lg font-black text-purple-600 dark:text-purple-400">
                {code}
              </span>
              {(coupon.display_title || coupon.campaign_name) && (
                <span className="block text-xs text-muted-foreground mt-0.5">
                  {coupon.display_title || coupon.campaign_name}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onCopyCode(code)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-lg transition-all cursor-pointer shadow-xs"
            >
              {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{isCopied ? "Copied!" : "Copy Code"}</span>
            </button>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl border border-border bg-muted/20 space-y-1">
              <span className="text-muted-foreground text-[11px] block">Discount Value</span>
              <span className="font-bold text-foreground">{discountText}</span>
            </div>

            <div className="p-3 rounded-xl border border-border bg-muted/20 space-y-1">
              <span className="text-muted-foreground text-[11px] block">Status</span>
              <span className="font-bold uppercase text-[11px] text-emerald-600 dark:text-emerald-400">
                {status}
              </span>
            </div>

            <div className="p-3 rounded-xl border border-border bg-muted/20 space-y-1">
              <span className="text-muted-foreground text-[11px] block">Redemptions & Limit</span>
              <span className="font-semibold text-foreground">
                {typeof coupon.times_redeemed === "number" ? `${coupon.times_redeemed} used` : "0 used"}
                {coupon.usage_limit ? ` / ${coupon.usage_limit} max` : " (No cap)"}
              </span>
            </div>

            <div className="p-3 rounded-xl border border-border bg-muted/20 space-y-1">
              <span className="text-muted-foreground text-[11px] block">Per-User Limit</span>
              <span className="font-semibold text-foreground">
                {coupon.per_user_limit ? `${coupon.per_user_limit} per student` : "1 per student"}
              </span>
            </div>

            <div className="col-span-2 p-3 rounded-xl border border-border bg-muted/20 space-y-1">
              <span className="text-muted-foreground text-[11px] block">Validity Window</span>
              <span className="font-semibold text-foreground">
                {coupon.starts_at || coupon.ends_at
                  ? `${coupon.starts_at ? new Date(coupon.starts_at).toLocaleDateString() : "Immediate"} – ${
                      coupon.ends_at ? new Date(coupon.ends_at).toLocaleDateString() : "No end date"
                    }`
                  : "Active while coupon status remains active"}
              </span>
            </div>

            {(coupon.minimum_order_value !== undefined && coupon.minimum_order_value !== null) ||
            (coupon.max_discount !== undefined && coupon.max_discount !== null) ? (
              <div className="col-span-2 p-3 rounded-xl border border-border bg-muted/20 space-y-1">
                <span className="text-muted-foreground text-[11px] block">Checkout Constraints</span>
                <span className="font-semibold text-foreground">
                  {coupon.minimum_order_value
                    ? `Min order ₹${Number(coupon.minimum_order_value).toFixed(2)}`
                    : "No min order"}
                  {coupon.max_discount
                    ? ` • Max discount ₹${Number(coupon.max_discount).toFixed(2)}`
                    : ""}
                </span>
              </div>
            ) : null}

            <div className="col-span-2 p-3 rounded-xl border border-border bg-muted/20 space-y-1">
              <span className="text-muted-foreground text-[11px] block">Assigned to Partner</span>
              <span className="font-semibold text-foreground">
                {coupon.assigned_at
                  ? new Date(coupon.assigned_at).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })
                  : "Verified Assignment"}
              </span>
            </div>
          </div>

          {/* How Students Redeem Notice */}
          <div className="p-3.5 rounded-xl bg-secondary/50 border border-border flex items-start gap-3">
            <Info className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Student Redemption Guide:</strong> Students apply this coupon code at checkout when enrolling in test mock packages or subscription plans. The discount is applied immediately.
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/30">
          <button
            type="button"
            onClick={() => onCopyMessage(coupon)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-foreground bg-secondary hover:bg-muted rounded-xl transition-all border border-border cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 text-purple-600" />
            <span>Copy Promo Message</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-all cursor-pointer border border-border"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
