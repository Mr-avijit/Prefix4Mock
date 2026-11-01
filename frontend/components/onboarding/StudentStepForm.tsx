"use client";

import React, { useState } from "react";
import { GraduationCap, School, MapPin, Sparkles, ArrowRight, Loader2, Building2, Calendar } from "lucide-react";
import { PremiumInput, PremiumSelect } from "@/components/ui/premium-input";
import { SchoolSearchInput } from "@/components/ui/school-search-input";
import { saveStudentOnboardingData, StudentOnboardingData } from "@/lib/auth/onboardingActions";
import toast from "react-hot-toast";

interface Props {
  onComplete: () => void;
  initialData?: Partial<StudentOnboardingData>;
}

const CLASS_OPTIONS = [
  "Class 5",
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
  "Class 11",
  "Class 12",
];

const STREAM_OPTIONS = [
  "Science (PCM - Physics, Chemistry, Math)",
  "Science (PCB - Physics, Chemistry, Biology)",
  "Science (PCMB - Math & Biology)",
  "Commerce",
  "Arts / Humanities",
  "General / Foundation (Classes 5-10)",
];

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi NCR",
  "Gujarat",
  "Haryana",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "West Bengal",
  "Other / Outside India",
];

export function StudentStepForm({ onComplete, initialData }: Props) {
  const [className, setClassName] = useState(initialData?.className || "Class 10");
  const [stream, setStream] = useState(initialData?.stream || STREAM_OPTIONS[0]);
  const [schoolName, setSchoolName] = useState(initialData?.schoolName || "");
  const [schoolId, setSchoolId] = useState<string | null>(initialData?.schoolId || null);
  const [state, setState] = useState(initialData?.state || "Delhi NCR");
  const [district, setDistrict] = useState(initialData?.district || "");
  const [targetYear, setTargetYear] = useState(
    initialData?.targetAcademicYear || new Date().getFullYear().toString()
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!CLASS_OPTIONS.includes(className)) {
      toast.error("Invalid class selection. Class must be between Class 5 and Class 12.");
      return;
    }

    if (!schoolName.trim()) {
      toast.error("Please enter your school or institution name.");
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Saving your academic profile...");

    const res = await saveStudentOnboardingData({
      className,
      stream,
      schoolName: schoolName.trim(),
      schoolId: schoolId,
      state,
      district: district.trim(),
      targetAcademicYear: targetYear,
    });

    setIsSubmitting(false);

    if (res.success) {
      toast.success("Academic details saved successfully!", { id: toastId });
      onComplete();
    } else {
      toast.error(res.error || "Failed to save academic profile.", { id: toastId });
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 text-left">
      <div className="space-y-1">
        <h3 className="text-xl font-bold text-white flex items-center gap-2">
          <GraduationCap className="w-6 h-6 text-blue-400" />
          Student Academic Information
        </h3>
        <p className="text-sm text-slate-400">
          Select your class (Classes 5–12) and school details to customize your practice mocks.
        </p>
      </div>

      {/* Class Selection (Strictly 5 to 12) */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
          Current Class / Grade (Classes 5–12) <span className="text-red-400">*</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {CLASS_OPTIONS.map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setClassName(c)}
              className={`px-3 py-2.5 rounded-lg text-xs font-medium border transition-all text-center ${
                className === c
                  ? "bg-blue-600/30 border-blue-500 text-blue-300 shadow-md shadow-blue-500/10 font-bold"
                  : "bg-slate-800/40 border-slate-700/60 text-slate-400 hover:border-slate-600 hover:text-slate-200"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Stream / Field */}
      <PremiumSelect
        label="Academic Stream / Track"
        icon={GraduationCap}
        value={stream}
        onChange={(e) => setStream(e.target.value)}
        options={STREAM_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
      />

      {/* School Name with UDISE Search Suggestions */}
      <SchoolSearchInput
        label="School / College Name"
        required
        value={schoolName}
        onChange={(val) => {
          setSchoolName(val);
          setSchoolId(null);
        }}
        onSelectSchool={(school) => {
          setSchoolName(school.name);
          setSchoolId(school.id);
        }}
        placeholder="e.g. Kendriya Vidyalaya / Delhi Public School"
      />

      {/* Location (State & District) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <PremiumSelect
          label="State"
          icon={MapPin}
          value={state}
          onChange={(e) => setState(e.target.value)}
          options={INDIAN_STATES.map((st) => ({ value: st, label: st }))}
        />

        <PremiumInput
          label="City / District"
          icon={Building2}
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          placeholder="e.g. New Delhi / Patna"
        />
      </div>

      {/* Target Year */}
      <PremiumSelect
        label="Target Academic Year"
        icon={Calendar}
        value={targetYear}
        onChange={(e) => setTargetYear(e.target.value)}
        options={[
          { value: "2026", label: "Academic Session 2025 - 2026" },
          { value: "2027", label: "Academic Session 2026 - 2027" },
          { value: "2028", label: "Academic Session 2027 - 2028" },
        ]}
      />

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-3.5 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white font-medium text-sm rounded-xl transition-all shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2 group"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Saving Profile...
          </>
        ) : (
          <>
            Continue to Student Dashboard
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </>
        )}
      </button>

      <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900/40 p-3 rounded-lg border border-slate-800/50">
        <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
        <span>Class options strictly allow Classes 5 through 12. Update details anytime in settings.</span>
      </div>
    </form>
  );
}
