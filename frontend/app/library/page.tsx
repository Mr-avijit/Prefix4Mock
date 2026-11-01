import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import UserLibraryClient from "@/components/shared/library/UserLibraryClient";

export default function GeneralLibraryPage() {
  return (
    <PageContainer>
      <UserLibraryClient role="Public" />
    </PageContainer>
  );
}
