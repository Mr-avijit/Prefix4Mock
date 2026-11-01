import React from "react";
import UserManagementPage from "@/components/admin/users/UserManagementPage";

export const metadata = {
  title: "User Management - Admin Dashboard",
  description: "Redesigned administrative control panel to manage Students, Aspirants, and Experts.",
};

export default function UsersAdminPage() {
  return <UserManagementPage />;
}
