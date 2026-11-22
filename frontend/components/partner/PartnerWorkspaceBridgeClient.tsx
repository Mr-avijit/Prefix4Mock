"use client";

import React from "react";
import PartnerDashboardView from "./dashboard/PartnerDashboardView";

export default function PartnerWorkspaceBridgeClient() {
  return <PartnerDashboardView mode="partner_only" />;
}
