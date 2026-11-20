"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  BookOpen,
  Calendar,
  Download,
  Eye,
  FileText,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
  Lock,
  Bookmark,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ExternalLink,
  Layers,
  GraduationCap,
  Tag,
  ShieldCheck,
  Loader2,
} from "lucide-react";
import {
  LibraryClientService,
  LibraryResourceDetails,
} from "@/lib/services/library.service";

interface AspirantResourceDetailModalProps {
  resourceId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenPreview: (resource: any) => void;
  onBookmarkToggled?: (resourceId: string, isBookmarked: boolean) => void;
}

export default function AspirantResourceDetailModal({
  resourceId,
  isOpen,
  onClose,
  onOpenPreview,
  onBookmarkToggled,
}: AspirantResourceDetailModalProps) {
  const [details, setDetails] = useState<LibraryResourceDetails | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [togglingBookmark, setTogglingBookmark] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && resourceId) {
      setLoading(true);
      setError(null);
      LibraryClientService.getResourceDetails(resourceId)
        .then((data) => setDetails(data))
        .catch((err) => setError(err.message || "Failed to load resource details."))
        .finally(() => setLoading(false));
    } else {
      setDetails(null);
      setError(null);
    }
  }, [isOpen, resourceId]);

  if (!isOpen || !resourceId) return null;

  const handleToggleBookmark = async () => {
    if (!details) return;
    try {
      setTogglingBookmark(true);
      const res = await LibraryClientService.toggleBookmark(details.id);
      setDetails((prev) => (prev ? { ...prev, is_bookmarked: res.bookmarked } : null));
      if (onBookmarkToggled) {
        onBookmarkToggled(details.id, res.bookmarked);
      }
    } catch (err: any) {
      alert("Failed to update bookmark.");
    } finally {
      setTogglingBookmark(false);
    }
  };

  const handleDownload = async () => {
    if (!details) return;
    try {
      setDownloading(true);
      const res = await LibraryClientService.getResourceAccess(details.id, "download");
      const a = document.createElement("a");
      a.href = res.accessUrl;
      a.download = res.fileName || details.file_name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err: any) {
      alert(err.message || "Download failed. Please check your subscription or permissions.");
    } finally {
      setDownloading(false);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
              <BookOpen className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Exam Material Details
              </h2>
              <p className="text-xs text-slate-500">
                Verified Preparation Resource
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
              <p className="text-xs text-slate-500">Loading comprehensive resource details...</p>
            </div>
          ) : error ? (
            <div className="p-6 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-2xl text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Unable to Load Details</h4>
              <p className="text-xs text-slate-500">{error}</p>
            </div>
          ) : details ? (
            <>
              {/* Title & Badges */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                    {details.resource_type.replace(/_/g, " ")}
                  </span>

                  {details.access_type === "subscription_protected" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      <Lock className="w-3 h-3" /> Premium
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      <CheckCircle2 className="w-3 h-3" /> Free Access
                    </span>
                  )}

                  <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {details.download_policy === "preview_only" ? "In-App Preview Only" : "Download Allowed"}
                  </span>

                  {details.stage && (
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400">
                      Stage: {details.stage}
                    </span>
                  )}
                  {details.language && (
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      Lang: {details.language}
                    </span>
                  )}
                </div>

                <h1 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                  {details.title}
                </h1>

                {details.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-line">
                    {details.description}
                  </p>
                )}
              </div>

              {/* Competitive Exam Taxonomy Strip */}
              {details.exams && details.exams.length > 0 && (
                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                    <GraduationCap className="w-4 h-4 text-blue-600" />
                    Target Competitive Examinations
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {details.exams.map((ex) => (
                      <div
                        key={ex.id}
                        className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2 shadow-sm"
                      >
                        <span>{ex.name}</span>
                        {ex.code && (
                          <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-500">
                            {ex.code}
                          </span>
                        )}
                        {ex.target_year && (
                          <span className="text-[10px] text-blue-600 font-mono">
                            ({ex.target_year})
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Subject & Topic Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-2xl">
                  <span className="text-slate-400 block text-[11px] mb-1">Subject</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {details.subject?.name || "General Preparation"}
                  </span>
                </div>

                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-2xl">
                  <span className="text-slate-400 block text-[11px] mb-1">Topic / Chapter</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {details.topic?.name || "Comprehensive Coverage"}
                  </span>
                </div>

                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-2xl">
                  <span className="text-slate-400 block text-[11px] mb-1">File Format & Size</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 uppercase font-mono">
                    {details.file_extension} • {formatFileSize(details.file_size_bytes)}
                  </span>
                </div>

                <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-2xl">
                  <span className="text-slate-400 block text-[11px] mb-1">Published Date</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {details.published_at
                      ? new Date(details.published_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })
                      : "Recently Added"}
                  </span>
                </div>
              </div>

              {/* Entitlement Banner */}
              {details.access_type === "subscription_protected" && (
                <div
                  className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs ${
                    details.is_entitled
                      ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300"
                      : "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-300"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {details.is_entitled ? (
                      <ShieldCheck className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                    ) : (
                      <Lock className="w-5 h-5 text-amber-600 flex-shrink-0" />
                    )}
                    <div>
                      <div className="font-bold">
                        {details.is_entitled
                          ? `Aspirant Entitlement Active (${details.active_plan_name || "Pro Plan"})`
                          : "Aspirant Subscription Required"}
                      </div>
                      <div className="text-[11px] opacity-80">
                        {details.is_entitled
                          ? "You have full unlocked access to preview and study this material."
                          : "This premium exam resource requires an active Aspirant subscription plan."}
                      </div>
                    </div>
                  </div>

                  {!details.is_entitled && (
                    <button
                      onClick={() => (window.location.href = "/aspirant/billing")}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 text-white font-semibold text-xs hover:bg-amber-700 transition whitespace-nowrap shadow-sm"
                    >
                      Upgrade Plan
                    </button>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer Actions */}
        {details && (
          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-3">
            <button
              onClick={handleToggleBookmark}
              disabled={togglingBookmark}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border transition ${
                details.is_bookmarked
                  ? "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-900/50 text-amber-600 dark:text-amber-400"
                  : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
              }`}
            >
              <Bookmark className={`w-4 h-4 ${details.is_bookmarked ? "fill-amber-500" : ""}`} />
              {details.is_bookmarked ? "Saved for Revision" : "Save for Revision"}
            </button>

            <div className="flex items-center gap-2">
              {details.download_policy !== "download_disabled" &&
                details.download_policy !== "preview_only" && (
                  <button
                    onClick={handleDownload}
                    disabled={downloading || (details.access_type === "subscription_protected" && !details.is_entitled)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition disabled:opacity-50"
                  >
                    {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    Download File
                  </button>
                )}

              <button
                onClick={() => {
                  onClose();
                  onOpenPreview(details);
                }}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition shadow-sm"
              >
                <Eye className="w-3.5 h-3.5" />
                Open In-App Preview
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
