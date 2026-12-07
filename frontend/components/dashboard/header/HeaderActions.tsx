"use client";

import React from "react";
import ThemeToggle from "./ThemeToggle";
import Notifications from "./Notifications";
import Help from "./Help";
import UserProfileMenu from "./UserProfileMenu";
import DashboardWalletWidget from "./DashboardWalletWidget";
import { UserWallet } from "@/lib/services/wallet.service";

interface HeaderActionsProps {
  role: string;
  initialWallet?: UserWallet | null;
}

export default function HeaderActions({ role, initialWallet = null }: HeaderActionsProps) {
  const normalizedRole = role.toLowerCase();
  const isPartnerShell = role.toLowerCase() === "partner";
  const showBeneficiaryWallet =
    normalizedRole === "student" ||
    normalizedRole === "aspirant" ||
    normalizedRole === "expert";

  return (
    <div className="flex items-center gap-2 select-none">
      {!isPartnerShell && (
        showBeneficiaryWallet && (
          <>
            <DashboardWalletWidget role={role} initialWallet={initialWallet} />
            <div className="w-[1px] h-4 bg-border/30 mx-0.5 shrink-0" />
          </>
        )
      )}
      <ThemeToggle />
      <Notifications />
      <Help role={role} />
      <div className="w-[1px] h-4 bg-border/30 mx-0.5 shrink-0" />
      <UserProfileMenu />
    </div>
  );
}
