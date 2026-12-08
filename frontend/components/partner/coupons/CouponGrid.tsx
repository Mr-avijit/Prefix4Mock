"use client";

import React from "react";
import CouponCard from "./CouponCard";
import type { PartnerCouponData } from "../dashboard/types";

interface CouponGridProps {
  coupons: PartnerCouponData[];
  copiedCode: string | null;
  copiedDetailedId: string | null;
  onCopyCode: (code: string) => void;
  onQuickShare: (coupon: PartnerCouponData) => void;
  onDetailedShare: (coupon: PartnerCouponData) => void;
  onViewDetails: (coupon: PartnerCouponData) => void;
}

export default function CouponGrid({
  coupons,
  copiedCode,
  copiedDetailedId,
  onCopyCode,
  onQuickShare,
  onDetailedShare,
  onViewDetails,
}: CouponGridProps) {
  return (
    <div
      aria-label="Assigned coupons grid"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      {coupons.map((coupon) => (
        <CouponCard
          key={coupon.id || coupon.coupon_id}
          coupon={coupon}
          copiedCode={copiedCode}
          copiedDetailedId={copiedDetailedId}
          onCopyCode={onCopyCode}
          onQuickShare={onQuickShare}
          onDetailedShare={onDetailedShare}
          onViewDetails={onViewDetails}
        />
      ))}
    </div>
  );
}
