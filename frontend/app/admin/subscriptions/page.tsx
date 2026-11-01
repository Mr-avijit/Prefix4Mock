import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import SubscriptionManagementClient from "@/components/admin/subscriptions/SubscriptionManagementClient";

export const metadata = {
  title: "Subscription Plan Control - Admin Dashboard",
  description: "Configure billing access rules, plans, pricing tiers, and entitlements.",
};

export default function AdminSubscriptionsPage() {
  return (
    <PageContainer>
      <SubscriptionManagementClient />
    </PageContainer>
  );
}
