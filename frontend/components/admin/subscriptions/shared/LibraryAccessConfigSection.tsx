"use client";

import React, { useState, useEffect } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Filter,
  GraduationCap,
  Layers,
  Lock,
  Search,
  Sparkles,
  Trophy,
  X,
  AlertCircle,
  Loader2,
} from "lucide-react";
import {
  PlanLibraryAccess,
  PlanLibraryAccessType,
  LibraryEntitlementOptions,
  VisibilityType,
} from "@/types/admin-subscription";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";

interface LibraryAccessConfigSectionProps {
  value: PlanLibraryAccess;
  onChange: (val: PlanLibraryAccess) => void;
  targetRole?: VisibilityType;
  disabled?: boolean;
}

export default function LibraryAccessConfigSection({
  value,
  onChange,
  targetRole = "student",
  disabled = false,
}: LibraryAccessConfigSectionProps) {
  const [options, setOptions] = useState<LibraryEntitlementOptions | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Active sub-tab when "selected" access is active
  const [activeTab, setActiveTab] = useState<"exams" | "categories" | "subjects" | "resources">("exams");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setLoadError(null);

    AdminSubscriptionApiService.getLibraryOptions()
      .then((data) => {
        if (isMounted) {
          setOptions(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setLoadError(err.message || "Failed to load library taxonomy options");
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const currentAccessType: PlanLibraryAccessType = value?.access_type || "all_premium";
  const selectedExamIds = value?.exam_ids || [];
  const selectedCategoryIds = value?.exam_category_ids || [];
  const selectedSubjectIds = value?.subject_ids || [];
  const selectedResourceIds = value?.resource_ids || [];

  const handleAccessTypeChange = (newType: PlanLibraryAccessType) => {
    onChange({
      ...value,
      access_type: newType,
      exam_ids: newType === "none" ? [] : selectedExamIds,
      exam_category_ids: newType === "none" ? [] : selectedCategoryIds,
      subject_ids: newType === "none" ? [] : selectedSubjectIds,
      topic_ids: newType === "none" ? [] : value?.topic_ids || [],
      resource_ids: newType === "none" ? [] : selectedResourceIds,
    });
  };

  const toggleExam = (id: string) => {
    const next = selectedExamIds.includes(id)
      ? selectedExamIds.filter((item) => item !== id)
      : [...selectedExamIds, id];
    onChange({ ...value, exam_ids: next });
  };

  const toggleCategory = (id: string) => {
    const next = selectedCategoryIds.includes(id)
      ? selectedCategoryIds.filter((item) => item !== id)
      : [...selectedCategoryIds, id];
    onChange({ ...value, exam_category_ids: next });
  };

  const toggleSubject = (id: string) => {
    const next = selectedSubjectIds.includes(id)
      ? selectedSubjectIds.filter((item) => item !== id)
      : [...selectedSubjectIds, id];
    onChange({ ...value, subject_ids: next });
  };

  const toggleResource = (id: string) => {
    const next = selectedResourceIds.includes(id)
      ? selectedResourceIds.filter((item) => item !== id)
      : [...selectedResourceIds, id];
    onChange({ ...value, resource_ids: next });
  };

  const totalSelectedCount =
    selectedExamIds.length +
    selectedCategoryIds.length +
    selectedSubjectIds.length +
    selectedResourceIds.length;

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-500/20 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-400 font-bold text-sm">
          <BookOpen className="w-4 h-4" />
          <span>Smart Library Premium Content Entitlement</span>
        </div>
        {currentAccessType === "selected" && (
          <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-100 dark:bg-indigo-900/40 px-2.5 py-0.5 rounded-full">
            {totalSelectedCount} Items Selected
          </span>
        )}
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">
        Configure the Smart Library access unlocked by this subscription plan. Subscribers will automatically gain access to eligible premium documents, notes, PYQs, and formula sheets without manual assignment.
      </p>

      {/* Access Type Selection Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Option 1: None / Free Only */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleAccessTypeChange("none")}
          className={`flex flex-col items-start p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
            currentAccessType === "none"
              ? "border-slate-500 bg-white dark:bg-slate-900 shadow-xs ring-2 ring-slate-400/30"
              : "border-border/80 bg-background/50 hover:bg-background opacity-80"
          }`}
        >
          <div className="flex items-center justify-between w-full mb-1">
            <span className="text-xs font-bold text-foreground">Free Library Only</span>
            <span
              className={`w-3.5 h-3.5 rounded-full flex items-center justify-center border ${
                currentAccessType === "none"
                  ? "border-slate-600 bg-slate-600 text-white"
                  : "border-border"
              }`}
            >
              {currentAccessType === "none" && <Check className="w-2.5 h-2.5" />}
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground">
            No premium library access. Free resources remain accessible.
          </span>
        </button>

        {/* Option 2: Selected Content */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleAccessTypeChange("selected")}
          className={`flex flex-col items-start p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
            currentAccessType === "selected"
              ? "border-indigo-600 bg-white dark:bg-slate-900 shadow-xs ring-2 ring-indigo-500/30"
              : "border-border/80 bg-background/50 hover:bg-background opacity-80"
          }`}
        >
          <div className="flex items-center justify-between w-full mb-1">
            <span className="text-xs font-bold text-indigo-700 dark:text-indigo-400">
              Selected Content
            </span>
            <span
              className={`w-3.5 h-3.5 rounded-full flex items-center justify-center border ${
                currentAccessType === "selected"
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-border"
              }`}
            >
              {currentAccessType === "selected" && <Check className="w-2.5 h-2.5" />}
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Unlock specific exams, categories, subjects, or resources.
          </span>
        </button>

        {/* Option 3: All Premium */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleAccessTypeChange("all_premium")}
          className={`flex flex-col items-start p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
            currentAccessType === "all_premium"
              ? "border-emerald-600 bg-white dark:bg-slate-900 shadow-xs ring-2 ring-emerald-500/30"
              : "border-border/80 bg-background/50 hover:bg-background opacity-80"
          }`}
        >
          <div className="flex items-center justify-between w-full mb-1">
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
              All Premium Content
            </span>
            <span
              className={`w-3.5 h-3.5 rounded-full flex items-center justify-center border ${
                currentAccessType === "all_premium"
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-border"
              }`}
            >
              {currentAccessType === "all_premium" && <Check className="w-2.5 h-2.5" />}
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Full access to all eligible premium library content for this role.
          </span>
        </button>
      </div>

      {/* Dynamic Content Selection UI (Shown only when 'selected' is chosen) */}
      {currentAccessType === "selected" && (
        <div className="pt-2 border-t border-indigo-500/20 space-y-3">
          {loading ? (
            <div className="flex items-center justify-center py-6 gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>Loading available library taxonomy and resources...</span>
            </div>
          ) : loadError ? (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loadError}</span>
            </div>
          ) : (
            <>
              {/* Sub-Tabs */}
              <div className="flex items-center gap-1.5 border-b border-border/60 pb-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("exams");
                    setSearchQuery("");
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === "exams"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Exams</span>
                  {selectedExamIds.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
                      {selectedExamIds.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("categories");
                    setSearchQuery("");
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === "categories"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Exam Categories</span>
                  {selectedCategoryIds.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
                      {selectedCategoryIds.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("subjects");
                    setSearchQuery("");
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === "subjects"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Subjects</span>
                  {selectedSubjectIds.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
                      {selectedSubjectIds.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("resources");
                    setSearchQuery("");
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === "resources"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Specific Resources</span>
                  {selectedResourceIds.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
                      {selectedResourceIds.length}
                    </span>
                  )}
                </button>
              </div>

              {/* Search Filter */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${activeTab}...`}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-background border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>

              {/* Items List based on Active Tab */}
              <div className="max-h-48 overflow-y-auto pr-1 space-y-1.5">
                {activeTab === "exams" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {options?.exams
                      ?.filter(
                        (e) =>
                          e.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          e.code.toLowerCase().includes(searchQuery.toLowerCase())
                      )
                      .map((exam) => {
                        const isSelected = selectedExamIds.includes(exam.id);
                        return (
                          <div
                            key={exam.id}
                            onClick={() => toggleExam(exam.id)}
                            className={`flex items-center justify-between p-2 rounded-xl border text-xs cursor-pointer transition-all ${
                              isSelected
                                ? "border-indigo-500/50 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-semibold"
                                : "border-border bg-background text-foreground hover:bg-muted/40"
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate pr-2">
                              <span
                                className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${
                                  isSelected
                                    ? "bg-indigo-600 border-indigo-600 text-white"
                                    : "border-border"
                                }`}
                              >
                                {isSelected && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span className="truncate">{exam.name}</span>
                            </div>
                            <span className="font-mono text-[10px] text-muted-foreground shrink-0 uppercase">
                              {exam.code}
                            </span>
                          </div>
                        );
                      })}
                    {(!options?.exams || options.exams.length === 0) && (
                      <p className="text-xs text-muted-foreground p-3 col-span-2 text-center">
                        No active competitive exams found.
                      </p>
                    )}
                  </div>
                )}

                {activeTab === "categories" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {options?.exam_categories
                      ?.filter(
                        (c) =>
                          c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          c.code.toLowerCase().includes(searchQuery.toLowerCase())
                      )
                      .map((cat) => {
                        const isSelected = selectedCategoryIds.includes(cat.id);
                        return (
                          <div
                            key={cat.id}
                            onClick={() => toggleCategory(cat.id)}
                            className={`flex items-center justify-between p-2 rounded-xl border text-xs cursor-pointer transition-all ${
                              isSelected
                                ? "border-indigo-500/50 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-semibold"
                                : "border-border bg-background text-foreground hover:bg-muted/40"
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate pr-2">
                              <span
                                className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${
                                  isSelected
                                    ? "bg-indigo-600 border-indigo-600 text-white"
                                    : "border-border"
                                }`}
                              >
                                {isSelected && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span className="truncate">{cat.name}</span>
                            </div>
                            <span className="font-mono text-[10px] text-muted-foreground shrink-0 uppercase">
                              {cat.code}
                            </span>
                          </div>
                        );
                      })}
                    {(!options?.exam_categories || options.exam_categories.length === 0) && (
                      <p className="text-xs text-muted-foreground p-3 col-span-2 text-center">
                        No exam categories found.
                      </p>
                    )}
                  </div>
                )}

                {activeTab === "subjects" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {options?.subjects
                      ?.filter(
                        (s) =>
                          s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          s.code.toLowerCase().includes(searchQuery.toLowerCase())
                      )
                      .map((sub) => {
                        const isSelected = selectedSubjectIds.includes(sub.id);
                        return (
                          <div
                            key={sub.id}
                            onClick={() => toggleSubject(sub.id)}
                            className={`flex items-center justify-between p-2 rounded-xl border text-xs cursor-pointer transition-all ${
                              isSelected
                                ? "border-indigo-500/50 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-semibold"
                                : "border-border bg-background text-foreground hover:bg-muted/40"
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate pr-2">
                              <span
                                className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${
                                  isSelected
                                    ? "bg-indigo-600 border-indigo-600 text-white"
                                    : "border-border"
                                }`}
                              >
                                {isSelected && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span className="truncate">{sub.name}</span>
                            </div>
                            <span className="font-mono text-[10px] text-muted-foreground shrink-0 uppercase">
                              {sub.code}
                            </span>
                          </div>
                        );
                      })}
                    {(!options?.subjects || options.subjects.length === 0) && (
                      <p className="text-xs text-muted-foreground p-3 col-span-2 text-center">
                        No active subjects found.
                      </p>
                    )}
                  </div>
                )}

                {activeTab === "resources" && (
                  <div className="space-y-1.5">
                    {options?.resources
                      ?.filter((r) => r.title.toLowerCase().includes(searchQuery.toLowerCase()))
                      .map((res) => {
                        const isSelected = selectedResourceIds.includes(res.id);
                        return (
                          <div
                            key={res.id}
                            onClick={() => toggleResource(res.id)}
                            className={`flex items-center justify-between p-2 rounded-xl border text-xs cursor-pointer transition-all ${
                              isSelected
                                ? "border-indigo-500/50 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-semibold"
                                : "border-border bg-background text-foreground hover:bg-muted/40"
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate pr-2">
                              <span
                                className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${
                                  isSelected
                                    ? "bg-indigo-600 border-indigo-600 text-white"
                                    : "border-border"
                                }`}
                              >
                                {isSelected && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span className="truncate">{res.title}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] uppercase font-bold text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded">
                                {res.file_extension}
                              </span>
                              <span className="text-[10px] text-muted-foreground capitalize">
                                {res.resource_type.replace(/_/g, " ")}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    {(!options?.resources || options.resources.length === 0) && (
                      <p className="text-xs text-muted-foreground p-3 text-center">
                        No published premium resources found yet.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Selected Summary Bar */}
              {totalSelectedCount > 0 && (
                <div className="p-2.5 rounded-xl bg-background/80 border border-border flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-muted-foreground text-[11px]">Selected:</span>
                    {selectedExamIds.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-medium text-[11px]">
                        {selectedExamIds.length} Exams
                      </span>
                    )}
                    {selectedCategoryIds.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-medium text-[11px]">
                        {selectedCategoryIds.length} Categories
                      </span>
                    )}
                    {selectedSubjectIds.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-medium text-[11px]">
                        {selectedSubjectIds.length} Subjects
                      </span>
                    )}
                    {selectedResourceIds.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-medium text-[11px]">
                        {selectedResourceIds.length} Resources
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...value,
                        exam_ids: [],
                        exam_category_ids: [],
                        subject_ids: [],
                        topic_ids: [],
                        resource_ids: [],
                      })
                    }
                    className="text-[11px] text-muted-foreground hover:text-red-500 font-medium transition cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
