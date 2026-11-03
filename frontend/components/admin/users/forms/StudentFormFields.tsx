"use client";

import React from "react";
import { PremiumInput, PremiumSelect } from "@/components/ui/premium-input";
import { SchoolSearchInput, SchoolItem } from "@/components/ui/school-search-input";

interface StudentFormFieldsProps {
  schoolName: string;
  setSchoolName: (val: string) => void;
  schoolId?: string;
  setSchoolId?: (val: string) => void;
  boardId: string;
  setBoardId: (val: string) => void;
  classId: string;
  setClassId: (val: string) => void;
  stream?: string;
  setStream?: (val: string) => void;
  rollNumber: string;
  setRollNumber: (val: string) => void;
  targetAcademicYear: string;
  setTargetAcademicYear: (val: string) => void;
  classes: Array<{ id: string; name: string }>;
  boards: Array<{ id: string; name: string }>;
  disabled?: boolean;
  state?: string;
  district?: string;
  block?: string;
}

export default function StudentFormFields({
  schoolName,
  setSchoolName,
  schoolId,
  setSchoolId,
  boardId,
  setBoardId,
  classId,
  setClassId,
  stream = "",
  setStream,
  rollNumber,
  setRollNumber,
  targetAcademicYear,
  setTargetAcademicYear,
  classes = [],
  boards = [],
  disabled = false,
  state,
  district,
  block,
}: StudentFormFieldsProps) {
  return (
    <div className="space-y-4">
      {/* 1. Database-backed School Autocomplete Search */}
      <SchoolSearchInput
        label="School or Institution (Database Autocomplete)"
        value={schoolName}
        onChange={setSchoolName}
        onSelectSchool={(school: SchoolItem | null) => {
          if (school) {
            setSchoolName(school.name);
            if (setSchoolId) setSchoolId(school.id);
          } else {
            if (setSchoolId) setSchoolId("");
          }
        }}
        selectedSchool={
          schoolId
            ? {
                id: schoolId,
                name: schoolName,
                district,
                block,
                state,
              }
            : null
        }
        state={state}
        district={district}
        block={block}
        placeholder="Type to search verified schools from PostgreSQL..."
      />

      {/* 2. Board and Class */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <PremiumSelect
          label="Education Board"
          value={boardId}
          onChange={(e) => setBoardId(e.target.value)}
          disabled={disabled}
          options={[
            { value: "", label: "Select Board" },
            ...boards.map((b) => ({ value: b.id, label: b.name })),
          ]}
        />
        <PremiumSelect
          label="Academic Class / Grade"
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
          disabled={disabled}
          options={[
            { value: "", label: "Select Class" },
            ...classes.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
      </div>

      {/* 3. Stream and Roll Number */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {setStream ? (
          <PremiumSelect
            label="Academic Stream"
            value={stream}
            onChange={(e) => setStream(e.target.value)}
            disabled={disabled}
            options={[
              { value: "", label: "Select Stream" },
              { value: "General / Foundation", label: "General / Foundation (Classes 5-10)" },
              { value: "Science", label: "Science (PCM / PCB)" },
              { value: "Commerce", label: "Commerce" },
              { value: "Arts / Humanities", label: "Arts / Humanities" },
            ]}
          />
        ) : (
          <PremiumInput
            label="Roll Number"
            value={rollNumber}
            onChange={(e) => setRollNumber(e.target.value)}
            disabled={disabled}
          />
        )}

        <PremiumInput
          label="Roll Number"
          value={rollNumber}
          onChange={(e) => setRollNumber(e.target.value)}
          disabled={disabled}
        />
      </div>

      {/* 4. Target Academic Year */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <PremiumInput
          label="Target Academic Year"
          value={targetAcademicYear}
          placeholder="e.g. 2026-2027"
          onChange={(e) => setTargetAcademicYear(e.target.value)}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
