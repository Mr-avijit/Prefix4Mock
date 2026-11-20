"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  X,
  AlertTriangle,
  AlertCircle,
  Info,
  Pin,
  Clock,
  Paperclip,
  CheckSquare,
  Download,
  CheckCircle2,
  Bookmark,
  ThumbsUp,
  Lightbulb,
  PartyPopper,
  Flame,
  MessageSquare,
  Send,
  Flag,
  Trash2,
  Wrench,
  Sparkles,
  RefreshCw,
  ExternalLink,
  Briefcase,
  Building2,
  MapPin,
  IndianRupee,
  ShieldCheck,
} from "lucide-react";
import {
  AnnouncementItem,
  AnnouncementReactionType,
  AnnouncementCommentItem,
  AnnouncementReportReason,
} from "@/types/announcements";
import {
  markAnnouncementAsRead,
  acknowledgeAnnouncement,
  toggleAnnouncementReaction,
  getAnnouncementComments,
  createAnnouncementComment,
  deleteAnnouncementComment,
  toggleAnnouncementBookmark,
  reportAnnouncementOrComment,
  getAttachmentAccessUrl,
} from "@/lib/actions/announcements";
import toast from "react-hot-toast";

interface UserAnnouncementDetailModalProps {
  item: AnnouncementItem | null;
  onClose: () => void;
  onStateUpdate: () => void;
}

