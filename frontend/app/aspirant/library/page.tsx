import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import AspirantLibraryClient from "@/components/aspirant/library/AspirantLibraryClient";

export default function AspirantLibraryPage() {
  return (
    <PageContainer>
      <AspirantLibraryClient />
    </PageContainer>
  );
}
