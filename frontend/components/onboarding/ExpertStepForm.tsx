"use client";

import React, { useState } from "react";
import { Award, BookOpen, ShieldAlert, ArrowRight, Loader2, FileText, CheckCircle2, UserCheck, GraduationCap, Clock, Link as LinkIcon } from "lucide-react";
import { PremiumInput, PremiumSelect } from "@/components/ui/premium-input";
import { saveExpertOnboardingData, ExpertOnboardingData } from "@/lib/auth/onboardingActions";
import toast from "react-hot-toast";

interface Props {
  onComplete: () => void;
  initialData?: Partial<ExpertOnboardingData>;
}

const SPECIALIZATIONS = [
  "Physics (NEET / JEE / K12)",
  "Chemistry (Organic / Inorganic / Physical)",
  "Mathematics & Calculus",
  "Biology & Life Sciences",
  "General Studies / Indian Polity & UPSC",
  "Quantitative Aptitude & Data Interpretation",
  "Logical Reasoning & Verbal Ability",
  "English Language & Pedagogy",
  "Computer Science & IT",
  "Current Affairs & General Awareness",
];

const LANGUAGES = ["English", "Hindi", "Bilingual (English + Hindi)", "Regional Languages"];

export function ExpertStepForm({ onComplete, initialData }: Props) {
  const [designation, setDesignation] = useState(initialData?.designation || "Senior Content Author");
  const [qualification, setQualification] = useState(initialData?.qualification || "M.Sc Physics / B.Tech");
  const [specialization, setSpecialization] = useState(
    initialData?.specialization || SPECIALIZATIONS[0]
  );
  const [experienceYears, setExperienceYears] = useState<number>(
    initialData?.experienceYears || 5
  );
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(
    initialData?.teachingLanguages?.length ? initialData.teachingLanguages : ["English", "Hindi"]
  );
  const [bio, setBio] = useState(initialData?.bio || "");
  const [docUrl, setDocUrl] = useState(initialData?.verificationDocumentUrl || "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const toggleLanguage = (lang: string) => {
    if (selectedLanguages.includes(lang)) {
      if (selectedLanguages.length === 1) return;
      setSelectedLanguages((prev) => prev.filter((l) => l !== lang));
    } else {
      setSelectedLanguages((prev) => [...prev, lang]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!designation.trim() || !qualification.trim() || !specialization.trim()) {
      toast.error("Please fill in all required qualification fields.");
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Submitting expert credentials...");

    const res = await saveExpertOnboardingData({
      designation: designation.trim(),
      qualification: qualification.trim(),
      specialization,
      teachingLanguages: selectedLanguages,
      experienceYears: Number(experienceYears),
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

  return (
    <form onSubmit={handleSubmit} className="space-y-6 text-left">
      <div className="space-y-1">
        <h3 className="text-xl font-bold text-white flex items-center gap-2">
          <Award className="w-6 h-6 text-amber-400" />
          Expert Qualification & Specialization Setup
        </h3>
        <p className="text-sm text-slate-400">
          Provide your subject qualifications and authoring experience for review by platform admins.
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
          placeholder="e.g. Senior Faculty / Subject Expert"
        />

        <PremiumInput
          label="Highest Qualification"
          required
          icon={GraduationCap}
          value={qualification}
          onChange={(e) => setQualification(e.target.value)}
          placeholder="e.g. Ph.D / M.Sc / M.Tech / B.Ed"
        />
      </div>

      {/* Specialization Domain */}
      <PremiumSelect
        label="Primary Subject Specialization"
        required
        icon={BookOpen}
        value={specialization}
        onChange={(e) => setSpecialization(e.target.value)}
        options={SPECIALIZATIONS.map((s) => ({ value: s, label: s }))}
      />

      {/* Experience & Languages */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <PremiumInput
          label="Authoring Experience (Years)"
          type="number"
          min="0"
          max="40"
          icon={Clock}
          value={experienceYears}
          onChange={(e) => setExperienceYears(Number(e.target.value))}
        />

        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
            Authoring Languages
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
          Professional Summary / Bio
        </label>
        <textarea
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Briefly describe your subject expertise, publications, or teaching track record..."
          className="w-full p-3.5 bg-slate-950/70 border border-slate-800/90 hover:border-slate-700/90 focus:border-amber-500/80 focus:ring-2 focus:ring-amber-500/20 rounded-xl text-xs sm:text-sm font-medium text-slate-100 placeholder:text-slate-500 focus:outline-none transition-all duration-200 resize-none shadow-inner"
        />
      </div>

      {/* Verification Document URL */}
      <PremiumInput
        label="LinkedIn / Portfolio / CV Link (Optional)"
        type="url"
        icon={LinkIcon}
        value={docUrl}
        onChange={(e) => setDocUrl(e.target.value)}
        placeholder="https://linkedin.com/in/... or Google Drive link to CV"
      />

      {/* Verification Notice */}
      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-200/90 leading-relaxed">
          <span className="font-semibold text-amber-300">Admin Review Policy:</span> Expert accounts require identity & credential review by the Platform Administrator before question publishing features are unlocked.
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
            Submit Credentials & Continue
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </>
        )}
      </button>

      <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900/40 p-3 rounded-lg border border-slate-800/50">
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>Your profile will be updated immediately. Verification status updates in your dashboard.</span>
      </div>
    </form>
  );
}
