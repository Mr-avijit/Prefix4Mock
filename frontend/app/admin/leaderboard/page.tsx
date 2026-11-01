import React from "react";
import PlatformRankingsPage from "@/components/admin/leaderboard/PlatformRankingsPage";

export const metadata = {
  title: "Platform Rankings - Admin Dashboard",
  description: "Monitor and manage student and expert academic rankings and logs.",
};

export default function AdminLeaderboardPage() {
  return <PlatformRankingsPage />;
}
