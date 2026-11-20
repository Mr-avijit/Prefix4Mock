"use client";

import React from "react";
import ThemeToggle from "./ThemeToggle";
import Notifications from "./Notifications";
import Help from "./Help";
import UserProfileMenu from "./UserProfileMenu";
import DashboardWalletWidget from "./DashboardWalletWidget";

interface HeaderActionsProps {
  role: string;
}

export default function HeaderActions({ role }: HeaderActionsProps) {
  return (
    <div className="flex items-center gap-2 select-none">
      <DashboardWalletWidget role={role} />
      <div className="w-[1px] h-4 bg-border/30 mx-0.5 shrink-0" />
      <ThemeToggle />
      <Notifications />
      <Help role={role} />
      <div className="w-[1px] h-4 bg-border/30 mx-0.5 shrink-0" />
      <UserProfileMenu />
    </div>
  );
}
