import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import MocksHubClient from "@/components/dashboard/student/mock/MocksHubClient";

export default function StudentMocksPage() {
  return (
    <PageContainer>
      <MocksHubClient />
    </PageContainer>
  );
}