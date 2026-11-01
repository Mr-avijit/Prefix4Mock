"use client";

import React, { useState } from "react";
import { Target, Calendar, Check, ArrowRight, Loader2, Sparkles, Compass, MapPin, BookOpen } from "lucide-react";
import { PremiumInput, PremiumSelect } from "@/components/ui/premium-input";
import { saveAspirantOnboardingData, AspirantOnboardingData } from "@/lib/auth/onboardingActions";
import toast from "react-hot-toast";

interface Props {
  onComplete: () => void;
  initialData?: Partial<AspirantOnboardingData>;
}

const POPULAR_EXAMS = [
  "UPSC Civil Services (CSE)",
  "SSC CGL / CHSL",
  "IBPS PO / SBI Clerk",
  "NEET UG (Medical)",
  "JEE Main & Advanced",
  "GATE / ESE",
  "State PSC (UPPSC, BPSC, MPSC, etc.)",
  "Railways RRB NTPC",
  "CAT / MBA Entrance",
  "CLAT / Law Entrance",
  "Teaching / UGC NET / CTET",
  "Defense (NDA / CDS / AFCAT)",
];

const PREP_LEVELS = [
  { id: "beginner", label: "Beginner", desc: "Just starting preparation / understanding syllabus" },
  { id: "intermediate", label: "Intermediate", desc: "Covered 50%+ syllabus / solving mock tests" },
  { id: "advanced", label: "Advanced", desc: "Revision stage / focus on speed & accuracy" },
];

const PREP_MODES = [
  { id: "self_study", label: "Self-Study" },
  { id: "online_coaching", label: "Online Live / Recorded Classes" },
  { id: "offline_coaching", label: "Offline Coaching Institute" },
];

export function AspirantStepForm({ onComplete, initialData }: Props) {
  const [selectedExams, setSelectedExams] = useState<string[]>(
    initialData?.targetExams?.length ? initialData.targetExams : ["UPSC Civil Services (CSE)"]
  );
  const [targetYear, setTargetYear] = useState<number>(
    initialData?.targetYear || new Date().getFullYear()
  );
  const [preparationLevel, setPreparationLevel] = useState<string>(
    initialData?.preparationLevel || "intermediate"
  );
  const [preparationMode, setPreparationMode] = useState<string>(
    initialData?.preparationMode || "self_study"
  );
  const [city, setCity] = useState(initialData?.city || "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const toggleExam = (exam: string) => {
    if (selectedExams.includes(exam)) {
      if (selectedExams.length === 1) {
        toast.error("Please select at least one target exam.");
        return;
      }
      setSelectedExams((prev) => prev.filter((item) => item !== exam));
    } else {
      if (selectedExams.length >= 4) {
        toast.error("You can select up to 4 target exams.");
        return;
      }
      setSelectedExams((prev) => [...prev, exam]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedExams.length === 0) {
      toast.error("Please select at least one target exam.");
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Saving your preparation profile...");

    const res = await saveAspirantOnboardingData({
      targetExams: selectedExams,
      targetYear,
      preparationLevel,
      preparationMode,
      city: city.trim(),
    });

    setIsSubmitting(false);

    if (res.success) {
      toast.success("Preparation goals saved successfully!", { id: toastId });
      onComplete();
    } else {
      toast.error(res.error || "Failed to save preparation profile.", { id: toastId });
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 text-left">
      <div className="space-y-1">
        <h3 className="text-xl font-bold text-white flex items-center gap-2">
          <Target className="w-6 h-6 text-indigo-400" />
          Aspirant Competitive Preparation Setup
        </h3>
        <p className="text-sm text-slate-400">
          Select your target exams and preparation strategy for tailored test series and analytics.
        </p>
      </div>

      {/* Target Exams Multi-select */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center justify-between">
          <span>Target Competitive Exams (Select 1 to 4) <span className="text-red-400">*</span></span>
          <span className="text-blue-400 lowercase text-xs font-normal">
            {selectedExams.length} selected
          </span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-700">
          {POPULAR_EXAMS.map((exam) => {
            const isSelected = selectedExams.includes(exam);
            return (
              <button
                type="button"
                key={exam}
                onClick={() => toggleExam(exam)}
                className={`p-3 rounded-xl border text-xs text-left font-medium transition-all flex items-center justify-between gap-2 ${
                  isSelected
                    ? "bg-indigo-600/25 border-indigo-500 text-indigo-200 shadow-md shadow-indigo-500/10"
                    : "bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                <span>{exam}</span>
                {isSelected && (
                  <div className="w-4 h-4 rounded-full bg-indigo-500 text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Target Year */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-indigo-400" />
          Target Exam Attempt Year
        </label>
        <div className="grid grid-cols-3 gap-2">
          {[2025, 2026, 2027].map((yr) => (
            <button
              type="button"
              key={yr}
              onClick={() => setTargetYear(yr)}
              className={`py-2.5 rounded-xl text-xs font-semibold border transition-all ${
                targetYear === yr
                  ? "bg-indigo-600/30 border-indigo-500 text-indigo-300"
                  : "bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700"
              }`}
            >
              {yr} Target
            </button>
          ))}
        </div>
      </div>

      {/* Preparation Level */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-blue-400" />
          Current Preparation Stage
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {PREP_LEVELS.map((lvl) => (
            <button
              type="button"
              key={lvl.id}
              onClick={() => setPreparationLevel(lvl.id)}
              className={`p-3 rounded-xl border text-left transition-all ${
                preparationLevel === lvl.id
                  ? "bg-blue-600/25 border-blue-500 text-blue-200"
                  : "bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700"
              }`}
            >
              <div className="text-xs font-bold text-white mb-0.5">{lvl.label}</div>
              <div className="text-[11px] text-slate-400 leading-snug">{lvl.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Mode & City */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <PremiumSelect
          label="Preparation Mode"
          icon={BookOpen}
          value={preparationMode}
          onChange={(e) => setPreparationMode(e.target.value)}
          options={PREP_MODES.map((m) => ({ value: m.id, label: m.label }))}
        />

        <PremiumInput
          label="City / Location"
          icon={MapPin}
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="e.g. New Delhi / Kota / Prayagraj"
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-3.5 px-4 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 text-white font-medium text-sm rounded-xl transition-all shadow-lg shadow-indigo-500/20 flex items-center justify-center gap-2 group"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Saving Profile...
          </>
        ) : (
          <>
            Continue to Aspirant Dashboard
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </>
        )}
      </button>

      <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900/40 p-3 rounded-lg border border-slate-800/50">
        <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
        <span>Your targets can be modified anytime in Aspirant Preparation Settings.</span>
      </div>
    </form>
  );
}
