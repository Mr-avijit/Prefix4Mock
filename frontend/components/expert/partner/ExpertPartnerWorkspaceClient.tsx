"use client";

import React from "react";
import { useRouter } from "next/navigation";
import PartnerDashboardView from "@/components/partner/dashboard/PartnerDashboardView";

export default function ExpertPartnerWorkspaceClient() {
  const router = useRouter();

  return (
    <PartnerDashboardView
      mode="expert_partner"
      onBackToExpert={() => router.push("/expert/dashboard")}
    />
  );
}
