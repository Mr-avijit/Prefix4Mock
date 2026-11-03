"use client";

import React from "react";
import { PremiumInput, PremiumSelect } from "@/components/ui/premium-input";

interface ExpertFormFieldsProps {
  designation: string;
  setDesignation: (val: string) => void;
  experienceYears: number;
  setExperienceYears: (val: number) => void;
  qualification: string;
  setQualification: (val: string) => void;
  specialization: string;
  setSpecialization: (val: string) => void;
  teachingLanguagesString: string;
  setTeachingLanguagesString: (val: string) => void;
  verificationStatus?: string;
  setVerificationStatus?: (val: string) => void;
  disabled?: boolean;
}

export default function ExpertFormFields({
  designation,
  setDesignation,
  experienceYears,
  setExperienceYears,
  qualification,
  setQualification,
  specialization,
  setSpecialization,
  teachingLanguagesString,
  setTeachingLanguagesString,
  verificationStatus = "pending",
  setVerificationStatus,
  disabled = false,
}: ExpertFormFieldsProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <PremiumInput
          label="Designation / Title"
          value={designation}
          placeholder="e.g. Senior Faculty / Professor"
          onChange={(e) => setDesignation(e.target.value)}
          disabled={disabled}
        />
        <PremiumInput
          label="Experience (Years)"
          type="number"
          value={experienceYears || ""}
          onChange={(e) => setExperienceYears(Number(e.target.value))}
          disabled={disabled}
        />
      </div>

      <PremiumInput
        label="Academic Qualification"
        value={qualification}
        placeholder="e.g. M.Sc. in Physics, Ph.D."
        onChange={(e) => setQualification(e.target.value)}
        disabled={disabled}
      />

      <PremiumInput
        label="Specialization / Subject Area"
        value={specialization}
        placeholder="e.g. Physical Chemistry, Advanced Mechanics"
        onChange={(e) => setSpecialization(e.target.value)}
        disabled={disabled}
      />

      <PremiumInput
        label="Teaching Languages (comma separated)"
        value={teachingLanguagesString}
        placeholder="e.g. English, Hindi, Bengali"
        onChange={(e) => setTeachingLanguagesString(e.target.value)}
        disabled={disabled}
        helperText="Enter teaching languages, separated by commas."
      />

      {setVerificationStatus && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <PremiumSelect
            label="Verification Status"
            value={verificationStatus}
            onChange={(e) => setVerificationStatus(e.target.value)}
            disabled={disabled}
            options={[
              { value: "pending", label: "Pending Verification" },
              { value: "approved", label: "Verified & Approved" },
              { value: "rejected", label: "Rejected" },
            ]}
          />
        </div>
      )}
    </div>
  );
}
