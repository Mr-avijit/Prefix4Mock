// frontend/app/expert/billing/page.tsx
import React from "react";
import UserSubscriptionPortal from "@/components/subscription/UserSubscriptionPortal";
import PageContainer from "@/components/dashboard/layout/PageContainer";

export const metadata = {
  title: "Faculty Subscriptions & Licensing | Prefix4Mock",
  description: "Manage your expert faculty authoring plan, monthly mock allowances, and control room privileges.",
};

export default function ExpertBillingPage() {
  return (
    <PageContainer>
      <div className="space-y-6 w-full">
        <UserSubscriptionPortal role="expert" />
      </div>
    </PageContainer>
  );
}

