"use client";

import React, { useState, useEffect } from "react";
import {
  Award,
  BookOpen,
  ArrowRight,
  Loader2,
  Check,
  UserCheck,
  GraduationCap,
  Clock,
  Globe,
  FileText,
  ShieldCheck,
} from "lucide-react";
import {
  saveExpertOnboardingData,
  getOnboardingTaxonomyAction,
  ExpertOnboardingData,
  TaxonomyItem,
  LanguageItem,
} from "@/lib/auth/onboardingActions";
import toast from "react-hot-toast";

interface Props {
  onComplete: () => void;
  initialData?: Partial<ExpertOnboardingData>;
}

export function ExpertStepForm({ onComplete, initialData }: Props) {
  const [subjects, setSubjects] = useState<TaxonomyItem[]>([]);
  const [languages, setLanguages] = useState<string[]>([]);
  const [isLoadingTaxonomy, setIsLoadingTaxonomy] = useState(true);

  const [designation, setDesignation] = useState(initialData?.designation || "Senior Faculty");
  const [qualification, setQualification] = useState(initialData?.qualification || "M.Sc., B.Ed.");
  const [specializationSubjectId, setSpecializationSubjectId] = useState<string | null>(
    initialData?.specializationSubjectId || null
  );
  const [specialization, setSpecialization] = useState(initialData?.specialization || "");
  const [experienceYears, setExperienceYears] = useState<number>(
    initialData?.experienceYears ?? 5
  );
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(
    initialData?.teachingLanguages?.length ? initialData.teachingLanguages : []
  );
  const [bio, setBio] = useState(initialData?.bio || "");
  const [docUrl, setDocUrl] = useState(initialData?.verificationDocumentUrl || "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadSubjectsAndLanguages() {
      setIsLoadingTaxonomy(true);
      const res = await getOnboardingTaxonomyAction();
      if (!mounted) return;

      if (res.success && res.data) {
        const loadedSubjects = res.data.subjects || [];
        setSubjects(loadedSubjects);

        if (res.data.languages && res.data.languages.length > 0) {
          const dbLanguages = res.data.languages.map((l: LanguageItem) => l.name);
          setLanguages(dbLanguages);
          if (selectedLanguages.length === 0 && dbLanguages.length > 0) {
            setSelectedLanguages([dbLanguages[0]]);
          }
        }

        if (!specialization && loadedSubjects.length > 0) {
          const firstSubj = loadedSubjects[0];
          setSpecializationSubjectId(firstSubj.id);
          setSpecialization(firstSubj.name);
        }
      } else {
        toast.error("Failed to load academic subjects and languages.");
      }
      setIsLoadingTaxonomy(false);
    }

    loadSubjectsAndLanguages();
    return () => {
      mounted = false;
    };
  }, []);

  const toggleLanguage = (lang: string) => {
    if (selectedLanguages.includes(lang)) {
      if (selectedLanguages.length === 1) {
        toast.error("Please select at least one language.");
        return;
      }
      setSelectedLanguages((prev) => prev.filter((l) => l !== lang));
    } else {
      setSelectedLanguages((prev) => [...prev, lang]);
    }
  };

  const handleSubjectChange = (subjectId: string) => {
    setSpecializationSubjectId(subjectId);
    const found = subjects.find((s) => s.id === subjectId);
    if (found) {
      setSpecialization(found.name);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!designation.trim()) {
      toast.error("Please provide your current designation.");
      return;
    }

    if (!qualification.trim()) {
      toast.error("Please provide your academic qualification.");
      return;
    }

    if (selectedLanguages.length === 0) {
      toast.error("Please select at least one teaching/authoring language.");
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Saving your educator credentials...");

    const res = await saveExpertOnboardingData({
      designation: designation.trim(),
      qualification: qualification.trim(),
      specialization: specialization.trim(),
      specializationSubjectId: specializationSubjectId || null,
      experienceYears,
      teachingLanguages: selectedLanguages,
      bio: bio.trim(),
      verificationDocumentUrl: docUrl.trim() || undefined,
    });

    setIsSubmitting(false);

    if (res.success) {
      toast.success("Credentials submitted for verification!", { id: toastId });
      onComplete();
    } else {
      toast.error(res.error || "Failed to save educator profile.", { id: toastId });
    }
  };

  if (isLoadingTaxonomy) {
    return (
      <div className="py-16 flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 text-[#6547F5] dark:text-indigo-400 animate-spin" />
        <p className="text-xs text-[#68718B] dark:text-slate-400">Loading academic subjects from database...</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 text-left">
      {/* Form Section Header */}
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[#F0EEFF] dark:bg-indigo-950/60 text-[#6547F5] dark:text-indigo-400 flex items-center justify-center shrink-0 border border-[#DDD6FE] dark:border-indigo-800/80">
          <Award className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-lg sm:text-xl font-bold text-[#151B36] dark:text-white tracking-tight">
            Subject Matter Expert Profile
          </h3>
          <p className="text-xs sm:text-[13px] text-[#68718B] dark:text-slate-400 mt-0.5">
            Submit your teaching credentials and subject specialization for verification.
          </p>
        </div>
      </div>

      {/* Designation & Qualification */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
            Current Designation / Title <span className="text-red-500 font-bold">*</span>
          </label>
          <div className="relative flex items-center">
            <div className="absolute left-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <UserCheck className="w-4 h-4" />
            </div>
            <input
              type="text"
              required
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder="e.g. Senior Physics Faculty, Head of Dept"
              className="w-full h-[50px] pl-11 pr-4 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 focus:outline-none transition-all shadow-xs"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
            Highest Qualification <span className="text-red-500 font-bold">*</span>
          </label>
          <div className="relative flex items-center">
            <div className="absolute left-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <GraduationCap className="w-4 h-4" />
            </div>
            <input
              type="text"
              required
              value={qualification}
              onChange={(e) => setQualification(e.target.value)}
              placeholder="e.g. M.Sc. Physics, Ph.D., B.Ed."
              className="w-full h-[50px] pl-11 pr-4 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 focus:outline-none transition-all shadow-xs"
            />
          </div>
        </div>
      </div>

      {/* Specialization & Experience */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
            Primary Subject Specialization <span className="text-red-500 font-bold">*</span>
          </label>
          <div className="relative flex items-center">
            <div className="absolute left-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <BookOpen className="w-4 h-4" />
            </div>
            <select
              value={specializationSubjectId || ""}
              onChange={(e) => handleSubjectChange(e.target.value)}
              className="w-full h-[50px] pl-11 pr-10 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 focus:outline-none transition-all cursor-pointer appearance-none shadow-xs"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id} className="bg-white dark:bg-slate-900 text-[#151B36] dark:text-slate-100 py-2">
                  {s.name}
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
            Years of Teaching / Authoring
          </label>
          <div className="relative flex items-center">
            <div className="absolute left-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <Clock className="w-4 h-4" />
            </div>
            <input
              type="number"
              min={0}
              max={50}
              value={experienceYears}
              onChange={(e) => setExperienceYears(parseInt(e.target.value, 10) || 0)}
              className="w-full h-[50px] pl-11 pr-4 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 focus:outline-none transition-all shadow-xs"
            />
          </div>
        </div>
      </div>

      {/* Languages Multiselect */}
      <div className="space-y-2">
        <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight flex items-center gap-1.5">
          <Globe className="w-4 h-4 text-[#6547F5] dark:text-indigo-400" />
          Authoring & Review Languages <span className="text-red-500 font-bold">*</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {languages.map((lang) => {
            const isSelected = selectedLanguages.includes(lang);
            return (
              <button
                type="button"
                key={lang}
                onClick={() => toggleLanguage(lang)}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? "bg-[#6547F5] text-white border-transparent shadow-xs"
                    : "bg-white dark:bg-slate-900 hover:bg-[#F8F9FE] dark:hover:bg-slate-800/80 border-[#E7E9F2] dark:border-slate-800 text-[#151B36] dark:text-slate-200"
                }`}
              >
                <span>{lang}</span>
                {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Brief Professional Bio */}
      <div className="space-y-1.5">
        <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
          Professional Summary / Teaching Highlights
        </label>
        <textarea
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Briefly highlight your teaching achievements, publications, or competitive coaching experience..."
          className="w-full p-3.5 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-medium text-[#151B36] dark:text-slate-100 placeholder:text-[#8E95A9] dark:placeholder:text-slate-500 focus:outline-none transition-all shadow-xs resize-none"
        />
      </div>

      {/* Verification Document URL */}
      <div className="space-y-1.5">
        <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
          Credential / Certificate Link (Optional)
        </label>
        <div className="relative flex items-center">
          <div className="absolute left-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
            <FileText className="w-4 h-4" />
          </div>
          <input
            type="url"
            value={docUrl}
            onChange={(e) => setDocUrl(e.target.value)}
            placeholder="Google Drive, LinkedIn profile, or institutional ID link"
            className="w-full h-[50px] pl-11 pr-4 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 placeholder:text-[#8E95A9] dark:placeholder:text-slate-500 focus:outline-none transition-all shadow-xs"
          />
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
              <span>Submitting for Review...</span>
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
          <span>Expert author profiles are peer-reviewed before content authoring privileges activate.</span>
        </div>
      </div>
    </form>
  );
}
