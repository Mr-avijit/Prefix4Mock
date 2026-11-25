"use client";

import React, { useState } from "react";
import { User, Mail, Phone, ShieldCheck, Calendar, Clock, Edit3, CheckCircle2 } from "lucide-react";
import EditProfileModal from "./EditProfileModal";

export interface AdminProfileData {
  id: string;
  email: string;
  phone: string | null;
  full_name: string;
  first_name: string;
  last_name: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  role: string;
  role_name: string;
  account_status: string;
  member_since: string;
  last_login_at: string;
  auth_provider: string;
  auth_provider_label: string;
}

interface MyInfoCardProps {
  profile: AdminProfileData;
  onProfileUpdated: () => void;
}

export default function MyInfoCard({ profile, onProfileUpdated }: MyInfoCardProps) {
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [imageError, setImageError] = useState(false);

  // Clear image error state if avatar_url is refreshed or updated
  React.useEffect(() => {
    setImageError(false);
  }, [profile.avatar_url]);

  const getInitials = () => {
    const name = profile.full_name || profile.display_name || profile.email || "Admin";
    return name
      .split("@")[0]
      .split(" ")
      .map((n) => n[0] || "")
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "N/A";
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  const formatLastActive = (dateStr: string) => {
    if (!dateStr) return "Just now";
    try {
      const d = new Date(dateStr);
      const now = new Date();
      const diffMinutes = Math.floor((now.getTime() - d.getTime()) / 60000);
      if (diffMinutes < 5) return "Active now";
      if (diffMinutes < 60) return `${diffMinutes} mins ago`;
      return d.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <>
      <div className="relative rounded-2xl bg-white/70 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 shadow-md backdrop-blur-xl p-6 sm:p-7 lg:p-8 overflow-hidden transition-all h-fit">
        {/* Subtle accent backdrop */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/5 dark:bg-indigo-500/10 rounded-full blur-3xl -z-10 pointer-events-none" />

        {/* Header section with Avatar & Primary Identity */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 pb-6 border-b border-slate-200/60 dark:border-slate-800/60">
          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
            <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-violet-600 flex items-center justify-center text-white text-xl sm:text-2xl font-bold shadow-md shrink-0 overflow-hidden border border-slate-200/20 dark:border-slate-700/50">
              {profile.avatar_url && !imageError ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name}
                  className="w-full h-full object-cover rounded-2xl"
                  onError={() => setImageError(true)}
                />
              ) : (
                <span>{getInitials()}</span>
              )}
            </div>

            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight break-words">
                  {profile.full_name || profile.display_name || "Administrator"}
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-600 dark:bg-indigo-400/10 dark:text-indigo-400 border border-indigo-500/20 shrink-0">
                  <ShieldCheck size={13} />
                  {profile.role || "ADMIN"}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium truncate">
                {profile.role_name || "Platform Administrator"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsEditModalOpen(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-xl transition-all shadow-md hover:shadow-indigo-500/20 cursor-pointer shrink-0"
          >
            <Edit3 size={14} />
            <span>Edit Profile</span>
          </button>
        </div>

        {/* Detailed Grid Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 pt-6">
          {/* Email */}
          <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800/50 min-w-0">
            <div className="p-2.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
              <Mail size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                Email Address
              </span>
              <span
                className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate block mt-0.5"
                title={profile.email}
              >
                {profile.email}
              </span>
            </div>
          </div>

          {/* Phone */}
          <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800/50">
            <div className="p-2.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
              <Phone size={16} />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                Phone Number
              </span>
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate block mt-0.5">
                {profile.phone || "Not provided"}
              </span>
            </div>
          </div>

          {/* Account Status */}
          <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800/50">
            <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
              <CheckCircle2 size={16} />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                Account Status
              </span>
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                {profile.account_status}
              </span>
            </div>
          </div>

          {/* Member Since */}
          <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800/50">
            <div className="p-2.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
              <Calendar size={16} />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                Member Since
              </span>
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate block mt-0.5">
                {formatDate(profile.member_since)}
              </span>
            </div>
          </div>

          {/* Last Active */}
          <div className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800/50">
            <div className="p-2.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
              <Clock size={16} />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 block">
                Last Active
              </span>
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate block mt-0.5">
                {formatLastActive(profile.last_login_at)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {isEditModalOpen && (
        <EditProfileModal
          profile={profile}
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          onSuccess={() => {
            setIsEditModalOpen(false);
            onProfileUpdated();
          }}
        />
      )}
    </>
  );
}
