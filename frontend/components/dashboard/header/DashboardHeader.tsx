"use client";

import React from "react";
import { Menu } from "lucide-react";
import Breadcrumb from "./Breadcrumb";
import GlobalSearch from "./GlobalSearch";
import HeaderActions from "./HeaderActions";
import { UserWallet } from "@/lib/services/wallet.service";

interface DashboardHeaderProps {
  role: string;
  onMobileMenuOpen: () => void;
  initialWallet?: UserWallet | null;
}

export default function DashboardHeader({
  role,
  onMobileMenuOpen,
  initialWallet = null,
}: DashboardHeaderProps) {
  const isPartnerRole = role.toLowerCase() === "partner";

  return (
    <header className="h-16 border border-border/85 bg-surface/85 backdrop-blur-md shadow-sm rounded-xl px-4 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-20 transition-all duration-300">
      {/* Mobile / Tablet Layout Left: Hamburger + Breadcrumb */}
      <div className="flex items-center gap-2 lg:hidden min-w-0">
        <button
          type="button"
          onClick={onMobileMenuOpen}
          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900/60 transition-colors cursor-pointer shrink-0"
          aria-label="Open mobile menu"
        >
          <Menu size={20} />
        </button>
        <Breadcrumb role={role} />
      </div>

      {/* Desktop Layout Left: Breadcrumb */}
      <div className="hidden lg:flex items-center min-w-0">
        <Breadcrumb role={role} />
      </div>

      {/* Desktop Layout Center: Global Search */}
      <div className="hidden lg:flex flex-1 items-center justify-center px-4">
        <GlobalSearch
          placeholder={isPartnerRole ? "Search workspace..." : "Search database..."}
        />
      </div>

      {/* Right: Actions */}
      <div className="shrink-0 flex items-center">
        <HeaderActions role={role} initialWallet={initialWallet} />
      </div>
    </header>
  );
}
