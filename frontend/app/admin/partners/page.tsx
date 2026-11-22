import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import PartnerManagementClient from "@/components/admin/partners/PartnerManagementClient";

export const metadata = {
  title: "Partner Management & Revenue Sharing - Admin Dashboard",
  description: "Manage partner designations, revenue share percentages, assigned coupons, and partner lifecycles.",
};

export default function AdminPartnersPage() {
  return (
    <PageContainer>
      <PartnerManagementClient />
    </PageContainer>
  );
}
