import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import CouponManagementClient from "@/components/admin/coupons/CouponManagementClient";

export const metadata = {
  title: "Coupon Management - Admin Dashboard",
  description: "Create and edit platform discount codes and promotion limits.",
};

export default function AdminCouponsPage() {
  return (
    <PageContainer>
      <CouponManagementClient />
    </PageContainer>
  );
}
