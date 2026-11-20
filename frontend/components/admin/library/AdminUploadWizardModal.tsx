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
} from "lucide-react";
import { LibraryClientService } from "@/lib/services/library.service";

interface AdminUploadWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const RESOURCE_TYPES = [
  { value: "notes", label: "Revision Notes & Summaries" },
  { value: "study_material", label: "Comprehensive Study Material" },
  { value: "previous_year_question", label: "Previous Years Question (PYQ)" },
  { value: "practice_worksheet", label: "Practice Worksheet" },
  { value: "formula_sheet", label: "High-Yield Formula Sheet" },
  { value: "solution", label: "Mock & Exam Solutions" },
  { value: "assignment", label: "Homework & Assignment" },
  { value: "suggestion", label: "Exam Suggestion & Tips" },
  { value: "other", label: "Other Academic Document" },
];

export default function AdminUploadWizardModal({
  isOpen,
  onClose,
  onSuccess,
}: AdminUploadWizardModalProps) {
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Form State
  const [title, setTitle] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [resourceType, setResourceType] = useState<string>("study_material");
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
  const [classCode, setClassCode] = useState<string>("");
  const [subjectName, setSubjectName] = useState<string>("");
  const [examName, setExamName] = useState<string>("");

  // Access & Download Policy State
  const [accessType, setAccessType] = useState<"free" | "subscription_protected">("free");
  const [downloadPolicy, setDownloadPolicy] = useState<
    "download_allowed" | "preview_only" | "subscription_required" | "download_disabled"
  >("download_allowed");

  // Publishing State
  const [status, setStatus] = useState<"published" | "draft">("published");
  const [submitting, setSubmitting] = useState<boolean>(false);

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

  const handleDirectR2Upload = async () => {
    if (!file) return;
    try {
      setUploading(true);
      setUploadError(null);
      setUploadProgress(10);

      const r2Result = await LibraryClientService.uploadFileToR2(
        file,
        resourceType,
        (percent) => setUploadProgress(percent)
      );

      setUploadedR2Data(r2Result);
      setUploadProgress(100);
    } catch (err: any) {
      setUploadError(err.message || "Cloudflare R2 storage upload failed.");
      setUploadProgress(0);
    } finally {
      setUploading(false);
    }
  };

  const handleFinalSubmit = async () => {
    if (!uploadedR2Data) {
      alert("Please upload the file to Cloudflare R2 before finalizing.");
      return;
    }
    if (!title.trim()) {
      alert("Please provide a resource title.");
      return;
    }

    try {
      setSubmitting(true);
      const parsedTags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      await LibraryClientService.createResource({
        title: title.trim(),
        description: description.trim() || null,
        resource_type: resourceType,
        audience_type: audienceType,
        download_policy: downloadPolicy,
        access_type: accessType,
        status,
        target_academic_year: audienceType === "student" ? targetAcademicYear : null,
        tags: parsedTags,
        ...uploadedR2Data,
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      alert(err.message || "Failed to create resource.");
    } finally {
      setSubmitting(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-8">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Resource Upload Wizard
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Step {currentStep} of 6 —{" "}
                {currentStep === 1
                  ? "Basic Information"
                  : currentStep === 2
                  ? "Cloudflare R2 Storage Upload"
                  : currentStep === 3
                  ? "Audience & Targeting"
                  : currentStep === 4
                  ? "Free vs Premium Access"
                  : currentStep === 5
                  ? "Preview & Download Policy"
                  : "Review & Publish"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Wizard Progress Stepper */}
        <div className="grid grid-cols-6 gap-1 px-6 pt-3 pb-1 bg-slate-100/50 dark:bg-slate-800/30 border-b border-slate-200 dark:border-slate-800 text-center">
          {[1, 2, 3, 4, 5, 6].map((s) => (
            <div
              key={s}
              className={`h-1.5 rounded-full transition-all ${
                s === currentStep
                  ? "bg-indigo-600 dark:bg-indigo-400"
                  : s < currentStep
                  ? "bg-emerald-500"
                  : "bg-slate-200 dark:bg-slate-700"
              }`}
            />
          ))}
        </div>

        {/* Wizard Body */}
        <div className="p-6 max-h-[68vh] overflow-y-auto space-y-5">
          {/* STEP 1: Basic Information */}
          {currentStep === 1 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Resource Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. CBSE Class 10 Mathematics Complete Revision Notes"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Educational Resource Category <span className="text-rose-500">*</span>
                </label>
                <select
                  value={resourceType}
                  onChange={(e) => setResourceType(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                >
                  {RESOURCE_TYPES.map((rt) => (
                    <option key={rt.value} value={rt.value}>
                      {rt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Description & Learning Objectives
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide concise details on what topics or chapters this document covers..."
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Search Tags (Comma separated)
                </label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="e.g. cbse, class10, algebra, pyq2025"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          {/* STEP 2: File Upload */}
          {currentStep === 2 && (
            <div className="space-y-4">
              <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 text-center hover:border-indigo-500 transition bg-slate-50/50 dark:bg-slate-800/30">
                <input
                  type="file"
                  id="file-upload-input"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.zip,.jpg,.jpeg,.png,.webp"
                />
                <label
                  htmlFor="file-upload-input"
                  className="cursor-pointer flex flex-col items-center justify-center gap-2"
                >
                  <div className="p-3 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-2xl">
                    <Upload className="w-8 h-8" />
                  </div>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {file ? file.name : "Click to browse or drag file here"}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    PDF, Word, Excel, PowerPoint, ZIP, or Images up to 100 MB
                  </span>
                </label>
              </div>

              {file && (
                <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {file.name}
                    </p>
                    <p className="text-[11px] text-slate-400">{formatFileSize(file.size)}</p>
                  </div>
                  {!uploadedR2Data ? (
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={handleDirectR2Upload}
                      className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm transition flex items-center gap-1.5"
                    >
                      {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {uploading ? `Uploading (${uploadProgress}%)` : "Upload to Cloudflare R2"}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle className="w-4 h-4" /> Ready in Cloudflare R2
                    </span>
                  )}
                </div>
              )}

              {uploadError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Audience & Targeting */}
          {currentStep === 3 && (
            <div className="space-y-4">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Audience Scope <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setAudienceType("all")}
                  className={`p-3.5 rounded-2xl border text-left transition flex flex-col gap-1.5 ${
                    audienceType === "all"
                      ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-900 dark:text-indigo-200"
                      : "border-slate-200 dark:border-slate-700 hover:border-slate-300 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  <Globe className="w-4 h-4 text-indigo-500" />
                  <span className="text-xs font-bold">All Learners</span>
                  <span className="text-[10px] text-slate-400">Public academic library</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAudienceType("student")}
                  className={`p-3.5 rounded-2xl border text-left transition flex flex-col gap-1.5 ${
                    audienceType === "student"
                      ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-900 dark:text-indigo-200"
                      : "border-slate-200 dark:border-slate-700 hover:border-slate-300 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  <GraduationCap className="w-4 h-4 text-emerald-500" />
                  <span className="text-xs font-bold">School Students</span>
                  <span className="text-[10px] text-slate-400">School & board curriculum</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAudienceType("aspirant")}
                  className={`p-3.5 rounded-2xl border text-left transition flex flex-col gap-1.5 ${
                    audienceType === "aspirant"
                      ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-900 dark:text-indigo-200"
                      : "border-slate-200 dark:border-slate-700 hover:border-slate-300 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span className="text-xs font-bold">Aspirants</span>
                  <span className="text-[10px] text-slate-400">Competitive exams & tests</span>
                </button>
              </div>

              {audienceType === "student" && (
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Target Academic Year
                    </label>
                    <input
                      type="text"
                      value={targetAcademicYear}
                      onChange={(e) => setTargetAcademicYear(e.target.value)}
                      placeholder="e.g. 2026-2027"
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Target Class Code
                    </label>
                    <input
                      type="text"
                      value={classCode}
                      onChange={(e) => setClassCode(e.target.value)}
                      placeholder="e.g. CLASS-10 or 10"
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {audienceType === "aspirant" && (
                <div className="pt-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Target Competitive Exam
                  </label>
                  <input
                    type="text"
                    value={examName}
                    onChange={(e) => setExamName(e.target.value)}
                    placeholder="e.g. JEE Main, NEET-UG, WBJEE"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              )}
            </div>
          )}

          {/* STEP 4: Access Classification (Free vs Premium) */}
          {currentStep === 4 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1">
                  Content Access Classification
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Select whether eligible learners can read this educational asset for free or if an active subscription plan is required.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Free Option */}
                <button
                  type="button"
                  onClick={() => setAccessType("free")}
                  className={`p-4 rounded-2xl border text-left transition flex flex-col justify-between ${
                    accessType === "free"
                      ? "border-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/20 ring-2 ring-emerald-500/20"
                      : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="px-2.5 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold rounded-full">
                      Free Resource
                    </span>
                    {accessType === "free" && <CheckCircle className="w-4 h-4 text-emerald-600" />}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Eligible users can access this resource without purchasing a subscription. Still subject to audience, school, and class scoping.
                  </p>
                </button>

                {/* Premium Option */}
                <button
                  type="button"
                  onClick={() => setAccessType("subscription_protected")}
                  className={`p-4 rounded-2xl border text-left transition flex flex-col justify-between ${
                    accessType === "subscription_protected"
                      ? "border-amber-500 bg-amber-50/30 dark:bg-amber-950/20 ring-2 ring-amber-500/20"
                      : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="px-2.5 py-0.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px] font-bold rounded-full flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> Premium Resource
                    </span>
                    {accessType === "subscription_protected" && (
                      <CheckCircle className="w-4 h-4 text-amber-600" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Locked behind subscription entitlement. Student resources require a Student Plan; Aspirant resources require an Aspirant Plan.
                  </p>
                </button>
              </div>

              {/* Informational Banner */}
              <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex items-start gap-2.5">
                <Info className="w-4 h-4 text-indigo-500 mt-0.5 flex-shrink-0" />
                <p className="text-[11px] text-indigo-900 dark:text-indigo-200 leading-relaxed">
                  <strong>Role Isolation Enforced Server-Side:</strong> Free users can never access Premium resources through direct API calls, URL manipulation, or guessed keys.
                </p>
              </div>
            </div>
          )}

          {/* STEP 5: Preview & Download Policy */}
          {currentStep === 5 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1">
                  Preview & Offline Download Permissions
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Control whether authorized readers are permitted to download raw files to their local disk or read strictly inside the application viewer.
                </p>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    id: "download_allowed",
                    title: "Download Allowed (Standard)",
                    desc: "Learners can view the document in-app and download an offline copy.",
                    badge: "Open Offline",
                  },
                  {
                    id: "preview_only",
                    title: "Preview Only (In-App Only)",
                    desc: "Learners can read the file inside our PDF/Image reader, but direct file downloads are restricted.",
                    badge: "Protected",
                  },
                  {
                    id: "subscription_required",
                    title: "Subscription Required for Download",
                    desc: "Free learners may preview the document, but offline file download requires a paid subscription.",
                    badge: "Download Paywall",
                  },
                  {
                    id: "download_disabled",
                    title: "Download Disabled (Institutional Lockdown)",
                    desc: "Completely disables offline downloads by institutional policy.",
                    badge: "Strict Lockdown",
                  },
                ].map((pol) => (
                  <label
                    key={pol.id}
                    onClick={() => setDownloadPolicy(pol.id as any)}
                    className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition ${
                      downloadPolicy === pol.id
                        ? "border-indigo-600 bg-indigo-50/30 dark:bg-indigo-950/20 ring-1 ring-indigo-600/30"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="downloadPolicy"
                      checked={downloadPolicy === pol.id}
                      onChange={() => setDownloadPolicy(pol.id as any)}
                      className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {pol.title}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400 uppercase">
                          {pol.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {pol.desc}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* STEP 6: Review & Finalize */}
          {currentStep === 6 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1">
                  Final Review & Publication
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Inspect resource details before publishing to the live catalog.
                </p>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-3 text-xs">
                <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-700 pb-2.5">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Title</span>
                    <span className="font-bold text-slate-900 dark:text-white">{title}</span>
                  </div>
                  <span className="px-2.5 py-0.5 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold rounded-full">
                    {resourceType.toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 border-b border-slate-200 dark:border-slate-700 pb-2.5">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Audience</span>
                    <span className="font-semibold text-slate-900 dark:text-white capitalize">
                      {audienceType}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Access Classification</span>
                    <span
                      className={`font-semibold capitalize ${
                        accessType === "free" ? "text-emerald-600" : "text-amber-500"
                      }`}
                    >
                      {accessType === "free" ? "Free Access" : "Premium (Paid Subscription)"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-b border-slate-200 dark:border-slate-700 pb-2.5">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Download Policy</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {downloadPolicy}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Cloudflare R2 Object</span>
                    <span className="font-mono text-[10px] text-slate-600 dark:text-slate-300 truncate block">
                      {uploadedR2Data?.file_name} ({formatFileSize(uploadedR2Data?.file_size_bytes || 0)})
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Publication Status
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="radio"
                        name="finalStatus"
                        checked={status === "published"}
                        onChange={() => setStatus("published")}
                        className="text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Publish Live Immediately</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="radio"
                        name="finalStatus"
                        checked={status === "draft"}
                        onChange={() => setStatus("draft")}
                        className="text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Save as Draft (Unlisted)</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1))}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl transition flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>
          ) : (
            <div />
          )}

          {currentStep < 6 ? (
            <button
              type="button"
              disabled={
                (currentStep === 1 && !title.trim()) ||
                (currentStep === 2 && !uploadedR2Data)
              }
              onClick={() => {
                if (currentStep === 1 && !title.trim()) {
                  alert("Please provide a resource title.");
                  return;
                }
                if (currentStep === 2 && !uploadedR2Data) {
                  alert("Please upload the file to Cloudflare R2 before proceeding.");
                  return;
                }
                setCurrentStep((prev) => Math.min(6, prev + 1));
              }}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-sm transition flex items-center gap-1"
            >
              Next Step <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleFinalSubmit}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-sm transition flex items-center gap-1.5"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {status === "published" ? "Publish to Master Library" : "Save Resource Draft"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
