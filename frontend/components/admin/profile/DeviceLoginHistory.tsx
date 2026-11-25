"use client";

import React from "react";
import DeviceLoginHistoryView, {
  SessionRecord,
} from "@/components/shared/DeviceLoginHistoryView";

export type { SessionRecord };

interface DeviceLoginHistoryProps {
  sessions: SessionRecord[];
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
  onRevokeSession?: (sessionId: string) => Promise<void>;
  onLogoutOtherDevices?: () => Promise<void>;
}

export default function DeviceLoginHistory({
  sessions,
  isLoading,
  error,
  onRetry,
  onRevokeSession,
  onLogoutOtherDevices,
}: DeviceLoginHistoryProps) {
  return (
    <DeviceLoginHistoryView
      sessions={sessions}
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      onRevokeSession={onRevokeSession}
      onLogoutOtherDevices={onLogoutOtherDevices}
      mode="all"
      title="Device & Login History"
      description="Active devices and chronological login activity recorded for your administrator account."
    />
  );
}
