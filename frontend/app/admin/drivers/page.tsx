import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import DriverManagementClient from "@/components/admin/drivers/DriverManagementClient";

export const metadata = {
  title: "Driver Registry Control - Admin Dashboard",
  description: "Configure active application service drivers, storage options, payments, queue adapters, and AI engines.",
};

export default function AdminDriversPage() {
  return (
    <PageContainer>
      <DriverManagementClient />
    </PageContainer>
  );
}
