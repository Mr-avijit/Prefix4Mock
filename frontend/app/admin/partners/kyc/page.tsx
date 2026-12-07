import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import AdminPartnerKycClient from "@/components/admin/partners/kyc/AdminPartnerKycClient";

export const metadata = {
  title: "Partner KYC Queue (Read-Only) - Admin Dashboard",
  description:
    "Read-only Admin KYC queue and masked payout profile inspection console protected by PAYOUT_KYC_VIEW.",
};

export default function AdminPartnersKycPage() {
  return (
    <PageContainer>
      <AdminPartnerKycClient />
    </PageContainer>
  );
}
