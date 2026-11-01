"use client";

import React from "react";

interface UserReviewStepProps {
  role: "student" | "aspirant" | "expert";
  formData: any;
  lookupNames: {
    boardName?: string;
    className?: string;
    examName?: string;
  };
}

export default function UserReviewStep({ role, formData, lookupNames }: UserReviewStepProps) {
  const renderRow = (label: string, value: any) => {
    return (
      <div className="grid grid-cols-3 py-2 border-b border-border/40 dark:border-slate-800/30 text-xs text-left">
        <span className="font-semibold text-slate-400 uppercase tracking-wider">{label}</span>
        <span className="col-span-2 font-bold text-text-primary dark:text-slate-200 break-all select-all">
          {value === null || value === undefined || value === "" ? "—" : String(value)}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1 no-scrollbar select-text">
      {/* Account Info */}
      <div className="space-y-1">
        <h4 className="text-[10px] font-black text-indigo-500 uppercase tracking-widest text-left">
          Account Credentials
        </h4>
        <div className="border border-border/80 dark:border-slate-800 rounded-xl p-3 bg-slate-50/50 dark:bg-slate-900/10 space-y-1">
          {renderRow("First Name", formData.first_name)}
          {renderRow("Last Name", formData.last_name)}
          {renderRow("Display Name", formData.display_name)}
          {renderRow("Email Address", formData.email)}
          {renderRow("Phone Number", formData.phone)}
          {renderRow("Gender", formData.gender)}
          {renderRow("Account Status", formData.account_status)}
        </div>
      </div>

      {/* Role details */}
      <div className="space-y-1">
        <h4 className="text-[10px] font-black text-indigo-500 uppercase tracking-widest text-left capitalize">
          {role} Details
        </h4>
        <div className="border border-border/80 dark:border-slate-800 rounded-xl p-3 bg-slate-50/50 dark:bg-slate-900/10 space-y-1">
          {role === "student" && (
            <>
              {renderRow("School/College", formData.school_name)}
              {renderRow("Academic Class", lookupNames.className)}
              {renderRow("Education Board", lookupNames.boardName)}
              {renderRow("Roll Number", formData.roll_number)}
              {renderRow("Academic Year", formData.target_academic_year)}
            </>
          )}

          {role === "aspirant" && (
            <>
              {renderRow("Target Exam", lookupNames.examName)}
              {renderRow("Exam Year", formData.target_year)}
              {renderRow("Prep Level", formData.preparation_level)}
            </>
          )}

          {role === "expert" && (
            <>
              {renderRow("Designation", formData.designation)}
              {renderRow("Experience", `${formData.experience_years} Years`)}
              {renderRow("Qualification", formData.qualification)}
              {renderRow("Specialization", formData.specialization)}
              {renderRow("Languages", Array.isArray(formData.teaching_languages) ? formData.teaching_languages.join(", ") : formData.teaching_languages)}
              {renderRow("Verification", formData.verification_status)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
