"use client";

import React, { useState, useEffect } from "react";
import { Target, Calendar, Check, ArrowRight, Loader2, Sparkles, Compass, MapPin, BookOpen } from "lucide-react";
import { PremiumInput, PremiumSelect } from "@/components/ui/premium-input";
import {
  saveAspirantOnboardingData,
  getOnboardingTaxonomyAction,
  AspirantOnboardingData,
  TaxonomyItem,
} from "@/lib/auth/onboardingActions";
import toast from "react-hot-toast";

interface Props {
  onComplete: () => void;
  initialData?: Partial<AspirantOnboardingData>;
}

const PREP_LEVELS = [
  { id: "beginner", label: "Beginner", desc: "Just starting preparation / syllabus understanding" },
  { id: "intermediate", label: "Intermediate", desc: "Covered 50%+ syllabus / solving mock tests" },
  { id: "advanced", label: "Advanced", desc: "Revision stage / focus on speed & accuracy" },
];

const PREP_MODES = [
  { id: "self_study", label: "Self-Study" },
  { id: "online_coaching", label: "Online Live / Recorded Classes" },
  { id: "offline_coaching", label: "Offline Coaching Institute" },
];

export function AspirantStepForm({ onComplete, initialData }: Props) {
  const [exams, setExams] = useState<TaxonomyItem[]>([]);
  const [isLoadingTaxonomy, setIsLoadingTaxonomy] = useState(true);

  const [selectedExamIds, setSelectedExamIds] = useState<string[]>(
    initialData?.targetExamIds || []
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

  useEffect(() => {
    let mounted = true;
    async function loadExams() {
      setIsLoadingTaxonomy(true);
      const res = await getOnboardingTaxonomyAction();
      if (!mounted) return;

      if (res.success && res.data) {
        const loadedExams = res.data.exams || [];
        setExams(loadedExams);

        // Pre-select first exam or match initialData if none selected
        if (selectedExamIds.length === 0 && loadedExams.length > 0) {
          // Check if initialData had targetExams strings
          if (initialData?.targetExams && initialData.targetExams.length > 0) {
            const matchedIds = loadedExams
              .filter((e) =>
                initialData.targetExams!.some(
                  (name) => name.toLowerCase() === e.name.toLowerCase()
                )
              )
              .map((e) => e.id);
            if (matchedIds.length > 0) {
              setSelectedExamIds(matchedIds);
            } else {
              setSelectedExamIds([loadedExams[0].id]);
            }
          } else {
            setSelectedExamIds([loadedExams[0].id]);
          }
        }
      } else {
        toast.error("Failed to load available competitive exams.");
      }
      setIsLoadingTaxonomy(false);
    }

    loadExams();
    return () => {
      mounted = false;
    };
  }, []);

  const toggleExam = (examId: string) => {
    if (selectedExamIds.includes(examId)) {
      if (selectedExamIds.length === 1) {
        toast.error("Please select at least one target exam.");
        return;
      }
      setSelectedExamIds((prev) => prev.filter((id) => id !== examId));
    } else {
      if (selectedExamIds.length >= 4) {
        toast.error("You can select up to 4 target exams.");
        return;
      }
      setSelectedExamIds((prev) => [...prev, examId]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedExamIds.length === 0) {
      toast.error("Please select at least one target competitive exam.");
      return;
    }

    const selectedExamObjects = exams.filter((e) => selectedExamIds.includes(e.id));
    const selectedExamNames = selectedExamObjects.map((e) => e.name);

    setIsSubmitting(true);
    const toastId = toast.loading("Saving your competitive preparation goals...");

    const res = await saveAspirantOnboardingData({
      targetExamIds: selectedExamIds,
      targetExams: selectedExamNames,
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

  if (isLoadingTaxonomy) {
    return (
      <div className="py-12 flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        <p className="text-xs text-slate-400">Loading verified competitive exams from database...</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 text-left">
      <div className="space-y-1">
        <h3 className="text-xl font-bold text-white flex items-center gap-2">
          <Target className="w-6 h-6 text-indigo-400" />
          Aspirant Competitive Preparation Setup
        </h3>
        <p className="text-sm text-slate-400">
          Select up to 4 competitive exams to tailor your mocks, analytics, and target ranking benchmarks.
        </p>
      </div>

      {/* Target Exams Multi-select (From database public.exams) */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider flex items-center justify-between">
          <span>Target Competitive Exams (Select 1 to 4) <span className="text-red-400">*</span></span>
          <span className="text-indigo-400 lowercase text-xs font-normal">
            {selectedExamIds.length} of 4 selected
          </span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-700">
          {exams.map((exam) => {
            const isSelected = selectedExamIds.includes(exam.id);
            return (
              <button
                type="button"
                key={exam.id}
                onClick={() => toggleExam(exam.id)}
                className={`p-3 rounded-xl border text-xs text-left font-medium transition-all flex items-center justify-between gap-2 ${
                  isSelected
                    ? "bg-indigo-600/25 border-indigo-500 text-indigo-200 shadow-md shadow-indigo-500/10"
                    : "bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                <div>
                  <div className="font-semibold text-white">{exam.name}</div>
                  {exam.code && (
                    <div className="text-[10px] text-slate-500 uppercase tracking-wider mt-0.5">{exam.code}</div>
                  )}
                </div>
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
        <div className="grid grid-cols-4 gap-2">
          {[2025, 2026, 2027, 2028].map((yr) => (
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
          label="City / Base Location"
          icon={MapPin}
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="e.g. Kolkata / New Delhi / Patna / Kota"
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
            Save & Continue to Step 3
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </>
        )}
      </button>

      <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900/40 p-3 rounded-lg border border-slate-800/50">
        <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
        <span>Target exams are linked to normalized competitive test series in the database.</span>
      </div>
    </form>
  );
}
