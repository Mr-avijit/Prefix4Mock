import React, { Suspense } from "react";
import { Loader2 } from "lucide-react";
import PartnerWorkspaceBridgeClient from "@/components/partner/PartnerWorkspaceBridgeClient";

export const metadata = {
  title: "Partner Portal - Prefix4Mock",
  description: "Prefix4Mock Partner Portal for referral management and program configuration.",
};

export default function PartnerPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="w-6 h-6 text-purple-600 animate-spin" />
        </div>
      }
    >
      <PartnerWorkspaceBridgeClient />
    </Suspense>
  );
}
