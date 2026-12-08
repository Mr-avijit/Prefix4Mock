import React, { Suspense } from "react";
import PartnerWorkspaceBridgeClient from "@/components/partner/PartnerWorkspaceBridgeClient";
import { PartnerWorkspaceShellSkeleton } from "@/components/partner/overview/skeletons";

export const metadata = {
  title: "Partner Portal - Prefix4Mock",
  description: "Prefix4Mock Partner Portal for referral management and program configuration.",
};

export default function PartnerPortalPage() {
  return (
    <Suspense fallback={<PartnerWorkspaceShellSkeleton />}>
      <PartnerWorkspaceBridgeClient />
    </Suspense>
  );
}
