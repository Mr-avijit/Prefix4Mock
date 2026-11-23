"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  X,
  Ticket,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Calendar,
  AlertCircle,
  Tag,
  Percent,
  CheckCircle2,
  RefreshCw,
  Info,
  ShieldCheck,
  Grid,
  CreditCard,
} from "lucide-react";
import toast from "react-hot-toast";

export interface PublicCouponItem {
  code: string;
  discount_type: "percentage" | "fixed_amount";
  discount_value: number;
  max_discount: number | null;
  minimum_order_value: number | null;
  display_title: string | null;
  display_description: string | null;
  campaign_name: string | null;
  ends_at: string | null;
}

interface PublicCouponDiscoveryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectCoupon: (code: string) => Promise<void> | void;
  planId?: string;
  currentPlanPrice?: number;
  appliedCouponCode?: string | null;
  isApplying?: boolean;
}

export default function PublicCouponDiscoveryDrawer({
  isOpen,
  onClose,
  onSelectCoupon,
  planId,
  currentPlanPrice,
  appliedCouponCode,
  isApplying = false,
}: PublicCouponDiscoveryDrawerProps) {
  const [coupons, setCoupons] = useState<PublicCouponItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [viewMode, setViewMode] = useState<"carousel" | "list">("carousel");
  const [applyingCode, setApplyingCode] = useState<string | null>(null);

  // Fetch verified public coupons from backend proxy
  const fetchPublicCoupons = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qParams = new URLSearchParams();
      if (planId) qParams.set("planId", planId);

      const res = await fetch(`/api/subscription/coupons/public?${qParams.toString()}`);
      if (!res.ok) {
        throw new Error("Unable to retrieve public promotional offers.");
      }
      const data = await res.json();
      const list: PublicCouponItem[] = Array.isArray(data.data?.coupons)
        ? data.data.coupons
        : Array.isArray(data.coupons)
        ? data.coupons
        : [];

      setCoupons(list);
      setCurrentIndex(0);
    } catch (err: any) {
      console.error("[PublicCouponDiscoveryDrawer] Failed to fetch coupons:", err);
      setError(err?.message || "Failed to load public offers. Please check your connection.");
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    if (isOpen) {
      fetchPublicCoupons();
    }
  }, [isOpen, fetchPublicCoupons]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === "Escape") onClose();
      if (viewMode === "carousel" && coupons.length > 1) {
        if (e.key === "ArrowLeft") handlePrev();
        if (e.key === "ArrowRight") handleNext();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, viewMode, coupons.length, onClose]);

  const handleCopyCode = (code: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    toast.success(`Coupon code "${code}" copied to clipboard!`);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  const handleApply = async (code: string) => {
    if (isApplying || applyingCode) return;
    setApplyingCode(code);
    try {
      await onSelectCoupon(code);
    } finally {
      setApplyingCode(null);
    }
  };

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev === 0 ? coupons.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev === coupons.length - 1 ? 0 : prev + 1));
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="available-offers-title"
      className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/80 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
    >
      {/* Click outside backdrop to close */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Slide-over Drawer Container */}
      <div className="relative w-full max-w-lg h-full bg-[#0b1320] border-l border-slate-850 shadow-2xl flex flex-col z-10 text-slate-100 overflow-hidden animate-in slide-in-from-right duration-300">
        {/* Drawer Header */}
        <div className="p-5 border-b border-slate-800/80 flex items-center justify-between bg-[#0e1726]/80 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
              <Sparkles size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 id="available-offers-title" className="text-base font-extrabold text-white">
                  Available Offers
                </h3>
                {coupons.length > 0 && !loading && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                    {coupons.length} {coupons.length === 1 ? "offer" : "offers"}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Browse eligible promotional offers & save on your subscription.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {coupons.length > 1 && (
              <button
                type="button"
                onClick={() => setViewMode(viewMode === "carousel" ? "list" : "carousel")}
                title={viewMode === "carousel" ? "Switch to list view" : "Switch to carousel view"}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer text-xs flex items-center gap-1 font-bold"
              >
                {viewMode === "carousel" ? <Grid size={15} /> : <Ticket size={15} />}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close offers drawer"
              className="w-8 h-8 rounded-xl bg-slate-850 hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* 1. Loading State */}
          {loading && (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="p-5 rounded-2xl bg-[#111a24]/60 border border-slate-800/60 animate-pulse space-y-3"
                >
                  <div className="flex justify-between items-start">
                    <div className="h-6 w-24 bg-slate-800 rounded-md" />
                    <div className="h-5 w-16 bg-slate-800 rounded-md" />
                  </div>
                  <div className="h-4 w-3/4 bg-slate-800 rounded-md" />
                  <div className="h-3 w-1/2 bg-slate-800 rounded-md" />
                  <div className="pt-2 flex justify-between items-center border-t border-slate-850">
                    <div className="h-8 w-28 bg-slate-800 rounded-lg" />
                    <div className="h-8 w-20 bg-slate-800 rounded-lg" />
                  </div>
                </div>
              ))}
              <div className="py-6 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                <RefreshCw size={16} className="animate-spin text-indigo-400" />
                <span>Checking available public coupons...</span>
              </div>
            </div>
          )}

          {/* 2. Error State with Retry */}
          {!loading && error && (
            <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-center space-y-3 my-6">
              <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
                <AlertCircle size={24} />
              </div>
              <h4 className="text-sm font-bold text-rose-300">Unable to Load Offers</h4>
              <p className="text-xs text-rose-200/80 max-w-sm mx-auto">{error}</p>
              <button
                type="button"
                onClick={fetchPublicCoupons}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>Try Again</span>
              </button>
            </div>
          )}

          {/* 3. Empty State */}
          {!loading && !error && coupons.length === 0 && (
            <div className="p-8 rounded-3xl bg-[#111a24]/40 border border-slate-800/50 text-center space-y-4 my-8">
              <div className="w-16 h-16 rounded-2xl bg-slate-850 text-slate-400 flex items-center justify-center mx-auto">
                <Ticket size={28} />
              </div>
              <div>
                <h4 className="text-base font-bold text-white">No Public Offers Available</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto leading-relaxed">
                  Currently, there are no public offers available for the selected plan. You can still apply a promo code manually if you have one.
                </p>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 bg-indigo-650 hover:bg-indigo-600 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
                >
                  Enter Code Manually
                </button>
              </div>
            </div>
          )}

          {/* 4. Carousel View */}
          {!loading && !error && coupons.length > 0 && viewMode === "carousel" && (
            <div className="space-y-4">
              {/* Carousel Navigation Bar (when > 1 offer) */}
              {coupons.length > 1 && (
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-slate-400">
                    Offer {currentIndex + 1} of {coupons.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handlePrev}
                      aria-label="Previous coupon offer"
                      className="p-1.5 rounded-lg bg-slate-850 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    {coupons.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setCurrentIndex(idx)}
                        aria-label={`Go to offer ${idx + 1}`}
                        className={`w-2 h-2 rounded-full transition-all cursor-pointer ${
                          idx === currentIndex
                            ? "w-6 bg-indigo-500"
                            : "bg-slate-700 hover:bg-slate-600"
                        }`}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={handleNext}
                      aria-label="Next coupon offer"
                      className="p-1.5 rounded-lg bg-slate-850 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              )}

              {/* Single Active Carousel Card */}
              <div className="transition-all duration-300 transform">
                <CouponOfferCard
                  coupon={coupons[currentIndex]}
                  isApplied={appliedCouponCode === coupons[currentIndex].code}
                  isApplying={isApplying || applyingCode === coupons[currentIndex].code}
                  onApply={() => handleApply(coupons[currentIndex].code)}
                  onCopy={(e) => handleCopyCode(coupons[currentIndex].code, e)}
                  isCopied={copiedCode === coupons[currentIndex].code}
                  currentPlanPrice={currentPlanPrice}
                />
              </div>

              {/* Carousel Secondary Tip */}
              {coupons.length > 1 && (
                <div className="text-center pt-2">
                  <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
                    <Info size={12} className="text-indigo-400" />
                    <span>Use left/right arrows to browse all {coupons.length} available offers</span>
                  </p>
                </div>
              )}
            </div>
          )}

          {/* 5. List / Grid View */}
          {!loading && !error && coupons.length > 0 && viewMode === "list" && (
            <div className="space-y-4">
              {coupons.map((c) => (
                <CouponOfferCard
                  key={c.code}
                  coupon={c}
                  isApplied={appliedCouponCode === c.code}
                  isApplying={isApplying || applyingCode === c.code}
                  onApply={() => handleApply(c.code)}
                  onCopy={(e) => handleCopyCode(c.code, e)}
                  isCopied={copiedCode === c.code}
                  currentPlanPrice={currentPlanPrice}
                />
              ))}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div className="p-4 border-t border-slate-850 bg-[#0e1726]/90 backdrop-blur-md flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-450" />
            <span className="text-[11px]">Authoritative checkout discount validation</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 text-xs font-bold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Subcomponent: Individual Coupon Offer Card
// ─────────────────────────────────────────────────────────────────────────────
interface CouponOfferCardProps {
  coupon: PublicCouponItem;
  isApplied: boolean;
  isApplying: boolean;
  onApply: () => void;
  onCopy: (e: React.MouseEvent) => void;
  isCopied: boolean;
  currentPlanPrice?: number;
}

function CouponOfferCard({
  coupon,
  isApplied,
  isApplying,
  onApply,
  onCopy,
  isCopied,
  currentPlanPrice,
}: CouponOfferCardProps) {
  // Format discount headline
  const discountLabel =
    coupon.discount_type === "percentage"
      ? `${coupon.discount_value}% OFF`
      : `₹${coupon.discount_value} FLAT OFF`;

  // Check if minimum purchase requirement is met if plan price is provided
  const minOrderMet =
    !coupon.minimum_order_value ||
    !currentPlanPrice ||
    currentPlanPrice >= coupon.minimum_order_value;

  // Format expiry date
  const expiryFormatted = useMemo(() => {
    if (!coupon.ends_at) return null;
    const date = new Date(coupon.ends_at);
    const diffMs = date.getTime() - Date.now();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) return "Expires today";
    if (diffDays === 1) return "Expires tomorrow";
    if (diffDays <= 7) return `Expires in ${diffDays} days`;
    return `Valid until ${date.toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}`;
  }, [coupon.ends_at]);

  return (
    <div
      className={`relative rounded-2xl border transition-all duration-200 overflow-hidden ${
        isApplied
          ? "bg-emerald-950/20 border-emerald-500/40 shadow-lg shadow-emerald-500/5 ring-1 ring-emerald-500/20"
          : "bg-[#111a24]/70 hover:bg-[#111a24] border-slate-800 hover:border-slate-700 shadow-md"
      }`}
    >
      {/* Decorative colored accent top bar */}
      <div
        className={`h-1.5 w-full ${
          isApplied
            ? "bg-gradient-to-r from-emerald-500 to-teal-400"
            : "bg-gradient-to-r from-indigo-500 to-purple-500"
        }`}
      />

      <div className="p-5 space-y-3">
        {/* Top row: Discount Badge & Campaign Tag */}
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xl font-black text-white tracking-tight">
                {discountLabel}
              </span>
              {coupon.campaign_name && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  {coupon.campaign_name}
                </span>
              )}
            </div>
            <h4 className="text-xs font-bold text-slate-200">
              {coupon.display_title || `Special discount on subscription plans`}
            </h4>
          </div>

          {/* Applied Status or Public Badge */}
          {isApplied ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-450 border border-emerald-500/30">
              <CheckCircle2 size={11} />
              Applied
            </span>
          ) : (
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
              Public Offer
            </span>
          )}
        </div>

        {/* Display Description */}
        {coupon.display_description && (
          <p className="text-xs text-slate-400 leading-relaxed">
            {coupon.display_description}
          </p>
        )}

        {/* Requirements & Terms Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-300">
          {coupon.max_discount && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/80 text-slate-300 border border-slate-750">
              <Tag size={10} className="text-indigo-400" />
              <span>Max savings: ₹{coupon.max_discount}</span>
            </span>
          )}

          {coupon.minimum_order_value && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${
                minOrderMet
                  ? "bg-slate-800/80 text-slate-300 border-slate-750"
                  : "bg-amber-500/10 text-amber-300 border-amber-500/20 font-bold"
              }`}
            >
              <CreditCard size={10} className="text-amber-400" />
              <span>Min. Order: ₹{coupon.minimum_order_value}</span>
            </span>
          )}

          {expiryFormatted && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/80 text-slate-400 border border-slate-750">
              <Calendar size={10} className="text-slate-400" />
              <span>{expiryFormatted}</span>
            </span>
          )}
        </div>

        {/* Action Row: Coupon Code Snippet + Apply CTA */}
        <div className="pt-3 border-t border-slate-800/60 flex items-center justify-between gap-3">
          {/* Coupon Code Monospace Badge with copy button */}
          <div className="flex items-center gap-1.5 bg-slate-950/80 px-2.5 py-1.5 rounded-xl border border-dashed border-slate-700 hover:border-indigo-500/50 transition-colors">
            <span className="font-mono text-xs font-bold text-indigo-300 tracking-wider">
              {coupon.code}
            </span>
            <button
              type="button"
              onClick={onCopy}
              title="Copy coupon code"
              className="p-1 rounded text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              {isCopied ? <Check size={12} className="text-emerald-450" /> : <Copy size={12} />}
            </button>
          </div>

          {/* Apply Button */}
          {isApplied ? (
            <button
              type="button"
              disabled
              className="px-4 py-2 bg-emerald-500/20 text-emerald-450 rounded-xl text-xs font-bold border border-emerald-500/30 flex items-center gap-1.5 cursor-default"
            >
              <Check size={13} />
              <span>Applied</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onApply}
              disabled={isApplying || !minOrderMet}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                minOrderMet
                  ? "bg-indigo-650 hover:bg-indigo-600 text-white"
                  : "bg-slate-800 text-slate-400 border border-slate-700"
              }`}
            >
              {isApplying ? (
                <>
                  <RefreshCw size={13} className="animate-spin" />
                  <span>Applying...</span>
                </>
              ) : (
                <>
                  <span>Apply Offer</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Warning if order minimum is not met */}
        {!minOrderMet && (
          <p className="text-[10px] text-amber-400/90 flex items-center gap-1 mt-1 font-semibold">
            <AlertCircle size={10} />
            <span>Plan price is below the ₹{coupon.minimum_order_value} minimum required.</span>
          </p>
        )}
      </div>
    </div>
  );
}
