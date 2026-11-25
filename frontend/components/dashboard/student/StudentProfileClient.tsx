"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import {
  User, Shield, Palette, Bell, History, Laptop, CreditCard, Award,
  FileText, ShieldCheck, Mail, Phone, Calendar, Clock, MapPin,
  GraduationCap, Edit3, Sparkles, LogOut, CheckCircle2, ChevronRight, Lock, Check
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "@/components/shared/AuthProvider";
import { useTheme } from "@/components/shared/ThemeProvider";
import EditStudentProfileModal from "./EditStudentProfileModal";
import ProfileSkeleton from "@/components/dashboard/shared/ProfileSkeleton";
import DeviceLoginHistoryView from "@/components/shared/DeviceLoginHistoryView";
import { GuardianConsentCard } from "@/components/dashboard/guardian/GuardianConsentCard";

export default function StudentProfileClient() {
  const { refreshSession } = useAuth();
  const { theme, setTheme } = useTheme();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // Tab state synced with URL search parameter ?tab=
  const currentTab = searchParams.get("tab") || "profile";
  const handleTabChange = (newTab: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", newTab);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState<any>({
    mocksTaken: 0,
    avgScore: 0,
    timeSpent: "0 hrs",
    xpPoints: 0,
    streakDays: 0,
    targetScore: 85,
  });
  const [sessions, setSessions] = useState<any[]>([]);
  const [recentAttempts, setRecentAttempts] = useState<any[]>([]);
  
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [isSessionsLoading, setIsSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Preference Settings (Local State Toggles)
  const [notifCompletion, setNotifCompletion] = useState(true);
  const [notifReports, setNotifReports] = useState(true);
  const [notifNews, setNotifNews] = useState(false);
  const [privacyLeaderboard, setPrivacyLeaderboard] = useState(true);
  const [privacyMetrics, setPrivacyMetrics] = useState(true);

  const fetchProfile = useCallback(async () => {
    setIsProfileLoading(true);
    try {
      const res = await fetch("/api/profile");
      const json = await res.json();
      if (res.ok && (json.success || json.status === "success" || json.profile || json.data)) {
        const payload = json.data || json;
        const prof = payload.profile || payload;
        const user = payload.user || {};
        const roleProf = payload.roleProfile || payload.student_profile || prof.student_profile || {};
        const combined = {
          ...prof,
          id: prof.id || user.id || "",
          email: prof.email || user.email || "",
          phone: prof.phone || user.phone || "",
          member_since: prof.member_since || user.created_at || prof.created_at || new Date().toISOString(),
          account_status: prof.account_status || user.account_status || "ACTIVE",
          full_name: prof.full_name || prof.display_name || [prof.first_name, prof.last_name].filter(Boolean).join(" ") || "Student",
          student_profile: roleProf,
        };
        setProfile(combined);
      } else {
        toast.error(json.error || "Failed to load profile");
      }
    } catch {
      toast.error("An error occurred while loading profile information");
    } finally {
      setIsProfileLoading(false);
    }
  }, []);

  const fetchStats = useCallback(async () => {
    setIsStatsLoading(true);
    try {
      const res = await fetch("/api/student/dashboard/summary");
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.stats) setStats(data.stats);
        if (data.chartData) setRecentAttempts(data.chartData);
      }
    } catch {
      console.error("Error loading student stats");
    } finally {
      setIsStatsLoading(false);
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
        setSessionsError(data.error || "Failed to load session records");
        setSessions([]);
      }
    } catch (err: any) {
      setSessionsError(err.message || "Failed to connect to session service");
      setSessions([]);
    } finally {
      setIsSessionsLoading(false);
    }
  }, []);

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const res = await fetch(`/api/profile/sessions?id=${sessionId}`, { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        toast.success("Session revoked successfully");
        fetchSessions();
      } else {
        toast.error(data.error || "Failed to revoke session");
      }
    } catch {
      toast.error("Failed to revoke session");
    }
  };

  const handleLogoutOtherDevices = async () => {
    try {
      const res = await fetch("/api/profile/sessions?all_others=true", { method: "DELETE" });
      const data = await res.json();
      if (res.ok) {
        toast.success("All other sessions revoked successfully");
        fetchSessions();
      } else {
        toast.error(data.error || "Failed to revoke sessions");
      }
    } catch {
      toast.error("Failed to revoke other sessions");
    }
  };

  useEffect(() => {
    fetchProfile();
    fetchStats();
    fetchSessions();
  }, [fetchProfile, fetchStats, fetchSessions]);

  const handleProfileUpdated = async () => {
    await fetchProfile();
    await refreshSession();
  };

  const getProfileStrength = () => {
    if (!profile) return 0;
    let score = 0;
    if (profile.display_name || profile.full_name) score += 20;
    if (profile.avatar_url) score += 20;
    if (profile.phone) score += 20;
    if (profile.gender && profile.date_of_birth) score += 20;
    if (profile.student_profile?.school_name && profile.student_profile?.class_id) score += 20;
    return score;
  };

  const strength = getProfileStrength();

  // Mapping sidebar items
  const menuItems = [
    { id: "profile", label: "My Profile", icon: User, group: "Account" },
    { id: "security", label: "Account Security", icon: Shield, group: "Account" },
    { id: "appearance", label: "Display & Appearance", icon: Palette, group: "Account" },
    { id: "notifications", label: "Notifications", icon: Bell, group: "Account" },
    { id: "login-history", label: "Login History", icon: History, group: "Sessions" },
    { id: "device-manager", label: "Device Manager", icon: Laptop, group: "Sessions" },
    { id: "subscription", label: "Subscription", icon: CreditCard, group: "Billing" },
    { id: "achievements", label: "Achievements", icon: Award, group: "Progress" },
    { id: "certificates", label: "Certificates", icon: FileText, group: "Progress" },
    { id: "privacy", label: "Privacy Settings", icon: Lock, group: "Progress" },
    { id: "activity", label: "Recent Activity", icon: History, group: "Progress" },
  ];

  if (isProfileLoading && !profile) {
    return <ProfileSkeleton />;
  }

  return (
    <div className="w-full space-y-6 pb-16">
      {/* ── 1. Hero Profile Banner with premium gradients ── */}
      {profile ? (
        <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1329] p-6 sm:p-8 shadow-xl">
          {/* Gradients backdrop */}
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-r from-indigo-500/5 via-violet-500/2 to-transparent" />
          <div className="absolute top-0 left-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl -z-10 pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row items-center md:items-start justify-between gap-6">
            {/* Avatar + Main identity row */}
            <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
              {/* Avatar Ring */}
              <div className="relative group/avatar shrink-0">
                <div className={`w-20 h-20 rounded-2xl overflow-hidden border-2 border-white dark:border-slate-800 shadow-lg ring-4 ring-indigo-500/20 group-hover/avatar:ring-indigo-500/40 transition-all duration-300 flex items-center justify-center text-white bg-indigo-650 font-bold text-2xl`}>
                  {profile.avatar_url ? (
                    <img src={profile.avatar_url} alt="Profile Photo" className="w-full h-full object-cover" />
                  ) : (
                    <span>{profile.full_name?.slice(0, 2).toUpperCase()}</span>
                  )}
                </div>
                <button
                  onClick={() => setIsEditModalOpen(true)}
                  className="absolute inset-0 rounded-2xl bg-black/60 opacity-0 group-hover/avatar:opacity-100 transition-opacity duration-300 flex flex-col items-center justify-center text-white text-[9px] font-bold gap-1 cursor-pointer"
                >
                  <Edit3 size={14} />
                  <span>Update</span>
                </button>
              </div>

              {/* Identity details */}
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-tight truncate">
                    {profile.full_name}
                  </h3>
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 size={10} />
                    Verified
                  </span>
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-550/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400">
                    <Sparkles size={10} className="fill-current" />
                    {profile.student_profile?.classes?.name || "Student"}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  {profile.student_profile?.school_name || "Institution not configured"}
                </p>

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 text-[10px] text-slate-450 dark:text-slate-500 font-semibold pt-1">
                  <span className="flex items-center gap-1">
                    <Calendar size={12} />
                    Joined {new Date(profile.member_since).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock size={12} />
                    ID: {profile.id.slice(0, 8)}...
                  </span>
                </div>
              </div>
            </div>

            {/* Profile Strength Meter */}
            <div className="w-full sm:w-60 bg-slate-50 dark:bg-slate-900/50 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-4 backdrop-blur-sm shadow-sm shrink-0">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider">Profile Strength</span>
                <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">{strength}%</span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden mb-2.5">
                <div
                  className="bg-gradient-to-r from-indigo-500 to-indigo-600 h-full rounded-full transition-all duration-700"
                  style={{ width: `${strength}%` }}
                />
              </div>
              <div className="space-y-1 text-[10px] font-semibold text-slate-500">
                <div className="flex items-center gap-1.5">
                  <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-white ${profile.phone ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-800"}`}>
                    <Check size={9} strokeWidth={3} />
                  </span>
                  <span>Contact Information</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-white ${profile.student_profile?.school_name ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-800"}`}>
                    <Check size={9} strokeWidth={3} />
                  </span>
                  <span>Academic Targets Set</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-sm font-semibold">
          Error loading profile information.
        </div>
      )}

      {/* ── 2. Quick Stats Row ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: "Mocks Taken", value: stats.mocksTaken, icon: FileText, color: "text-blue-500" },
          { label: "Avg Score", value: `${stats.avgScore}%`, icon: Sparkles, color: "text-indigo-500" },
          { label: "Study Streak", value: `${stats.streakDays} Days`, icon: Award, color: "text-amber-500" },
          { label: "XP Points", value: stats.xpPoints, icon: Sparkles, color: "text-emerald-500" },
          { label: "Target Score", value: `${stats.targetScore}%`, icon: User, color: "text-violet-500" },
          { label: "Status", value: profile?.account_status || "ACTIVE", icon: ShieldCheck, color: "text-teal-500" },
        ].map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={idx}
              className="bg-white dark:bg-[#0b1329] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between hover:border-indigo-500/40 hover:-translate-y-0.5 transition-all duration-200 shadow-sm"
            >
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block">
                {item.label}
              </span>
              <div className="flex items-center justify-between mt-2">
                <span className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {item.value}
                </span>
                <Icon size={16} className={`${item.color} opacity-80`} />
              </div>
            </div>
          );
        })}
      </div>

      {/* ── 3. Two-Column Dashboard Layout ── */}
      <div className="grid grid-cols-1 lg:grid-cols-[256px_1fr] gap-6 items-start w-full">
        {/* Left Sticky Sidebar Nav */}
        <aside className="w-full space-y-4 lg:sticky lg:top-24">
          {/* Mobile Tab Selector Selector */}
          <div className="block lg:hidden w-full relative z-20">
            <select
              value={currentTab}
              onChange={(e) => handleTabChange(e.target.value)}
              className="w-full px-4 py-3 bg-white dark:bg-[#0b1329] border border-slate-200 dark:border-slate-800 rounded-2xl text-sm font-bold text-slate-700 dark:text-slate-200 focus:outline-none shadow-sm cursor-pointer"
            >
              {menuItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {/* Desktop Navigation Groups */}
          <div className="hidden lg:flex flex-col gap-1.5 bg-white dark:bg-[#0b1329] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-sm">
            {["Account", "Sessions", "Billing", "Progress"].map((group) => (
              <div key={group} className="space-y-1 py-1.5 first:pt-0 last:pb-0">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-550 px-3 pb-1">
                  {group}
                </p>
                {menuItems
                  .filter((item) => item.group === group)
                  .map((item) => {
                    const Icon = item.icon;
                    const isActive = currentTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleTabChange(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all text-left relative cursor-pointer ${
                          isActive
                            ? "bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-900/50"
                        }`}
                      >
                        {isActive && (
                          <span className="absolute left-0 top-2 bottom-2 w-1 bg-indigo-650 dark:bg-indigo-550 rounded-r-full" />
                        )}
                        <Icon size={14} className={isActive ? "text-indigo-600 dark:text-indigo-455" : "text-slate-400"} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
              </div>
            ))}
          </div>
        </aside>

        {/* Right Content Panels */}
        <main className="w-full min-w-0">
          <div className="bg-white dark:bg-[#0b1329] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-md p-6 sm:p-8 transition-all min-h-[400px]">
            
            {/* TAB 1: MY PROFILE */}
            {currentTab === "profile" && (
              <div className="space-y-6 animate-fade-in">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-900 pb-4">
                  <div>
                    <h4 className="text-base font-black text-slate-900 dark:text-white">Personal & Academic details</h4>
                    <p className="text-xs text-slate-500">Configure your school info and contact profile.</p>
                  </div>
                  <button
                    onClick={() => setIsEditModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-650 hover:bg-indigo-550 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer transition-colors"
                  >
                    <Edit3 size={12} />
                    Edit Profile
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Identity & Contact Card */}
                  <div className="space-y-4">
                    <h5 className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                      <User size={13} className="text-indigo-500" />
                      Identity & Contact Info
                    </h5>
                    <div className="space-y-3">
                      {[
                        { label: "Full Name", value: profile?.full_name || "Not Provided" },
                        { label: "Email Address", value: profile?.email || "Not Provided" },
                        { label: "Mobile Phone", value: profile?.phone || "Not Provided" },
                        { label: "Gender", value: profile?.gender ? profile.gender.toUpperCase() : "Not Provided" },
                        { 
                          label: "Date of Birth", 
                          value: profile?.date_of_birth ? profile.date_of_birth : "Not Provided",
                          badge: (profile?.age_metadata || profile?.ageMetadata)?.ageClassification ? (
                            (profile?.age_metadata || profile?.ageMetadata)?.ageClassification === "ADULT"
                              ? "Adult (18+)"
                              : (profile?.age_metadata || profile?.ageMetadata)?.ageClassification === "MINOR"
                              ? "Minor (<18)"
                              : "Age Unknown"
                          ) : null
                        },
                        { label: "Address", value: profile?.city ? `${profile.city}, ${profile.state || ""}` : "Not Provided" },
                      ].map((field: any, idx) => (
                        <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-900">
                          <div className="flex items-center justify-between">
                            <span className="text-[9px] uppercase font-bold text-slate-500 block tracking-wider">{field.label}</span>
                            {field.badge && (
                              <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                                field.badge.includes("Adult")
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                  : field.badge.includes("Minor")
                                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                                  : "bg-slate-500/10 text-slate-500 border border-slate-500/20"
                              }`}>
                                {field.badge}
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5 block truncate">{field.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Academic Summary Card */}
                  <div className="space-y-4">
                    <h5 className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                      <GraduationCap size={13} className="text-indigo-500" />
                      Academic Profile
                    </h5>
                    <div className="space-y-3">
                      {[
                        { label: "Class Grade", value: profile?.student_profile?.classes?.name || "Not Configured" },
                        { label: "School / Institution", value: profile?.student_profile?.school_name || "Not Configured" },
                        { label: "UDISE Code", value: profile?.student_profile?.schools?.udise_code || "N/A" },
                        { label: "Roll Number", value: profile?.student_profile?.roll_number || "Not Configured" },
                        { label: "Board", value: profile?.student_profile?.boards?.name || "Not Configured" },
                        { label: "Target Session", value: profile?.student_profile?.target_academic_year ? `Academic Year ${profile.student_profile.target_academic_year}` : "Not Configured" },
                      ].map((field, idx) => (
                        <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-900">
                          <span className="text-[9px] uppercase font-bold text-slate-500 block tracking-wider">{field.label}</span>
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5 block truncate">{field.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Guardian Verification & Consent for Minors */}
                <GuardianConsentCard
                  userClassification={(profile?.age_metadata || profile?.ageMetadata)?.ageClassification}
                />
              </div>
            )}

            {/* TAB 2: ACCOUNT SECURITY */}
            {currentTab === "security" && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-900 pb-4">
                  <h4 className="text-base font-black text-slate-900 dark:text-white">Account Security</h4>
                  <p className="text-xs text-slate-500 font-medium">Authentication configurations and verification logs.</p>
                </div>

                <div className="space-y-4 max-w-xl">
                  <div className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200/60 dark:border-slate-800/40 flex items-start gap-4">
                    <Mail className="text-indigo-500 shrink-0 mt-1" size={18} />
                    <div>
                      <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200">Identity Login Email</h5>
                      <p className="text-xs text-slate-500 mt-0.5">Primary email address used for magic links or passwords.</p>
                      <span className="inline-block px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 mt-3 font-mono">
                        {profile?.email}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200/60 dark:border-slate-800/40 flex items-start gap-4">
                    <ShieldCheck className="text-indigo-500 shrink-0 mt-1" size={18} />
                    <div>
                      <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200">Authentication Method</h5>
                      <p className="text-xs text-slate-500 mt-0.5">Your connected provider.</p>
                      <div className="mt-3 flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 uppercase tracking-wider">
                          {profile?.auth_provider_label}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: DISPLAY & APPEARANCE */}
            {currentTab === "appearance" && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-900 pb-4">
                  <h4 className="text-base font-black text-slate-900 dark:text-white">Display & Appearance</h4>
                  <p className="text-xs text-slate-500">Configure theme options for the dashboard environment.</p>
                </div>

                <div className="space-y-4 max-w-xl">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                    Choose Theme
                  </label>
                  <div className="grid grid-cols-2 gap-4">
                    {[
                      { id: "light", label: "Light Mode", desc: "Clean slate theme with high contrast" },
                      { id: "dark", label: "Dark Mode", desc: "Modern deep background workspace" },
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setTheme(mode.id as any)}
                        className={`p-4 rounded-2xl border text-left cursor-pointer transition-all duration-200 ${
                          theme === mode.id
                            ? "bg-indigo-600/10 border-indigo-500 text-indigo-650 dark:text-indigo-300 shadow-md"
                            : "bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-600 hover:border-slate-350 dark:hover:border-slate-700"
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white mb-0.5">{mode.label}</div>
                        <div className="text-[10px] text-slate-500 leading-snug">{mode.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: NOTIFICATIONS */}
            {currentTab === "notifications" && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-900 pb-4">
                  <h4 className="text-base font-black text-slate-900 dark:text-white">Notification Settings</h4>
                  <p className="text-xs text-slate-500 font-medium">Configure alert triggers for mock performance logs.</p>
                </div>

                <div className="space-y-4 max-w-xl">
                  {[
                    { id: "completion", label: "Email alerts on mock exam completion", desc: "Receive automated scorecard breakdown immediately upon mock submission.", state: notifCompletion, setter: setNotifCompletion },
                    { id: "reports", label: "Weekly performance reports", desc: "Digest summary of ranking updates, XP earned, and recommendations.", state: notifReports, setter: setNotifReports },
                    { id: "news", label: "Platform feature news & announcements", desc: "Stay informed about newly launched test series and system integrations.", state: notifNews, setter: setNotifNews },
                  ].map((notif) => (
                    <div key={notif.id} className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/50 dark:border-slate-800/50">
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-slate-850 dark:text-slate-250 block">{notif.label}</span>
                        <span className="text-[10px] text-slate-500 leading-normal block">{notif.desc}</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={notif.state}
                        onChange={() => notif.setter(!notif.state)}
                        className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 bg-slate-100 border-slate-300 cursor-pointer mt-1"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 5: LOGIN HISTORY & DEVICES */}
            {["login-history", "device-manager"].includes(currentTab) && (
              <DeviceLoginHistoryView
                sessions={sessions}
                isLoading={isSessionsLoading}
                error={sessionsError}
                onRetry={fetchSessions}
                onRevokeSession={handleRevokeSession}
                onLogoutOtherDevices={handleLogoutOtherDevices}
                mode={currentTab === "device-manager" ? "devices" : "history"}
              />
            )}

            {/* TAB 6: SUBSCRIPTION CENTER */}
            {currentTab === "subscription" && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-900 pb-4">
                  <h4 className="text-base font-black text-slate-900 dark:text-white">Subscription Center</h4>
                  <p className="text-xs text-slate-500">Track and manage active test series package entitlements.</p>
                </div>

                <div className="max-w-xl p-5 bg-gradient-to-tr from-indigo-600 to-violet-650 rounded-3xl text-white shadow-lg space-y-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[9px] uppercase font-bold tracking-widest text-indigo-200 block">Active Plan</span>
                      <h3 className="text-lg sm:text-xl font-black mt-1 uppercase tracking-tight">
                        {profile?.student_profile?.school_name ? "School Linked Plan" : "FREE PLAN"}
                      </h3>
                    </div>
                    <span className="px-2.5 py-1 rounded-md text-[9px] font-bold bg-white/20 uppercase tracking-wider">
                      {profile?.account_status || "ACTIVE"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-3 border-t border-white/10">
                    <div>
                      <span className="text-[9px] uppercase font-semibold text-indigo-250">Validity</span>
                      <p className="text-xs font-bold mt-0.5">Unlimited Platform Access</p>
                    </div>
                    <div>
                      <span className="text-[9px] uppercase font-semibold text-indigo-250">Session</span>
                      <p className="text-xs font-bold mt-0.5">Academic Year {profile?.student_profile?.target_academic_year || "2025-2026"}</p>
                    </div>
                  </div>

                  <button
                    onClick={() => router.push("/student/billing")}
                    className="w-full py-2.5 bg-white text-indigo-650 hover:bg-slate-50 rounded-xl font-bold text-xs uppercase tracking-wider shadow transition-all cursor-pointer"
                  >
                    View Billing Details
                  </button>
                </div>
              </div>
            )}

            {/* TAB 7: ACHIEVEMENTS */}
            {currentTab === "achievements" && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-900 pb-4">
                  <h4 className="text-base font-black text-slate-900 dark:text-white">Platform Achievements</h4>
                  <p className="text-xs text-slate-500">Unlock awards based on mock practice statistics.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { title: "First Flight", desc: "Submit at least 1 mock exam session.", xp: "50 XP", unlocked: stats.mocksTaken >= 1 },
                    { title: "Study Warrior", desc: "Maintain a study streak of 3+ days.", xp: "150 XP", unlocked: stats.streakDays >= 3 },
                    { title: "Score Master", desc: "Achieve an average score over 80%.", xp: "250 XP", unlocked: stats.avgScore >= 80 },
                    { title: "XP Collector", desc: "Gain 500+ XP points from submissions.", xp: "300 XP", unlocked: stats.xpPoints >= 500 },
                  ].map((ach, idx) => (
                    <div
                      key={idx}
                      className={`p-4 rounded-2xl border flex items-start gap-4 transition-colors ${
                        ach.unlocked
                          ? "bg-slate-50 dark:bg-slate-900/50 border-emerald-500/20"
                          : "bg-slate-100/40 dark:bg-slate-950/20 border-slate-200 dark:border-slate-800 opacity-60"
                      }`}
                    >
                      <div className={`p-2.5 rounded-xl shrink-0 ${ach.unlocked ? "bg-emerald-500/10 text-emerald-500" : "bg-slate-200 dark:bg-slate-900 text-slate-400"}`}>
                        {ach.unlocked ? <Award size={18} /> : <Lock size={18} />}
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 dark:text-white block">{ach.title}</span>
                        <span className="text-[10px] text-slate-500 mt-0.5 block leading-normal">{ach.desc}</span>
                        <span className="inline-block text-[9px] font-black uppercase text-indigo-500 mt-2 tracking-wider">
                          +{ach.xp} Points
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 8: CERTIFICATES */}
            {currentTab === "certificates" && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-900 pb-4">
                  <h4 className="text-base font-black text-slate-900 dark:text-white">Academic Certificates</h4>
                  <p className="text-xs text-slate-500 font-medium">Certificates of completion for course practice sets.</p>
                </div>

                {stats.mocksTaken >= 5 ? (
                  <div className="p-5 border border-emerald-500/20 bg-slate-50 dark:bg-slate-900/50 rounded-2xl flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <FileText className="text-emerald-500" size={24} />
                      <div>
                        <span className="text-xs font-bold text-slate-850 dark:text-slate-200 block">Class Mock Test Certificate</span>
                        <span className="text-[10px] text-slate-450 block mt-0.5">Unlocked upon completing 5 mock tests.</span>
                      </div>
                    </div>
                    <button
                      onClick={() => toast.success("Certificate download starting...")}
                      className="px-3.5 py-1.5 bg-indigo-650 hover:bg-indigo-550 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider shadow cursor-pointer transition-colors"
                    >
                      Download PDF
                    </button>
                  </div>
                ) : (
                  <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-850 text-center space-y-3">
                    <Lock className="mx-auto text-slate-400 opacity-60" size={32} />
                    <h5 className="text-xs font-bold text-slate-700 dark:text-slate-350">Academic Certificate Locked</h5>
                    <p className="text-[10px] text-slate-550 max-w-xs mx-auto leading-normal">
                      Complete at least <span className="font-bold text-indigo-600 dark:text-indigo-400">5 mock exams</span> to unlock your verified platform study certificate.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 9: PRIVACY SETTINGS */}
            {currentTab === "privacy" && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-900 pb-4">
                  <h4 className="text-base font-black text-slate-900 dark:text-white">Privacy Preferences</h4>
                  <p className="text-xs text-slate-500">Configure global leaderboard listing and profile views.</p>
                </div>

                <div className="space-y-4 max-w-xl">
                  {[
                    { id: "leaderboard", label: "Show my details on global leaderboards", desc: "Allow other students to see your profile name and ranking stats on leaderboard pages.", state: privacyLeaderboard, setter: setPrivacyLeaderboard },
                    { id: "metrics", label: "Make my performance metrics public to experts", desc: "Allow platform subject matter experts to view your test score reports for guidance.", state: privacyMetrics, setter: setPrivacyMetrics },
                  ].map((priv) => (
                    <div key={priv.id} className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/50 dark:border-slate-800/50">
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-slate-850 dark:text-slate-255 block">{priv.label}</span>
                        <span className="text-[10px] text-slate-500 leading-normal block">{priv.desc}</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={priv.state}
                        onChange={() => priv.setter(!priv.state)}
                        className="w-4 h-4 rounded text-indigo-605 focus:ring-indigo-505 bg-slate-100 border-slate-300 cursor-pointer mt-1"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 10: RECENT ACTIVITY */}
            {currentTab === "activity" && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-900 pb-4">
                  <h4 className="text-base font-black text-slate-900 dark:text-white">Recent Activity Log</h4>
                  <p className="text-xs text-slate-500 font-medium">Historical audit of your mock attempts and marks.</p>
                </div>

                <div className="space-y-3">
                  {recentAttempts.length > 0 ? (
                    recentAttempts.map((attempt, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-4 p-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-900 rounded-xl"
                      >
                        <div>
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                            {attempt.title} ({attempt.label})
                          </span>
                          <span className="text-[10px] text-slate-450 block mt-0.5">
                            Status: Submitted · Complete
                          </span>
                        </div>
                        <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          {attempt.score}%
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-550">No recent mock attempts found.</p>
                  )}
                </div>
              </div>
            )}

          </div>
        </main>
      </div>

      {/* Edit Profile Modal */}
      {profile && (
        <EditStudentProfileModal
          profile={profile}
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          onSuccess={handleProfileUpdated}
        />
      )}
    </div>
  );
}
