"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldCheck,
  CheckCircle,
  XCircle,
  Eye,
  FileText,
  Clock,
  Sparkles,
  School,
  Loader2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Filter,
} from "lucide-react";
import {
  LibraryResource,
  LibraryClientService,
} from "@/lib/services/library.service";

interface AdminModerationQueueProps {
  onPreview: (res: LibraryResource) => void;
  onActionComplete: () => void;
}

export default function AdminModerationQueue({
  onPreview,
  onActionComplete,
}: AdminModerationQueueProps) {
  const [items, setItems] = useState<LibraryResource[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Reject Modal State
  const [rejectingItem, setRejectingItem] = useState<LibraryResource | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("");
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  // Approve Options State
  const [approvingItem, setApprovingItem] = useState<LibraryResource | null>(null);
  const [approvedAccessType, setApprovedAccessType] = useState<string>("free");
  const [approvedDownloadPolicy, setApprovedDownloadPolicy] = useState<string>("download_allowed");

  const fetchQueue = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await LibraryClientService.getModerationQueue({
        page: String(page),
        limit: "10",
      });
      setItems(data.items);
      setTotalPages(data.pagination.totalPages || 1);
      setTotalCount(data.pagination.total || 0);
    } catch (err: any) {
      setError(err.message || "Failed to load moderation queue.");
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const handleApprove = async () => {
    if (!approvingItem) return;
    try {
      setActionLoading(true);
      await LibraryClientService.approveModeration(approvingItem.id, {
        access_type: approvedAccessType,
        download_policy: approvedDownloadPolicy,
      });
      setApprovingItem(null);
      fetchQueue();
      onActionComplete();
    } catch (err: any) {
      alert(err.message || "Failed to approve resource.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectingItem) return;
    if (!rejectReason.trim()) {
      alert("Please provide a reason for rejection.");
      return;
    }
    try {
      setActionLoading(true);
      await LibraryClientService.rejectModeration(rejectingItem.id, rejectReason.trim());
      setRejectingItem(null);
      setRejectReason("");
      fetchQueue();
      onActionComplete();
    } catch (err: any) {
      alert(err.message || "Failed to reject resource.");
    } finally {
      setActionLoading(false);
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
    <div className="space-y-5">
      {/* Moderation Banner */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Expert Content Moderation Queue
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Review and moderate study materials submitted by school faculty and verified experts before publication.
            </p>
          </div>
        </div>

        <div className="px-3 py-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl text-xs font-bold">
          {totalCount} Pending Review
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
          <span className="text-xs">Loading pending submissions...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="p-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center space-y-2">
          <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto" />
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            Moderation Queue Clear
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            There are currently zero expert resources awaiting administrative approval.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((item) => (
            <div
              key={item.id}
              className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </h4>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {item.file_name} ({formatFileSize(item.file_size_bytes)})
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded-full uppercase ${
                      item.access_type === "free"
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    Requested: {item.access_type}
                  </span>
                  <span className="px-2 py-0.5 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold rounded-full uppercase">
                    {item.resource_type}
                  </span>
                </div>
              </div>

              {item.description && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {item.description}
                </p>
              )}

              {/* Author & Targeting Info */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <div>
                  <span className="block text-[10px] text-slate-400">Audience:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                    {item.audience_type}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">School:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {item.schools?.name || "Global / Unscoped"}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">Download Policy:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {item.download_policy}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">Submitted:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {new Date(item.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onPreview(item)}
                  className="px-3 py-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 rounded-lg text-xs font-semibold transition flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" /> Preview Document
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRejectingItem(item)}
                    className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg text-xs font-semibold transition flex items-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setApprovingItem(item);
                      setApprovedAccessType(item.access_type);
                      setApprovedDownloadPolicy(item.download_policy);
                    }}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition flex items-center gap-1 shadow-sm"
                  >
                    <CheckCircle className="w-3.5 h-3.5" /> Approve & Publish
                  </button>
                </div>
              </div>
            </div>
          ))}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-400">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 border border-slate-200 dark:border-slate-800 rounded-lg disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 border border-slate-200 dark:border-slate-800 rounded-lg disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Reject Modal */}
      {rejectingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Reject Resource Submission
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Provide feedback for the author detailing why this resource cannot be published.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Please format the equations clearly and include step-by-step solutions."
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectingItem(null)}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleReject}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1"
              >
                {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approve Modal with Overrides */}
      {approvingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Approve & Publish Educational Resource
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verify and optionally adjust the access classification and download policy before publishing.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Access Classification
                </label>
                <select
                  value={approvedAccessType}
                  onChange={(e) => setApprovedAccessType(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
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
                  value={approvedDownloadPolicy}
                  onChange={(e) => setApprovedDownloadPolicy(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                >
                  <option value="download_allowed">Download Allowed (Standard)</option>
                  <option value="preview_only">Preview Only (In-App Only)</option>
                  <option value="subscription_required">Subscription Required for Download</option>
                  <option value="download_disabled">Download Disabled</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApprovingItem(null)}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleApprove}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1"
              >
                {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm & Publish
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
