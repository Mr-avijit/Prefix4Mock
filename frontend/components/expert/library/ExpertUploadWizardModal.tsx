"use client";

import React, { useState } from "react";
import {
  X,
  Upload,
  CheckCircle,
  AlertCircle,
  FileText,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
  Sparkles,
  Lock,
  Globe,
  GraduationCap,
  ChevronRight,
  ChevronLeft,
  Loader2,
  ShieldCheck,
  Eye,
  Download,
  Info,
  DollarSign,
  Send,
  Save,
} from "lucide-react";
import {
  LibraryClientService,
  ExpertStudioAnalytics,
} from "@/lib/services/library.service";

interface ExpertUploadWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  analytics?: ExpertStudioAnalytics | null;
}

const RESOURCE_TYPES = [
  { value: "notes", label: "Revision Notes & Summaries" },
  { value: "study_material", label: "Comprehensive Study Material" },
  { value: "previous_year_question", label: "Previous Years Question (PYQ)" },
  { value: "practice_worksheet", label: "Practice Worksheet" },
  { value: "formula_sheet", label: "High-Yield Formula Sheet" },
  { value: "solution", label: "Mock & Exam Solutions" },
  { value: "assignment", label: "Homework & Assignment" },
  { value: "suggestion", label: "Exam Suggestions & Tips" },
  { value: "other", label: "Other Academic Document" },
];

