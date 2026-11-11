import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import MocksHubClient from "@/components/dashboard/student/mock/MocksHubClient";

export default function AspirantMocksPage() {
  return (
    <PageContainer>
      <MocksHubClient role="aspirant" />
    </PageContainer>
  );
}

