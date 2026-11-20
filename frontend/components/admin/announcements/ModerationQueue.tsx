"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Trash2,
  Clock,
  Filter,
  MessageSquare,
  Megaphone,
  User,
  AlertTriangle,
} from "lucide-react";
import { AnnouncementReportItem } from "@/types/announcements";
import {
  getAdminModerationReports,
  resolveModerationReport,
  adminDeleteComment,
} from "@/lib/actions/announcements";
import ConfirmationDialog from "./ConfirmationDialog";
import toast from "react-hot-toast";

export default function ModerationQueue() {
  const [reports, setReports] = useState<AnnouncementReportItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("pending");
  const [isLoading, setIsLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);

  // Accessible Resolution Modal state
  const [resolvingTarget, setResolvingTarget] = useState<{ id: string; action: "resolve" | "dismiss" } | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [isResolving, setIsResolving] = useState(false);

  // Accessible Delete Comment Confirmation state
  const [deleteCommentTarget, setDeleteCommentTarget] = useState<{ reportId: string; commentId: string } | null>(null);
  const [isDeletingComment, setIsDeletingComment] = useState(false);

  // Escape key handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (resolvingTarget) setResolvingTarget(null);
        else if (deleteCommentTarget) setDeleteCommentTarget(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [resolvingTarget, deleteCommentTarget]);

  const loadReports = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getAdminModerationReports({
        status: statusFilter !== "all" ? statusFilter : undefined,
      });
      setReports(data.reports || []);
      setTotalCount(data.total || 0);
    } catch {
      toast.error("Failed to load moderation reports.");
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleConfirmResolve = async () => {
    if (!resolvingTarget) return;
    setIsResolving(true);
    try {
      await resolveModerationReport(resolvingTarget.id, resolvingTarget.action, resolutionNote.trim() || undefined);
      toast.success(resolvingTarget.action === "resolve" ? "Report marked as resolved." : "Report dismissed.");
      setResolvingTarget(null);
      setResolutionNote("");
      loadReports();
    } catch (err: any) {
      toast.error(err.message || "Failed to update report.");
    } finally {
      setIsResolving(false);
    }
  };

  const handleConfirmDeleteComment = async () => {
    if (!deleteCommentTarget) return;
    setIsDeletingComment(true);
    try {
      await adminDeleteComment(deleteCommentTarget.commentId);
      await resolveModerationReport(deleteCommentTarget.reportId, "resolve", "Comment removed for policy violation.");
      toast.success("Reported comment permanently removed.");
      setDeleteCommentTarget(null);
      loadReports();
    } catch (err: any) {
      toast.error(err.message || "Failed to remove comment.");
    } finally {
      setIsDeletingComment(false);
    }
  };

  const getReasonBadge = (reason: string) => {
    switch (reason) {
      case "fraudulent_listing":
        return "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30 font-black";
      case "fake_organization":
        return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20 font-bold";
      case "incorrect_eligibility":
      case "incorrect_deadline":
      case "misleading_salary":
        return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
      case "broken_application_url":
      case "expired_listing":
        return "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20";
      case "spam":
        return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
      case "inappropriate":
        return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
      case "harassment":
        return "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30 font-bold";
      case "misleading":
        return "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20";
      default:
        return "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700";
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* Filters */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400" />
          <h2 className="text-sm font-black text-slate-900 dark:text-slate-100">
            Content Moderation & Policy Review
          </h2>
          <span className="text-xs text-slate-400">({totalCount} reports)</span>
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { id: "pending", label: "Pending Review" },
            { id: "resolved", label: "Resolved" },
            { id: "dismissed", label: "Dismissed" },
            { id: "all", label: "All Reports" },
          ].map((tab) => {
            const isSelected = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  isSelected
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Reports Table */}
      {isLoading ? (
        <div className="space-y-3 py-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-20 w-full rounded-xl bg-slate-100 dark:bg-slate-800/40 animate-pulse border border-slate-200/50 dark:border-slate-800/50"
            />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="py-16 text-center bg-slate-50/50 dark:bg-slate-900/30 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Moderation Queue is Clean</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            No flagged content or reports requiring review in this category.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <div
              key={report.id}
              className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center flex-wrap gap-2">
                  {/* Reason badge */}
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded-md border uppercase ${getReasonBadge(
                      report.reason
                    )}`}
                  >
                    {report.reason.replace(/_/g, " ")}
                  </span>

                  {/* Target type */}
                  {report.comment_id ? (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-cyan-600 dark:text-cyan-400">
                      <MessageSquare className="w-3 h-3" />
                      <span>Comment Flagged</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                      <Megaphone className="w-3 h-3" />
                      <span>Announcement Flagged</span>
                    </span>
                  )}

                  <span className="text-[11px] text-slate-400">
                    reported by {report.reporter_name || "User"} &bull;{" "}
                    {new Date(report.created_at).toLocaleString()}
                  </span>
                </div>

                {/* Content preview */}
                {report.comment_content ? (
                  <p className="text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg border border-slate-200/60 dark:border-slate-700/60">
                    &ldquo;{report.comment_content}&rdquo;
                  </p>
                ) : report.announcement_title ? (
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Target Announcement: {report.announcement_title}
                  </p>
                ) : null}

                {/* Additional user note */}
                {report.details && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                    Note: &ldquo;{report.details}&rdquo;
                  </p>
                )}

                {/* Resolution note if already resolved */}
                {report.resolution_note && (
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                    Status: {report.status} ({report.resolution_note})
                  </div>
                )}
              </div>

              {/* Action buttons */}
              {report.status === "pending" && (
                <div className="flex items-center gap-2 shrink-0">
                  {report.comment_id && (
                    <button
                      type="button"
                      aria-label="Delete reported comment"
                      onClick={() => setDeleteCommentTarget({ reportId: report.id, commentId: report.comment_id! })}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Comment</span>
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label="Resolve report"
                    onClick={() => {
                      setResolutionNote("");
                      setResolvingTarget({ id: report.id, action: "resolve" });
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Resolve</span>
                  </button>

                  <button
                    type="button"
                    aria-label="Dismiss report"
                    onClick={() => {
                      setResolutionNote("");
                      setResolvingTarget({ id: report.id, action: "dismiss" });
                    }}
                    className="px-3 py-1.5 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* IN-APP REPORT RESOLUTION MODAL */}
      {resolvingTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="resolution-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <h3 id="resolution-dialog-title" className="text-sm font-black text-slate-900 dark:text-slate-100">
              {resolvingTarget.action === "resolve" ? "Resolve Moderation Report" : "Dismiss Moderation Report"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {resolvingTarget.action === "resolve"
                ? "Provide an optional internal note recording the resolution or policy action taken."
                : "Provide an optional reason explaining why this report was dismissed without violation."}
            </p>

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Resolution Note (Optional)
              </label>
              <textarea
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
                placeholder="e.g. Content reviewed and verified compliant / Warning issued to user..."
                rows={3}
                className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setResolvingTarget(null)}
                disabled={isResolving}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmResolve}
                disabled={isResolving}
                className={`px-4 py-2 text-xs font-bold rounded-xl text-white shadow-xs cursor-pointer ${
                  resolvingTarget.action === "resolve"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-slate-800 hover:bg-slate-900"
                }`}
              >
                {isResolving ? "Saving..." : resolvingTarget.action === "resolve" ? "Confirm Resolve" : "Confirm Dismiss"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG FOR COMMENT DELETION */}
      <ConfirmationDialog
        isOpen={Boolean(deleteCommentTarget)}
        type="delete"
        title="Delete Reported Comment"
        message="Are you sure you want to permanently delete this reported comment? The report will be marked as resolved."
        confirmLabel="Delete Comment"
        isProcessing={isDeletingComment}
        onConfirm={handleConfirmDeleteComment}
        onClose={() => setDeleteCommentTarget(null)}
      />
    </div>
  );
}
