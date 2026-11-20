"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  FileEdit,
  Save,
  Send,
  Upload,
  CheckCircle,
  AlertCircle,
  Info,
  Loader2,
  FileText,
  Lock,
  Globe,
  Eye,
  Download,
} from "lucide-react";
import {
  LibraryResource,
  LibraryClientService,
  ExpertStudioAnalytics,
} from "@/lib/services/library.service";

interface ExpertResourceEditModalProps {
  isOpen: boolean;
  resource: LibraryResource | null;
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

export default function ExpertResourceEditModal({
  isOpen,
  resource,
  onClose,
  onSuccess,
  analytics,
}: ExpertResourceEditModalProps) {
  const [title, setTitle] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [resourceType, setResourceType] = useState<string>("notes");
  const [audienceType, setAudienceType] = useState<"all" | "student" | "aspirant">("all");
  const [targetAcademicYear, setTargetAcademicYear] = useState<string>("2026-2027");
  const [tagsInput, setTagsInput] = useState<string>("");

  const isFreeOnlyMode = analytics?.policy.default_mode === "free_only";
  const [accessType, setAccessType] = useState<"free" | "subscription_protected">("free");
  const [downloadPolicy, setDownloadPolicy] = useState<"download_allowed" | "preview_only">("download_allowed");

  // File Replacement
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [newR2Data, setNewR2Data] = useState<{
    file_key: string;
    file_name: string;
    file_size_bytes: number;
    mime_type: string;
    file_extension: string;
  } | null>(null);

  const [saving, setSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (resource) {
      setTitle(resource.title || "");
      setDescription(resource.description || "");
      setResourceType(resource.resource_type || "notes");
      setAudienceType((resource.audience_type as any) || "all");
      setTargetAcademicYear(resource.target_academic_year || "2026-2027");
      setAccessType((resource.access_type as any) || "free");
      setDownloadPolicy((resource.download_policy as any) || "download_allowed");
      setTagsInput(Array.isArray(resource.tags) ? resource.tags.filter((t) => !t.startsWith("moderation:")).join(", ") : "");
      setReplaceFile(null);
      setNewR2Data(null);
      setUploadError(null);
      setErrorMessage(null);
    }
  }, [resource]);

  if (!isOpen || !resource) return null;

  const handleFileSelect = (selectedFile: File) => {
    setUploadError(null);
    const maxSizeBytes = 100 * 1024 * 1024; // 100MB
    if (selectedFile.size > maxSizeBytes) {
      setUploadError("Selected file exceeds the maximum 100 MB limit.");
      return;
    }
    setReplaceFile(selectedFile);
    setNewR2Data(null);
  };

  const handleUploadReplacement = async () => {
    if (!replaceFile) return;
    try {
      setUploading(true);
      setUploadError(null);
      const data = await LibraryClientService.uploadFileToR2(replaceFile, resourceType, (p) => {
        setUploadProgress(p);
      });
      setNewR2Data(data);
    } catch (err: any) {
      setUploadError(err.message || "Failed to upload replacement file.");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (submitForReview: boolean) => {
    if (!title.trim()) {
      setErrorMessage("Resource title cannot be empty.");
      return;
    }

    try {
      setSaving(true);
      setErrorMessage(null);

      const parsedTags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const payload: any = {
        title: title.trim(),
        description: description.trim() || null,
        resource_type: resourceType,
        audience_type: audienceType,
        target_academic_year: targetAcademicYear || null,
        access_type: isFreeOnlyMode ? "free" : accessType,
        download_policy: downloadPolicy,
        tags: parsedTags,
      };

      if (newR2Data) {
        payload.file_key = newR2Data.file_key;
        payload.file_name = newR2Data.file_name;
        payload.file_size_bytes = newR2Data.file_size_bytes;
        payload.mime_type = newR2Data.mime_type;
        payload.file_extension = newR2Data.file_extension;
      }

      // Update resource
      await LibraryClientService.expertUpdateResource(resource.id, payload);

      // If user requested submission for moderation
      if (submitForReview) {
        await LibraryClientService.submitForModeration(resource.id);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to update resource.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
              <FileEdit className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Edit Resource Details
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Update educational metadata, policy, or upload replacement file
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {resource.rejection_reason && (
            <div className="p-3.5 rounded-xl bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs space-y-1">
              <div className="font-semibold text-red-800 dark:text-red-300 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                <span>Previous Rejection Reason:</span>
              </div>
              <p className="text-red-700 dark:text-red-400 pl-5">{resource.rejection_reason}</p>
            </div>
          )}

          {resource.status === "published" && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0" />
              <span>
                <strong>Note:</strong> If you replace the document file on this published resource, it will be automatically queued for Admin re-moderation.
              </span>
            </div>
          )}

          {/* Form Fields */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                Resource Type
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
                Audience Scope
              </label>
              <select
                value={audienceType}
                onChange={(e) => setAudienceType(e.target.value as any)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              >
                <option value="all">All Learners</option>
                <option value="student">School Students</option>
                <option value="aspirant">Competitive Aspirants</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                Access Type
              </label>
              <select
                disabled={isFreeOnlyMode}
                value={accessType}
                onChange={(e) => setAccessType(e.target.value as any)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:opacity-50"
              >
                <option value="free">Free Community Content</option>
                <option value="subscription_protected">Premium / Protected</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                Download Policy
              </label>
              <select
                value={downloadPolicy}
                onChange={(e) => setDownloadPolicy(e.target.value as any)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              >
                <option value="download_allowed">Download Allowed</option>
                <option value="preview_only">Preview Only (In-App Reader)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
              Tags & Keywords (comma-separated)
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="e.g., Mathematics, Class 10, Geometry"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
              Description & Summary
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
          </div>

          {/* Current File & Replacement Section */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                <FileText className="w-4 h-4 text-indigo-500" />
                <span>Current File: <strong>{resource.file_name}</strong> (v{resource.version || 1})</span>
              </div>
            </div>

            {newR2Data ? (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs flex items-center justify-between text-emerald-800 dark:text-emerald-200">
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" />
                  <span>Replacement uploaded: <strong>{newR2Data.file_name}</strong></span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReplaceFile(null);
                    setNewR2Data(null);
                  }}
                  className="text-xs text-red-600 hover:underline"
                >
                  Undo
                </button>
              </div>
            ) : (
              <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-700">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Replace Document File (Optional):
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="file"
                    id="expert-replace-file"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleFileSelect(e.target.files[0]);
                      }
                    }}
                    className="hidden"
                  />
                  <label
                    htmlFor="expert-replace-file"
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer transition"
                  >
                    {replaceFile ? replaceFile.name : "Select Replacement File"}
                  </label>

                  {replaceFile && (
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={handleUploadReplacement}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition disabled:opacity-50"
                    >
                      {uploading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Uploading ({uploadProgress}%)...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload to R2</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                {uploadError && <p className="text-xs text-red-600">{uploadError}</p>}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition"
            >
              <Save className="w-4 h-4" />
              <span>Save Changes</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(true)}
              className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow transition active:scale-95"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Save & Submit for Review</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
