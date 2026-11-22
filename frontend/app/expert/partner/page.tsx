import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import ExpertPartnerWorkspaceClient from "@/components/expert/partner/ExpertPartnerWorkspaceClient";

export const metadata = {
  title: "Partner Workspace - Expert Dashboard",
  description: "Manage referral coupons and partner configuration for verified educators.",
};

export default function ExpertPartnerPage() {
  return (
    <PageContainer>
      <ExpertPartnerWorkspaceClient />
    </PageContainer>
  );
}
