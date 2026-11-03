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
      <div className="grid grid-cols-3 py-1.5 border-b border-border/40 dark:border-slate-800/30 text-xs text-left">
        <span className="font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-[11px]">{label}</span>
        <span className="col-span-2 font-medium text-slate-800 dark:text-slate-200 break-all select-all">
          {value === null || value === undefined || value === "" ? "—" : String(value)}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1 no-scrollbar select-text">
      {/* 1. Account & Identity Information */}
      <div className="space-y-1">
        <h4 className="text-[10px] font-black text-indigo-500 uppercase tracking-widest text-left">
          Identity & Contact
        </h4>
        <div className="border border-border/80 dark:border-slate-800 rounded-xl p-3 bg-slate-50/50 dark:bg-slate-900/10 space-y-0.5">
          {renderRow("First Name", formData.first_name)}
          {renderRow("Last Name", formData.last_name)}
          {renderRow("Display Name", formData.display_name)}
          {renderRow("Email Address", formData.email)}
          {renderRow("Phone Number", formData.phone)}
          {renderRow("Gender", formData.gender)}
          {renderRow("Date of Birth", formData.date_of_birth)}
          {renderRow("Account Status", formData.account_status)}
        </div>
      </div>

      {/* 2. Address & Location (if provided) */}
      {(formData.state || formData.city || formData.address_line || formData.postal_code) && (
        <div className="space-y-1">
          <h4 className="text-[10px] font-black text-indigo-500 uppercase tracking-widest text-left">
            Address & Location
          </h4>
          <div className="border border-border/80 dark:border-slate-800 rounded-xl p-3 bg-slate-50/50 dark:bg-slate-900/10 space-y-0.5">
            {renderRow("Street / Address", formData.address_line)}
            {renderRow("City / Locality", formData.city)}
            {renderRow("Block", formData.block)}
            {renderRow("District", formData.district)}
            {renderRow("State", formData.state)}
            {renderRow("Postal Code", formData.postal_code)}
            {renderRow("Country", formData.country || "India")}
          </div>
        </div>
      )}

      {/* 3. Role details */}
      <div className="space-y-1">
        <h4 className="text-[10px] font-black text-indigo-500 uppercase tracking-widest text-left capitalize">
          {role} Details
        </h4>
        <div className="border border-border/80 dark:border-slate-800 rounded-xl p-3 bg-slate-50/50 dark:bg-slate-900/10 space-y-0.5">
          {role === "student" && (
            <>
              {renderRow("School / Institution", formData.school_name)}
              {renderRow("Academic Class", lookupNames.className)}
              {renderRow("Education Board", lookupNames.boardName)}
              {renderRow("Stream", formData.stream)}
              {renderRow("Roll Number", formData.roll_number)}
              {renderRow("Target Year", formData.target_academic_year)}
            </>
          )}

          {role === "aspirant" && (
            <>
              {renderRow("Target Exam", lookupNames.examName)}
              {renderRow("Target Year", formData.target_year)}
              {renderRow("Prep Level", formData.preparation_level)}
              {renderRow("Prep Mode", formData.preparation_mode)}
            </>
          )}

          {role === "expert" && (
            <>
              {renderRow("Designation", formData.designation)}
              {renderRow("Experience", formData.experience_years ? `${formData.experience_years} Years` : null)}
              {renderRow("Qualification", formData.qualification)}
              {renderRow("Specialization", formData.specialization)}
              {renderRow(
                "Languages",
                Array.isArray(formData.teaching_languages)
                  ? formData.teaching_languages.join(", ")
                  : formData.teaching_languages
              )}
              {renderRow("Verification", formData.verification_status)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
