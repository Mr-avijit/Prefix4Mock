import React, { Suspense } from "react";
import type { Metadata } from "next";
import AdminProfileClient from "@/components/admin/profile/AdminProfileClient";

export const metadata: Metadata = {
  title: "Profile | Prefix4Mock Admin",
  description: "Manage your account information and security activity.",
};

export default function AdminProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto space-y-6 animate-pulse">
          <div className="w-48 h-8 bg-slate-200 dark:bg-slate-800 rounded-xl" />
          <div className="w-96 h-4 bg-slate-200 dark:bg-slate-800 rounded-lg" />
          <div className="h-96 bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800" />
        </div>
      }
    >
      <AdminProfileClient />
    </Suspense>
  );
}
