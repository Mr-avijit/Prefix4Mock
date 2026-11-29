"use client";

import React, { useState } from "react";
import { 
  X, 
  Check, 
  BookOpen, 
  HelpCircle, 
  Award, 
  TrendingUp, 
  User, 
  Calendar, 
  AlertCircle,
  FileText,
  CheckCircle2,
  Sparkles,
  Layers,
  GraduationCap,
  Target,
  Edit2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Question } from "@/types/question";
import { Button } from "@/components/ui/button";

interface QuestionViewModalProps {
  question: Question;
  role: "admin" | "expert";
  onClose: () => void;
  onEdit?: () => void;
  onApprove?: (comment: string) => void;
  onReject?: (comment: string) => void;
}

// Helper to parse content which might be serialized JSON or plain text
const parseContent = (val: string | null) => {
  if (!val) return { text: "", image: "" };
  const trimmed = val.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      return {
        text: parsed.text || "",
        image: parsed.image || ""
      };
    } catch {
      // not valid JSON
    }
  }
  return { text: val, image: "" };
};

export default function QuestionViewModal({
  question,
  role,
  onClose,
  onEdit,
  onApprove,
  onReject
}: QuestionViewModalProps) {
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [showReviewAction, setShowReviewAction] = useState(false);
  const [reviewComment, setReviewComment] = useState("");
  const [actionType, setActionType] = useState<"approve" | "reject" | null>(null);

  // Performance stats
  const timesUsed = question.times_used || 0;
  const timesCorrect = question.times_correct || 0;
  const timesWrong = question.times_wrong || 0;
  const totalAttempts = timesCorrect + timesWrong;
  const successRate = totalAttempts > 0 ? Math.round((timesCorrect / totalAttempts) * 100) : 0;

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "approved":
        return "bg-emerald-500/15 text-emerald-400 border-emerald-500/25";
      case "pending_review":
        return "bg-amber-500/15 text-amber-400 border-amber-500/25";
      case "rejected":
        return "bg-rose-500/15 text-rose-400 border-rose-500/25";
      case "draft":
        return "bg-indigo-500/15 text-indigo-400 border-indigo-500/25";
      default:
        return "bg-slate-500/15 text-slate-400 border-slate-500/25";
    }
  };

  const getDifficultyClass = (diff: string) => {
    switch ((diff || "").toLowerCase()) {
      case "easy":
        return "bg-emerald-500/15 text-emerald-400 border-emerald-500/25";
      case "hard":
        return "bg-rose-500/15 text-rose-400 border-rose-500/25";
      case "medium":
      default:
        return "bg-amber-500/15 text-amber-400 border-amber-500/25";
    }
  };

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

  const parsedStatement = parseContent(question.statement);
  const parsedExplanation = parseContent(question.explanation);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 select-text">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-md transition-opacity duration-200"
      />

      {/* Modal Dialog */}
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 10 }}
        className="relative w-full max-w-4xl max-h-[90vh] bg-[#0c1322] border border-white/[0.08] rounded-2xl flex flex-col shadow-[0_32px_64px_rgba(0,0,0,0.6)] z-10 overflow-hidden text-slate-100"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08] bg-white/[0.02] shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
              {question.question_code || question.id.slice(0, 8)}
            </span>

            {/* Session Type Badge */}
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 capitalize">
              {question.session_type === "mock" ? "Mock Test Session" : "Quiz Session"}
            </span>

            {/* Status Badge */}
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase shrink-0 ${getStatusBadgeClass(question.status)}`}>
              {question.status.replace("_", " ")}
            </span>

            {/* Language Badge */}
            {question.language_name && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.08] text-slate-300">
                {question.language_name}
              </span>
            )}
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/[0.08] text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 no-scrollbar" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.1) transparent" }}>
          
          {/* Rejection Alert Banner */}
          {question.status === "rejected" && question.rejection_reason && (
            <div className="p-4 border border-rose-500/25 bg-rose-500/10 rounded-xl flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5 animate-pulse" />
              <div className="space-y-1">
                <span className="text-xs font-black text-rose-400 block uppercase tracking-wider">
                  Rejection Reason
                </span>
                <p className="text-xs text-rose-200 leading-relaxed font-semibold">
                  "{question.rejection_reason}"
                </p>
              </div>
            </div>
          )}

          {/* Revision Requested Alert Banner */}
          {question.status === "revision_requested" && (
            <div className="p-4 border border-purple-500/25 bg-purple-500/10 rounded-xl flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-purple-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="text-xs font-black text-purple-400 block uppercase tracking-wider">
                  Revision Requested by Moderator
                </span>
                <p className="text-xs text-purple-200 leading-relaxed font-semibold">
                  {question.rejection_reason || (question.reviews && question.reviews.find(r => r.action === "revision_requested")?.comment) || "Author requested to revise and update question content."}
                </p>
              </div>
            </div>
          )}

          {/* Target Audience & Subject Banner */}
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] text-xs">
            <span className="text-slate-400 flex items-center gap-1.5">
              {question.class_name ? <GraduationCap size={15} className="text-indigo-400" /> : <Target size={15} className="text-indigo-400" />}
              <strong className="text-white">
                {question.class_name ? `Class ${question.class_name}` : (question.exam_name || question.exam_category_name || "Aspirant Track")}
              </strong>
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400">
              Subject: <strong className="text-slate-200">{question.subject_name || "General"}</strong>
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400">
              Scoring: <strong className="text-emerald-400 font-mono">+{question.marks} / -{question.negative_marks}</strong>
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400">
              Difficulty: <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border uppercase inline-block ${getDifficultyClass(question.difficulty_name || "medium")}`}>{question.difficulty_name || "Medium"}</span>
            </span>
          </div>

          {/* Question Statement Section */}
          <div className="space-y-2">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 select-none">
              <HelpCircle className="w-3.5 h-3.5 text-indigo-400" />
              Question Statement
            </h4>
            <div className="space-y-3 bg-white/[0.02] p-4 rounded-xl border border-white/[0.06]">
              {parsedStatement.text && (
                <div className="text-sm sm:text-base font-semibold text-white leading-relaxed break-words whitespace-pre-wrap">
                  {parsedStatement.text}
                </div>
              )}
              {parsedStatement.image && (
                <div className="max-w-md w-full border border-white/[0.08] rounded-xl overflow-hidden shadow-sm bg-black/40 p-1 select-none">
                  <img
                    src={parsedStatement.image}
                    alt="Question visual"
                    onClick={() => setZoomImage(parsedStatement.image)}
                    className="w-full max-h-64 object-contain rounded-lg cursor-zoom-in hover:opacity-95 transition-opacity"
                  />
                  <span className="block text-center text-[9px] text-slate-500 py-1">Click image to enlarge</span>
                </div>
              )}
            </div>
          </div>

          {/* Options Grid */}
          <div className="space-y-2">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 select-none">
              <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
              Answer Options
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(question.options || []).map((opt) => {
                const isOptionCorrect = opt.is_correct;
                const optionHasImage = !!opt.option_image_url;
                
                return (
                  <div
                    key={opt.option_key}
                    className={`p-4 border rounded-xl flex flex-col justify-between gap-3 transition-all duration-200 ${
                      isOptionCorrect
                        ? "border-emerald-500/40 bg-emerald-500/[0.08] text-white shadow-md shadow-emerald-500/10"
                        : "border-white/[0.06] bg-white/[0.02] text-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center border shrink-0 ${
                          isOptionCorrect
                            ? "bg-emerald-500 border-emerald-400 text-white"
                            : "bg-white/[0.06] border-white/[0.08] text-slate-400"
                        }`}
                      >
                        {opt.option_key}
                      </span>
                      {opt.option_text && (
                        <div className="text-xs sm:text-sm font-semibold flex-1 leading-normal">
                          {opt.option_text}
                        </div>
                      )}
                      {isOptionCorrect && (
                        <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[9.5px] font-bold shrink-0 ml-auto border border-emerald-500/30">
                          <Check className="w-3 h-3" /> Correct
                        </div>
                      )}
                    </div>

                    {optionHasImage && (
                      <div className="w-full border border-white/[0.08] rounded-lg overflow-hidden bg-black/40 p-1 select-none">
                        <img
                          src={opt.option_image_url!}
                          alt={`Option ${opt.option_key}`}
                          onClick={() => setZoomImage(opt.option_image_url!)}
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
          {(parsedExplanation.text || parsedExplanation.image) && (
            <div className="space-y-2">
              <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 select-none">
                <FileText className="w-3.5 h-3.5 text-indigo-400" />
                Step-by-Step Explanation
              </h4>
              <div className="space-y-3 bg-indigo-500/[0.04] border border-indigo-500/15 p-4 rounded-xl">
                {parsedExplanation.text && (
                  <div className="text-xs sm:text-sm text-slate-200 leading-relaxed break-words font-medium">
                    {parsedExplanation.text}
                  </div>
                )}
                {parsedExplanation.image && (
                  <div className="max-w-md w-full border border-white/[0.08] rounded-xl overflow-hidden bg-black/40 p-1 select-none shadow-sm">
                    <img
                      src={parsedExplanation.image}
                      alt="Explanation visual"
                      onClick={() => setZoomImage(parsedExplanation.image)}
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
            <div className="p-4 border border-white/[0.06] bg-white/[0.01] rounded-xl space-y-2.5">
              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-white/[0.06] pb-1.5 select-none flex items-center gap-1.5">
                <TrendingUp size={13} className="text-emerald-400" />
                Usage & Performance Analytics
              </h5>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Times Used in Tests:</span>
                  <span className="font-bold text-white font-mono">{timesUsed}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Total Attempts:</span>
                  <span className="font-bold text-white font-mono">{totalAttempts}</span>
                </div>
                {totalAttempts > 0 && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 font-bold">Accuracy:</span>
                      <span className="font-bold text-emerald-400">{successRate}%</span>
                    </div>
                    <div className="h-1.5 bg-white/[0.08] rounded-full overflow-hidden w-full">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${successRate}%` }} />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Author / Timestamp Card */}
            <div className="p-4 border border-white/[0.06] bg-white/[0.01] rounded-xl space-y-2.5">
              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-white/[0.06] pb-1.5 select-none flex items-center gap-1.5">
                <User size={13} className="text-indigo-400" />
                Author & Audit Information
              </h5>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Created By:</span>
                  <span className="font-bold text-white">{question.author_name || "System"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Submitted:</span>
                  <span className="text-slate-300">{new Date(question.created_at).toLocaleDateString()}</span>
                </div>
                {question.updated_at && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Last Updated:</span>
                    <span className="text-slate-300">{new Date(question.updated_at).toLocaleDateString()}</span>
                  </div>
                )}
              </div>
            </div>

          </div>

          {/* Moderation & Review History Timeline */}
          {question.reviews && question.reviews.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 select-none">
                <Layers className="w-3.5 h-3.5 text-indigo-400" />
                Review & Moderation History ({question.reviews.length})
              </h5>
              <div className="border border-white/[0.06] bg-white/[0.01] rounded-xl divide-y divide-white/[0.06] overflow-hidden">
                {question.reviews.map((rev) => {
                  const actionBadge = (() => {
                    switch (rev.action) {
                      case "approved":
                        return "bg-emerald-500/15 text-emerald-400 border-emerald-500/25";
                      case "rejected":
                        return "bg-rose-500/15 text-rose-400 border-rose-500/25";
                      case "submitted":
                        return "bg-indigo-500/15 text-indigo-400 border-indigo-500/25";
                      default:
                        return "bg-amber-500/15 text-amber-400 border-amber-500/25";
                    }
                  })();

                  return (
                    <div key={rev.id} className="p-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider border ${actionBadge}`}>
                            {rev.action.replace("_", " ")}
                          </span>
                          <span className="font-semibold text-slate-200">
                            {rev.reviewer_name || "Moderator"}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500">
                          {new Date(rev.created_at).toLocaleString()}
                        </span>
                      </div>
                      {rev.comment && (
                        <p className="text-[11px] text-slate-300 pl-1 leading-relaxed">
                          "{rev.comment}"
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
        <div className="p-5 border-t border-white/[0.08] bg-white/[0.02] flex flex-col gap-3 shrink-0">
          
          {/* Review actions if pending */}
          {showReviewAction && actionType && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              className="space-y-3 border-b border-white/[0.08] pb-4"
            >
              <label className="block text-[10px] font-black text-slate-300 uppercase tracking-wider">
                Review Comments / {actionType === "reject" ? "Rejection Reason (Required)" : "Approval Note"}
              </label>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={actionType === "reject" ? "State why this question is being rejected..." : "Optional approval comment..."}
                rows={2}
                className="w-full p-2.5 text-xs bg-[#111928] border border-white/[0.1] rounded-xl text-white focus:outline-none focus:border-indigo-500"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowReviewAction(false);
                    setActionType(null);
                    setReviewComment("");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs font-bold text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                {actionType === "approve" ? (
                  <button
                    type="button"
                    onClick={handleApproveSubmit}
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-500/20 cursor-pointer"
                  >
                    Confirm Approval
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={reviewComment.trim() === ""}
                    onClick={handleRejectSubmit}
                    className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-500/20 cursor-pointer disabled:opacity-50"
                  >
                    Confirm Rejection
                  </button>
                )}
              </div>
            </motion.div>
          )}

          {/* Action buttons row */}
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
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-emerald-500/20"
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
                      className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-rose-500/20"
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
                  className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-bold text-slate-300 cursor-pointer border border-white/[0.08]"
                >
                  Close
                </button>
                {onEdit && (role === "admin" || (role === "expert" && question.status !== "approved")) && (
                  <button
                    type="button"
                    onClick={onEdit}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-indigo-500/20"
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
              className="absolute inset-0 bg-black/85 backdrop-blur-md cursor-zoom-out"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative max-w-full max-h-[90vh] z-10 flex items-center justify-center select-none"
            >
              <img
                src={zoomImage}
                alt="Zoomed preview"
                className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl border border-white/[0.1]"
              />
              <button
                type="button"
                onClick={() => setZoomImage(null)}
                className="absolute top-4 right-4 p-2 bg-black/60 hover:bg-black text-white rounded-full transition-all cursor-pointer border border-white/[0.1]"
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
