// frontend/components/admin/subscriptions/wizard/SubscriptionPlanWizard.tsx
"use client";

import React, { useState } from "react";
import {
  X,
  Check,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Star,
  GraduationCap,
  Trophy,
  Briefcase,
  Layers,
  ShieldCheck,
  Plus,
  Trash2,
  Eye,
  Info,
  CheckCircle2,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  SubscriptionPlan,
  CreateSubscriptionPlanInput,
  UpdateSubscriptionPlanInput,
  VisibilityType,
  PlanVisibility,
  PlanStatus,
  PlanLibraryAccess,
} from "@/types/admin-subscription";
import LibraryAccessConfigSection from "../shared/LibraryAccessConfigSection";

interface SubscriptionPlanWizardProps {
  initialAudience?: VisibilityType;
  planToEdit?: SubscriptionPlan | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    data: CreateSubscriptionPlanInput | UpdateSubscriptionPlanInput
  ) => Promise<void>;
}

interface FeatureItem {
  id: string;
  name: string;
  included: boolean;
}

const DEFAULT_STUDENT_FEATURES: FeatureItem[] = [];

const DEFAULT_ASPIRANT_FEATURES: FeatureItem[] = [];

const DEFAULT_EXPERT_FEATURES: FeatureItem[] = [];

const COLOR_PRESETS = [
  { name: "Indigo", hex: "#6366f1" },
  { name: "Purple", hex: "#8b5cf6" },
  { name: "Emerald", hex: "#10b981" },
  { name: "Amber", hex: "#f59e0b" },
  { name: "Rose", hex: "#f43f5e" },
  { name: "Sky", hex: "#0ea5e9" },
];

const MOCK_TYPES = [
  { id: "full", label: "Full Mock" },
  { id: "mini", label: "Mini Mock" },
  { id: "subject", label: "Subject Test" },
  { id: "sectional", label: "Sectional Test" },
  { id: "previous_year", label: "Previous Year Question (PYQ)" },
];

