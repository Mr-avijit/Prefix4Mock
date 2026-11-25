"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/components/shared/AuthProvider";
import ProfileSidebar, { type ProfileTab } from "./ProfileSidebar";
import MyInfoCard, { type AdminProfileData } from "./MyInfoCard";
import DeviceLoginHistory, { type SessionRecord } from "./DeviceLoginHistory";
import AuthenticationMethodCard from "./AuthenticationMethodCard";
import toast from "react-hot-toast";

export default function AdminProfileClient() {
  const { refreshSession } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // Tab state synced with URL search parameter ?tab=info|sessions|auth
  const rawTab = searchParams.get("tab");
  const activeTab: ProfileTab =
    rawTab === "sessions" || rawTab === "auth" ? rawTab : "info";

  const handleTabChange = (newTab: ProfileTab) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", newTab);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const [profileData, setProfileData] = useState<AdminProfileData | null>(null);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const [isSessionsLoading, setIsSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    setIsProfileLoading(true);
    try {
      const res = await fetch("/api/profile");
      const data = await res.json();
      if (res.ok && (data.success || data.profile || data.data)) {
        const payload = data.data || data;
        const prof = payload.profile || payload;
        setProfileData(prof);
      } else {
        toast.error(data.error || "Failed to load admin profile");
      }
    } catch {
      toast.error("An error occurred while loading profile information");
    } finally {
      setIsProfileLoading(false);
    }
  }, []);

  const fetchSessions = useCallback(async () => {
    setIsSessionsLoading(true);
    setSessionsError(null);
    try {
      const res = await fetch("/api/profile/sessions");
      const data = await res.json();
      if (res.ok && data.success) {
        setSessions(data.sessions || []);
      } else {
        setSessionsError(data.error || "Failed to load device sessions.");
      }
    } catch {
      setSessionsError("Network connection error loading sessions.");
    } finally {
      setIsSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
    fetchSessions();
  }, [fetchProfile, fetchSessions]);

  const handleProfileUpdated = async () => {
    await fetchProfile();
    await refreshSession();
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const res = await fetch(`/api/profile/sessions?id=${sessionId}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Device session revoked.");
        fetchSessions();
      } else {
        toast.error("Failed to revoke session.");
      }
    } catch {
      toast.error("Network error revoking session.");
    }
  };

  const handleLogoutOtherDevices = async () => {
    try {
      const res = await fetch("/api/profile/sessions?all_others=true", { method: "DELETE" });
      const data = await res.json();
      if (res.ok && data.success !== false) {
        toast.success("Logged out from all other devices.");
        fetchSessions();
      } else {
        toast.error(data.error || "Failed to log out other devices.");
      }
    } catch {
      toast.error("Failed to log out other devices.");
    }
  };

  return (
    <div className="w-full min-w-0 max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-5 pb-6 sm:pb-8">
      {/* Page Header (Hierarchy: Title 28–30px, Subtitle 14–15px with proper margin) */}
      <div className="space-y-1.5 pb-2">
        <h1 className="text-2xl sm:text-[28px] lg:text-[32px] font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
          Profile
        </h1>
        <p className="text-xs sm:text-[14px] text-slate-500 dark:text-slate-400 font-medium">
          Manage your account information and security activity.
        </p>
      </div>

      {/* 2-Column Desktop / Responsive Profile Shell with generous gap & padding */}
      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
        {/* Left: Secondary Profile Navigation Sidebar */}
        <ProfileSidebar
          activeTab={activeTab}
          onTabChange={handleTabChange}
          accountStatus={profileData?.account_status || "ACTIVE"}
        />

        {/* Right: Dynamic Content Panel (Renders ONLY active tab) */}
        <main className="flex-1 w-full min-w-0">
          {/* TAB 1: MY INFO */}
          {activeTab === "info" && (
            <section aria-labelledby="section-my-info" className="animate-fade-in">
              {isProfileLoading ? (
                <div className="rounded-2xl bg-white/70 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 p-6 sm:p-8 animate-pulse space-y-6">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-slate-200 dark:bg-slate-800" />
                    <div className="space-y-2">
                      <div className="w-40 h-5 bg-slate-200 dark:bg-slate-800 rounded" />
                      <div className="w-24 h-4 bg-slate-200 dark:bg-slate-800 rounded" />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
                    <div className="h-16 bg-slate-100 dark:bg-slate-800/50 rounded-xl" />
                    <div className="h-16 bg-slate-100 dark:bg-slate-800/50 rounded-xl" />
                    <div className="h-16 bg-slate-100 dark:bg-slate-800/50 rounded-xl" />
                  </div>
                </div>
              ) : profileData ? (
                <MyInfoCard
                  profile={profileData}
                  onProfileUpdated={handleProfileUpdated}
                />
              ) : (
                <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-sm font-semibold">
                  Failed to load profile information. Please refresh the page.
                </div>
              )}
            </section>
          )}

          {/* TAB 2: DEVICE & LOGIN HISTORY */}
          {activeTab === "sessions" && (
            <section aria-labelledby="section-device-history" className="animate-fade-in">
              <DeviceLoginHistory
                sessions={sessions}
                isLoading={isSessionsLoading}
                error={sessionsError}
                onRetry={fetchSessions}
                onRevokeSession={handleRevokeSession}
                onLogoutOtherDevices={handleLogoutOtherDevices}
              />
            </section>
          )}

          {/* TAB 3: AUTHENTICATION METHOD */}
          {activeTab === "auth" && (
            <section aria-labelledby="section-auth-method" className="animate-fade-in">
              {!isProfileLoading && profileData ? (
                <AuthenticationMethodCard
                  authProvider={profileData.auth_provider}
                  authProviderLabel={profileData.auth_provider_label}
                  email={profileData.email}
                />
              ) : (
                <div className="h-44 rounded-2xl bg-slate-100 dark:bg-slate-900/50 animate-pulse border border-slate-200 dark:border-slate-800" />
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
