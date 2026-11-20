"use client";

import React, { useState } from "react";
import {
  X,
  Download,
  FileText,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  Maximize2,
  AlertCircle,
  Loader2,
  Lock,
} from "lucide-react";
import { LibraryResource, LibraryClientService } from "@/lib/services/library.service";

interface ResourcePreviewModalProps {
  resource: LibraryResource | null;
  isOpen: boolean;
  onClose: () => void;
  billingHref?: string;
}

export default function ResourcePreviewModal({
  resource,
  isOpen,
  onClose,
  billingHref,
}: ResourcePreviewModalProps) {
  const [accessUrl, setAccessUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  React.useEffect(() => {
    if (isOpen && resource) {
      setLoading(true);
      setError(null);
      setZoomLevel(1);
      LibraryClientService.getResourceAccess(resource.id, "preview")
        .then((res) => {
          setAccessUrl(res.accessUrl);
        })
        .catch((err) => {
          setError(err.message || "Unable to load document preview.");
        })
        .finally(() => {
          setLoading(false);
        });
    } else {
      setAccessUrl(null);
      setError(null);
    }
  }, [isOpen, resource]);

  if (!isOpen || !resource) return null;

  const ext = (resource.file_extension || "").toLowerCase();
  const isPdf = ext === "pdf" || Boolean(resource.mime_type && resource.mime_type.includes("pdf"));
  const isImage = ["jpg", "jpeg", "png", "webp", "gif"].includes(ext) || Boolean(resource.mime_type && resource.mime_type.startsWith("image/"));
  const isExcel = ["xls", "xlsx", "csv"].includes(ext);
  const isDoc = ["doc", "docx"].includes(ext);
  const isPpt = ["ppt", "pptx"].includes(ext);
  const isZip = ext === "zip";

  const handleDownload = async () => {
    try {
      setDownloading(true);
      const res = await LibraryClientService.getResourceAccess(resource.id, "download");
      // Trigger browser download via invisible link
      const a = document.createElement("a");
      a.href = res.accessUrl;
      a.download = res.fileName || resource.file_name;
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
      <div className="relative w-full max-w-5xl h-[90vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3 max-w-[70%]">
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
              {isPdf && <FileText className="w-5 h-5" />}
              {isImage && <ImageIcon className="w-5 h-5" />}
              {isExcel && <FileSpreadsheet className="w-5 h-5" />}
              {isZip && <FileArchive className="w-5 h-5" />}
              {!isPdf && !isImage && !isExcel && !isZip && <FileText className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                {resource.title}
              </h2>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-xs uppercase font-bold text-indigo-600 dark:text-indigo-400">
                  {resource.file_extension}
                </span>
                <span className="text-xs text-slate-400">•</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {formatFileSize(resource.file_size_bytes)}
                </span>
                {resource.access_type === "subscription_protected" && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <Lock className="w-2.5 h-2.5" /> Premium
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            {isImage && accessUrl && (
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-1 mr-2">
                <button
                  onClick={() => setZoomLevel((z) => Math.max(0.5, z - 0.25))}
                  className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 rounded"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono px-1 text-slate-500">
                  {Math.round(zoomLevel * 100)}%
                </span>
                <button
                  onClick={() => setZoomLevel((z) => Math.min(3, z + 0.25))}
                  className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 rounded"
                  title="Zoom In"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            )}

            {resource.download_policy !== "download_disabled" && resource.download_policy !== "preview_only" && (
              <button
                onClick={handleDownload}
                disabled={downloading}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition shadow-sm disabled:opacity-50"
              >
                {downloading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Download
              </button>
            )}

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body / Viewer */}
        <div className="flex-1 bg-slate-100 dark:bg-slate-950 p-4 overflow-auto flex items-center justify-center relative">
          {loading && (
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
              <p className="text-sm font-medium text-slate-500">Preparing secure document preview...</p>
            </div>
          )}

          {error && (
            <div className="max-w-md p-6 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/50 rounded-2xl text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/50 text-red-600 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Preview Access Restricted</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{error}</p>
              {error.includes("SUBSCRIPTION") && (
                <button
                  onClick={() => {
                    const targetHref = billingHref || (resource.audience_type === "aspirant" ? "/aspirant/billing" : "/student/billing");
                    window.location.href = targetHref;
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700"
                >
                  View Subscription Plans
                </button>
              )}
            </div>
          )}

          {!loading && !error && accessUrl && (
            <>
              {isPdf && (
                <iframe
                  src={`${accessUrl}#toolbar=0`}
                  className="w-full h-full rounded-xl border border-slate-200 dark:border-slate-800 shadow-inner bg-white"
                  title={resource.title}
                />
              )}

              {isImage && (
                <div className="flex items-center justify-center w-full h-full overflow-auto p-4">
                  <img
                    src={accessUrl}
                    alt={resource.title}
                    style={{ transform: `scale(${zoomLevel})` }}
                    className="max-w-full max-h-full object-contain transition-transform duration-200 rounded-lg shadow-md"
                  />
                </div>
              )}

              {!isPdf && !isImage && (
                <div className="max-w-md p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center mx-auto">
                    {isExcel && <FileSpreadsheet className="w-8 h-8" />}
                    {isZip && <FileArchive className="w-8 h-8" />}
                    {!isExcel && !isZip && <FileText className="w-8 h-8" />}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{resource.file_name}</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      In-app visual rendering is optimized for PDFs and Images. You can download this {resource.file_extension.toUpperCase()} file to open in your desktop office suite.
                    </p>
                  </div>
                  {resource.download_policy !== "download_disabled" && resource.download_policy !== "preview_only" && (
                    <button
                      onClick={handleDownload}
                      disabled={downloading}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition"
                    >
                      <Download className="w-4 h-4" /> Download Original File
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between text-xs text-slate-500">
          <span>Author: {resource.owner_role.toUpperCase()}</span>
          <span>Policy: {resource.download_policy.replace(/_/g, " ").toUpperCase()}</span>
        </div>
      </div>
    </div>
  );
}
