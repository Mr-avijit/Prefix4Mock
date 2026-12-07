import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import AdminSystemSettingsClient from "@/components/admin/system/AdminSystemSettingsClient";

export const metadata = {
  title: "System Settings - Admin Dashboard",
  description: "Platform diagnostics and administrative configuration controls.",
};

export default function AdminSystemSettingsPage() {
  return (
    <PageContainer>
      <AdminSystemSettingsClient />
    </PageContainer>
  );
}
