// frontend/app/aspirant/billing/page.tsx
import React from "react";
import UserSubscriptionPortal from "@/components/subscription/UserSubscriptionPortal";
import PageContainer from "@/components/dashboard/layout/PageContainer";

export const metadata = {
  title: "My Subscriptions & Trial | Prefix4Mock",
  description: "Manage your aspirant trial quotas, multi-exam pass, assessment usage history, and tax invoices.",
};

export default function AspirantBillingPage() {
  return (
    <PageContainer>
      <div className="space-y-6 w-full">
        <UserSubscriptionPortal role="aspirant" />
      </div>
    </PageContainer>
  );
}
