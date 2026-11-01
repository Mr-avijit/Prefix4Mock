"use client";

import React from "react";
import { PremiumInput, PremiumSelect } from "@/components/ui/premium-input";

interface StudentFormFieldsProps {
  schoolName: string;
  setSchoolName: (val: string) => void;
  boardId: string;
  setBoardId: (val: string) => void;
  classId: string;
  setClassId: (val: string) => void;
  rollNumber: string;
  setRollNumber: (val: string) => void;
  targetAcademicYear: string;
  setTargetAcademicYear: (val: string) => void;
  classes: Array<{ id: string; name: string }>;
  boards: Array<{ id: string; name: string }>;
  disabled?: boolean;
}

export default function StudentFormFields({
  schoolName,
  setSchoolName,
  boardId,
  setBoardId,
  classId,
  setClassId,
  rollNumber,
  setRollNumber,
  targetAcademicYear,
  setTargetAcademicYear,
  classes,
  boards,
  disabled = false
}: StudentFormFieldsProps) {
  return (
    <div className="space-y-4">
      <PremiumInput
        label="School or Institution"
        value={schoolName}
        onChange={(e) => setSchoolName(e.target.value)}
        disabled={disabled}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <PremiumSelect
          label="Academic Class"
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
          disabled={disabled}
          options={[
            { value: "", label: "Select Class" },
            ...classes.map((c) => ({ value: c.id, label: c.name }))
          ]}
        />
        <PremiumSelect
          label="Education Board"
          value={boardId}
          onChange={(e) => setBoardId(e.target.value)}
          disabled={disabled}
          options={[
            { value: "", label: "Select Board" },
            ...boards.map((b) => ({ value: b.id, label: b.name }))
          ]}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <PremiumInput
          label="Roll Number"
          value={rollNumber}
          onChange={(e) => setRollNumber(e.target.value)}
          disabled={disabled}
        />
        <PremiumInput
          label="Target Academic Year"
          value={targetAcademicYear}
          onChange={(e) => setTargetAcademicYear(e.target.value)}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
