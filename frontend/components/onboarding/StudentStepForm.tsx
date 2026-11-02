"use client";

import React, { useState, useEffect } from "react";
import { GraduationCap, MapPin, Sparkles, ArrowRight, Loader2, Building2, Calendar, BookOpen } from "lucide-react";
import { PremiumInput, PremiumSelect } from "@/components/ui/premium-input";
import { SchoolSearchInput } from "@/components/ui/school-search-input";
import {
  saveStudentOnboardingData,
  getOnboardingTaxonomyAction,
  StudentOnboardingData,
  TaxonomyItem,
} from "@/lib/auth/onboardingActions";
import toast from "react-hot-toast";

interface Props {
  onComplete: () => void;
  initialData?: Partial<StudentOnboardingData>;
}

const STREAM_OPTIONS = [
  "General / Foundation (Classes 5-10)",
  "Science (PCM - Physics, Chemistry, Math)",
  "Science (PCB - Physics, Chemistry, Biology)",
  "Science (PCMB - Math & Biology)",
  "Commerce",
  "Arts / Humanities",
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
  const [classes, setClasses] = useState<TaxonomyItem[]>([]);
  const [boards, setBoards] = useState<TaxonomyItem[]>([]);
  const [isLoadingTaxonomy, setIsLoadingTaxonomy] = useState(true);

  const [selectedClassId, setSelectedClassId] = useState<string>(initialData?.classId || "");
  const [className, setClassName] = useState<string>(initialData?.className || "");
  const [selectedBoardId, setSelectedBoardId] = useState<string>(initialData?.boardId || "");
  const [stream, setStream] = useState(initialData?.stream || STREAM_OPTIONS[0]);
  const [schoolName, setSchoolName] = useState(initialData?.schoolName || "");
  const [schoolId, setSchoolId] = useState<string | null>(initialData?.schoolId || null);
  const [state, setState] = useState(initialData?.state || "West Bengal");
  const [district, setDistrict] = useState(initialData?.district || "");
  const [targetYear, setTargetYear] = useState(
    initialData?.targetAcademicYear || new Date().getFullYear().toString()
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadTaxonomy() {
      setIsLoadingTaxonomy(true);
      const res = await getOnboardingTaxonomyAction();
      if (!mounted) return;

      if (res.success && res.data) {
        const loadedClasses = res.data.classes || [];
        const loadedBoards = res.data.boards || [];
        setClasses(loadedClasses);
        setBoards(loadedBoards);

        // Select initial class or default to Class 10
        if (!selectedClassId && loadedClasses.length > 0) {
          const defaultClass =
            loadedClasses.find((c) => c.name.toLowerCase() === (initialData?.className?.toLowerCase() || "class 10")) ||
            loadedClasses[0];
          setSelectedClassId(defaultClass.id);
          setClassName(defaultClass.name);
        }

        // Select initial board or default to CBSE / first board
        if (!selectedBoardId && loadedBoards.length > 0) {
          const defaultBoard =
            loadedBoards.find((b) => b.code?.toUpperCase() === "CBSE") || loadedBoards[0];
          setSelectedBoardId(defaultBoard.id);
        }
      } else {
        toast.error("Failed to load academic options. Please refresh.");
      }
      setIsLoadingTaxonomy(false);
    }

    loadTaxonomy();
    return () => {
      mounted = false;
    };
  }, []);

  const handleClassSelect = (cls: TaxonomyItem) => {
    setSelectedClassId(cls.id);
    setClassName(cls.name);

    // Auto-adjust stream suggestion based on class
    const classNum = parseInt(cls.name.replace(/\D/g, ""), 10);
    if (!isNaN(classNum) && classNum < 11) {
      setStream("General / Foundation (Classes 5-10)");
    } else if (stream === "General / Foundation (Classes 5-10)") {
      setStream(STREAM_OPTIONS[1]); // Science PCM
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedClassId) {
      toast.error("Please select your class / grade.");
      return;
    }

    if (!selectedBoardId) {
      toast.error("Please select your education board.");
      return;
    }

    if (!schoolName.trim()) {
      toast.error("Please enter or select your school / college name.");
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Saving your academic profile...");

    const res = await saveStudentOnboardingData({
      className,
      classId: selectedClassId,
      boardId: selectedBoardId,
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

  if (isLoadingTaxonomy) {
    return (
      <div className="py-12 flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        <p className="text-xs text-slate-400">Loading verified academic classes & boards...</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 text-left">
      <div className="space-y-1">
        <h3 className="text-xl font-bold text-white flex items-center gap-2">
          <GraduationCap className="w-6 h-6 text-blue-400" />
          Student Academic Information
        </h3>
        <p className="text-sm text-slate-400">
          Select your class, board, and school details from our verified national database.
        </p>
      </div>

      {/* Class Selection (Dynamic from database) */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
          Current Class / Grade <span className="text-red-400">*</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {classes.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={() => handleClassSelect(c)}
              className={`px-3 py-2.5 rounded-lg text-xs font-medium border transition-all text-center ${
                selectedClassId === c.id
                  ? "bg-blue-600/30 border-blue-500 text-blue-300 shadow-md shadow-blue-500/10 font-bold"
                  : "bg-slate-800/40 border-slate-700/60 text-slate-400 hover:border-slate-600 hover:text-slate-200"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* Education Board Selection */}
      <PremiumSelect
        label="Education Board"
        required
        icon={Building2}
        value={selectedBoardId}
        onChange={(e) => setSelectedBoardId(e.target.value)}
        options={boards.map((b) => ({
          value: b.id,
          label: `${b.name} (${b.code})`,
        }))}
      />

      {/* Academic Stream / Field */}
      <PremiumSelect
        label="Academic Stream / Track"
        icon={BookOpen}
        value={stream}
        onChange={(e) => setStream(e.target.value)}
        options={STREAM_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
      />

      {/* Location (State & District) - Placed before school search for location-aware ranking */}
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
          placeholder="e.g. Kolkata / Patna / North 24 Parganas"
        />
      </div>

      {/* School Name with Recognized Schools Search (73,377 Records, Priority Scored) */}
      <SchoolSearchInput
        label="School / Institution Name"
        required
        value={schoolName}
        state={state}
        district={district}
        onChange={(val) => {
          setSchoolName(val);
          setSchoolId(null);
        }}
        onSelectSchool={(school) => {
          setSchoolName(school.name);
          setSchoolId(school.id);
          if (school.state && !state) setState(school.state);
          if (school.district && !district) setDistrict(school.district);
        }}
        placeholder="Type school name or UDISE code (e.g. Kendriya Vidyalaya / DAV / DPS)"
      />

      {/* Target Academic Year */}
      <PremiumSelect
        label="Target Academic Year"
        icon={Calendar}
        value={targetYear}
        onChange={(e) => setTargetYear(e.target.value)}
        options={[
          { value: "2025", label: "Academic Session 2024 - 2025" },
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
            Save & Continue to Step 3
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </>
        )}
      </button>

      <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900/40 p-3 rounded-lg border border-slate-800/50">
        <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
        <span>Connected to database taxonomy with verified school directory records.</span>
      </div>
    </form>
  );
}
