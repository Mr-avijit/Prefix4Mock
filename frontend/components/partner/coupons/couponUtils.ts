import type { PartnerCouponData } from "../dashboard/types";

export function resolveCouponCode(coupon: PartnerCouponData): string {
  return coupon.coupon_code || coupon.coupon_id;
}

export function formatCouponDiscount(coupon: PartnerCouponData): string {
  if (coupon.discount_type === "percentage" && coupon.discount_value != null) {
    return `${coupon.discount_value}% OFF`;
  }
  if (coupon.discount_value != null && Number(coupon.discount_value) > 0) {
    return `₹${(Number(coupon.discount_value) / 100).toFixed(2)} OFF`;
  }
  return "PROMO DISCOUNT";
}

export function formatCouponValidity(startsAt?: string | null, endsAt?: string | null): string {
  if (!startsAt && !endsAt) return "No expiry set";
  const startLabel = startsAt ? new Date(startsAt).toLocaleDateString() : "Active";
  const endLabel = endsAt ? new Date(endsAt).toLocaleDateString() : "No end date";
  return `${startLabel} – ${endLabel}`;
}

export function formatCouponUsage(timesRedeemed?: number, usageLimit?: number | null): string {
  if (typeof timesRedeemed !== "number" && usageLimit == null) {
    return "Usage unavailable";
  }
  const used = typeof timesRedeemed === "number" ? timesRedeemed : 0;
  return usageLimit != null ? `${used} / ${usageLimit} used` : `${used} redeemed`;
}

export function getCouponStatusBadgeClass(status?: string | null): string {
  const normalized = (status || "").toLowerCase().trim();
  if (normalized === "active") {
    return "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-[rgba(16,201,151,0.12)] dark:border-[rgba(16,201,151,0.3)] dark:text-[#10C997]";
  }
  if (normalized === "paused") {
    return "bg-amber-50 border-amber-200 text-amber-800 dark:bg-[rgba(231,169,39,0.12)] dark:border-[rgba(231,169,39,0.3)] dark:text-[#E7A927]";
  }
  if (normalized === "expired") {
    return "bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-400";
  }
  return "bg-slate-100 border-slate-200 text-slate-700 dark:bg-slate-500/10 dark:border-slate-500/30 dark:text-[#9AA6BF]";
}

export function buildDetailedCouponMessage(coupon: PartnerCouponData): string {
  const code = resolveCouponCode(coupon);
  const discountDesc =
    coupon.discount_type === "percentage" && coupon.discount_value != null
      ? `${coupon.discount_value}% discount`
      : coupon.discount_value
      ? `₹${(Number(coupon.discount_value) / 100).toFixed(2)} instant discount`
      : "exclusive student discount";

  return `Hi there!\n\nUse verified Prefix4Mock partner coupon code **${code}** at checkout to unlock ${discountDesc} on eligible mock test packages.\n\nHappy practicing and best of luck!`;
}