export default function ExpertUploadWizardModal({
  isOpen,
  onClose,
  onSuccess,
  analytics,
}: ExpertUploadWizardModalProps) {
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Form State
  const [title, setTitle] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [resourceType, setResourceType] = useState<string>("notes");
  const [tagsInput, setTagsInput] = useState<string>("");

  // File Upload State
  const [file, setFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedR2Data, setUploadedR2Data] = useState<{
    file_key: string;
    file_name: string;
    file_size_bytes: number;
    mime_type: string;
    file_extension: string;
  } | null>(null);

  // Audience & Targeting State
  const [audienceType, setAudienceType] = useState<"all" | "student" | "aspirant">("all");
  const [targetAcademicYear, setTargetAcademicYear] = useState<string>("2026-2027");

  // Access & Download Policy State
  const isFreeOnlyMode = analytics?.policy.default_mode === "free_only";
  const [accessType, setAccessType] = useState<"free" | "subscription_protected">("free");
  const [downloadPolicy, setDownloadPolicy] = useState<"download_allowed" | "preview_only">("download_allowed");

  // Submission State
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileSelect = (selectedFile: File) => {
    setUploadError(null);
    const maxSizeBytes = 100 * 1024 * 1024; // 100MB
    if (selectedFile.size > maxSizeBytes) {
      setUploadError("Selected file exceeds the maximum 100 MB limit.");
      return;
    }
    setFile(selectedFile);
    setUploadedR2Data(null);
  };

  const handleR2Upload = async () => {
    if (!file) return;
    try {
      setUploading(true);
      setUploadError(null);
      const data = await LibraryClientService.uploadFileToR2(file, resourceType, (progress) => {
        setUploadProgress(progress);
      });
      setUploadedR2Data(data);
    } catch (err: any) {
      setUploadError(err.message || "Failed to upload file to Cloudflare R2.");
    } finally {
      setUploading(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleSubmit = async (submitForReview: boolean) => {
    if (!title.trim()) {
      setSubmitError("Please enter a resource title.");
      return;
    }

    if (!uploadedR2Data) {
      setSubmitError("Please upload a file document before proceeding.");
      return;
    }

    try {
      setSubmitting(true);
      setSubmitError(null);

      const parsedTags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      // 1. Create Resource
      const created = await LibraryClientService.createResource({
        title: title.trim(),
        description: description.trim() || null,
        resource_type: resourceType,
        audience_type: audienceType,
        target_academic_year: targetAcademicYear || null,
        access_type: isFreeOnlyMode ? "free" : accessType,
        download_policy: downloadPolicy,
        tags: parsedTags,
        status: "draft",
        ...uploadedR2Data,
      });

      // 2. If user selected "Submit for Review", trigger moderation submission
      if (submitForReview) {
        await LibraryClientService.submitForModeration(created.id);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setSubmitError(err.message || "Failed to create resource.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-lg flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              Expert Resource Creator Studio
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Step {currentStep} of 4:{" "}
              {currentStep === 1
                ? "Resource Details & Metadata"
                : currentStep === 2
                ? "Access & Institutional Policy"
                : currentStep === 3
                ? "Secure Storage Upload"
                : "Review & Publish Choice"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Indicator */}
        <div className="flex border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/30">
          {[
            { num: 1, label: "Metadata" },
            { num: 2, label: "Access Policy" },
            { num: 3, label: "Upload File" },
            { num: 4, label: "Review & Submit" },
          ].map((s) => (
            <div
              key={s.num}
              className={`flex-1 py-2 text-center text-xs font-semibold border-b-2 transition ${
                currentStep === s.num
                  ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
                  : currentStep > s.num
                  ? "border-emerald-500 text-emerald-600 dark:text-emerald-400"
                  : "border-transparent text-slate-400"
              }`}
            >
              Step {s.num}: {s.label}
            </div>
          ))}
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {submitError && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* STEP 1: Metadata */}
          {currentStep === 1 && (
            <div className="space-y-4 animate-in fade-in">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Resource Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Class 12 Electrostatics Complete Formula Sheet & Summary"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Resource Type <span className="text-red-500">*</span>
                </label>
                <select
                  value={resourceType}
                  onChange={(e) => setResourceType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                >
                  {RESOURCE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Audience Scope <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { id: "all", label: "All Learners", desc: "Universal access" },
                    { id: "student", label: "School Students", desc: "K-12 curriculum" },
                    { id: "aspirant", label: "Aspirants", desc: "Competitive exams" },
                  ].map((aud) => (
                    <button
                      key={aud.id}
                      type="button"
                      onClick={() => setAudienceType(aud.id as any)}
                      className={`p-3 rounded-xl border text-left transition ${
                        audienceType === aud.id
                          ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-950 dark:text-indigo-200"
                          : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                      }`}
                    >
                      <p className="text-xs font-bold">{aud.label}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{aud.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Academic Year
                </label>
                <input
                  type="text"
                  value={targetAcademicYear}
                  onChange={(e) => setTargetAcademicYear(e.target.value)}
                  placeholder="e.g., 2026-2027"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Tags & Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="e.g., Physics, Class 12, Formulas, Board Exam"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                  Description & Learning Objectives
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Briefly explain what concepts are covered and how students should utilize this material..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* STEP 2: Access & Policy */}
          {currentStep === 2 && (
            <div className="space-y-5 animate-in fade-in">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-2">
                  Access Classification
                </label>

                {isFreeOnlyMode && (
                  <div className="mb-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2">
                    <Info className="w-4 h-4 shrink-0" />
                    <span>
                      <strong>Institutional Policy Notice:</strong> Your account is currently assigned to Mode A (Free Content Only). All contributions are published as Free educational resources.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div
                    onClick={() => setAccessType("free")}
                    className={`p-4 rounded-xl border cursor-pointer transition ${
                      accessType === "free"
                        ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-950 dark:text-indigo-200"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <Globe className="w-4 h-4 text-emerald-600" />
                      <span>Free Community Resource</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Accessible to all enrolled students and aspirants without subscription gates. Counts toward your monthly free quota!
                    </p>
                  </div>

                  <div
                    onClick={() => {
                      if (!isFreeOnlyMode) setAccessType("subscription_protected");
                    }}
                    className={`p-4 rounded-xl border transition ${
                      isFreeOnlyMode
                        ? "opacity-50 cursor-not-allowed border-slate-200 dark:border-slate-800"
                        : accessType === "subscription_protected"
                        ? "border-amber-600 bg-amber-50/50 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200 cursor-pointer"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <Lock className="w-4 h-4 text-amber-600" />
                      <span>Premium / Protected</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Restricted to active paid subscribers. Eligible for contributor reward payouts upon Admin approval!
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-2">
                  Download Policy
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <div
                    onClick={() => setDownloadPolicy("download_allowed")}
                    className={`p-4 rounded-xl border cursor-pointer transition ${
                      downloadPolicy === "download_allowed"
                        ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-950 dark:text-indigo-200"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <Download className="w-4 h-4 text-indigo-600" />
                      <span>Download Allowed</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Learners can preview in-app and download the document file for offline study.
                    </p>
                  </div>

                  <div
                    onClick={() => setDownloadPolicy("preview_only")}
                    className={`p-4 rounded-xl border cursor-pointer transition ${
                      downloadPolicy === "preview_only"
                        ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-950 dark:text-indigo-200"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <Eye className="w-4 h-4 text-purple-600" />
                      <span>Preview Only</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Learners can read within the browser reader; direct raw file download is locked.
                    </p>
                  </div>
                </div>
              </div>

              {/* Contributor Rewards Reminder */}
              <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/40 text-xs space-y-1.5 text-indigo-900 dark:text-indigo-300">
                <div className="flex items-center gap-2 font-semibold">
                  <DollarSign className="w-4 h-4 text-indigo-600" />
                  <span>Contributor Incentive Information</span>
                </div>
                <p>
                  • Fixed reward for approved Premium materials:{" "}
                  <strong>
                    ₹{((analytics?.quota.fixed_reward_per_premium_paise || 5000) / 100).toFixed(0)}
                  </strong>
                </p>
                <p>
                  • Monthly Free Quota Target:{" "}
                  <strong>{analytics?.quota.free_quota_target || 3} free resources</strong> (Status:{" "}
                  {analytics?.quota.is_free_quota_met ? "Met ✓" : "In Progress"})
                </p>
                <p>
                  • Approved reward credits are held for{" "}
                  <strong>{analytics?.quota.reward_hold_period_days || 14} days</strong> for quality assurance before becoming withdrawable.
                </p>
              </div>
            </div>
          )}

          {/* STEP 3: File Upload */}
          {currentStep === 3 && (
            <div className="space-y-4 animate-in fade-in">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                Document File (Cloudflare R2 Direct Upload)
              </label>

              {uploadError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div
                className={`border-2 border-dashed rounded-2xl p-6 text-center transition ${
                  uploadedR2Data
                    ? "border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/10"
                    : "border-slate-300 dark:border-slate-700 hover:border-indigo-500"
                }`}
              >
                {uploadedR2Data ? (
                  <div className="space-y-3">
                    <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <CheckCircle className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-slate-900 dark:text-white text-sm">
                        {uploadedR2Data.file_name}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {formatFileSize(uploadedR2Data.file_size_bytes)} • {uploadedR2Data.file_extension.toUpperCase()} • Stored securely in Cloudflare R2
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFile(null);
                        setUploadedR2Data(null);
                        setUploadProgress(0);
                      }}
                      className="text-xs font-semibold text-red-600 hover:text-red-700 hover:underline"
                    >
                      Remove & Upload Different File
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="w-12 h-12 mx-auto rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {file ? file.name : "Choose an educational file or drag and drop"}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Supported: PDF, EPUB, DOCX, XLSX, MP4, ZIP, PNG, JPG (up to 100 MB)
                      </p>
                    </div>

                    <input
                      type="file"
                      id="expert-file-input"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          handleFileSelect(e.target.files[0]);
                        }
                      }}
                      className="hidden"
                    />

                    {!file ? (
                      <label
                        htmlFor="expert-file-input"
                        className="inline-block px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl cursor-pointer transition"
                      >
                        Browse Files
                      </label>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center justify-center gap-3">
                          <label
                            htmlFor="expert-file-input"
                            className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
                          >
                            Change File
                          </label>
                          <button
                            type="button"
                            disabled={uploading}
                            onClick={handleR2Upload}
                            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition shadow disabled:opacity-50"
                          >
                            {uploading ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Uploading ({uploadProgress}%)...</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5" />
                                <span>Upload to Cloudflare R2</span>
                              </>
                            )}
                          </button>
                        </div>

                        {uploading && (
                          <div className="w-full max-w-xs mx-auto bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="bg-emerald-500 h-1.5 transition-all duration-300"
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 4: Review & Finalize */}
          {currentStep === 4 && (
            <div className="space-y-4 animate-in fade-in">
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                Review Resource Information
              </h4>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2 py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="font-medium text-slate-500">Title</span>
                  <span className="col-span-2 font-semibold text-slate-900 dark:text-slate-100">
                    {title}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="font-medium text-slate-500">Type</span>
                  <span className="col-span-2 font-semibold capitalize text-slate-900 dark:text-slate-100">
                    {resourceType.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="font-medium text-slate-500">Audience</span>
                  <span className="col-span-2 font-semibold capitalize text-slate-900 dark:text-slate-100">
                    {audienceType}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="font-medium text-slate-500">Access Mode</span>
                  <span className="col-span-2 font-semibold capitalize text-slate-900 dark:text-slate-100">
                    {isFreeOnlyMode ? "Free (Policy Enforced)" : accessType === "subscription_protected" ? "Premium (Subscription Required)" : "Free"}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="font-medium text-slate-500">Download Policy</span>
                  <span className="col-span-2 font-semibold capitalize text-slate-900 dark:text-slate-100">
                    {downloadPolicy.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 py-1">
                  <span className="font-medium text-slate-500">File Object</span>
                  <span className="col-span-2 font-semibold text-emerald-600 dark:text-emerald-400">
                    {uploadedR2Data?.file_name} ({formatFileSize(uploadedR2Data?.file_size_bytes || 0)})
                  </span>
                </div>
              </div>

              {/* Action Selection Cards */}
              <div className="space-y-2 pt-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Choose how you want to proceed:
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div
                    onClick={() => handleSubmit(false)}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition flex items-start gap-3"
                  >
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <Save className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold text-xs text-slate-900 dark:text-white">Save as Draft</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Save resource privately in your studio. You can edit and submit later.
                      </p>
                    </div>
                  </div>

                  <div
                    onClick={() => handleSubmit(true)}
                    className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-900 hover:border-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/20 cursor-pointer transition flex items-start gap-3"
                  >
                    <div className="p-2 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400">
                      <Send className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold text-xs text-indigo-900 dark:text-indigo-200">
                        Submit for Moderation
                      </p>
                      <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80 mt-0.5">
                        Queue resource for Admin editorial review. Approved items go live immediately!
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <button
            type="button"
            disabled={currentStep === 1 || submitting}
            onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1))}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 transition"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
            >
              Cancel
            </button>

            {currentStep < 4 ? (
              <button
                type="button"
                disabled={
                  (currentStep === 1 && !title.trim()) ||
                  (currentStep === 3 && !uploadedR2Data)
                }
                onClick={() => {
                  if (currentStep === 1 && !title.trim()) {
                    setSubmitError("Please provide a title.");
                    return;
                  }
                  if (currentStep === 3 && !uploadedR2Data) {
                    setSubmitError("Please upload the file before proceeding.");
                    return;
                  }
                  setSubmitError(null);
                  setCurrentStep((prev) => prev + 1);
                }}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 rounded-xl shadow transition"
              >
                <span>Continue</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || !uploadedR2Data}
                onClick={() => handleSubmit(true)}
                className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 rounded-xl shadow transition"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit for Review</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
