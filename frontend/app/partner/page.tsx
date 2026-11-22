import React from "react";
import PartnerWorkspaceBridgeClient from "@/components/partner/PartnerWorkspaceBridgeClient";

export const metadata = {
  title: "Partner Portal - Prefix4Mock",
  description: "Prefix4Mock Partner Portal for referral management and program configuration.",
};

export default function PartnerPortalPage() {
  return (
    <div className="min-h-screen bg-background">
      <PartnerWorkspaceBridgeClient />
    </div>
  );
}
