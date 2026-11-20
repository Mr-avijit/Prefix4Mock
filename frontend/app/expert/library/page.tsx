import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import ExpertLibraryClient from "@/components/expert/library/ExpertLibraryClient";

export default function ExpertLibraryPage() {
  return (
    <PageContainer>
      <ExpertLibraryClient />
    </PageContainer>
  );
}
