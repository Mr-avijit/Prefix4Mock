import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import { StudentWalletView } from "@/components/student/wallet/StudentWalletView";

export default function StudentWalletPage() {
  return (
    <PageContainer>
      <StudentWalletView />
    </PageContainer>
  );
}
