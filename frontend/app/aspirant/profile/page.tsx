import React, { Suspense } from "react";
import type { Metadata } from "next";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import AspirantProfileClient from "@/components/dashboard/aspirant/AspirantProfileClient";

export const metadata: Metadata = {
  title: "Profile | Aspirant Dashboard",
  description: "Manage your competitive targets, preparation strategy, and preferences.",
};

export default function AspirantProfilePage() {
  return (
    <PageContainer>
      <Suspense
        fallback={
          <div className="max-w-6xl mx-auto space-y-6 animate-pulse p-4 sm:p-6 lg:p-8">
            <div className="h-44 bg-slate-200 dark:bg-slate-800 rounded-3xl" />
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-4">
              <div className="h-16 bg-slate-100 dark:bg-slate-800/50 rounded-xl" />
              <div className="h-16 bg-slate-100 dark:bg-slate-800/50 rounded-xl" />
              <div className="h-16 bg-slate-100 dark:bg-slate-800/50 rounded-xl" />
              <div className="h-16 bg-slate-100 dark:bg-slate-800/50 rounded-xl" />
              <div className="h-16 bg-slate-100 dark:bg-slate-800/50 rounded-xl" />
              <div className="h-16 bg-slate-100 dark:bg-slate-800/50 rounded-xl" />
            </div>
            <div className="flex gap-6">
              <div className="w-64 h-80 bg-slate-200 dark:bg-slate-800 rounded-2xl hidden lg:block shrink-0" />
              <div className="flex-1 h-96 bg-slate-100 dark:bg-slate-800/30 rounded-3xl" />
            </div>
          </div>
        }
      >
        <AspirantProfileClient />
      </Suspense>
    </PageContainer>
  );
}
