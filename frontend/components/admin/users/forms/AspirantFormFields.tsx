"use client";

import React from "react";
import { PremiumInput, PremiumSelect } from "@/components/ui/premium-input";

interface AspirantFormFieldsProps {
  targetExamId: string;
  setTargetExamId: (val: string) => void;
  targetYear: number;
  setTargetYear: (val: number) => void;
  preparationLevel: string;
  setPreparationLevel: (val: string) => void;
  preparationMode?: string;
  setPreparationMode?: (val: string) => void;
  exams: Array<{ id: string; name: string }>;
  disabled?: boolean;
}

export default function AspirantFormFields({
  targetExamId,
  setTargetExamId,
  targetYear,
  setTargetYear,
  preparationLevel,
  setPreparationLevel,
  preparationMode = "self_study",
  setPreparationMode,
  exams = [],
  disabled = false,
}: AspirantFormFieldsProps) {
  return (
    <div className="space-y-4">
      <PremiumSelect
        label="Target Examination"
        value={targetExamId}
        onChange={(e) => setTargetExamId(e.target.value)}
        disabled={disabled}
        options={[
          { value: "", label: "Select Target Exam" },
          ...exams.map((x) => ({ value: x.id, label: x.name })),
        ]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <PremiumInput
          label="Target Exam Year"
          type="number"
          value={targetYear || ""}
          onChange={(e) => setTargetYear(Number(e.target.value))}
          disabled={disabled}
        />
        <PremiumSelect
          label="Preparation Level"
          value={preparationLevel}
          onChange={(e) => setPreparationLevel(e.target.value)}
          disabled={disabled}
          options={[
            { value: "beginner", label: "Beginner / Foundation" },
            { value: "intermediate", label: "Intermediate" },
            { value: "advanced", label: "Advanced" },
          ]}
        />
      </div>

      {setPreparationMode && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <PremiumSelect
            label="Preparation Mode"
            value={preparationMode}
            onChange={(e) => setPreparationMode(e.target.value)}
            disabled={disabled}
            options={[
              { value: "self_study", label: "Self-Study" },
              { value: "coaching_institute", label: "Coaching Institute" },
              { value: "online_courses", label: "Online Course / Hybrid" },
              { value: "school_integrated", label: "School Integrated" },
            ]}
          />
        </div>
      )}
    </div>
  );
}
