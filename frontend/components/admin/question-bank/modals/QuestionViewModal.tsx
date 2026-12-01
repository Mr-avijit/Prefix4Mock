"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Check,
  BookOpen,
  HelpCircle,
  TrendingUp,
  User,
  AlertCircle,
  FileText,
  CheckCircle2,
  Layers,
  GraduationCap,
  Target,
  Edit2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Question } from "@/types/question";
import QuestionRichText from "../QuestionRichText";
import QuestionImage from "../QuestionImage";
import UserAvatar from "@/components/shared/profile/UserAvatar";
import { resolveQuestionSlotMedia, resolveOptionSlotMedia } from "@/lib/utils/questionMedia";
import { resolveQuestionAuthor } from "@/lib/utils/questionAuthor";
import {
  getQuestionStatusBadge,
  getDifficultyBadge,
  formatQuestionDate,
} from "../questionBankHelpers";

interface QuestionViewModalProps {
  question: Question;
  role: "admin" | "expert";
  onClose: () => void;
  onEdit?: () => void;
  onApprove?: (comment: string) => void;
  onReject?: (comment: string) => void;
}

export default function QuestionViewModal({
  question,
  role,
  onClose,
  onEdit,
  onApprove,
  onReject,
}: QuestionViewModalProps) {
  const [zoomImage, setZoomImage] = useState<{ src: string; mediaId?: string | null } | null>(null);
  const [showReviewAction, setShowReviewAction] = useState(false);
  const [reviewComment, setReviewComment] = useState("");
  const [actionType, setActionType] = useState<"approve" | "reject" | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (zoomImage) {
          setZoomImage(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [zoomImage, onClose]);

  const timesUsed = question.times_used || 0;
  const timesCorrect = question.times_correct || 0;
  const timesWrong = question.times_wrong || 0;
  const totalAttempts = timesCorrect + timesWrong;
  const successRate = totalAttempts > 0 ? Math.round((timesCorrect / totalAttempts) * 100) : 0;

  const statusBadge = getQuestionStatusBadge(question.status);
  const diffBadge = getDifficultyBadge(question.difficulty_name || "Medium");

  const handleApproveSubmit = () => {
    if (onApprove) {
      onApprove(reviewComment);
      setShowReviewAction(false);
    }
  };

  const handleRejectSubmit = () => {
    if (onReject) {
      onReject(reviewComment);
      setShowReviewAction(false);
    }
  };

  const parsedStatement = resolveQuestionSlotMedia(question, "statement");
  const parsedExplanation = resolveQuestionSlotMedia(question, "explanation");
  const authorInfo = resolveQuestionAuthor(question);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 select-text"
      role="dialog"
      aria-modal="true"
      aria-labelledby="question-view-modal-title"
    >
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 dark:bg-slate-950/80 backdrop-blur-sm transition-opacity duration-200"
      />

      {/* Modal Dialog */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 8 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
        className="relative w-full max-w-4xl max-h-[90vh] bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col shadow-2xl z-10 overflow-hidden text-slate-900 dark:text-slate-100"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] shrink-0 gap-3">
          <div id="question-view-modal-title" className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20">
              {question.question_code || question.id.slice(0, 8)}
            </span>

            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              {question.session_type === "mock" ? "Mock Test Session" : "Quiz Session"}
            </span>

            {statusBadge}

            {question.language_name && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                {question.language_name}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close question preview"
            className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Rejection Alert Banner */}
          {question.status === "rejected" && question.rejection_reason && (
            <div className="p-4 border border-rose-200 dark:border-rose-500/25 bg-rose-50 dark:bg-rose-500/10 rounded-xl flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="text-xs font-bold text-rose-700 dark:text-rose-400 block uppercase tracking-wider">
                  Rejection Reason
                </span>
                <p className="text-xs text-rose-800 dark:text-rose-200 leading-relaxed font-medium">
                  &ldquo;{question.rejection_reason}&rdquo;
                </p>
              </div>
            </div>
          )}

          {/* Revision Requested Alert Banner */}
          {question.status === "revision_requested" && (
            <div className="p-4 border border-violet-200 dark:border-violet-500/25 bg-violet-50 dark:bg-violet-500/10 rounded-xl flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="text-xs font-bold text-violet-700 dark:text-violet-400 block uppercase tracking-wider">
                  Revision Requested by Moderator
                </span>
                <p className="text-xs text-violet-900 dark:text-violet-200 leading-relaxed font-medium">
                  {question.rejection_reason ||
                    (question.reviews &&
                      question.reviews.find((r) => r.action === "revision_requested")?.comment) ||
                    "Author requested to revise and update question content."}
                </p>
              </div>
            </div>
          )}

          {/* Target Audience & Subject Banner */}
          <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-xs">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              {question.class_name ? (
                <GraduationCap size={15} className="text-violet-600 dark:text-violet-400" />
              ) : (
                <Target size={15} className="text-violet-600 dark:text-violet-400" />
              )}
              <strong className="text-slate-900 dark:text-white">
                {question.class_name
                  ? `Class ${question.class_name}`
                  : question.exam_name || question.exam_category_name || "Aspirant Track"}
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span className="text-slate-500 dark:text-slate-400">
              Subject:{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                {question.subject_name || "General"}
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span className="text-slate-500 dark:text-slate-400">
              Scoring:{" "}
              <strong className="text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                +{question.marks} / -{question.negative_marks}
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
              Difficulty: {diffBadge}
            </span>
          </div>

          {/* Question Statement Section */}
          <div className="space-y-2">
            <h4 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5 select-none">
              <HelpCircle className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
              Question Statement
            </h4>
            <div className="space-y-3 bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              {parsedStatement.text && (
                <div className="text-sm sm:text-base font-medium text-slate-900 dark:text-white leading-relaxed break-words">
                  <QuestionRichText text={parsedStatement.text} />
                </div>
              )}
              {(parsedStatement.url || parsedStatement.mediaId) && (
                <div className="max-w-md w-full border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-[#0a1020] p-1.5 select-none">
                  <QuestionImage
                    src={parsedStatement.url}
                    mediaId={parsedStatement.mediaId}
                    alt="Question diagram"
                    onClick={() =>
                      parsedStatement.url &&
                      setZoomImage({ src: parsedStatement.url, mediaId: parsedStatement.mediaId })
                    }
                    className="w-full max-h-64 object-contain rounded-lg cursor-zoom-in hover:opacity-95 transition-opacity"
                  />
                  <span className="block text-center text-[10px] text-slate-500 dark:text-slate-400 py-1">
                    Click diagram to enlarge
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Options Grid */}
          <div className="space-y-2">
            <h4 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5 select-none">
              <BookOpen className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
              Answer Options
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(question.options || []).map((opt) => {
                const isOptionCorrect = opt.is_correct;
                const resolvedOpt = resolveOptionSlotMedia(opt, question.media);
                const optionHasImage = Boolean(resolvedOpt.url || resolvedOpt.mediaId);

                return (
                  <div
                    key={opt.option_key}
                    className={`p-4 border rounded-xl flex flex-col justify-between gap-3 transition-colors ${
                      isOptionCorrect
                        ? "border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/[0.08] text-slate-900 dark:text-white"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center border shrink-0 ${
                          isOptionCorrect
                            ? "bg-emerald-600 border-emerald-500 text-white"
                            : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {opt.option_key}
                      </span>
                      {opt.option_text && (
                        <div className="text-xs sm:text-sm font-medium flex-1 leading-normal">
                          <QuestionRichText text={opt.option_text} />
                        </div>
                      )}
                      {isOptionCorrect && (
                        <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold shrink-0 ml-auto border border-emerald-500/30">
                          <Check className="w-3 h-3" /> Correct
                        </div>
                      )}
                    </div>

                    {optionHasImage && (
                      <div className="w-full border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-[#0a1020] p-1 select-none">
                        <QuestionImage
                          src={resolvedOpt.url}
                          mediaId={resolvedOpt.mediaId}
                          alt={`Option ${opt.option_key}`}
                          onClick={() =>
                            resolvedOpt.url &&
                            setZoomImage({ src: resolvedOpt.url, mediaId: resolvedOpt.mediaId })
                          }
                          className="w-full max-h-40 object-contain rounded-md cursor-zoom-in hover:opacity-95 transition-opacity"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Explanation Section */}
          {(parsedExplanation.text || parsedExplanation.url || parsedExplanation.mediaId) && (
            <div className="space-y-2">
              <h4 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5 select-none">
                <FileText className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                Step-by-Step Explanation
              </h4>
              <div className="space-y-3 bg-violet-50/70 dark:bg-violet-500/[0.05] border border-violet-200 dark:border-violet-500/20 p-4 rounded-xl">
                {parsedExplanation.text && (
                  <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed break-words">
                    <QuestionRichText text={parsedExplanation.text} />
                  </div>
                )}
                {(parsedExplanation.url || parsedExplanation.mediaId) && (
                  <div className="max-w-md w-full border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-[#0a1020] p-1 select-none">
                    <QuestionImage
                      src={parsedExplanation.url}
                      mediaId={parsedExplanation.mediaId}
                      alt="Explanation visual"
                      onClick={() =>
                        parsedExplanation.url &&
                        setZoomImage({
                          src: parsedExplanation.url,
                          mediaId: parsedExplanation.mediaId,
                        })
                      }
                      className="w-full max-h-64 object-contain rounded-lg cursor-zoom-in hover:opacity-95 transition-opacity"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Performance Analytics & Author Metadata */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {/* Analytics Card */}
            <div className="p-4 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 rounded-xl space-y-2.5">
              <h5 className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800 pb-2 select-none flex items-center gap-1.5">
                <TrendingUp size={13} className="text-emerald-600 dark:text-emerald-400" />
                Usage &amp; Performance Analytics
              </h5>
              <div className="space-y-2 text-xs tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Times Used in Tests:</span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">
                    {timesUsed}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Total Attempts:</span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">
                    {totalAttempts}
                  </span>
                </div>
                {totalAttempts > 0 && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400 font-semibold">
                        Accuracy:
                      </span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {successRate}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden w-full">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${successRate}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Author / Timestamp Card */}
            <div className="p-4 border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 rounded-xl space-y-2.5">
              <h5 className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800 pb-2 select-none flex items-center gap-1.5">
                <User size={13} className="text-violet-600 dark:text-violet-400" />
                Author &amp; Audit Information
              </h5>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400 shrink-0">Created By:</span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <UserAvatar
                      name={authorInfo.name}
                      avatarUrl={authorInfo.avatarUrl}
                      size="xs"
                    />
                    <span
                      title={authorInfo.name}
                      className="font-semibold text-slate-900 dark:text-white truncate max-w-[160px]"
                    >
                      {authorInfo.name}
                    </span>
                    {authorInfo.roleLabel && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shrink-0">
                        {authorInfo.roleLabel}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Submitted:</span>
                  <span className="text-slate-700 dark:text-slate-300">
                    {formatQuestionDate(question.created_at)}
                  </span>
                </div>
                {question.updated_at && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Last Updated:</span>
                    <span className="text-slate-700 dark:text-slate-300">
                      {formatQuestionDate(question.updated_at)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Moderation & Review History Timeline */}
          {question.reviews && question.reviews.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h5 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5 select-none">
                <Layers className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                Review &amp; Moderation History ({question.reviews.length})
              </h5>
              <div className="border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
                {question.reviews.map((rev) => {
                  const actionBadge =
                    rev.action === "approved"
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                      : rev.action === "rejected"
                      ? "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25"
                      : rev.action === "submitted"
                      ? "bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/25"
                      : "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25";

                  return (
                    <div key={rev.id} className="p-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border ${actionBadge}`}
                          >
                            {rev.action.replace("_", " ")}
                          </span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {rev.reviewer_name || "Moderator"}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {new Date(rev.created_at).toLocaleString()}
                        </span>
                      </div>
                      {rev.comment && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 pl-1 leading-relaxed">
                          &ldquo;{rev.comment}&rdquo;
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] flex flex-col gap-3 shrink-0">
          {showReviewAction && actionType && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-4"
            >
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Review Comments /{" "}
                {actionType === "reject" ? "Rejection Reason (Required)" : "Approval Note"}
              </label>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={
                  actionType === "reject"
                    ? "State why this question is being rejected..."
                    : "Optional approval comment..."
                }
                rows={2}
                className="w-full p-2.5 text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowReviewAction(false);
                    setActionType(null);
                    setReviewComment("");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                {actionType === "approve" ? (
                  <button
                    type="button"
                    onClick={handleApproveSubmit}
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm Approval
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={reviewComment.trim() === ""}
                    onClick={handleRejectSubmit}
                    className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Confirm Rejection
                  </button>
                )}
              </div>
            </motion.div>
          )}

          {!showReviewAction && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {role === "admin" && question.status === "pending_review" && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setActionType("approve");
                        setShowReviewAction(true);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve Question
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActionType("reject");
                        setShowReviewAction(true);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <AlertCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer border border-slate-200 dark:border-slate-700"
                >
                  Close
                </button>
                {onEdit &&
                  (role === "admin" || (role === "expert" && question.status !== "approved")) && (
                    <button
                      type="button"
                      onClick={onEdit}
                      className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      Edit Question
                    </button>
                  )}
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* Image Zoom Modal */}
      <AnimatePresence>
        {zoomImage && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setZoomImage(null)}
              className="absolute inset-0 bg-black/85 backdrop-blur-sm cursor-zoom-out"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative max-w-full max-h-[90vh] z-10 flex items-center justify-center select-none"
            >
              <QuestionImage
                src={zoomImage.src}
                mediaId={zoomImage.mediaId}
                alt="Zoomed preview"
                className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl border border-white/15"
              />
              <button
                type="button"
                onClick={() => setZoomImage(null)}
                aria-label="Close zoomed preview"
                className="absolute top-4 right-4 p-2 bg-black/70 hover:bg-black text-white rounded-full transition-colors cursor-pointer border border-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
