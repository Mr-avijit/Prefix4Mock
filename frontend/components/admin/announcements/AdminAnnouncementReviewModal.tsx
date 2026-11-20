"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  CheckCircle2,
  AlertCircle,
  Clock,
  Briefcase,
  Building2,
  Calendar,
  Globe,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  FileText,
  DollarSign,
  GraduationCap,
  MapPin,
  Users,
  Send,
  MessageSquare,
  ThumbsUp,
  Download,
  Paperclip,
  RotateCcw,
  History,
  Check,
} from "lucide-react";
import {
  AnnouncementItem,
  JobDetails,
  ReviewAction,
  JobVerificationLog,
} from "@/types/announcements";
import {
  reviewExpertAnnouncement,
  verifyJobUpdate,
  getJobVerificationHistory,
  getAttachmentAccessUrl,
} from "@/lib/actions/announcements";
import toast from "react-hot-toast";

interface AdminAnnouncementReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  announcement: AnnouncementItem | null;
  onSuccess: () => void;
}

export default function AdminAnnouncementReviewModal({
  isOpen,
  onClose,
  announcement,
  onSuccess,
}: AdminAnnouncementReviewModalProps) {
  const [activeTab, setActiveTab] = useState<"details" | "verification_history">("details");
  const [actionType, setActionType] = useState<ReviewAction | null>(null);
  const [feedbackReason, setFeedbackReason] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Verification state
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationNote, setVerificationNote] = useState("");
  const [showVerificationDialog, setShowVerificationDialog] = useState(false);
  const [verificationHistory, setVerificationHistory] = useState<JobVerificationLog[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Attachment downloads
  const [downloadingAttachmentId, setDownloadingAttachmentId] = useState<string | null>(null);

  useEffect(() => {
    if (announcement && announcement.job_details) {
      loadHistory(announcement.id);
    }
    setActionType(null);
    setFeedbackReason("");
    setShowVerificationDialog(false);
    setVerificationNote("");
    setActiveTab("details");
  }, [announcement]);

  // Keyboard navigation & Escape dismiss
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showVerificationDialog) {
          setShowVerificationDialog(false);
        } else if (actionType !== null) {
          setActionType(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, showVerificationDialog, actionType, onClose]);

  const loadHistory = async (id: string) => {
    setIsLoadingHistory(true);
    try {
      const logs = await getJobVerificationHistory(id);
      setVerificationHistory(logs || []);
    } catch {
      // Non-blocking
    } finally {
      setIsLoadingHistory(false);
    }
  };

  if (!isOpen || !announcement) return null;

  const isJob = Boolean(
    announcement.job_details ||
    announcement.type === "job_update" ||
    announcement.type === "internship" ||
    announcement.type === "apprenticeship"
  );
  const jd: JobDetails | undefined = announcement.job_details || undefined;
  const isVerified = Boolean(jd?.is_verified);

  const handleReviewSubmit = async (action: ReviewAction) => {
    if (action === "reject" && !feedbackReason.trim()) {
      toast.error("Please provide a rejection reason for the contributor.");
      return;
    }
    if (action === "request_changes" && !feedbackReason.trim()) {
      toast.error("Please provide actionable feedback explaining what needs correction.");
      return;
    }

    setIsSubmittingReview(true);
    try {
      await reviewExpertAnnouncement(announcement.id, action, feedbackReason.trim() || undefined);
      toast.success(
        action === "approve"
          ? "Announcement approved & published!"
          : action === "request_changes"
          ? "Changes requested from expert contributor."
          : "Announcement submission rejected."
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to process review action.");
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleToggleVerification = async (targetVerified: boolean) => {
    setIsVerifying(true);
    try {
      await verifyJobUpdate(announcement.id, targetVerified, verificationNote.trim() || undefined);
      toast.success(
        targetVerified
          ? "Job Opportunity marked as Institutionally Verified!"
          : "Verification badge removed."
      );
      setShowVerificationDialog(false);
      setVerificationNote("");
      onSuccess();
      loadHistory(announcement.id);
    } catch (err: any) {
      toast.error(err.message || "Failed to update verification status.");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleDownloadAttachment = async (attId: string, filename: string) => {
    setDownloadingAttachmentId(attId);
    try {
      const res = await getAttachmentAccessUrl(attId, true);
      if (res?.accessUrl) {
        window.open(res.accessUrl, "_blank", "noopener,noreferrer");
      } else {
        toast.error("Could not generate secure download link.");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to access attachment.");
    } finally {
      setDownloadingAttachmentId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-review-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        
        {/* HEADER */}
        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl ${isJob ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20" : "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20"}`}>
              {isJob ? <Briefcase className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {announcement.type}
                </span>
                {isJob && (
                  <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${isVerified ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700"}`}>
                    <ShieldCheck className="w-3 h-3" />
                    <span>{isVerified ? "Verified Opportunity" : "Unverified"}</span>
                  </span>
                )}
                <span className="text-[10px] font-bold text-slate-400">
                  Priority: {announcement.priority}
                </span>
              </div>
              <h2 id="admin-review-modal-title" className="text-base font-black text-slate-900 dark:text-slate-100 mt-1 line-clamp-1">
                {announcement.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isJob && (
              <div role="tablist" aria-label="Review views" className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold mr-2">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "details"}
                  onClick={() => setActiveTab("details")}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${activeTab === "details" ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs" : "text-slate-600 dark:text-slate-400"}`}
                >
                  Submission
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "verification_history"}
                  onClick={() => setActiveTab("verification_history")}
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${activeTab === "verification_history" ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs" : "text-slate-600 dark:text-slate-400"}`}
                >
                  <History className="w-3 h-3" />
                  <span>Audit Logs</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close review modal"
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* BODY */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {activeTab === "verification_history" ? (
            /* AUDIT TRAIL LOGS */
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-indigo-500" />
                  <span>Job Source Verification Audit Trail</span>
                </h3>
                <span className="text-xs text-slate-400">
                  {verificationHistory.length} Record(s)
                </span>
              </div>

              {isLoadingHistory ? (
                <div className="py-12 text-center text-xs text-slate-400">Loading audit trail...</div>
              ) : verificationHistory.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                  No verification actions recorded yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {verificationHistory.map((log) => (
                    <div
                      key={log.id}
                      className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${log.action === "verified" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20" : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"}`}>
                          {log.action === "verified" ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                          <span className="capitalize">{log.action}</span>
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(log.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 font-semibold">
                        Action performed by: <span className="font-bold text-slate-900 dark:text-slate-100">{log.verifier_name}</span>
                      </p>
                      {log.note && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 italic bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                          &ldquo;{log.note}&rdquo;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* SUBMISSION DETAILS */
            <div className="space-y-6">
              {/* Contributor & Submission Metadata Bar */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Author / Expert</span>
                  <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">{announcement.creator_name || "Expert Contributor"}</p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Target Audience</span>
                  <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5 capitalize">
                    {announcement.targets?.[0]?.target_type || "Everyone"}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Submitted At</span>
                  <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                    {new Date(announcement.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Current Status</span>
                  <p className="font-extrabold text-amber-600 dark:text-amber-400 mt-0.5 capitalize">
                    {announcement.status.replace("_", " ")}
                  </p>
                </div>
              </div>

              {/* Review Feedback History if already processed */}
              {announcement.metadata?.review_feedback && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-bold">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Previous Admin Review Feedback:</span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">
                    {announcement.metadata.review_feedback}
                  </p>
                </div>
              )}

              {/* JOB OPPORTUNITY STRUCTURED DETAILS */}
              {isJob && jd && (
                <div className="space-y-5">
                  {/* SOURCE VERIFICATION CONTROL CARD (SEPARATE FROM CONTENT APPROVAL) */}
                  <div className="p-4 rounded-2xl bg-emerald-500/5 dark:bg-emerald-500/10 border-2 border-emerald-500/30 space-y-3 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <ShieldCheck className={`w-4 h-4 ${isVerified ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"}`} />
                          <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100">
                            Official Source Verification
                          </h4>
                          <span className={`px-2 py-0.5 text-[10px] font-extrabold rounded-md ${isVerified ? "bg-emerald-600 text-white" : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"}`}>
                            {isVerified ? "INSTITUTIONALLY VERIFIED" : "UNVERIFIED SOURCE"}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                            Separate from Content Approval
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                          Institutional verification displays a blue/green trust badge on Candidate Job Hub cards. Approving the submission publishes the post, but does not verify the source unless explicitly confirmed here.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowVerificationDialog(!showVerificationDialog)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${isVerified ? "bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800" : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"}`}
                      >
                        {isVerified ? "Remove Verification" : "Mark as Verified"}
                      </button>
                    </div>

                    {/* Verification Dialog Box */}
                    {showVerificationDialog && (
                      <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-500/30 space-y-2.5 animate-in fade-in duration-150">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          {isVerified ? "Reason for removing verification:" : "Institutional verification notes (visible in audit trail):"}
                        </label>
                        <input
                          type="text"
                          value={verificationNote}
                          onChange={(e) => setVerificationNote(e.target.value)}
                          placeholder={isVerified ? "e.g., Notice withdrawn or revised by commission" : "e.g., Verified against official gazette notification on psc.gov.in"}
                          className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                        />
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setShowVerificationDialog(false)}
                            className="px-3 py-1 text-xs text-slate-500 hover:text-slate-700"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isVerifying}
                            onClick={() => handleToggleVerification(!isVerified)}
                            className={`px-4 py-1.5 rounded-lg text-xs font-bold text-white transition-all ${isVerified ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"} disabled:opacity-50`}
                          >
                            {isVerifying ? "Updating..." : isVerified ? "Confirm Remove Verification" : "Confirm Verification"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Section A: Opportunity Info */}
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-3">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4 text-emerald-500" />
                      <span>Opportunity & Organization</span>
                    </h4>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Role Title</span>
                        <p className="font-black text-slate-900 dark:text-slate-100">{jd.job_title}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Organization</span>
                        <p className="font-bold text-slate-800 dark:text-slate-200">{jd.organization_name}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Sector & Type</span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                          {jd.job_sector} {jd.job_type ? `• ${jd.job_type}` : ""}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Location</span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200">{jd.location || "All India"}</p>
                      </div>
                      {jd.total_vacancies !== undefined && jd.total_vacancies !== null && (
                        <div>
                          <span className="text-[10px] text-slate-400 font-bold uppercase">Vacancies</span>
                          <p className="font-bold text-emerald-600 dark:text-emerald-400">{jd.total_vacancies} Posts</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section B: Eligibility & Compensation */}
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-3">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4 text-emerald-500" />
                      <span>Eligibility & Compensation</span>
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="sm:col-span-2">
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Qualification Summary</span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">{jd.qualification_summary}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Age Limit</span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">{jd.age_limit || "As per rules"}</p>
                      </div>
                      {jd.salary_pay_scale && (
                        <div>
                          <span className="text-[10px] text-slate-400 font-bold uppercase">Pay Scale / Salary</span>
                          <p className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{jd.salary_pay_scale}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section C: Official Application & Verified Links */}
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-3">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-emerald-500" />
                      <span>Application Timeline & Source Links</span>
                    </h4>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-3">
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Application Mode</span>
                        <p className="font-bold text-slate-800 dark:text-slate-200 capitalize">{jd.application_mode}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Deadline</span>
                        <p className="font-extrabold text-amber-600 dark:text-amber-400">
                          {new Date(jd.application_deadline).toLocaleDateString()}
                        </p>
                      </div>
                      {jd.application_start_date && (
                        <div>
                          <span className="text-[10px] text-slate-400 font-bold uppercase">Start Date</span>
                          <p className="font-semibold text-slate-800 dark:text-slate-200">
                            {new Date(jd.application_start_date).toLocaleDateString()}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {/* Source Reference URL */}
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 flex items-center justify-between text-xs">
                        <div className="overflow-hidden">
                          <span className="text-[10px] text-slate-400 font-bold uppercase block">Source Reference URL (Mandatory for Review)</span>
                          <a
                            href={jd.source_reference_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold flex items-center gap-1 truncate"
                          >
                            <span className="truncate">{jd.source_reference_url}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        </div>
                        <a
                          href={jd.source_reference_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 text-[11px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 hover:text-indigo-600 shrink-0 ml-3"
                        >
                          Verify Source
                        </a>
                      </div>

                      {/* Official Application URL */}
                      {jd.official_application_url && (
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 flex items-center justify-between text-xs">
                          <div className="overflow-hidden">
                            <span className="text-[10px] text-slate-400 font-bold uppercase block">Official Application Link</span>
                            <a
                              href={jd.official_application_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-600 dark:text-emerald-400 hover:underline font-semibold flex items-center gap-1 truncate"
                            >
                              <span className="truncate">{jd.official_application_url}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </div>
                          <a
                            href={jd.official_application_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 text-[11px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 hover:text-emerald-600 shrink-0 ml-3"
                          >
                            Inspect Link
                          </a>
                        </div>
                      )}

                      {/* Official Notification PDF URL */}
                      {jd.official_notification_url && (
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 flex items-center justify-between text-xs">
                          <div className="overflow-hidden">
                            <span className="text-[10px] text-slate-400 font-bold uppercase block">Official Notification Document Link</span>
                            <a
                              href={jd.official_notification_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold flex items-center gap-1 truncate"
                            >
                              <span className="truncate">{jd.official_notification_url}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </div>
                          <a
                            href={jd.official_notification_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 text-[11px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 hover:text-indigo-600 shrink-0 ml-3"
                          >
                            Open PDF
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ANNOUNCEMENT CONTENT / DESCRIPTION */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {isJob ? "Job Description & Instructions" : "Announcement Body"}
                </h4>
                <div
                  className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed prose dark:prose-invert max-w-none whitespace-pre-wrap"
                  dangerouslySetInnerHTML={{ __html: announcement.content }}
                />
              </div>

              {/* ATTACHMENTS (CLOUDFLARE R2 SECURE DELIVERY) */}
              {announcement.attachments && announcement.attachments.length > 0 && (
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2.5">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Paperclip className="w-4 h-4 text-indigo-500" />
                    <span>Attached Cloudflare R2 Files ({announcement.attachments.length})</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {announcement.attachments.map((att, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2 overflow-hidden">
                          <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
                          <div className="truncate">
                            <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                              {att.file_name}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {(att.file_size / (1024 * 1024)).toFixed(2)} MB
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!att.id || downloadingAttachmentId === att.id}
                          onClick={() => att.id && handleDownloadAttachment(att.id, att.file_name)}
                          className="flex items-center gap-1 px-3 py-1 text-[11px] font-bold bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors shrink-0 ml-2 cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-3 h-3" />
                          <span>{downloadingAttachmentId === att.id ? "Loading..." : "Secure Access"}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* FOOTER: REVIEW DECISION CONTROLS */}
        <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex flex-col sm:flex-row items-center justify-between gap-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
          >
            Close
          </button>

          {/* Action Trigger Row */}
          {actionType === null ? (
            <div className="flex flex-col items-end gap-1.5">
              <div className="flex items-center gap-2 flex-wrap justify-end">
                <button
                  type="button"
                  onClick={() => setActionType("reject")}
                  className="px-3.5 py-2 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800 rounded-xl transition-all cursor-pointer"
                >
                  Reject Submission
                </button>
                <button
                  type="button"
                  onClick={() => setActionType("request_changes")}
                  className="px-3.5 py-2 text-xs font-bold text-amber-600 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-800 rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Request Corrections</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewSubmit("approve")}
                  disabled={isSubmittingReview}
                  className="px-5 py-2 text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>Approve & Publish</span>
                </button>
              </div>
              {isJob && (
                <span className="text-[10px] text-slate-400 dark:text-slate-500">
                  Content approval publishes notice. {isVerified ? "✓ Verified trust badge active" : "⚠️ Currently unverified (verification above is optional)"}
                </span>
              )}
            </div>
          ) : (
            /* FEEDBACK INPUT ROW */
            <div className="flex-1 max-w-xl space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                {actionType === "request_changes"
                  ? "Actionable feedback for Expert (Explain what needs correction): *"
                  : "Rejection reason (Visible to Expert): *"}
              </label>
              <textarea
                rows={2}
                value={feedbackReason}
                onChange={(e) => setFeedbackReason(e.target.value)}
                placeholder={
                  actionType === "request_changes"
                    ? "e.g., Please update the application deadline to match official advertisement date, and provide the recruitment PDF link."
                    : "e.g., Inappropriate content or unverified third-party advertisement."
                }
                className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActionType(null)}
                  className="px-3 py-1 text-xs text-slate-500 hover:text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmittingReview}
                  onClick={() => handleReviewSubmit(actionType)}
                  className={`px-4 py-1.5 text-xs font-bold text-white rounded-lg transition-all ${actionType === "request_changes" ? "bg-amber-600 hover:bg-amber-700" : "bg-rose-600 hover:bg-rose-700"} disabled:opacity-50`}
                >
                  {isSubmittingReview ? "Submitting..." : actionType === "request_changes" ? "Send Correction Request" : "Confirm Rejection"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
