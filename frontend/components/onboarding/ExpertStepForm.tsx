"use client";

import React, { useState, useEffect } from "react";
import {
  Award,
  BookOpen,
  ShieldAlert,
  ArrowRight,
  Loader2,
  CheckCircle2,
  UserCheck,
  GraduationCap,
  Clock,
  Link as LinkIcon,
} from "lucide-react";
import { PremiumInput, PremiumSelect } from "@/components/ui/premium-input";
import {
  saveExpertOnboardingData,
  getOnboardingTaxonomyAction,
  ExpertOnboardingData,
  TaxonomyItem,
} from "@/lib/auth/onboardingActions";
import toast from "react-hot-toast";

interface Props {
  onComplete: () => void;
  initialData?: Partial<ExpertOnboardingData>;
}

const LANGUAGES = ["English", "Hindi", "Bengali", "Bilingual (English + Hindi)", "Regional Languages"];

export function ExpertStepForm({ onComplete, initialData }: Props) {
  const [subjects, setSubjects] = useState<TaxonomyItem[]>([]);
  const [isLoadingTaxonomy, setIsLoadingTaxonomy] = useState(true);

  const [designation, setDesignation] = useState(initialData?.designation || "");
  const [qualification, setQualification] = useState(initialData?.qualification || "");
  const [specializationSubjectId, setSpecializationSubjectId] = useState<string | null>(
    initialData?.specializationSubjectId || null
  );
  const [specialization, setSpecialization] = useState(initialData?.specialization || "");
  const [experienceYears, setExperienceYears] = useState<number>(
    initialData?.experienceYears ?? 0
  );
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(
    initialData?.teachingLanguages?.length ? initialData.teachingLanguages : ["English"]
  );
  const [bio, setBio] = useState(initialData?.bio || "");
  const [docUrl, setDocUrl] = useState(initialData?.verificationDocumentUrl || "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadSubjects() {
      setIsLoadingTaxonomy(true);
      const res = await getOnboardingTaxonomyAction();
      if (!mounted) return;

      if (res.success && res.data) {
        const loadedSubjects = res.data.subjects || [];
        setSubjects(loadedSubjects);

        if (!specialization && loadedSubjects.length > 0) {
          const firstSubj = loadedSubjects[0];
          setSpecializationSubjectId(firstSubj.id);
          setSpecialization(firstSubj.name);
        }
      } else {
        toast.error("Failed to load subject specializations.");
      }
      setIsLoadingTaxonomy(false);
    }

    loadSubjects();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSubjectChange = (subjectId: string) => {
    setSpecializationSubjectId(subjectId);
    const found = subjects.find((s) => s.id === subjectId);
    if (found) {
      setSpecialization(found.name);
    }
  };

  const toggleLanguage = (lang: string) => {
    if (selectedLanguages.includes(lang)) {
      if (selectedLanguages.length === 1) {
        toast.error("Please select at least one authoring language.");
        return;
      }
      setSelectedLanguages((prev) => prev.filter((l) => l !== lang));
    } else {
      setSelectedLanguages((prev) => [...prev, lang]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!designation.trim()) {
      toast.error("Please provide your current designation or academic title.");
      return;
    }

    if (!qualification.trim()) {
      toast.error("Please provide your highest academic qualification.");
      return;
    }

    if (!specialization.trim()) {
      toast.error("Please select your primary subject specialization.");
      return;
    }

    if (selectedLanguages.length === 0) {
      toast.error("Please select at least one authoring language.");
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Submitting expert credentials...");

    const res = await saveExpertOnboardingData({
      designation: designation.trim(),
      qualification: qualification.trim(),
      specialization: specialization.trim(),
      specializationSubjectId: specializationSubjectId || null,
      teachingLanguages: selectedLanguages,
      experienceYears: Number(experienceYears) || 0,
      bio: bio.trim(),
      verificationDocumentUrl: docUrl.trim(),
    });

    setIsSubmitting(false);

    if (res.success) {
      toast.success("Expert credentials submitted for review!", { id: toastId });
      onComplete();
    } else {
      toast.error(res.error || "Failed to submit expert credentials.", { id: toastId });
    }
  };

  if (isLoadingTaxonomy) {
    return (
      <div className="py-12 flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 text-amber-500 animate-spin" />
        <p className="text-xs text-slate-400">Loading verified subject specializations...</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 text-left">
      <div className="space-y-1">
        <h3 className="text-xl font-bold text-white flex items-center gap-2">
          <Award className="w-6 h-6 text-amber-400" />
          Expert Qualification & Specialization Setup
        </h3>
        <p className="text-sm text-slate-400">
          Provide your subject qualifications and authoring background for verification by platform admins.
        </p>
      </div>

      {/* Designation & Qualification */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <PremiumInput
          label="Current Designation / Title"
          required
          icon={UserCheck}
          value={designation}
          onChange={(e) => setDesignation(e.target.value)}
          placeholder="e.g. Senior Faculty / Assistant Professor / Subject Expert"
        />

        <PremiumInput
          label="Highest Academic Qualification"
          required
          icon={GraduationCap}
          value={qualification}
          onChange={(e) => setQualification(e.target.value)}
          placeholder="e.g. Ph.D / M.Sc / M.Tech / B.Ed"
        />
      </div>

      {/* Specialization Domain (from database public.subjects) */}
      <PremiumSelect
        label="Primary Subject Specialization"
        required
        icon={BookOpen}
        value={specializationSubjectId || ""}
        onChange={(e) => handleSubjectChange(e.target.value)}
        options={subjects.map((s) => ({
          value: s.id,
          label: s.code ? `${s.name} (${s.code})` : s.name,
        }))}
      />

      {/* Experience & Languages */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <PremiumInput
          label="Teaching / Authoring Experience (Years)"
          type="number"
          min="0"
          max="50"
          icon={Clock}
          value={experienceYears}
          onChange={(e) => setExperienceYears(Number(e.target.value))}
        />

        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
            Authoring Languages <span className="text-red-400">*</span>
          </label>
          <div className="flex flex-wrap gap-2 pt-1">
            {LANGUAGES.map((lang) => {
              const active = selectedLanguages.includes(lang);
              return (
                <button
                  type="button"
                  key={lang}
                  onClick={() => toggleLanguage(lang)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    active
                      ? "bg-amber-500/20 border-amber-500/60 text-amber-300 shadow-sm"
                      : "bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700"
                  }`}
                >
                  {lang}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bio / Profile summary */}
      <div className="space-y-1.5">
        <label className="block text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
          Professional Bio / Academic Background
        </label>
        <textarea
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Briefly describe your subject expertise, publications, or competitive exam mentoring experience..."
          className="w-full p-3.5 bg-slate-950/70 border border-slate-800/90 hover:border-slate-700/90 focus:border-amber-500/80 focus:ring-2 focus:ring-amber-500/20 rounded-xl text-xs sm:text-sm font-medium text-slate-100 placeholder:text-slate-500 focus:outline-none transition-all duration-200 resize-none shadow-inner"
        />
      </div>

      {/* Verification Document URL */}
      <PremiumInput
        label="LinkedIn / Portfolio / CV Link (Optional for Fast-track Verification)"
        type="url"
        icon={LinkIcon}
        value={docUrl}
        onChange={(e) => setDocUrl(e.target.value)}
        placeholder="https://linkedin.com/in/... or Google Drive link to credentials"
      />

      {/* Verification Notice */}
      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-200/90 leading-relaxed">
          <span className="font-semibold text-amber-300">Admin Verification Policy:</span> Expert accounts require verification by the Platform Administrator before publishing live mock exams and questions. You can draft content immediately upon entering the dashboard.
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-3.5 px-4 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 disabled:opacity-50 text-white font-medium text-sm rounded-xl transition-all shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 group"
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
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>Linked to database subject taxonomy and expert verification registry.</span>
      </div>
    </form>
  );
}
