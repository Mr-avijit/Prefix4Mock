"use client";

import React from "react";
import { Edit2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface UserViewModalProps {
  role: "student" | "aspirant" | "expert";
  user: any;
  onEdit: () => void;
  onClose: () => void;
}

export default function UserViewModal({ role, user, onEdit, onClose }: UserViewModalProps) {
  if (!user) return null;

  const renderSectionHeader = (title: string) => (
    <h3 className="text-[10px] font-black text-indigo-500 dark:text-indigo-400 uppercase tracking-widest text-left pb-1 border-b border-border/40 dark:border-slate-800/40 mt-4 mb-2">
      {title}
    </h3>
  );

  const renderRow = (label: string, value: any) => (
    <div className="flex items-center justify-between py-1.5 text-xs">
      <span className="font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{label}</span>
      <span className="font-bold text-text-primary dark:text-slate-200 select-all max-w-[280px] truncate text-right">
        {value === null || value === undefined || value === "" ? "—" : String(value)}
      </span>
    </div>
  );

  const getAvatarInitials = () => {
    const first = user.profile?.first_name || "";
    const last = user.profile?.last_name || "";
    if (first || last) {
      return (first.charAt(0) + last.charAt(0)).toUpperCase();
    }
    return user.email.charAt(0).toUpperCase();
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* 1. Header Profile Box */}
      <div className="flex flex-col items-center justify-center p-4 bg-slate-50/50 dark:bg-slate-900/10 border border-border/80 dark:border-slate-800 rounded-2xl select-none">
        {user.profile?.avatar_url ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={user.profile.avatar_url}
            alt={user.profile.display_name}
            className="w-16 h-16 rounded-full object-cover border border-slate-200 dark:border-slate-800 shadow-sm"
          />
        ) : (
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-indigo-500/10 to-indigo-650/10 border border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xl shadow-inner">
            {getAvatarInitials()}
          </div>
        )}

        <h3 className="text-sm font-bold text-text-primary dark:text-white mt-3 leading-none">
          {user.profile?.display_name || user.email}
        </h3>
        <span className="text-[10px] font-bold text-indigo-500 dark:text-indigo-450 uppercase tracking-wider mt-1.5 px-2 py-0.5 rounded bg-indigo-500/5 border border-indigo-500/10">
          {role}
        </span>
      </div>

      {/* 2. Detailed Data sections */}
      <div className="flex-1 overflow-y-auto no-scrollbar space-y-4 max-h-[320px]">
        {/* Account Section */}
        <div>
          {renderSectionHeader("Account Information")}
          <div className="space-y-0.5 px-1">
            {renderRow("User ID", user.id)}
            {renderRow("Email Address", user.email)}
            {renderRow("Phone Number", user.phone)}
            {renderRow("Account Status", user.account_status)}
            {renderRow("Created At", new Date(user.created_at).toLocaleString())}
          </div>
        </div>

        {/* Profile Section */}
        <div>
          {renderSectionHeader("Profile Metadata")}
          <div className="space-y-0.5 px-1">
            {renderRow("First Name", user.profile?.first_name)}
            {renderRow("Last Name", user.profile?.last_name)}
            {renderRow("Gender", user.profile?.gender)}
            {renderRow("Location", user.profile?.city && user.profile?.state ? `${user.profile.city}, ${user.profile.state}` : user.profile?.city || user.profile?.state || null)}
          </div>
        </div>

        {/* Role Specific Section */}
        <div>
          {renderSectionHeader(`${role} Properties`)}
          <div className="space-y-0.5 px-1">
            {role === "student" && user.student_profile && (
              <>
                {renderRow("School/College Name", user.student_profile.school_name)}
                {renderRow("Academic Class", user.student_profile.class_name)}
                {renderRow("Education Board", user.student_profile.board_name)}
                {renderRow("Roll Number", user.student_profile.roll_number)}
                {renderRow("Target Academic Year", user.student_profile.target_academic_year)}
              </>
            )}

            {role === "aspirant" && user.aspirant_profile && (
              <>
                {renderRow("Target Exam", user.aspirant_profile.exam_name)}
                {renderRow("Target Exam Year", user.aspirant_profile.target_year)}
                {renderRow("Preparation Level", user.aspirant_profile.preparation_level)}
              </>
            )}

            {role === "expert" && user.expert_profile && (
              <>
                {renderRow("Designation", user.expert_profile.designation)}
                {renderRow("Specialization Area", user.expert_profile.specialization)}
                {renderRow("Academic Qualification", user.expert_profile.qualification)}
                {renderRow("Teaching Experience", `${user.expert_profile.experience_years} Years`)}
                {renderRow("Teaching Languages", Array.isArray(user.expert_profile.teaching_languages) ? user.expert_profile.teaching_languages.join(", ") : user.expert_profile.teaching_languages)}
                {renderRow("Verification Status", user.expert_profile.verification_status)}
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. Footer actions */}
      <div className="pt-4 border-t border-border dark:border-slate-800/80 mt-auto flex items-center justify-end gap-3 shrink-0">
        <Button
          variant="outline"
          onClick={onClose}
          className="cursor-pointer font-semibold select-none"
        >
          Close
        </Button>
        <Button
          onClick={onEdit}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer px-5"
        >
          <Edit2 className="w-3.5 h-3.5" />
          Edit User
        </Button>
      </div>

    </div>
  );
}
