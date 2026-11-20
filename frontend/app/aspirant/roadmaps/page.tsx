import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import AspirantRoadmapsClient from "@/components/aspirant/roadmaps/AspirantRoadmapsClient";

export default function AspirantRoadmapsPage() {
  return (
    <PageContainer>
      <AspirantRoadmapsClient />
    </PageContainer>
  );
}
