"use client";

import React, { useState, useEffect } from "react";
import {
  Globe,
  BookOpen,
  Library,
  Target,
  FileText,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Loader2,
  AlertCircle,
  Check,
  Zap,
  X,
} from "lucide-react";

export interface WizardConfig {
  question_count: number;
  duration_mins: number;
  marks_correct: number;
  marks_negative: number;
  languages: string[];
  difficulties: { code: string; name: string; desc: string }[];
  instructions: string;
}

export interface TaxonomyItem {
  id: string;
  name: string;
  code: string;
  sort_order?: number;
}

export interface WizardState {
  language?: string;
  categoryId?: string;
  categoryName?: string;
  examId?: string;
  examName?: string;
  difficulty?: string;
  termsChecked?: boolean;
}

export interface WizardViewProps {
  sessionId: string;
  initialWizardData?: WizardState & { wizard_step?: number };
  userRole: "student" | "aspirant";
  onComplete: () => void; // Called after "Begin Mock Test"
  onClose?: () => void;
  onCancel?: () => void;
}

const STEP_LABELS = [
  { icon: Globe, label: "Language" },
  { icon: BookOpen, label: "Class / Category" },
  { icon: Library, label: "Subject / Exam" },
  { icon: Target, label: "Difficulty" },
  { icon: FileText, label: "Instructions" },
  { icon: CheckCircle2, label: "Review & Start" },
];

