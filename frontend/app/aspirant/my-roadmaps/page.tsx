import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import AspirantRoadmapsClient from "@/components/aspirant/roadmaps/AspirantRoadmapsClient";

export default function AspirantMyRoadmapsPage() {
  return (
    <PageContainer>
      <AspirantRoadmapsClient />
    </PageContainer>
  );
}
