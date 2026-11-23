"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Tag,
  Sparkles,
  CheckCircle,
  X,
  Loader2,
  AlertCircle,
  Ticket,
} from "lucide-react";
import toast from "react-hot-toast";
import PublicCouponDiscoveryDrawer from "./PublicCouponDiscoveryDrawer";

export interface AppliedCouponState {
  code: string;
  discount: number;
  originalPrice?: number;
  finalTotal?: number;
}

interface CheckoutCouponSectionProps {
  planId?: string;
  planPrice?: number;
  appliedCoupon: AppliedCouponState | null;
  onApplySuccess: (coupon: AppliedCouponState) => void;
  onRemoveCoupon: () => void;
  disabled?: boolean;
}

export default function CheckoutCouponSection({
  planId,
  planPrice = 0,
  appliedCoupon,
  onApplySuccess,
  onRemoveCoupon,
  disabled = false,
}: CheckoutCouponSectionProps) {
  const [manualCode, setManualCode] = useState<string>("");
  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [publicOfferCount, setPublicOfferCount] = useState<number | null>(null);

  // Probe public offers count to give contextual hint on the "Browse Offers" button
  useEffect(() => {
    let isMounted = true;
    const checkPublicOffers = async () => {
      try {
        const qParams = new URLSearchParams();
        if (planId) qParams.set("planId", planId);
        const res = await fetch(`/api/subscription/coupons/public?${qParams.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        const count = Array.isArray(data.data?.coupons)
          ? data.data.coupons.length
          : Array.isArray(data.coupons)
          ? data.coupons.length
          : 0;
        if (isMounted) setPublicOfferCount(count);
      } catch (_) {
        // Non-blocking background probe
      }
    };
    checkPublicOffers();
    return () => {
      isMounted = false;
    };
  }, [planId]);

  // Execute authoritative coupon validation against backend
  const validateAndApply = async (codeToValidate: string): Promise<boolean> => {
    const cleanCode = codeToValidate.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMessage("Please enter a coupon code.");
      return false;
    }
    if (!planId) {
      setErrorMessage("Please select a valid subscription plan first.");
      return false;
    }

    setIsValidating(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/subscription/validate-coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          code: cleanCode,
          couponCode: cleanCode,
        }),
      });

      const json = await res.json();
      const resultData = json.data || json;

      if (!res.ok || !resultData?.valid) {
        const errorMsg =
          resultData?.message || json.message || "Invalid or ineligible coupon code.";
        setErrorMessage(errorMsg);
        toast.error(errorMsg);
        return false;
      }

      const discount = Number(
        resultData.pricing?.discount || resultData.discount || 0
      );
      const originalPrice = Number(
        resultData.pricing?.original_price || planPrice
      );
      const finalTotal = Number(
        resultData.pricing?.recalculated_total || Math.max(0, originalPrice - discount)
      );

      const appliedState: AppliedCouponState = {
        code: cleanCode,
        discount,
        originalPrice,
        finalTotal,
      };

      onApplySuccess(appliedState);
      setManualCode("");
      setErrorMessage(null);
      setIsDrawerOpen(false);
      toast.success(
        `Coupon "${cleanCode}" applied! You save ₹${discount.toFixed(2)}.`
      );
      return true;
    } catch (err: any) {
      const msg = err.message || "Failed to validate coupon. Please try again.";
      setErrorMessage(msg);
      toast.error(msg);
      return false;
    } finally {
      setIsValidating(false);
    }
  };

  const handleManualApply = async () => {
    await validateAndApply(manualCode);
  };

  const handleSelectFromDrawer = async (selectedCode: string) => {
    await validateAndApply(selectedCode);
  };

  return (
    <div className="space-y-3">
      {/* Label and Discovery Trigger */}
      <div className="flex items-center justify-between">
        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
          Promotional Coupon
        </label>
        <button
          type="button"
          onClick={() => setIsDrawerOpen(true)}
          disabled={disabled || isValidating}
          className="text-xs font-bold text-indigo-400 hover:text-indigo-300 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Sparkles size={13} className="text-amber-400 animate-pulse" />
          <span>
            {publicOfferCount !== null && publicOfferCount > 0
              ? `Browse Offers (${publicOfferCount})`
              : "Browse available offers"}
          </span>
        </button>
      </div>

      {/* State A: Coupon is Applied */}
      {appliedCoupon ? (
        <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-500/40 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-450 flex items-center justify-center shrink-0">
              <CheckCircle size={16} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-extrabold text-white tracking-wider bg-emerald-900/50 px-2 py-0.5 rounded-md border border-emerald-500/30">
                  {appliedCoupon.code}
                </span>
                <span className="text-[11px] font-bold text-emerald-450">
                  Applied!
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Discount savings:{" "}
                <strong className="text-emerald-450 font-bold">
                  −₹{appliedCoupon.discount.toFixed(2)}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="text-[11px] font-bold text-slate-400 hover:text-white underline cursor-pointer"
            >
              Change
            </button>
            <button
              type="button"
              onClick={onRemoveCoupon}
              disabled={disabled}
              title="Remove coupon"
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer border border-slate-800"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      ) : (
        /* State B: No Coupon Applied (Input Form) */
        <div className="space-y-2">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Tag
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                disabled={disabled || isValidating}
                value={manualCode}
                onChange={(e) => {
                  setManualCode(e.target.value.toUpperCase().replace(/\s+/g, ""));
                  setErrorMessage(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleManualApply();
                  }
                }}
                placeholder="Enter promo code"
                className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 font-mono tracking-wider transition-colors disabled:opacity-50"
              />
            </div>
            <button
              type="button"
              onClick={handleManualApply}
              disabled={!manualCode.trim() || isValidating || disabled}
              className="px-4 py-2.5 bg-indigo-650 hover:bg-indigo-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer disabled:cursor-not-allowed flex items-center gap-1.5 shrink-0"
            >
              {isValidating ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>Checking...</span>
                </>
              ) : (
                <span>Apply</span>
              )}
            </button>
          </div>

          {/* Validation Error Message */}
          {errorMessage && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-[11px] font-bold flex items-center gap-2 animate-in fade-in">
              <AlertCircle size={14} className="shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>
      )}

      {/* Slide-over Public Coupon Discovery Drawer */}
      <PublicCouponDiscoveryDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onSelectCoupon={handleSelectFromDrawer}
        planId={planId}
        currentPlanPrice={planPrice}
        appliedCouponCode={appliedCoupon?.code || null}
        isApplying={isValidating}
      />
    </div>
  );
}
