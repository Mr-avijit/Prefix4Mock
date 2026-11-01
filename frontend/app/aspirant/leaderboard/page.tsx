import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import LeaderboardClient from "@/components/dashboard/leaderboard/LeaderboardClient";

export default function AspirantLeaderboardPage() {
  return (
    <PageContainer>
      <LeaderboardClient role="aspirant" />
    </PageContainer>
  );
}