export default function SubscriptionPlanWizard({
  initialAudience = "student",
  planToEdit,
  isOpen,
  onClose,
  onSave,
}: SubscriptionPlanWizardProps) {
  const isEditing = Boolean(planToEdit);

  // Wizard Step State
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: Audience & Identity
  const [audience, setAudience] = useState<VisibilityType>(
    planToEdit?.visibilityType || initialAudience
  );
  const [planName, setPlanName] = useState(planToEdit?.name || "");
  const [planCode, setPlanCode] = useState(planToEdit?.code || "");
  const [categoryTrack, setCategoryTrack] = useState<string>(() => {
    return (
      (planToEdit?.permissions as any)?.category ||
      (initialAudience === "aspirant" ? "competitive_exams" : "madhyamik")
    );
  });
  const [description, setDescription] = useState(
    planToEdit?.description || ""
  );

  // Step 2: Durations & Pricing
  const [durationPreset, setDurationPreset] = useState<string>(() => {
    if (!planToEdit) return "custom";
    if (planToEdit.durationDays === 30) return "1m";
    if (planToEdit.durationDays === 90) return "3m";
    if (planToEdit.durationDays === 180) return "6m";
    if (planToEdit.durationDays === 365) return "12m";
    return "custom";
  });
  const [customDays, setCustomDays] = useState<number>(
    planToEdit?.durationDays || 30
  );
  const [price, setPrice] = useState<number>(planToEdit?.price ?? 0);
  const [originalPrice, setOriginalPrice] = useState<number>(() => {
    return (planToEdit?.permissions as any)?.original_price || 0;
  });
  const [isRecommended, setIsRecommended] = useState(
    planToEdit?.isRecommended ?? false
  );
  const [isPopular, setIsPopular] = useState(planToEdit?.isPopular ?? false);
  const [badgeText, setBadgeText] = useState<string>(() => {
    return (planToEdit?.permissions as any)?.badge || "";
  });

  // Step 3: Features & Capabilities
  const [features, setFeatures] = useState<FeatureItem[]>(() => {
    const rawFeatures = (planToEdit?.permissions as any)?.features;
    if (Array.isArray(rawFeatures) && rawFeatures.length > 0) {
      return rawFeatures.map((f: string, idx: number) => ({
        id: String(idx),
        name: f,
        included: true,
      }));
    }
    return [];
  });
  const [newFeatureText, setNewFeatureText] = useState("");

  // Smart Library Access State
  const [libraryAccess, setLibraryAccess] = useState<PlanLibraryAccess>(() => {
    const rawLib = (planToEdit?.permissions as any)?.library_access || planToEdit?.libraryAccess;
    if (rawLib) {
      return {
        access_type: rawLib.access_type || "all_premium",
        exam_ids: Array.isArray(rawLib.exam_ids) ? rawLib.exam_ids : [],
        exam_category_ids: Array.isArray(rawLib.exam_category_ids) ? rawLib.exam_category_ids : [],
        subject_ids: Array.isArray(rawLib.subject_ids) ? rawLib.subject_ids : [],
        topic_ids: Array.isArray(rawLib.topic_ids) ? rawLib.topic_ids : [],
        resource_ids: Array.isArray(rawLib.resource_ids) ? rawLib.resource_ids : [],
      };
    }
    return {
      access_type: "all_premium",
      exam_ids: [],
      exam_category_ids: [],
      subject_ids: [],
      topic_ids: [],
      resource_ids: [],
    };
  });

  // Step 4: Storefront & Badges
  const [accentColor, setAccentColor] = useState(
    planToEdit?.accentColor || "#8b5cf6"
  );
  const [ctaLabel, setCtaLabel] = useState<string>(() => {
    return (
      (planToEdit?.permissions as any)?.cta_text ||
      (initialAudience === "expert"
        ? "Join Faculty"
        : initialAudience === "aspirant"
        ? "Start Preparation"
        : "Start Learning")
    );
  });
  const [visibility, setVisibility] = useState<PlanVisibility>(
    planToEdit?.visibility || "public"
  );
  const [status, setStatus] = useState<PlanStatus>(
    planToEdit?.status || "active"
  );
  const [tierRank, setTierRank] = useState<number>(planToEdit?.tierRank || 1);

  // Step 5: Expert Entitlements & Permissions
  const [maxMocksPerMonth, setMaxMocksPerMonth] = useState<number>(() => {
    const perm = planToEdit?.permissions as any;
    return perm?.max_mocks_per_month !== undefined
      ? perm.max_mocks_per_month
      : 0;
  });
  const [isUnlimitedMocks, setIsUnlimitedMocks] = useState<boolean>(() => {
    const perm = planToEdit?.permissions as any;
    return perm?.max_mocks_per_month === -1;
  });
  const [maxQuestionsPerMock, setMaxQuestionsPerMock] = useState<number>(() => {
    const perm = planToEdit?.permissions as any;
    return perm?.max_questions_per_mock || 0;
  });
  const [canAuthorSolutions, setCanAuthorSolutions] = useState<boolean>(() => {
    const perm = planToEdit?.permissions as any;
    return perm?.can_author_solutions ?? false;
  });
  const [canAccessControlRoom, setCanAccessControlRoom] = useState<boolean>(() => {
    const perm = planToEdit?.permissions as any;
    return perm?.can_access_control_room ?? false;
  });
  const [canExportAnalytics, setCanExportAnalytics] = useState<boolean>(() => {
    const perm = planToEdit?.permissions as any;
    return perm?.can_export_analytics ?? false;
  });
  const [allowedMockTypes, setAllowedMockTypes] = useState<string[]>(() => {
    const perm = planToEdit?.permissions as any;
    return Array.isArray(perm?.allowed_mock_types) ? perm.allowed_mock_types : [];
  });

  if (!isOpen) return null;

  // Determine effective duration days
  const effectiveDays =
    durationPreset === "1m"
      ? 30
      : durationPreset === "3m"
      ? 90
      : durationPreset === "6m"
      ? 180
      : durationPreset === "12m"
      ? 365
      : customDays;

  // Helper to generate code
  const handleAutoGenerateCode = () => {
    if (!planName) return;
    const prefix =
      audience === "student"
        ? "STU"
        : audience === "aspirant"
        ? "ASP"
        : audience === "expert"
        ? "EXP"
        : "PLN";
    const slug = planName
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    setPlanCode(`${prefix}_${slug}_${effectiveDays}D`);
  };

  // Feature Checklist Handlers
  const handleToggleFeature = (id: string) => {
    setFeatures((prev) =>
      prev.map((f) => (f.id === id ? { ...f, included: !f.included } : f))
    );
  };

  const handleAddFeature = () => {
    if (!newFeatureText.trim()) return;
    setFeatures((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        name: newFeatureText.trim(),
        included: true,
      },
    ]);
    setNewFeatureText("");
  };

  const handleRemoveFeature = (id: string) => {
    setFeatures((prev) => prev.filter((f) => f.id !== id));
  };

  // Mock Type Toggle for Expert
  const handleToggleMockType = (typeId: string) => {
    setAllowedMockTypes((prev) => {
      if (prev.includes(typeId)) {
        if (prev.length <= 1) {
          toast.error("At least one mock type must remain allowed.");
          return prev;
        }
        return prev.filter((t) => t !== typeId);
      }
      return [...prev, typeId];
    });
  };

  // Validation before step transition
  const validateStep = (step: number): boolean => {
    if (step === 1) {
      if (!planName.trim()) {
        toast.error("Please provide a plan name.");
        return false;
      }
      if (!planCode.trim()) {
        toast.error("Please provide a plan code.");
        return false;
      }
      if (!/^[A-Za-z0-9_-]+$/.test(planCode)) {
        toast.error(
          "Plan code must only contain letters, numbers, hyphens, and underscores."
        );
        return false;
      }
    } else if (step === 2) {
      if (price < 0) {
        toast.error("Price cannot be negative.");
        return false;
      }
      if (effectiveDays < 1) {
        toast.error("Plan duration must be at least 1 day.");
        return false;
      }
    } else if (step === 5 && audience === "expert") {
      if (maxQuestionsPerMock < 1) {
        toast.error("Max questions per mock must be at least 1.");
        return false;
      }
      if (allowedMockTypes.length === 0) {
        toast.error("At least one allowed mock type is required.");
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep(currentStep)) return;
    // Skip Step 5 if not expert
    if (currentStep === 4 && audience !== "expert") {
      setCurrentStep(6);
    } else {
      setCurrentStep((prev) => Math.min(prev + 1, 6));
    }
  };

  const handlePrev = () => {
    if (currentStep === 6 && audience !== "expert") {
      setCurrentStep(4);
    } else {
      setCurrentStep((prev) => Math.max(prev - 1, 1));
    }
  };

  // Submission
  const handleSubmit = async () => {
    if (!validateStep(1) || !validateStep(2)) return;
    if (audience === "expert" && !validateStep(5)) return;

    setIsSubmitting(true);
    try {
      const activeFeaturesList = features
        .filter((f) => f.included)
        .map((f) => f.name);

      const permissionsPayload: Record<string, any> = {
        category: categoryTrack,
        features: activeFeaturesList,
        cta_text: ctaLabel,
        original_price: originalPrice,
        badge: badgeText,
        rate: `₹${Math.round(price / (effectiveDays / 30))}/month`,
        library_access: libraryAccess,
      };

      // Strict adherence to ExpertPlanPermissionsSchema
      if (audience === "expert") {
        permissionsPayload.max_mocks_per_month = isUnlimitedMocks
          ? -1
          : maxMocksPerMonth;
        permissionsPayload.max_questions_per_mock = maxQuestionsPerMock;
        permissionsPayload.can_author_solutions = canAuthorSolutions;
        permissionsPayload.can_access_control_room = canAccessControlRoom;
        permissionsPayload.can_export_analytics = canExportAnalytics;
        permissionsPayload.allowed_mock_types = allowedMockTypes;
      }

      if (isEditing) {
        const updateInput: UpdateSubscriptionPlanInput = {
          name: planName.trim(),
          description: description.trim() || null,
          price,
          duration_days: effectiveDays,
          visibility_type: audience,
          visibility,
          accent_color: accentColor,
          is_popular: isPopular,
          is_recommended: isRecommended,
          tier_rank: tierRank,
          status,
          permissions: permissionsPayload,
          library_access: libraryAccess,
        };
        await onSave(updateInput);
      } else {
        const createInput: CreateSubscriptionPlanInput = {
          name: planName.trim(),
          code: planCode.trim(),
          description: description.trim() || null,
          price,
          currency: "INR",
          duration_days: effectiveDays,
          visibility_type: audience,
          visibility,
          accent_color: accentColor,
          is_popular: isPopular,
          is_recommended: isRecommended,
          tier_rank: tierRank,
          status,
          permissions: permissionsPayload,
          library_access: libraryAccess,
        };
        await onSave(createInput);
      }

      toast.success(
        isEditing
          ? `Plan '${planName}' updated successfully.`
          : `Plan '${planName}' published successfully.`
      );
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save subscription plan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-background/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-card border border-border rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden animate-in zoom-in-95 duration-200">
        {/* WIZARD HEADER */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/40">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider bg-primary/10 text-primary px-2.5 py-0.5 rounded-full">
                {isEditing ? "Edit Plan Architecture" : "Plan Architecture Wizard"}
              </span>
              <span className="text-xs text-muted-foreground font-mono">
                Step {currentStep} of {audience === "expert" ? 6 : 5}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-foreground tracking-tight mt-0.5">
              {isEditing && planToEdit ? `Configure ${planToEdit.name}` : "Create Production Subscription Plan"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEP PROGRESS BAR */}
        <div className="grid grid-cols-5 sm:grid-cols-6 border-b border-border bg-card text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setCurrentStep(1)}
            className={`py-2 px-3 text-center transition-colors border-r border-border truncate ${
              currentStep === 1
                ? "bg-primary text-white"
                : currentStep > 1
                ? "text-primary hover:bg-muted"
                : "text-muted-foreground"
            }`}
          >
            1. Identity
          </button>
          <button
            type="button"
            onClick={() => validateStep(1) && setCurrentStep(2)}
            className={`py-2 px-3 text-center transition-colors border-r border-border truncate ${
              currentStep === 2
                ? "bg-primary text-white"
                : currentStep > 2
                ? "text-primary hover:bg-muted"
                : "text-muted-foreground"
            }`}
          >
            2. Pricing
          </button>
          <button
            type="button"
            onClick={() => validateStep(1) && validateStep(2) && setCurrentStep(3)}
            className={`py-2 px-3 text-center transition-colors border-r border-border truncate ${
              currentStep === 3
                ? "bg-primary text-white"
                : currentStep > 3
                ? "text-primary hover:bg-muted"
                : "text-muted-foreground"
            }`}
          >
            3. Features
          </button>
          <button
            type="button"
            onClick={() => validateStep(1) && validateStep(2) && setCurrentStep(4)}
            className={`py-2 px-3 text-center transition-colors border-r border-border truncate ${
              currentStep === 4
                ? "bg-primary text-white"
                : currentStep > 4
                ? "text-primary hover:bg-muted"
                : "text-muted-foreground"
            }`}
          >
            4. Storefront
          </button>
          {audience === "expert" && (
            <button
              type="button"
              onClick={() => validateStep(1) && validateStep(2) && setCurrentStep(5)}
              className={`py-2 px-3 text-center transition-colors border-r border-border truncate ${
                currentStep === 5
                  ? "bg-primary text-white"
                  : currentStep > 5
                  ? "text-primary hover:bg-muted"
                  : "text-muted-foreground"
              }`}
            >
              5. Permissions
            </button>
          )}
          <button
            type="button"
            onClick={() => validateStep(1) && validateStep(2) && setCurrentStep(6)}
            className={`py-2 px-3 text-center transition-colors truncate ${
              currentStep === 6
                ? "bg-primary text-white"
                : "text-muted-foreground"
            }`}
          >
            {audience === "expert" ? "6. Review" : "5. Review"}
          </button>
        </div>

        {/* WIZARD STEP BODY */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* STEP 1: AUDIENCE & IDENTITY */}
          {currentStep === 1 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  Target Audience
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setAudience("student");
                      setCategoryTrack("madhyamik");
                      setFeatures(DEFAULT_STUDENT_FEATURES);
                    }}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      audience === "student"
                        ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-xs"
                        : "border-border hover:border-border/80 bg-card"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <GraduationCap className="w-5 h-5 text-indigo-500" />
                      <span className="font-bold text-sm text-foreground">Student</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      School syllabus, Foundation (1-4), Madhyamik (5-10), and Higher Secondary (11-12).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAudience("aspirant");
                      setCategoryTrack("competitive_exams");
                      setFeatures(DEFAULT_ASPIRANT_FEATURES);
                    }}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      audience === "aspirant"
                        ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-xs"
                        : "border-border hover:border-border/80 bg-card"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <Trophy className="w-5 h-5 text-purple-500" />
                      <span className="font-bold text-sm text-foreground">Aspirant</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Government & competitive examinations (WBCS, Police, Railway, SSC, Banking, PSC).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAudience("expert");
                      setCategoryTrack("faculty_suite");
                      setFeatures(DEFAULT_EXPERT_FEATURES);
                    }}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      audience === "expert"
                        ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-xs"
                        : "border-border hover:border-border/80 bg-card"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <Briefcase className="w-5 h-5 text-emerald-500" />
                      <span className="font-bold text-sm text-foreground">Expert Faculty</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Question creators, faculty evaluators, and exam orchestrators (Paid only).
                    </p>
                  </button>
                </div>
              </div>

              {/* Academic Track / Category */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  Academic Track / Exam Category
                </label>
                {audience === "student" && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: "foundation", label: "Foundation (Class 1-4)" },
                      { id: "madhyamik", label: "Madhyamik Prep (Class 5-10)" },
                      { id: "higher_secondary", label: "Higher Secondary (Class 11-12)" },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setCategoryTrack(t.id);
                          if (!planName) setPlanName(t.label);
                        }}
                        className={`px-3 py-2 text-xs font-bold rounded-xl border text-center transition-all cursor-pointer ${
                          categoryTrack === t.id
                            ? "bg-primary text-white border-primary"
                            : "bg-muted text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                )}

                {audience === "aspirant" && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: "competitive_exams", label: "All-in-One Pass" },
                      { id: "wbcs", label: "WBCS & Civil Services" },
                      { id: "wb_police", label: "WB Police & SI" },
                      { id: "railway", label: "Railway RRB" },
                      { id: "ssc", label: "SSC CGL / CHSL" },
                      { id: "banking", label: "Banking & IBPS" },
                      { id: "tet", label: "Primary & Upper TET" },
                      { id: "food_si", label: "Food SI & Clerkship" },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setCategoryTrack(t.id);
                          if (!planName) setPlanName(t.label);
                        }}
                        className={`px-3 py-2 text-xs font-bold rounded-xl border text-center transition-all cursor-pointer ${
                          categoryTrack === t.id
                            ? "bg-primary text-white border-primary"
                            : "bg-muted text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                )}

                {audience === "expert" && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: "faculty_suite", label: "Standard Faculty Suite" },
                      { id: "senior_examiner", label: "Senior Examiner Pro" },
                      { id: "master_curator", label: "Master Question Curator" },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setCategoryTrack(t.id);
                          if (!planName) setPlanName(t.label);
                        }}
                        className={`px-3 py-2 text-xs font-bold rounded-xl border text-center transition-all cursor-pointer ${
                          categoryTrack === t.id
                            ? "bg-primary text-white border-primary"
                            : "bg-muted text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Plan Name & Plan Code */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    Plan Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    placeholder="e.g. Madhyamik Prep Complete 2026"
                    className="w-full px-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-primary/40 text-foreground"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-foreground">
                      Plan Code (Unique) <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleAutoGenerateCode}
                      className="text-[10px] text-primary hover:underline font-bold cursor-pointer"
                    >
                      Generate Code
                    </button>
                  </div>
                  <input
                    type="text"
                    disabled={isEditing}
                    value={planCode}
                    onChange={(e) => setPlanCode(e.target.value.toUpperCase())}
                    placeholder="e.g. STU_MADHYAMIK_365D"
                    className="w-full px-3.5 py-2 text-xs font-mono rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-primary/40 text-foreground disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Short Description */}
              <div>
                <label className="block text-xs font-bold text-foreground mb-1.5">
                  Plan Description (Storefront Subtitle)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Comprehensive access to full mock tests, chapter-wise evaluations, and AI performance reports."
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-primary/40 text-foreground"
                />
              </div>
            </div>
          )}

          {/* STEP 2: DURATIONS & PRICING */}
          {currentStep === 2 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Duration Presets */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  Plan Duration / Tenure
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[
                    { id: "1m", days: 30, label: "1 Month", note: "Short Prep" },
                    { id: "3m", days: 90, label: "3 Months", note: "Save 50%" },
                    { id: "6m", days: 180, label: "6 Months", note: "Save 66%" },
                    { id: "12m", days: 365, label: "12 Months", note: "Save 80% • Best Value" },
                    { id: "custom", days: customDays, label: "Custom Days", note: "Configurable" },
                  ].map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setDurationPreset(d.id);
                        if (d.id === "1m") {
                          setPrice(199);
                          setOriginalPrice(299);
                          setBadgeText("");
                        } else if (d.id === "3m") {
                          setPrice(299);
                          setOriginalPrice(599);
                          setBadgeText("Save 50%");
                        } else if (d.id === "6m") {
                          setPrice(399);
                          setOriginalPrice(1199);
                          setBadgeText("Save 66%");
                        } else if (d.id === "12m") {
                          setPrice(499);
                          setOriginalPrice(2499);
                          setBadgeText("⭐ Recommended • Save 80%");
                          setIsRecommended(true);
                        }
                      }}
                      className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                        durationPreset === d.id
                          ? "border-primary bg-primary/10 ring-2 ring-primary/20"
                          : "border-border hover:border-border/80 bg-card"
                      }`}
                    >
                      <div className="font-extrabold text-sm text-foreground">{d.label}</div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">{d.note}</div>
                    </button>
                  ))}
                </div>
              </div>

              {durationPreset === "custom" && (
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    Custom Duration in Days <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={customDays}
                    onChange={(e) => setCustomDays(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-48 px-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-primary/40 text-foreground"
                  />
                </div>
              )}

              {/* Price & Original Strikethrough Price */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    Active Plan Price (INR ₹) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-2.5 text-xs font-bold text-muted-foreground">₹</span>
                    <input
                      type="number"
                      min={0}
                      value={price}
                      onChange={(e) => setPrice(Math.max(0, parseInt(e.target.value) || 0))}
                      className="w-full pl-8 pr-3.5 py-2 text-xs font-bold rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-primary/40 text-foreground"
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    Effective rate: ₹{Math.round(price / (effectiveDays / 30))}/month (Including GST)
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    Original Price / Strikethrough MRP (INR ₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-2.5 text-xs font-bold text-muted-foreground">₹</span>
                    <input
                      type="number"
                      min={0}
                      value={originalPrice}
                      onChange={(e) => setOriginalPrice(Math.max(0, parseInt(e.target.value) || 0))}
                      className="w-full pl-8 pr-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-primary/40 text-foreground"
                    />
                  </div>
                  {originalPrice > price && (
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                      {Math.round(((originalPrice - price) / originalPrice) * 100)}% Discount Applied
                    </p>
                  )}
                </div>
              </div>

              {/* Storefront Badging */}
              <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                <div className="flex flex-wrap items-center gap-6">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isRecommended}
                      onChange={(e) => setIsRecommended(e.target.checked)}
                      className="w-4 h-4 rounded text-primary focus:ring-primary"
                    />
                    <span className="text-xs font-bold text-foreground flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" /> Mark as Recommended
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPopular}
                      onChange={(e) => setIsPopular(e.target.checked)}
                      className="w-4 h-4 rounded text-primary focus:ring-primary"
                    />
                    <span className="text-xs font-bold text-foreground flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-purple-500" /> Mark as Most Popular
                    </span>
                  </label>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-muted-foreground mb-1">
                    Storefront Ribbon Badge Text
                  </label>
                  <input
                    type="text"
                    value={badgeText}
                    onChange={(e) => setBadgeText(e.target.value)}
                    placeholder="e.g. ⭐ Recommended • Save 80%"
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-background border border-border text-foreground"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: FEATURES & CAPABILITIES */}
          {currentStep === 3 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-foreground">Plan Capabilities & Feature List</h3>
                  <p className="text-xs text-muted-foreground">
                    Select features included in this tier. These directly populate the public comparison matrix and storefront cards.
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-full">
                  {features.filter((f) => f.included).length} Active Features
                </span>
              </div>

              {/* Add Custom Feature */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFeatureText}
                  onChange={(e) => setNewFeatureText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddFeature()}
                  placeholder="Type new capability (e.g. Dedicated WhatsApp Doubt Mentor)..."
                  className="flex-1 px-3.5 py-2 text-xs rounded-xl bg-background border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
                <button
                  type="button"
                  onClick={handleAddFeature}
                  className="px-4 py-2 text-xs font-bold bg-primary text-white rounded-xl hover:bg-primary/90 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {/* Features List */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                {features.map((feat) => (
                  <div
                    key={feat.id}
                    className={`flex items-center justify-between p-2.5 rounded-xl border transition-all ${
                      feat.included
                        ? "border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/20"
                        : "border-border bg-muted/40 opacity-70"
                    }`}
                  >
                    <label className="flex items-center gap-2 cursor-pointer flex-1 mr-2">
                      <input
                        type="checkbox"
                        checked={feat.included}
                        onChange={() => handleToggleFeature(feat.id)}
                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="text-xs font-medium text-foreground select-none">
                        {feat.name}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoveFeature(feat.id)}
                      className="text-muted-foreground hover:text-red-500 transition-colors p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Smart Educational Library Entitlement Section */}
              <LibraryAccessConfigSection
                value={libraryAccess}
                onChange={setLibraryAccess}
                targetRole={audience}
                disabled={isSubmitting}
              />
            </div>
          )}

          {/* STEP 4: STOREFRONT & BADGING */}
          {currentStep === 4 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Accent Color Theme */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  Accent Color Theme
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  {COLOR_PRESETS.map((col) => (
                    <button
                      key={col.hex}
                      type="button"
                      onClick={() => setAccentColor(col.hex)}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        accentColor.toLowerCase() === col.hex.toLowerCase()
                          ? "border-foreground ring-2 ring-foreground/20 bg-muted"
                          : "border-border bg-card hover:bg-muted"
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/20"
                        style={{ backgroundColor: col.hex }}
                      />
                      <span>{col.name}</span>
                    </button>
                  ))}
                  <div className="flex items-center gap-1.5 text-xs font-mono ml-auto">
                    <span className="text-muted-foreground">Hex:</span>
                    <input
                      type="text"
                      value={accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                      className="w-24 px-2 py-1 text-xs rounded-lg border border-border bg-background font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Call to Action Button */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    Call-to-Action (CTA) Button Text
                  </label>
                  <input
                    type="text"
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="e.g. Start Learning"
                    className="w-full px-3.5 py-2 text-xs rounded-xl bg-background border border-border text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    Tier Rank / Display Sort Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={tierRank}
                    onChange={(e) => setTierRank(parseInt(e.target.value) || 0)}
                    className="w-full px-3.5 py-2 text-xs rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
              </div>

              {/* Visibility and Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    Catalog Visibility
                  </label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as PlanVisibility)}
                    className="w-full px-3.5 py-2 text-xs rounded-xl bg-background border border-border text-foreground cursor-pointer"
                  >
                    <option value="public">Public (Visible on Pricing Page)</option>
                    <option value="private">Private (Admin Link Only)</option>
                    <option value="hidden">Hidden (Decommissioned)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    Plan Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as PlanStatus)}
                    className="w-full px-3.5 py-2 text-xs rounded-xl bg-background border border-border text-foreground cursor-pointer"
                  >
                    <option value="active">Active (Purchasable)</option>
                    <option value="inactive">Inactive (Paused)</option>
                    <option value="archived">Archived (Historical Only)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: EXPERT PERMISSIONS (Adhering to ExpertPlanPermissionsSchema) */}
          {currentStep === 5 && audience === "expert" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-xl text-xs text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  Strictly enforces backend <code>ExpertPlanPermissionsSchema</code>. Experts require paid subscriptions with no free trial.
                </span>
              </div>

              {/* Monthly Mock Creation Quota */}
              <div className="p-4 rounded-xl border border-border bg-card space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-xs font-bold text-foreground">
                      Monthly Mock Creation Limit
                    </label>
                    <p className="text-[11px] text-muted-foreground">
                      Maximum number of mock tests faculty can author and publish each billing month.
                    </p>
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-primary">
                    <input
                      type="checkbox"
                      checked={isUnlimitedMocks}
                      onChange={(e) => {
                        setIsUnlimitedMocks(e.target.checked);
                        if (e.target.checked) setMaxMocksPerMonth(-1);
                        else setMaxMocksPerMonth(25);
                      }}
                      className="w-4 h-4 rounded text-primary"
                    />
                    <span>Unlimited (-1)</span>
                  </label>
                </div>

                {!isUnlimitedMocks && (
                  <input
                    type="number"
                    min={1}
                    value={maxMocksPerMonth}
                    onChange={(e) => setMaxMocksPerMonth(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-48 px-3.5 py-2 text-xs rounded-xl bg-background border border-border text-foreground"
                  />
                )}
              </div>

              {/* Max Questions per Mock */}
              <div className="p-4 rounded-xl border border-border bg-card space-y-2">
                <label className="text-xs font-bold text-foreground">
                  Max Questions per Mock Test <span className="text-red-500">*</span>
                </label>
                <p className="text-[11px] text-muted-foreground">
                  Upper bound of questions in a single exam paper (Schema requires ≥ 1).
                </p>
                <input
                  type="number"
                  min={1}
                  value={maxQuestionsPerMock}
                  onChange={(e) => setMaxQuestionsPerMock(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-48 px-3.5 py-2 text-xs rounded-xl bg-background border border-border text-foreground"
                />
              </div>

              {/* Privilege Toggles */}
              <div className="p-4 rounded-xl border border-border bg-card space-y-3">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                  Faculty Privileges & Tool Access
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="flex items-center gap-2 p-2.5 rounded-lg border border-border hover:bg-muted/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={canAuthorSolutions}
                      onChange={(e) => setCanAuthorSolutions(e.target.checked)}
                      className="w-4 h-4 rounded text-primary"
                    />
                    <div>
                      <div className="text-xs font-bold text-foreground">Author Solutions</div>
                      <div className="text-[10px] text-muted-foreground">Detailed answer keys & LaTeX</div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 rounded-lg border border-border hover:bg-muted/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={canAccessControlRoom}
                      onChange={(e) => setCanAccessControlRoom(e.target.checked)}
                      className="w-4 h-4 rounded text-primary"
                    />
                    <div>
                      <div className="text-xs font-bold text-foreground">Control Room</div>
                      <div className="text-[10px] text-muted-foreground">Real-time candidate oversight</div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 rounded-lg border border-border hover:bg-muted/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={canExportAnalytics}
                      onChange={(e) => setCanExportAnalytics(e.target.checked)}
                      className="w-4 h-4 rounded text-primary"
                    />
                    <div>
                      <div className="text-xs font-bold text-foreground">Export Analytics</div>
                      <div className="text-[10px] text-muted-foreground">Download gradebooks (CSV/PDF)</div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Allowed Mock Types */}
              <div className="p-4 rounded-xl border border-border bg-card space-y-2">
                <label className="text-xs font-bold text-foreground">
                  Allowed Exam Types Authoring
                </label>
                <div className="flex flex-wrap gap-2">
                  {MOCK_TYPES.map((type) => {
                    const isChecked = allowedMockTypes.includes(type.id);
                    return (
                      <button
                        key={type.id}
                        type="button"
                        onClick={() => handleToggleMockType(type.id)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          isChecked
                            ? "bg-primary text-white border-primary shadow-xs"
                            : "bg-muted text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        {isChecked ? "✓ " : "+ "}
                        {type.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: LIVE PREVIEW & CONFIRMATION */}
          {currentStep === 6 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/20 p-3 rounded-xl text-xs text-indigo-700 dark:text-indigo-400">
                <Eye className="w-4 h-4 shrink-0" />
                <span>
                  Live Storefront Preview. This card visualizes exactly how the subscription tier renders to learners on the public pricing storefront.
                </span>
              </div>

              {/* Split Preview Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* LEFT: Live Interactive Pricing Card (matching Pricing.tsx) */}
                <div className="lg:col-span-6 flex justify-center">
                  <div
                    className={`pricing-card group relative rounded-2xl p-6 transition-all duration-300 flex flex-col backdrop-blur-xl w-full max-w-sm ${
                      isRecommended
                        ? "bg-white/95 dark:bg-slate-900 border-2 border-purple-500/80 shadow-2xl shadow-purple-500/20 scale-[1.02]"
                        : "bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800"
                    }`}
                  >
                    {/* Top Badges */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                        {audience === "student"
                          ? "School & Boards"
                          : audience === "aspirant"
                          ? "Competitive Exams"
                          : "Expert Faculty"}
                      </span>
                      {badgeText ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-gradient-to-r from-indigo-600 to-purple-600 text-white border border-purple-400/40 shadow-xs">
                          {badgeText}
                        </span>
                      ) : null}
                    </div>

                    <h4 className="text-xl font-bold text-slate-900 dark:text-white mb-0.5">
                      {planName || "Untitled Plan"}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {description || "No description provided."}
                    </p>

                    {/* Duration / Tenure Note */}
                    <div className="my-3 py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/5 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        {effectiveDays} Days Access
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {durationPreset.toUpperCase()}
                      </span>
                    </div>

                    {/* Price Block */}
                    <div className="mb-3 pt-2 border-t border-slate-200/60 dark:border-slate-800/80">
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                          ₹{price}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400">
                          / {effectiveDays >= 365 ? "year" : `${effectiveDays} days`}
                        </span>
                        {originalPrice > price && (
                          <span className="text-xs line-through text-slate-400 ml-1">
                            ₹{originalPrice}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                        Only ₹{Math.round(price / (effectiveDays / 30))}/month
                      </div>
                      <p className="text-[10px] font-medium text-slate-400">Including GST • Cancel Anytime</p>
                    </div>

                    {/* Features List */}
                    <ul className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 flex-1">
                      {features
                        .filter((f) => f.included)
                        .slice(0, 6)
                        .map((feat) => (
                          <li key={feat.id} className="flex items-center gap-2">
                            <span className="w-3.5 h-3.5 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0 font-bold text-[9px]">
                              ✓
                            </span>
                            <span className="truncate">{feat.name}</span>
                          </li>
                        ))}
                      {features.filter((f) => f.included).length > 6 && (
                        <li className="text-[10px] text-muted-foreground italic pt-1">
                          + {features.filter((f) => f.included).length - 6} more capabilities
                        </li>
                      )}
                    </ul>

                    {/* CTA Button */}
                    <button
                      type="button"
                      disabled
                      className="w-full mt-5 py-2.5 px-4 rounded-xl text-white font-bold text-xs shadow-md flex items-center justify-center gap-1.5"
                      style={{
                        background: `linear-gradient(135deg, ${accentColor}, #6366f1)`,
                      }}
                    >
                      <span>{ctaLabel}</span>
                      <span>→</span>
                    </button>
                  </div>
                </div>

                {/* RIGHT: Architecture Validation Summary */}
                <div className="lg:col-span-6 space-y-4">
                  <div className="p-4 rounded-xl border border-border bg-card space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Configuration Verification
                    </h4>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-muted-foreground block text-[11px]">Plan Code</span>
                        <span className="font-mono font-bold text-foreground">{planCode}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[11px]">Audience Scope</span>
                        <span className="font-bold text-foreground capitalize">{audience}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[11px]">Duration Days</span>
                        <span className="font-bold text-foreground">{effectiveDays} Days</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[11px]">Price / Currency</span>
                        <span className="font-bold text-foreground">₹{price} INR</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[11px]">Catalog Visibility</span>
                        <span className="font-bold text-foreground capitalize">{visibility}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[11px]">Lifecycle Status</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400 capitalize">{status}</span>
                      </div>
                      <div className="col-span-2 pt-2 border-t border-border/60">
                        <span className="text-muted-foreground block text-[11px]">Smart Library Entitlement</span>
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                          {libraryAccess.access_type === "all_premium"
                            ? "All Eligible Premium Content Included"
                            : libraryAccess.access_type === "selected"
                            ? `Selected Content (${(libraryAccess.exam_ids?.length || 0) + (libraryAccess.exam_category_ids?.length || 0) + (libraryAccess.subject_ids?.length || 0) + (libraryAccess.resource_ids?.length || 0)} Items Selected)`
                            : "Free Content Only (No Premium Library Access)"}
                        </span>
                      </div>
                    </div>

                    {audience === "expert" && (
                      <div className="pt-3 border-t border-border mt-3 space-y-2">
                        <span className="text-[11px] font-bold text-primary block">
                          Expert Entitlements Summary
                        </span>
                        <div className="text-xs space-y-1 text-muted-foreground">
                          <div>
                            • Mocks / Month:{" "}
                            <strong className="text-foreground">
                              {isUnlimitedMocks ? "Unlimited (-1)" : maxMocksPerMonth}
                            </strong>
                          </div>
                          <div>
                            • Questions / Mock:{" "}
                            <strong className="text-foreground">{maxQuestionsPerMock}</strong>
                          </div>
                          <div>
                            • Solutions Authoring:{" "}
                            <strong className="text-foreground">{canAuthorSolutions ? "Yes" : "No"}</strong>
                          </div>
                          <div>
                            • Control Room Access:{" "}
                            <strong className="text-foreground">{canAccessControlRoom ? "Yes" : "No"}</strong>
                          </div>
                          <div>
                            • Analytics Export:{" "}
                            <strong className="text-foreground">{canExportAnalytics ? "Yes" : "No"}</strong>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 text-xs space-y-1">
                    <div className="font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Ready for Publication
                    </div>
                    <p className="text-muted-foreground">
                      Saving this plan will write to <code>subscription_plans</code>, trigger non-destructive revisioning, and immediately reflect on the respective portal.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* WIZARD FOOTER NAVIGATION */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/40">
          <button
            type="button"
            disabled={currentStep === 1 || isSubmitting}
            onClick={handlePrev}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl border border-border bg-card text-foreground hover:bg-muted transition-colors disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>

            {currentStep < (audience === "expert" ? 6 : 5) ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-primary text-white hover:bg-primary/90 transition-colors shadow-xs cursor-pointer"
              >
                <span>Next Step</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSubmit}
                className="inline-flex items-center gap-1.5 px-6 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-md cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{isEditing ? "Save & Update Plan" : "Publish Subscription Plan"}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
