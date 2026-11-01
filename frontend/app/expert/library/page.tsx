import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import UserLibraryClient from "@/components/shared/library/UserLibraryClient";

export default function ExpertLibraryPage() {
  return (
    <PageContainer>
      <UserLibraryClient role="Expert" />
    </PageContainer>
  );
}
