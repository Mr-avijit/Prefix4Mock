"use client";

import React, { useState } from "react";
import {
  X,
  Edit3,
  Trash2,
  Archive,
  Save,
  CheckCircle,
  AlertCircle,
  FileText,
  Upload,
  Eye,
  Download,
  Lock,
  Sparkles,
  Layers,
  Clock,
  Loader2,
  Calendar,
  Globe,
  GraduationCap,
} from "lucide-react";
import { LibraryResource, LibraryClientService } from "@/lib/services/library.service";

interface ResourceDetailModalProps {
  resource: LibraryResource | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: () => void;
  onDeleted: () => void;
  onPreview: (res: LibraryResource) => void;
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

export default function ResourceDetailModal({
  resource,
  isOpen,
  onClose,
  onUpdated,
  onDeleted,
  onPreview,
}: ResourceDetailModalProps) {
  if (!isOpen || !resource) return null;

  // Form State
  const [title, setTitle] = useState<string>(resource.title);
  const [description, setDescription] = useState<string>(resource.description || "");
  const [resourceType, setResourceType] = useState<string>(resource.resource_type);
  const [audienceType, setAudienceType] = useState<string>(resource.audience_type);
  const [accessType, setAccessType] = useState<string>(resource.access_type);
  const [downloadPolicy, setDownloadPolicy] = useState<string>(resource.download_policy);
  const [status, setStatus] = useState<string>(resource.status);

  // File Replacement State
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadedR2Key, setUploadedR2Key] = useState<any>(null);

  const [saving, setSaving] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const formatFileSize = (bytes: number) => {
    if (!bytes) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const handleFileUpload = async () => {
    if (!replaceFile) return;
    try {
      setUploading(true);
      setFeedback(null);
      const res = await LibraryClientService.uploadFileToR2(
        replaceFile,
        resourceType,
        (p) => setUploadProgress(p)
      );
      setUploadedR2Key(res);
      setFeedback({ type: "success", message: "Replacement file uploaded to R2 successfully." });
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Failed to upload replacement file." });
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setFeedback(null);

      const payload: any = {
        title: title.trim(),
        description: description.trim() || null,
        resource_type: resourceType,
        audience_type: audienceType,
        access_type: accessType,
        download_policy: downloadPolicy,
        status,
      };

      if (uploadedR2Key) {
        payload.file_key = uploadedR2Key.file_key;
        payload.file_name = uploadedR2Key.file_name;
        payload.file_size_bytes = uploadedR2Key.file_size_bytes;
        payload.mime_type = uploadedR2Key.mime_type;
        payload.file_extension = uploadedR2Key.file_extension;
      }

      await LibraryClientService.updateResource(resource.id, payload);
      setFeedback({ type: "success", message: "Resource updated successfully." });
      onUpdated();
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Failed to save updates." });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Are you sure you want to permanently delete this resource from the master library?")) {
      return;
    }
    try {
      setDeleting(true);
      await LibraryClientService.deleteResource(resource.id);
      onDeleted();
      onClose();
    } catch (err: any) {
      alert(err.message || "Failed to delete resource.");
    } finally {
      setDeleting(false);
    }
  };

  const toggleArchive = async () => {
    const nextStatus = status === "archived" ? "published" : "archived";
    try {
      setSaving(true);
      await LibraryClientService.updateResource(resource.id, { status: nextStatus });
      setStatus(nextStatus);
      onUpdated();
    } catch (err: any) {
      alert(err.message || "Failed to toggle archive status.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-8">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Resource Detail & Governance
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                ID: {resource.id} (Version {resource.version})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onPreview(resource)}
              className="p-1.5 text-indigo-600 hover:text-indigo-700 bg-indigo-50 dark:bg-indigo-950/30 rounded-lg transition"
              title="Quick Preview"
            >
              <Eye className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`px-6 py-2.5 text-xs flex items-center gap-2 border-b ${
              feedback.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                : "bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Body Content */}
        <div className="p-6 max-h-[70vh] overflow-y-auto space-y-5 text-xs">
          {/* Metadata Highlights Ribbon */}
          <div className="grid grid-cols-4 gap-2.5 p-3.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-2xl text-center">
            <div>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                Total Views
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {resource.view_count}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                Downloads
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {resource.download_count}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                File Size
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {formatFileSize(resource.file_size_bytes)}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                Owner Role
              </span>
              <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400 uppercase">
                {resource.owner_role}
              </span>
            </div>
          </div>

          {/* Title & Description */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Resource Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Classification & Policies */}
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Resource Category
              </label>
              <select
                value={resourceType}
                onChange={(e) => setResourceType(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              >
                {RESOURCE_TYPES.map((rt) => (
                  <option key={rt.value} value={rt.value}>
                    {rt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Audience Scope
              </label>
              <select
                value={audienceType}
                onChange={(e) => setAudienceType(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white capitalize"
              >
                <option value="all">All Learners (Public)</option>
                <option value="student">School Students</option>
                <option value="aspirant">Competitive Aspirants</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Access Classification (Free vs Premium)
              </label>
              <select
                value={accessType}
                onChange={(e) => setAccessType(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium"
              >
                <option value="free">Free Access (No subscription required)</option>
                <option value="subscription_protected">
                  Premium / Subscription Protected
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Download Policy
              </label>
              <select
                value={downloadPolicy}
                onChange={(e) => setDownloadPolicy(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              >
                <option value="download_allowed">Download Allowed (Full Access)</option>
                <option value="preview_only">Preview Only (In-App Only)</option>
                <option value="subscription_required">Subscription Required for Download</option>
                <option value="download_disabled">Download Disabled (Strict Lockdown)</option>
              </select>
            </div>
          </div>

          {/* Status Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Publication Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white capitalize font-semibold"
            >
              <option value="published">Published (Live for Learners)</option>
              <option value="draft">Draft (Unlisted / Hidden)</option>
              <option value="archived">Archived (Deactivated)</option>
            </select>
          </div>

          {/* Replace File Section */}
          <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-bold text-slate-900 dark:text-white block">
                  Replace File Object
                </span>
                <span className="text-[11px] text-slate-400">
                  Current: {resource.file_name} ({resource.mime_type})
                </span>
              </div>
              <span className="px-2 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded text-[10px] font-mono">
                v{resource.version}
              </span>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="file"
                id="replace-file-input"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && setReplaceFile(e.target.files[0])}
              />
              <label
                htmlFor="replace-file-input"
                className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer transition text-xs font-semibold"
              >
                {replaceFile ? replaceFile.name : "Select New File"}
              </label>

              {replaceFile && !uploadedR2Key && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={handleFileUpload}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition flex items-center gap-1"
                >
                  {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {uploading ? `Uploading (${uploadProgress}%)` : "Upload New Version"}
                </button>
              )}

              {uploadedR2Key && (
                <span className="text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-1">
                  <CheckCircle className="w-4 h-4" /> Ready as v{resource.version + 1}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Modal Actions Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="px-3 py-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition flex items-center gap-1 text-xs font-semibold"
            >
              <Trash2 className="w-4 h-4" /> Delete Resource
            </button>
            <button
              type="button"
              onClick={toggleArchive}
              className="px-3 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition flex items-center gap-1 text-xs font-semibold"
            >
              <Archive className="w-4 h-4" />
              {status === "archived" ? "Unarchive" : "Archive"}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-sm transition flex items-center gap-1.5"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
