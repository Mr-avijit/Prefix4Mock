"use client";

import React from "react";
import CouponCardSkeleton from "./CouponCardSkeleton";

export default function CouponListSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading assigned coupons list"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      <span className="sr-only">Loading assigned promotional coupons</span>
      <CouponCardSkeleton />
      <CouponCardSkeleton />
      <CouponCardSkeleton />
    </section>
  );
}
