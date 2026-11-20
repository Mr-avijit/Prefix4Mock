import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import AdminWalletView from "@/components/admin/wallet/AdminWalletView";

export const metadata = {
  title: "Unified Wallet & Treasury Management - Admin Dashboard",
  description: "Master administrative oversight for user balances, contributor rewards, financial ledger operations, and manual balance adjustments.",
};

export default function AdminWalletPage() {
  return (
    <PageContainer>
      <div className="mb-4">
        <Link
          href="/admin/more"
          className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary/80 hover:bg-secondary rounded-xl transition-all border border-border"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>← Back to More Modules</span>
        </Link>
      </div>
      <AdminWalletView />
    </PageContainer>
  );
}