export default function WizardView({
  sessionId,
  initialWizardData,
  userRole,
  onComplete,
  onClose,
  onCancel,
}: WizardViewProps) {
  const [currentStep, setCurrentStep] = useState(
    Math.max(1, Math.min(6, initialWizardData?.wizard_step ?? 1))
  );
  const [wizardState, setWizardState] = useState<WizardState>(
    initialWizardData || {}
  );
  const [config, setConfig] = useState<WizardConfig | null>(null);
  const [categories, setCategories] = useState<TaxonomyItem[]>([]);
  const [subjects, setSubjects] = useState<TaxonomyItem[]>([]);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [saving, setSaving] = useState(false);
  const [startingTest, setStartingTest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [animating, setAnimating] = useState(false);

  // Load wizard config on mount
  useEffect(() => {
    fetch("/api/student/mocks/open/config")
      .then((r) => r.json())
      .then((res) => {
        const cfg = res.data || res;
        setConfig(cfg);
        setLoadingConfig(false);
      })
      .catch(() => {
        setError("Failed to load exam configuration.");
        setLoadingConfig(false);
      });
  }, []);

  // Load categories when entering step 2
  useEffect(() => {
    if (currentStep === 2) {
      setLoadingCategories(true);
      fetch(`/api/student/mocks/open/taxonomy?role=${userRole}`)
        .then((r) => r.json())
        .then((res) => {
          const items =
            res.data?.items ||
            res.items ||
            (Array.isArray(res.data) ? res.data : []);
          setCategories(items);
          setLoadingCategories(false);
        })
        .catch(() => {
          setError("Failed to load categories.");
          setLoadingCategories(false);
        });
    }
  }, [currentStep, userRole]);

  // Load subjects when category is selected
  useEffect(() => {
    if (wizardState.categoryId && currentStep === 3) {
      setLoadingSubjects(true);
      fetch(
        `/api/student/mocks/open/taxonomy?parentId=${wizardState.categoryId}&role=${userRole}`
      )
        .then((r) => r.json())
        .then((res) => {
          const items =
            res.data?.items ||
            res.items ||
            (Array.isArray(res.data) ? res.data : []);
          setSubjects(items);
          setLoadingSubjects(false);
        })
        .catch(() => {
          setError("Failed to load subjects.");
          setLoadingSubjects(false);
        });
    }
  }, [wizardState.categoryId, currentStep, userRole]);

  const persistStep = async (patch: Partial<WizardState>) => {
    const merged = { ...wizardState, ...patch };
    setWizardState(merged);
    setSaving(true);
    try {
      const res = await fetch("/api/student/mocks/open/wizard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, ...merged }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save step");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const goToStep = (step: number) => {
    setAnimating(true);
    setTimeout(() => {
      setCurrentStep(step);
      setAnimating(false);
    }, 150);
  };

  const handleExitConfirm = () => {
    const confirmExit = window.confirm(
      "Are you sure you want to exit the setup wizard? Your selections have been saved."
    );
    if (confirmExit) {
      if (onClose) onClose();
      else if (onCancel) onCancel();
    }
  };

  // Step-specific selection handlers
  const handleSelectLanguage = (lang: string) => {
    persistStep({ language: lang });
  };

  const handleSelectCategory = (item: TaxonomyItem) => {
    persistStep({
      categoryId: item.id,
      categoryName: item.name,
      examId: undefined,
      examName: undefined,
    });
  };

  const handleSelectSubject = (item: TaxonomyItem) => {
    persistStep({ examId: item.id, examName: item.name });
  };

  const handleSelectAllSubjects = () => {
    persistStep({ examId: "all", examName: "all" });
  };

  const handleSelectDifficulty = (code: string) => {
    persistStep({ difficulty: code });
  };

  const handleStartTest = async () => {
    setStartingTest(true);
    setError(null);
    try {
      const res = await fetch("/api/student/mocks/open/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start test");
      onComplete();
    } catch (e: any) {
      setError(e.message);
      setStartingTest(false);
    }
  };

  if (loadingConfig) {
    return (
      <div className="fixed inset-0 bg-slate-900/90 dark:bg-[#0d1527] flex items-center justify-center z-[1000] backdrop-blur-sm">
        <div className="flex flex-col items-center gap-4 text-white">
          <Loader2 className="w-10 h-10 animate-spin text-amber-500" />
          <p className="text-sm font-semibold text-slate-300 animate-pulse">
            Loading exam configuration...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[1000] bg-white dark:bg-[#0b1220] text-slate-900 dark:text-slate-200 flex flex-col overflow-hidden font-sans">
      {/* Header */}
      <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-[#0f1a30]/90 backdrop-blur-md px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <Zap size={16} className="text-amber-500 dark:text-amber-400 animate-pulse" />
          <div>
            <h1 className="text-xs font-bold text-slate-900 dark:text-white tracking-wide">
              Customized Practice Setup Wizard
            </h1>
            <p className="text-[9px] uppercase tracking-wider font-semibold text-slate-500">
              {userRole === "student" ? "Student" : "Aspirant"} — Step {currentStep} of 6
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {saving && (
            <div className="flex items-center gap-2 text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
              <Loader2 size={11} className="animate-spin" />
              Saving...
            </div>
          )}

          {/* Clean Exit Setup CTA Button */}
          {(onClose || onCancel) && (
            <button
              onClick={handleExitConfirm}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white text-xs font-semibold transition-colors cursor-pointer shadow-sm"
              title="Exit wizard and return to session hub"
            >
              <X size={13} />
              <span>Exit Setup</span>
            </button>
          )}
        </div>
      </header>

      {/* Step Indicators with Clickable Backward Navigation */}
      <div className="flex items-center justify-center gap-0 border-b border-slate-200 dark:border-slate-800/60 bg-slate-100/70 dark:bg-[#0d1527]/80 px-4 py-3 shrink-0 overflow-x-auto [scrollbar-width:none]">
        {STEP_LABELS.map((step, idx) => {
          const stepNum = idx + 1;
          const isActive = currentStep === stepNum;
          const isDone = currentStep > stepNum;
          const Icon = step.icon;

          return (
            <React.Fragment key={stepNum}>
              <button
                onClick={() => (isDone || isActive) && goToStep(stepNum)}
                disabled={!isDone && !isActive}
                title={isDone ? `Jump back to Step ${stepNum}: ${step.label}` : step.label}
                className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-lg transition-all min-w-[72px] ${
                  isActive
                    ? "text-amber-600 dark:text-amber-400 font-bold"
                    : isDone
                    ? "text-emerald-600 dark:text-emerald-400 cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-800/50"
                    : "text-slate-400 dark:text-slate-600 opacity-60"
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center border transition-all ${
                    isActive
                      ? "border-amber-500 bg-amber-500/10"
                      : isDone
                      ? "border-emerald-500 bg-emerald-500/10"
                      : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  }`}
                >
                  {isDone ? (
                    <Check size={12} className="text-emerald-600 dark:text-emerald-400 stroke-[3]" />
                  ) : (
                    <Icon size={12} />
                  )}
                </div>
                <span className="text-[9px] font-bold uppercase tracking-wider truncate">
                  {step.label}
                </span>
              </button>
              {idx < 5 && (
                <div
                  className={`h-px w-4 flex-shrink-0 transition-all ${
                    isDone ? "bg-emerald-500/40" : "bg-slate-300 dark:bg-slate-800"
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-rose-500/10 border-b border-rose-500/20 px-6 py-2.5 flex items-center gap-3">
          <AlertCircle size={14} className="text-rose-500 dark:text-rose-400 shrink-0" />
          <p className="text-xs text-rose-600 dark:text-rose-300 font-semibold">{error}</p>
          <button
            onClick={() => setError(null)}
            className="ml-auto text-rose-500 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-200 text-xs font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Content */}
      <div
        className={`flex-1 overflow-y-auto bg-slate-50/40 dark:bg-transparent transition-opacity duration-150 ${
          animating ? "opacity-0" : "opacity-100"
        }`}
      >
        <div className="max-w-2xl mx-auto px-6 py-10 space-y-8">
          {/* STEP 1: Language */}
          {currentStep === 1 && (
            <div className="space-y-6">
              <div className="text-center space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase tracking-widest">
                  Step 1 of 6
                </div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Choose Your Language
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  All questions will be displayed in your selected language
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {(config?.languages || ["English", "Bengali", "Hindi"]).map(
                  (lang) => {
                    const isSelected = wizardState.language === lang;
                    return (
                      <button
                        key={lang}
                        onClick={() => handleSelectLanguage(lang)}
                        className={`p-6 rounded-xl border-2 text-center font-bold transition-all cursor-pointer shadow-sm ${
                          isSelected
                            ? "border-amber-500 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.12)]"
                            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-900"
                        }`}
                      >
                        <div className="text-2xl mb-2">
                          {lang === "English"
                            ? "🇬🇧"
                            : lang === "Bengali"
                            ? "🇧🇩"
                            : "🇮🇳"}
                        </div>
                        <div className="text-sm">{lang}</div>
                        {isSelected && (
                          <Check
                            size={16}
                            className="text-amber-600 dark:text-amber-400 mx-auto mt-2 stroke-[3]"
                          />
                        )}
                      </button>
                    );
                  }
                )}
              </div>

              <div className="flex items-center justify-between pt-4">
                {/* Exit/Cancel Option in Step 1 */}
                {(onClose || onCancel) ? (
                  <button
                    type="button"
                    onClick={handleExitConfirm}
                    className="flex items-center gap-2 px-5 py-2.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-semibold cursor-pointer shadow-sm"
                  >
                    <X size={15} /> Cancel
                  </button>
                ) : (
                  <div />
                )}

                <button
                  onClick={() => wizardState.language && goToStep(2)}
                  disabled={!wizardState.language}
                  className="flex items-center gap-2 px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-bold disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer shadow-md shadow-amber-600/20"
                >
                  Continue <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Class / Category */}
          {currentStep === 2 && (
            <div className="space-y-6">
              <div className="text-center space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase tracking-widest">
                  Step 2 of 6
                </div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                  {userRole === "student"
                    ? "Select Your Class"
                    : "Select Category / Exam"}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {userRole === "student"
                    ? "Choose the academic class for your customized mock test"
                    : "Choose the target competitive exam for your mock test"}
                </p>
              </div>

              {loadingCategories ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Loading available taxonomy...
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {categories.map((cat) => {
                    const isSelected = wizardState.categoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => handleSelectCategory(cat)}
                        className={`p-4 rounded-xl border-2 text-center font-semibold text-sm transition-all cursor-pointer shadow-sm ${
                          isSelected
                            ? "border-amber-500 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.12)]"
                            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-900"
                        }`}
                      >
                        {cat.name}
                        {isSelected && (
                          <Check
                            size={14}
                            className="text-amber-600 dark:text-amber-400 mx-auto mt-1.5 stroke-[3]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {categories.length === 0 && !loadingCategories && (
                <div className="text-center py-8 text-slate-500 text-sm">
                  No categories available. Please contact support.
                </div>
              )}

              <div className="flex items-center justify-between pt-4">
                <button
                  onClick={() => goToStep(1)}
                  className="flex items-center gap-2 px-5 py-2.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-semibold cursor-pointer shadow-sm"
                >
                  <ChevronLeft size={15} /> Back
                </button>
                <button
                  onClick={() => wizardState.categoryId && goToStep(3)}
                  disabled={!wizardState.categoryId}
                  className="flex items-center gap-2 px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-bold disabled:opacity-40 disabled:pointer-events-none cursor-pointer shadow-md shadow-amber-600/20"
                >
                  Continue <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Subject / Exam Category */}
          {currentStep === 3 && (
            <div className="space-y-6">
              <div className="text-center space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase tracking-widest">
                  Step 3 of 6
                </div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                  {userRole === "student" ? "Select Subject" : "Select Subject / Stream"}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Under{" "}
                  <span className="text-amber-600 dark:text-amber-400 font-bold">
                    {wizardState.categoryName}
                  </span>
                </p>
              </div>

              {loadingSubjects ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Loading subjects...
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {/* "All Subjects" option */}
                  <button
                    onClick={handleSelectAllSubjects}
                    className={`p-4 rounded-xl border-2 text-center font-semibold text-sm transition-all cursor-pointer col-span-full shadow-sm ${
                      wizardState.examName === "all"
                        ? "border-amber-500 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.12)]"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/50 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600"
                    }`}
                  >
                    All Subjects (Combined Assessment)
                    {wizardState.examName === "all" && (
                      <Check
                        size={14}
                        className="text-amber-600 dark:text-amber-400 mx-auto mt-1.5 stroke-[3]"
                      />
                    )}
                  </button>

                  {subjects.map((sub) => {
                    const isSelected = wizardState.examId === sub.id;
                    return (
                      <button
                        key={sub.id}
                        onClick={() => handleSelectSubject(sub)}
                        className={`p-4 rounded-xl border-2 text-center font-semibold text-sm transition-all cursor-pointer shadow-sm ${
                          isSelected
                            ? "border-amber-500 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 shadow-[0_0_20px_rgba(245,158,11,0.12)]"
                            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-900"
                        }`}
                      >
                        {sub.name}
                        {isSelected && (
                          <Check
                            size={14}
                            className="text-amber-600 dark:text-amber-400 mx-auto mt-1.5 stroke-[3]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between pt-4">
                <button
                  onClick={() => goToStep(2)}
                  className="flex items-center gap-2 px-5 py-2.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-semibold cursor-pointer shadow-sm"
                >
                  <ChevronLeft size={15} /> Back
                </button>
                <button
                  onClick={() => wizardState.examName && goToStep(4)}
                  disabled={!wizardState.examName}
                  className="flex items-center gap-2 px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-bold disabled:opacity-40 disabled:pointer-events-none cursor-pointer shadow-md shadow-amber-600/20"
                >
                  Continue <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Difficulty */}
          {currentStep === 4 && (
            <div className="space-y-6">
              <div className="text-center space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase tracking-widest">
                  Step 4 of 6
                </div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                  Choose Difficulty Level
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Set the challenge level for your mock test
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  config?.difficulties || [
                    { code: "easy", name: "Easy", desc: "Basic fundamentals" },
                    { code: "medium", name: "Medium", desc: "Standard questions" },
                    { code: "hard", name: "Hard", desc: "Advanced challenges" },
                    { code: "adaptive", name: "Adaptive", desc: "Scales with score" },
                    { code: "mixed", name: "Mixed", desc: "Mixed difficulty pool" },
                  ]
                ).map((diff) => {
                  const isSelected = wizardState.difficulty === diff.code;
                  const colorMap: Record<string, string> = {
                    easy: "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
                    medium: "border-amber-500 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300",
                    hard: "border-rose-500 bg-rose-50 dark:bg-rose-500/10 text-rose-800 dark:text-rose-300",
                    adaptive: "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-800 dark:text-indigo-300",
                    mixed: "border-purple-500 bg-purple-50 dark:bg-purple-500/10 text-purple-800 dark:text-purple-300",
                  };
                  return (
                    <button
                      key={diff.code}
                      onClick={() => handleSelectDifficulty(diff.code)}
                      className={`p-5 rounded-xl border-2 text-left transition-all cursor-pointer shadow-sm ${
                        isSelected
                          ? colorMap[diff.code] ||
                            "border-amber-500 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300"
                          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-900"
                      }`}
                    >
                      <div className="font-bold text-sm mb-1">{diff.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {diff.desc}
                      </div>
                      {isSelected && (
                        <Check size={14} className="mt-2 stroke-[3]" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-4">
                <button
                  onClick={() => goToStep(3)}
                  className="flex items-center gap-2 px-5 py-2.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-semibold cursor-pointer shadow-sm"
                >
                  <ChevronLeft size={15} /> Back
                </button>
                <button
                  onClick={() => wizardState.difficulty && goToStep(5)}
                  disabled={!wizardState.difficulty}
                  className="flex items-center gap-2 px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-bold disabled:opacity-40 disabled:pointer-events-none cursor-pointer shadow-md shadow-amber-600/20"
                >
                  Continue <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 5: Instructions + Terms */}
          {currentStep === 5 && (
            <div className="space-y-6">
              <div className="text-center space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase tracking-widest">
                  Step 5 of 6
                </div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                  Important Instructions
                </h2>
              </div>

              <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed shadow-sm">
                <div className="grid grid-cols-2 gap-3 border border-slate-200 dark:border-slate-800 rounded-lg p-4 bg-slate-50 dark:bg-slate-950/40 text-xs">
                  <div>
                    <span className="text-slate-500 block font-semibold">
                      Questions
                    </span>
                    <span className="text-slate-900 dark:text-white font-bold">
                      {config?.question_count ?? 30}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block font-semibold">
                      Duration
                    </span>
                    <span className="text-slate-900 dark:text-white font-bold">
                      {config?.duration_mins ?? 45} mins
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block font-semibold">
                      Correct Answer
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                      +{config?.marks_correct ?? 1.0} mark
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block font-semibold">
                      Wrong Answer
                    </span>
                    <span className="text-rose-600 dark:text-rose-400 font-bold">
                      -{config?.marks_negative ?? 0.25} mark
                    </span>
                  </div>
                </div>

                <p>{config?.instructions}</p>
                <ul className="space-y-2 text-slate-600 dark:text-slate-400 text-xs list-disc list-inside">
                  <li>Do not refresh or navigate away during the test.</li>
                  <li>Your progress is saved automatically on every answer.</li>
                  <li>The test will auto-submit when the timer reaches zero.</li>
                  <li>Mark questions for review using the review bookmark.</li>
                  <li>Results are displayed immediately after submission.</li>
                </ul>
              </div>

              <label className="flex items-start gap-3 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={!!wizardState.termsChecked}
                  onChange={(e) =>
                    persistStep({ termsChecked: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-800 text-amber-600 accent-amber-600 mt-0.5 cursor-pointer"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white">
                  I have read and understood all the instructions. I agree to
                  the terms of this secure assessment session.
                </span>
              </label>

              <div className="flex items-center justify-between pt-4">
                <button
                  onClick={() => goToStep(4)}
                  className="flex items-center gap-2 px-5 py-2.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-semibold cursor-pointer shadow-sm"
                >
                  <ChevronLeft size={15} /> Back
                </button>
                <button
                  onClick={() => wizardState.termsChecked && goToStep(6)}
                  disabled={!wizardState.termsChecked}
                  className="flex items-center gap-2 px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-bold disabled:opacity-40 disabled:pointer-events-none cursor-pointer shadow-md shadow-amber-600/20"
                >
                  Continue <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 6: Final Review + Begin */}
          {currentStep === 6 && (
            <div className="space-y-6">
              <div className="text-center space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold uppercase tracking-widest">
                  Ready to Begin
                </div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                  Review Your Selections
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Confirm your mock test configuration before starting
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
                {[
                  { label: "Language", value: wizardState.language },
                  {
                    label: userRole === "student" ? "Class" : "Category",
                    value: wizardState.categoryName,
                  },
                  {
                    label: userRole === "student" ? "Subject" : "Exam",
                    value:
                      wizardState.examName === "all"
                        ? "All Subjects (Combined)"
                        : wizardState.examName,
                  },
                  {
                    label: "Difficulty",
                    value:
                      (config?.difficulties || []).find(
                        (d) => d.code === wizardState.difficulty
                      )?.name || wizardState.difficulty,
                  },
                  {
                    label: "Questions",
                    value: `${config?.question_count ?? 30} questions`,
                  },
                  {
                    label: "Duration",
                    value: `${config?.duration_mins ?? 45} minutes`,
                  },
                  {
                    label: "Scoring",
                    value: `+${config?.marks_correct ?? 1} / -${
                      config?.marks_negative ?? 0.25
                    }`,
                  },
                ].map((row, i) => (
                  <div
                    key={i}
                    className={`flex items-center justify-between px-5 py-3 text-sm ${
                      i % 2 === 0
                        ? "bg-slate-50 dark:bg-slate-950/30"
                        : "bg-white dark:bg-transparent"
                    } border-b border-slate-200 dark:border-slate-800/60 last:border-0`}
                  >
                    <span className="text-slate-500 dark:text-slate-400 font-semibold">
                      {row.label}
                    </span>
                    <span className="text-slate-900 dark:text-white font-bold">
                      {row.value || "—"}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-4">
                <button
                  onClick={() => goToStep(5)}
                  className="flex items-center gap-2 px-5 py-2.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-semibold cursor-pointer shadow-sm"
                >
                  <ChevronLeft size={15} /> Back
                </button>
                <button
                  onClick={handleStartTest}
                  disabled={startingTest}
                  className="flex items-center gap-2 px-8 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold disabled:opacity-60 disabled:pointer-events-none transition-all shadow-lg shadow-emerald-600/20 cursor-pointer"
                >
                  {startingTest ? (
                    <>
                      <Loader2 size={15} className="animate-spin" /> Starting...
                    </>
                  ) : (
                    <>
                      <Zap size={15} className="fill-white" /> Begin Mock Test
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