export default function UserAnnouncementDetailModal({
  item,
  onClose,
  onStateUpdate,
}: UserAnnouncementDetailModalProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [userReaction, setUserReaction] = useState<AnnouncementReactionType | null>(null);
  const [reactionCounts, setReactionCounts] = useState({
    like: 0,
    helpful: 0,
    celebrate: 0,
    important: 0,
  });

  // Comments state
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<AnnouncementCommentItem[]>([]);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [commentInput, setCommentInput] = useState("");
  const [replyParentId, setReplyParentId] = useState<string | null>(null);
  const [replyInput, setReplyInput] = useState("");

  // Report state
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportTargetCommentId, setReportTargetCommentId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<AnnouncementReportReason>("spam");
  const [reportDetails, setReportDetails] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleDownloadAttachment = async (att: { id?: string; file_path: string; file_name: string }) => {
    if (att.id) {
      setDownloadingId(att.id);
      try {
        const res = await getAttachmentAccessUrl(att.id, true);
        if (res?.accessUrl) {
          window.open(res.accessUrl, "_blank", "noopener,noreferrer");
          return;
        }
      } catch {
        // Fallback to direct path if it's already an absolute URL
      } finally {
        setDownloadingId(null);
      }
    }
    if (att.file_path.startsWith("http")) {
      window.open(att.file_path, "_blank", "noopener,noreferrer");
    } else {
      toast.error("Could not generate secure access URL for this file.");
    }
  };

  useEffect(() => {
    if (item) {
      setIsBookmarked(!!item.is_bookmarked);
      setUserReaction(item.user_reaction || null);
      setReactionCounts({
        like: item.reaction_summary?.like || 0,
        helpful: item.reaction_summary?.helpful || 0,
        celebrate: item.reaction_summary?.celebrate || 0,
        important: item.reaction_summary?.important || 0,
      });
      setShowComments(false);
      setReplyParentId(null);
    }
  }, [item]);

  // Keyboard Escape listener
  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showReportModal) {
          setShowReportModal(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [item, onClose, showReportModal]);

  const loadComments = useCallback(async () => {
    if (!item) return;
    setIsLoadingComments(true);
    try {
      const data = await getAnnouncementComments(item.id);
      setComments(data);
    } catch {
      toast.error("Could not load comments.");
    } finally {
      setIsLoadingComments(false);
    }
  }, [item]);

  const handleToggleComments = () => {
    const nextState = !showComments;
    setShowComments(nextState);
    if (nextState && comments.length === 0) {
      loadComments();
    }
  };

  const handleReaction = async (type: AnnouncementReactionType) => {
    if (!item) return;
    try {
      const nextReaction = userReaction === type ? undefined : type;
      setUserReaction(nextReaction || null);

      // Optimistic update
      setReactionCounts((prev) => {
        const updated = { ...prev };
        if (userReaction) updated[userReaction] = Math.max(0, updated[userReaction] - 1);
        if (nextReaction) updated[nextReaction] = (updated[nextReaction] || 0) + 1;
        return updated;
      });

      const res = await toggleAnnouncementReaction(item.id, nextReaction);
      if (res?.summary) {
        setReactionCounts({
          like: res.summary.like || 0,
          helpful: res.summary.helpful || 0,
          celebrate: res.summary.celebrate || 0,
          important: res.summary.important || 0,
        });
      }
      onStateUpdate();
    } catch (err: any) {
      toast.error(err.message || "Failed to update reaction.");
    }
  };

  const handleBookmark = async () => {
    if (!item) return;
    try {
      setIsBookmarked(!isBookmarked);
      const res = await toggleAnnouncementBookmark(item.id);
      if (res?.is_bookmarked !== undefined) {
        setIsBookmarked(res.is_bookmarked);
      }
      toast.success(!isBookmarked ? "Announcement saved to bookmarks" : "Bookmark removed");
      onStateUpdate();
    } catch {
      setIsBookmarked(isBookmarked);
      toast.error("Failed to toggle bookmark.");
    }
  };

  const handlePostComment = async () => {
    if (!item || !commentInput.trim()) return;
    try {
      const newComment = await createAnnouncementComment(item.id, commentInput.trim());
      setComments((prev) => [newComment, ...prev]);
      setCommentInput("");
      toast.success("Comment posted!");
    } catch (err: any) {
      toast.error(err.message || "Failed to post comment.");
    }
  };

  const handlePostReply = async (parentId: string) => {
    if (!item || !replyInput.trim()) return;
    try {
      const newReply = await createAnnouncementComment(item.id, replyInput.trim(), parentId);
      setComments((prev) =>
        prev.map((c) =>
          c.id === parentId ? { ...c, replies: [...(c.replies || []), newReply] } : c
        )
      );
      setReplyInput("");
      setReplyParentId(null);
      toast.success("Reply posted!");
    } catch (err: any) {
      toast.error(err.message || "Failed to post reply.");
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteAnnouncementComment(commentId);
      setComments((prev) =>
        prev.map((c) => {
          if (c.id === commentId) return { ...c, is_deleted: true, content: "[This comment has been removed.]" };
          return {
            ...c,
            replies: (c.replies || []).map((r) =>
              r.id === commentId ? { ...r, is_deleted: true, content: "[This comment has been removed.]" } : r
            ),
          };
        })
      );
      toast.success("Comment removed.");
    } catch (err: any) {
      toast.error(err.message || "Failed to delete comment.");
    }
  };

  const handleSendReport = async () => {
    if (!item) return;
    try {
      await reportAnnouncementOrComment({
        announcementId: reportTargetCommentId ? undefined : item.id,
        commentId: reportTargetCommentId || undefined,
        reason: reportReason,
        details: reportDetails,
      });
      toast.success("Thank you. Report received for administrative review.");
      setShowReportModal(false);
      setReportDetails("");
      setReportTargetCommentId(null);
    } catch (err: any) {
      toast.error(err.message || "Failed to submit report.");
    }
  };

  const handleAcknowledge = async () => {
    if (!item) return;
    setIsProcessing(true);
    try {
      await acknowledgeAnnouncement(item.id);
      toast.success("Acknowledgement recorded!");
      onStateUpdate();
      onClose();
    } catch {
      toast.error("Failed to acknowledge announcement.");
    } finally {
      setIsProcessing(false);
    }
  };

  if (!item) return null;

  const metadata = item.metadata || {};
  const isMaintenance = item.type === "maintenance" || metadata.template === "maintenance";
  const isFeature = item.type === "feature" || metadata.template === "feature";
  const isUpdate = item.type === "update" || metadata.template === "update";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="announcement-detail-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div className="w-full max-w-2xl max-h-[92vh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex flex-wrap items-center gap-2">
            {/* Priority Indicator */}
            {item.priority === "urgent" ? (
              <span className="px-2.5 py-1 text-[10px] font-black rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 motion-safe:animate-bounce" />
                <span>URGENT ALERT</span>
              </span>
            ) : item.priority === "important" ? (
              <span className="px-2.5 py-1 text-[10px] font-extrabold rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                <span>IMPORTANT</span>
              </span>
            ) : (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center gap-1">
                <Info className="w-3 h-3" />
                <span>{item.type.toUpperCase()}</span>
              </span>
            )}

            {item.is_pinned && (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1">
                <Pin className="w-3 h-3 fill-current" />
                <span>PINNED</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {/* Bookmark button */}
            <button
              onClick={handleBookmark}
              title={isBookmarked ? "Remove Bookmark" : "Save Announcement"}
              aria-label={isBookmarked ? "Remove Bookmark" : "Save Announcement"}
              className={`p-1.5 rounded-lg border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isBookmarked
                  ? "bg-amber-500/10 text-amber-500 border-amber-500/30"
                  : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isBookmarked ? "fill-current" : ""}`} />
            </button>

            {/* Report announcement */}
            <button
              onClick={() => {
                setReportTargetCommentId(null);
                setShowReportModal(true);
              }}
              title="Report content"
              aria-label="Report announcement content"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <Flag className="w-4 h-4" />
            </button>

            <button
              onClick={onClose}
              aria-label="Close announcement modal"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          <h1
            id="announcement-detail-modal-title"
            className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100 leading-snug"
          >
            {item.title}
          </h1>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-3">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              <span>{item.published_at ? new Date(item.published_at).toLocaleDateString() : ""}</span>
            </span>
            <span>•</span>
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              By {item.creator_name || "Prefix4Mock Team"}
            </span>
            {item.author_role === "expert" && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                Verified Faculty
              </span>
            )}
          </div>

          {/* TEMPLATE RENDERING: MAINTENANCE NOTICE */}
          {isMaintenance && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <Wrench className="w-4 h-4 text-amber-600" />
                  Scheduled System Maintenance Window
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500 text-white">
                  {metadata.maintenance_status || "Scheduled"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-amber-800 dark:text-amber-300 pt-1">
                <div>
                  <span className="font-bold">Window: </span>
                  {metadata.maintenance_start ? new Date(metadata.maintenance_start).toLocaleTimeString() : "TBD"} -{" "}
                  {metadata.maintenance_end ? new Date(metadata.maintenance_end).toLocaleTimeString() : "TBD"}
                </div>
                <div>
                  <span className="font-bold">Estimated Downtime: </span>
                  {metadata.expected_downtime_minutes || "60"} minutes
                </div>
              </div>
              {metadata.affected_services?.length > 0 && (
                <div className="text-[11px] text-amber-700 dark:text-amber-400">
                  <span className="font-bold">Impacted Areas: </span>
                  {metadata.affected_services.join(", ")}
                </div>
              )}
            </div>
          )}

          {/* TEMPLATE RENDERING: NEW FEATURE */}
          {isFeature && (
            <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  New Feature Release {metadata.release_version ? `(${metadata.release_version})` : ""}
                </span>
              </div>
              {metadata.feature_summary && (
                <p className="text-xs text-indigo-900 dark:text-indigo-200 font-medium">
                  {metadata.feature_summary}
                </p>
              )}
              {metadata.what_is_new?.length > 0 && (
                <div className="space-y-1">
                  <h5 className="text-[11px] font-bold text-indigo-900 dark:text-indigo-300 uppercase tracking-wider">
                    What&apos;s New:
                  </h5>
                  <ul className="list-disc list-inside text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                    {metadata.what_is_new.map((pt: string, idx: number) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}
              {metadata.cta_url && (
                <a
                  href={metadata.cta_url}
                  className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline pt-1"
                >
                  <span>{metadata.cta_label || "Explore Feature Now"}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {/* TEMPLATE RENDERING: PLATFORM UPDATE */}
          {isUpdate && (
            <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <RefreshCw className="w-4 h-4 text-slate-500" />
                  System Version {metadata.update_version || "Update"}
                </span>
              </div>
              {metadata.summary && (
                <p className="text-xs text-slate-700 dark:text-slate-300">{metadata.summary}</p>
              )}
              {metadata.improvements?.length > 0 && (
                <div className="text-xs text-slate-600 dark:text-slate-400 space-y-0.5">
                  <span className="font-bold text-slate-800 dark:text-slate-200">Improvements: </span>
                  {metadata.improvements.join(" • ")}
                </div>
              )}
              {metadata.bug_fixes?.length > 0 && (
                <div className="text-xs text-slate-600 dark:text-slate-400 space-y-0.5">
                  <span className="font-bold text-slate-800 dark:text-slate-200">Fixes: </span>
                  {metadata.bug_fixes.join(" • ")}
                </div>
              )}
            </div>
          )}

          {/* STRUCTURED JOB DETAILS SECTION */}
          {item.job_details && (
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-700/80 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider ${
                      item.job_details.job_sector === "government"
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                        : "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20"
                    }`}
                  >
                    {item.job_details.job_sector}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                    {item.job_details.opportunity_type?.replace("_", " ")}
                  </span>
                  {item.job_details.is_verified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Verified Official</span>
                    </span>
                  )}
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Deadline: </span>
                  {new Date(item.job_details.application_deadline).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </div>
              </div>

              {/* Organization and Job Title */}
              <div>
                <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 uppercase tracking-wider">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{item.job_details.organization_name}</span>
                </p>
                <h3 className="text-base font-black text-slate-900 dark:text-slate-100 mt-0.5">
                  {item.job_details.job_title}
                </h3>
              </div>

              {/* Stats matrix */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Location</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3 text-slate-400" />
                    <span>{item.job_details.location}</span>
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Vacancies</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 block mt-0.5">
                    {item.job_details.total_vacancies ? `${item.job_details.total_vacancies} Posts` : "Not specified"}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Pay Scale / Salary</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400 block mt-0.5 truncate">
                    {item.job_details.salary_pay_scale || "As per rules"}
                  </span>
                </div>
              </div>

              {/* Qualification summary */}
              <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                <span className="font-bold text-slate-900 dark:text-slate-100">Qualification & Eligibility: </span>
                <p className="text-xs leading-relaxed">{item.job_details.qualification_summary}</p>
              </div>

              {/* Apply / Official Links */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 dark:border-slate-700/80">
                {item.job_details.official_application_url ? (
                  <a
                    href={item.job_details.official_application_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-all"
                  >
                    <span>Apply on Official Portal</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <span className="text-xs text-slate-500">Check attached official notification PDF</span>
                )}

                {item.job_details.source_reference_url && (
                  <a
                    href={item.job_details.source_reference_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                  >
                    <span>Source Reference</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Main Content HTML */}
          <div
            dangerouslySetInnerHTML={{ __html: item.content }}
            className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed prose dark:prose-invert max-w-none pt-2"
          />

          {/* Attachments Section */}
          {item.attachments && item.attachments.length > 0 && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Paperclip className="w-4 h-4 text-indigo-500" />
                <span>Attachments ({item.attachments.length})</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {item.attachments.map((att, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleDownloadAttachment(att)}
                    disabled={downloadingId === att.id}
                    aria-label={`Download attachment ${att.file_name}`}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/40 flex items-center justify-between text-xs transition-all group cursor-pointer text-left w-full disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <div className="flex items-center gap-2 overflow-hidden">
                      <Download className="w-3.5 h-3.5 text-indigo-500 group-hover:scale-110 transition-transform shrink-0" />
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {att.file_name}
                      </span>
                    </div>
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold shrink-0 ml-2">
                      {downloadingId === att.id ? "Opening..." : "Download"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* REACTIONS & INTERACTION BAR */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            {/* Reaction Pill Buttons */}
            <div className="flex items-center gap-1.5" role="group" aria-label="Reactions">
              <button
                type="button"
                aria-pressed={userReaction === "like"}
                aria-label={`React with Like${reactionCounts.like > 0 ? ` (${reactionCounts.like})` : ""}`}
                onClick={() => handleReaction("like")}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  userReaction === "like"
                    ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/40 shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-transparent hover:border-slate-300"
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>Like</span>
                {reactionCounts.like > 0 && <span className="text-[11px] opacity-80">({reactionCounts.like})</span>}
              </button>

              <button
                type="button"
                aria-pressed={userReaction === "helpful"}
                aria-label={`React with Helpful${reactionCounts.helpful > 0 ? ` (${reactionCounts.helpful})` : ""}`}
                onClick={() => handleReaction("helpful")}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  userReaction === "helpful"
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/40 shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-transparent hover:border-slate-300"
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Helpful</span>
                {reactionCounts.helpful > 0 && <span className="text-[11px] opacity-80">({reactionCounts.helpful})</span>}
              </button>

              <button
                type="button"
                aria-pressed={userReaction === "celebrate"}
                aria-label={`React with Celebrate${reactionCounts.celebrate > 0 ? ` (${reactionCounts.celebrate})` : ""}`}
                onClick={() => handleReaction("celebrate")}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                  userReaction === "celebrate"
                    ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/40 shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-transparent hover:border-slate-300"
                }`}
              >
                <PartyPopper className="w-3.5 h-3.5" />
                <span>Celebrate</span>
                {reactionCounts.celebrate > 0 && <span className="text-[11px] opacity-80">({reactionCounts.celebrate})</span>}
              </button>

              <button
                type="button"
                aria-pressed={userReaction === "important"}
                aria-label={`React with Important${reactionCounts.important > 0 ? ` (${reactionCounts.important})` : ""}`}
                onClick={() => handleReaction("important")}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                  userReaction === "important"
                    ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/40 shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-transparent hover:border-slate-300"
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Important</span>
                {reactionCounts.important > 0 && <span className="text-[11px] opacity-80">({reactionCounts.important})</span>}
              </button>
            </div>

            {/* Toggle Comments Button */}
            <button
              type="button"
              onClick={handleToggleComments}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
              <span>Discussion {comments.length > 0 ? `(${comments.length})` : ""}</span>
            </button>
          </div>

          {/* COMMENTS & REPLIES ACCORDION SECTION */}
          {showComments && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                Community Discussion & Replies
              </h3>

              {/* Add Comment Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Join the discussion... (Press Post)"
                  className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handlePostComment();
                  }}
                />
                <button
                  type="button"
                  onClick={handlePostComment}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Post</span>
                </button>
              </div>

              {/* Comments List */}
              {isLoadingComments ? (
                <div className="text-center py-4 text-xs text-slate-400">Loading comments...</div>
              ) : comments.length === 0 ? (
                <div className="text-center py-4 text-xs text-slate-400">
                  No comments yet. Be the first to start the discussion!
                </div>
              ) : (
                <div className="space-y-3">
                  {comments.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800/60 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100">{c.author_name}</span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(c.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          {c.is_own && !c.is_deleted && (
                            <button
                              onClick={() => handleDeleteComment(c.id)}
                              title="Delete comment"
                              className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setReportTargetCommentId(c.id);
                              setShowReportModal(true);
                            }}
                            title="Report comment"
                            className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                          >
                            <Flag className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-slate-800 dark:text-slate-200 leading-normal">{c.content}</p>

                      {/* Reply button */}
                      {!c.is_deleted && (
                        <div className="pt-1">
                          {replyParentId === c.id ? (
                            <div className="flex gap-2 pt-1 pl-2">
                              <input
                                type="text"
                                value={replyInput}
                                onChange={(e) => setReplyInput(e.target.value)}
                                placeholder="Write a reply..."
                                className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              />
                              <button
                                type="button"
                                onClick={() => handlePostReply(c.id)}
                                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                              >
                                Reply
                              </button>
                              <button
                                type="button"
                                onClick={() => setReplyParentId(null)}
                                className="px-2 py-1.5 rounded-lg text-slate-400 hover:bg-slate-200 text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setReplyParentId(c.id)}
                              className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              Reply
                            </button>
                          )}
                        </div>
                      )}

                      {/* Nested Replies */}
                      {c.replies && c.replies.length > 0 && (
                        <div className="pl-4 border-l-2 border-indigo-500/20 space-y-2 mt-2">
                          {c.replies.map((r) => (
                            <div key={r.id} className="text-xs space-y-0.5">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-800 dark:text-slate-200">{r.author_name}</span>
                                {r.is_own && !r.is_deleted && (
                                  <button
                                    onClick={() => handleDeleteComment(r.id)}
                                    className="text-slate-400 hover:text-rose-500"
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>
                              <p className="text-slate-600 dark:text-slate-400">{r.content}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between shrink-0">
          <div>
            {!item.is_read && (
              <span className="text-[11px] text-slate-400">Marked as read</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {item.requires_acknowledgement && !item.is_acknowledged ? (
              <button
                type="button"
                onClick={handleAcknowledge}
                disabled={isProcessing}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <CheckSquare className="w-4 h-4" />
                <span>{isProcessing ? "Recording..." : "I Understand (Acknowledge)"}</span>
              </button>
            ) : item.is_acknowledged ? (
              <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Acknowledged</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Close
              </button>
            )}
          </div>
        </div>
      </div>

      {/* REPORT MODAL */}
      {showReportModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-modal-title"
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-2xl">
            <h4 id="report-modal-title" className="text-sm font-black text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Flag className="w-4 h-4 text-rose-500" />
              Report Inappropriate Content
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Help our moderation team keep Prefix4Mock safe and productive.
            </p>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as AnnouncementReportReason)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                <option value="spam">Spam or Advertisement</option>
                <option value="fraudulent_listing">Fraudulent Job Listing / Scam</option>
                <option value="fake_organization">Fake or Impersonated Organization</option>
                <option value="incorrect_eligibility">Incorrect Eligibility Criteria</option>
                <option value="incorrect_deadline">Incorrect or Outdated Deadline</option>
                <option value="broken_application_url">Broken or Phishing Application URL</option>
                <option value="expired_listing">Expired Opportunity Listing</option>
                <option value="misleading_salary">Misleading Salary or Stipend Info</option>
                <option value="inappropriate">Inappropriate or Vulgar</option>
                <option value="misleading">Misleading Educational Information</option>
                <option value="harassment">Harassment or Hate Speech</option>
                <option value="other">Other Violation</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Details (Optional)</label>
              <textarea
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Provide additional context for moderators..."
                rows={3}
                className="w-full p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="px-3 py-1.5 text-xs font-bold rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendReport}
                className="px-3 py-1.5 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
