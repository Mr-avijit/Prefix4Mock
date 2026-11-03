"use client";

import React, { useState, useEffect } from "react";
import {
  Target,
  Calendar,
  Check,
  ArrowRight,
  Loader2,
  Compass,
  MapPin,
  BookOpen,
  ShieldCheck,
} from "lucide-react";
import {
  saveAspirantOnboardingData,
  getOnboardingTaxonomyAction,
  AspirantOnboardingData,
  TaxonomyItem,
  PrepItem,
} from "@/lib/auth/onboardingActions";
import toast from "react-hot-toast";

interface Props {
  onComplete: () => void;
  initialData?: Partial<AspirantOnboardingData>;
}

export function AspirantStepForm({ onComplete, initialData }: Props) {
  const [exams, setExams] = useState<TaxonomyItem[]>([]);
  const [prepLevels, setPrepLevels] = useState<PrepItem[]>([]);
  const [prepModes, setPrepModes] = useState<PrepItem[]>([]);
  const [isLoadingTaxonomy, setIsLoadingTaxonomy] = useState(true);

  const [selectedExamIds, setSelectedExamIds] = useState<string[]>(
    initialData?.targetExamIds || []
  );
  const [targetYear, setTargetYear] = useState<number>(
    initialData?.targetYear || new Date().getFullYear()
  );
  const [preparationLevel, setPreparationLevel] = useState<string>(
    initialData?.preparationLevel || ""
  );
  const [preparationMode, setPreparationMode] = useState<string>(
    initialData?.preparationMode || ""
  );
  const [city, setCity] = useState(initialData?.city || "Kolkata");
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

        if (res.data.preparationLevels && res.data.preparationLevels.length > 0) {
          setPrepLevels(res.data.preparationLevels);
          if (!initialData?.preparationLevel) {
            const intermediate = res.data.preparationLevels.find((l) => l.id === "intermediate") || res.data.preparationLevels[0];
            setPreparationLevel(intermediate.id);
          }
        }

        if (res.data.preparationModes && res.data.preparationModes.length > 0) {
          setPrepModes(res.data.preparationModes);
          if (!initialData?.preparationMode) {
            setPreparationMode(res.data.preparationModes[0].id);
          }
        }

        if (selectedExamIds.length === 0 && loadedExams.length > 0) {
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
      <div className="py-16 flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 text-[#6547F5] dark:text-indigo-400 animate-spin" />
        <p className="text-xs text-[#68718B] dark:text-slate-400">Loading verified competitive exams from database...</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 text-left">
      {/* Form Section Header */}
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[#F0EEFF] dark:bg-indigo-950/60 text-[#6547F5] dark:text-indigo-400 flex items-center justify-center shrink-0 border border-[#DDD6FE] dark:border-indigo-800/80">
          <Target className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-lg sm:text-xl font-bold text-[#151B36] dark:text-white tracking-tight">
            Competitive Exam Aspirant Setup
          </h3>
          <p className="text-xs sm:text-[13px] text-[#68718B] dark:text-slate-400 mt-0.5">
            Select your target exams and timeline for tailored mock test series.
          </p>
        </div>
      </div>

      {/* Target Competitive Exams */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
            Target Competitive Exams <span className="text-red-500 font-bold">*</span>
          </label>
          <span className="text-[11px] text-[#68718B] dark:text-slate-400">Select 1 to 4 exams</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {exams.map((exam) => {
            const isSelected = selectedExamIds.includes(exam.id);
            return (
              <button
                type="button"
                key={exam.id}
                onClick={() => toggleExam(exam.id)}
                className={`p-3 rounded-xl border text-left transition-all flex items-start justify-between gap-2 cursor-pointer ${
                  isSelected
                    ? "bg-[#6547F5] text-white border-transparent shadow-md shadow-[#6547F5]/25"
                    : "bg-white dark:bg-slate-900 hover:bg-[#F8F9FE] dark:hover:bg-slate-800/80 border-[#E7E9F2] dark:border-slate-800 text-[#151B36] dark:text-slate-200"
                }`}
              >
                <div className="min-w-0">
                  <div className={`text-xs sm:text-sm font-bold truncate ${isSelected ? "text-white" : "text-[#151B36] dark:text-slate-100"}`}>
                    {exam.name}
                  </div>
                  <div className={`text-[11px] truncate uppercase font-semibold mt-0.5 ${isSelected ? "text-white/80" : "text-[#8E95A9] dark:text-slate-400"}`}>
                    {exam.code} {exam.exam_type ? `• ${exam.exam_type}` : ""}
                  </div>
                </div>
                {isSelected && <Check className="w-4 h-4 stroke-[3] shrink-0 text-white mt-0.5" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Target Year Selection */}
      <div className="space-y-2">
        <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-[#6547F5] dark:text-indigo-400" />
          Target Exam Year
        </label>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
          {[2025, 2026, 2027, 2028].map((yr) => (
            <button
              type="button"
              key={yr}
              onClick={() => setTargetYear(yr)}
              className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-bold transition-all text-center cursor-pointer ${
                targetYear === yr
                  ? "bg-[#6547F5] text-white border-transparent shadow-xs"
                  : "bg-white dark:bg-slate-900 hover:bg-[#F8F9FE] dark:hover:bg-slate-800/80 border-[#E7E9F2] dark:border-slate-800 text-[#151B36] dark:text-slate-200"
              }`}
            >
              {yr} Target
            </button>
          ))}
        </div>
      </div>

      {/* Preparation Level */}
      <div className="space-y-2">
        <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight flex items-center gap-1.5">
          <Compass className="w-4 h-4 text-[#6547F5] dark:text-indigo-400" />
          Current Preparation Stage
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {prepLevels.map((lvl) => (
            <button
              type="button"
              key={lvl.id}
              onClick={() => setPreparationLevel(lvl.id)}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                preparationLevel === lvl.id
                  ? "bg-[#F5F3FF] dark:bg-indigo-950/50 border-[#6547F5] dark:border-indigo-600 text-[#6547F5] dark:text-indigo-300 shadow-xs"
                  : "bg-white dark:bg-slate-900 hover:bg-[#F8F9FE] dark:hover:bg-slate-800/80 border-[#E7E9F2] dark:border-slate-800 text-[#151B36] dark:text-slate-200"
              }`}
            >
              <div className="text-xs sm:text-sm font-bold text-[#151B36] dark:text-slate-100 mb-0.5">{lvl.label}</div>
              {lvl.description && <div className="text-[11px] text-[#68718B] dark:text-slate-400 leading-snug">{lvl.description}</div>}
            </button>
          ))}
        </div>
      </div>

      {/* Mode & City */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
            Preparation Mode
          </label>
          <div className="relative flex items-center">
            <select
              value={preparationMode}
              onChange={(e) => setPreparationMode(e.target.value)}
              className="w-full h-[50px] px-3.5 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 focus:outline-none transition-all cursor-pointer appearance-none shadow-xs"
            >
              {prepModes.map((m) => (
                <option key={m.id} value={m.id} className="bg-white dark:bg-slate-900 text-[#151B36] dark:text-slate-100 py-2">
                  {m.label}
                </option>
              ))}
            </select>
            <div className="absolute right-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
            Preparation City / Town
          </label>
          <div className="relative flex items-center">
            <div className="absolute left-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <MapPin className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Kolkata, Delhi, Patna"
              className="w-full h-[50px] pl-11 pr-4 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 placeholder:text-[#8E95A9] dark:placeholder:text-slate-500 focus:outline-none transition-all shadow-xs"
            />
          </div>
        </div>
      </div>

      {/* Submit Button */}
      <div className="pt-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-4 px-6 bg-gradient-to-r from-[#6547F5] to-[#7C3AED] hover:from-[#5A3EE0] hover:to-[#6D28D9] disabled:opacity-60 text-white font-bold text-sm sm:text-base rounded-xl shadow-lg shadow-[#6547F5]/25 flex items-center justify-center gap-2 transition-all transform active:scale-[0.99] cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Saving Goals...</span>
            </>
          ) : (
            <>
              <span>Save & Continue to Step 3</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>

        <div className="mt-3.5 flex items-center justify-center gap-1.5 text-xs text-[#68718B] dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-[#16A36A] dark:text-emerald-400" />
          <span>Target exam benchmarks are calibrated against real previous-year percentiles.</span>
        </div>
      </div>
    </form>
  );
}
