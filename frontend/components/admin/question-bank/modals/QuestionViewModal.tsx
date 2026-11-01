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
  Sparkles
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

  // Stats calculation
  const timesUsed = question.times_used || 0;
  const timesCorrect = question.times_correct || 0;
  const timesWrong = question.times_wrong || 0;
  const totalAttempts = timesCorrect + timesWrong;
  const successRate = totalAttempts > 0 ? Math.round((timesCorrect / totalAttempts) * 100) : 0;

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "approved":
        return "bg-emerald-500/10 text-emerald-500 border-emerald-500/20";
      case "pending_review":
        return "bg-amber-500/10 text-amber-500 border-amber-500/20";
      case "rejected":
        return "bg-rose-500/10 text-rose-500 border-rose-500/20";
      case "draft":
        return "bg-indigo-500/10 text-indigo-500 border-indigo-500/20";
      default:
        return "bg-slate-500/10 text-slate-500 border-slate-500/20";
    }
  };

  const getDifficultyClass = (diff: string) => {
    switch ((diff || "").toLowerCase()) {
      case "easy":
        return "bg-emerald-500/10 text-emerald-500 border-emerald-500/25";
      case "hard":
        return "bg-rose-500/10 text-rose-500 border-rose-500/25";
      case "medium":
      default:
        return "bg-amber-500/10 text-amber-500 border-amber-500/25";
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 select-text">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity duration-200"
      />

      {/* Modal Dialog */}
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 10 }}
        className="relative w-full max-w-3xl max-h-[calc(100vh-40px)] bg-[#0d1526] border border-white/[0.08] rounded-2xl flex flex-col shadow-2xl z-10 overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-white/[0.06] shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-300 border border-indigo-500/25">
              {question.question_code}
            </span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase shrink-0 ${getStatusBadgeClass(question.status)}`}>
              {question.status.replace("_", " ")}
            </span>
            {question.language_name && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.05] text-slate-300">
                {question.language_name}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 no-scrollbar">
          
          {/* Rejection Alert Box */}
          {question.status === "rejected" && question.rejection_reason && (
            <div className="p-4 border border-rose-500/25 bg-rose-500/5 rounded-xl flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5 animate-pulse" />
              <div className="space-y-1">
                <span className="text-xs font-black text-rose-500 block uppercase tracking-wider">Rejection Feedback</span>
                <p className="text-xs text-rose-600 dark:text-rose-450 leading-relaxed font-semibold">
                  "{question.rejection_reason}"
                </p>
              </div>
            </div>
          )}

          {/* Core Question Layout */}
          {(() => {
            const parsedStatement = parseContent(question.statement);
            return (
              <div className="space-y-3">
                <h4 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5 select-none">
                  <HelpCircle className="w-3.5 h-3.5 text-indigo-400" />
                  Question Statement
                </h4>
                <div className="space-y-3 bg-white/[0.02] p-4 rounded-xl border border-white/[0.04]">
                  {parsedStatement.text && (
                    <div className="text-sm sm:text-base font-semibold text-white leading-relaxed break-words whitespace-pre-wrap">
                      {parsedStatement.text}
                    </div>
                  )}
                  {parsedStatement.image && (
                    <div className="max-w-md w-full border border-white/[0.08] rounded-xl overflow-hidden shadow-xs bg-slate-900 p-1 select-none">
                      <img
                        src={parsedStatement.image}
                        alt="Question statement visual"
                        onClick={() => setZoomImage(parsedStatement.image)}
                        className="w-full max-h-56 object-contain rounded-lg cursor-zoom-in hover:opacity-90 transition-opacity"
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Options Grid */}
          <div className="space-y-3">
            <h4 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5 select-none">
              <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
              Options & Correct Answer
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(question.options || []).map((opt) => {
                const isOptionCorrect = opt.is_correct;
                const optionHasImage = !!opt.option_image_url;
                
                return (
                  <div
                    key={opt.option_key}
                    className={`p-4 border rounded-2xl flex flex-col justify-between gap-3 transition-all duration-200 ${
                      isOptionCorrect
                        ? "border-emerald-500/30 bg-emerald-500/[0.04] text-white shadow-sm"
                        : "border-white/[0.06] bg-white/[0.01] text-slate-350"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center border shrink-0 ${
                          isOptionCorrect
                            ? "bg-emerald-500 border-emerald-400 text-white shadow-sm"
                            : "bg-white/[0.06] border-white/[0.06] text-slate-400"
                        }`}
                      >
                        {opt.option_key}
                      </span>
                      {opt.option_text && (
                        <div className="text-xs font-semibold flex-1 leading-normal">
                          {opt.option_text}
                        </div>
                      )}
                      {isOptionCorrect && <Check className="w-4 h-4 text-emerald-500 shrink-0 ml-auto" />}
                    </div>

                    {optionHasImage && (
                      <div className="w-full border border-white/[0.08] rounded-lg overflow-hidden bg-slate-900 p-1 select-none">
                        <img
                          src={opt.option_image_url!}
                          alt={`Option ${opt.option_key} visual`}
                          onClick={() => setZoomImage(opt.option_image_url!)}
                          className="w-full max-h-36 object-contain rounded-md cursor-zoom-in hover:opacity-90 transition-opacity"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Explanation Section */}
          {(() => {
            const parsedExplanation = parseContent(question.explanation);
            if (!parsedExplanation.text && !parsedExplanation.image) return null;
            
            return (
              <div className="space-y-3">
                <h4 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5 select-none">
                  <FileText className="w-3.5 h-3.5 text-indigo-400" />
                  Step-by-Step Explanation
                </h4>
                <div className="space-y-3 bg-emerald-500/[0.03] border border-emerald-500/10 p-4 rounded-xl">
                  {parsedExplanation.text && (
                    <div className="text-xs sm:text-sm text-slate-350 leading-relaxed break-words font-semibold">
                      {parsedExplanation.text}
                    </div>
                  )}
                  {parsedExplanation.image && (
                    <div className="max-w-md w-full border border-emerald-500/20 rounded-xl overflow-hidden bg-slate-900 p-1 select-none shadow-xs">
                      <img
                        src={parsedExplanation.image}
                        alt="Explanation visual"
                        onClick={() => setZoomImage(parsedExplanation.image)}
                        className="w-full max-h-56 object-contain rounded-lg cursor-zoom-in hover:opacity-90 transition-opacity"
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Metadata properties & Analytics Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* Parameters Panel */}
            <div className="p-4 border border-white/[0.06] bg-white/[0.01] rounded-xl space-y-3">
              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-white/[0.06] pb-1.5 select-none">
                Question Configuration
              </h5>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block text-[10px] select-none">Subject</span>
                  <span className="font-semibold text-slate-200 truncate block">
                    {question.subject_name || "General"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] select-none">Topic</span>
                  <span className="font-semibold text-slate-200 truncate block">
                    {question.topic_name || "General"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] select-none">Difficulty</span>
                  <span className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold border uppercase w-fit inline-block mt-0.5 ${getDifficultyClass(question.difficulty_name || "medium")}`}>
                    {question.difficulty_name || "Medium"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] select-none">Marking (Correct/Wrong)</span>
                  <span className="font-bold text-slate-200">
                    +{question.marks} / -{question.negative_marks}
                  </span>
                </div>
                {question.exam_name && (
                  <div className="col-span-2">
                    <span className="text-slate-500 block text-[10px] select-none">Exam Mapping</span>
                    <span className="font-bold text-indigo-400 truncate block">
                      {question.exam_name}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Performance Stats Panel */}
            <div className="p-4 border border-white/[0.06] bg-white/[0.01] rounded-xl space-y-3">
              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-white/[0.06] pb-1.5 select-none">
                Performance Analytics
              </h5>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 select-none">Times Used in Exams:</span>
                  <span className="font-bold text-slate-200">{timesUsed}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 select-none">Student Attempts:</span>
                  <span className="font-bold text-slate-200">{totalAttempts}</span>
                </div>
                
                {totalAttempts > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 font-bold select-none">Success Rate:</span>
                      <span className="font-extrabold text-emerald-400">{successRate}%</span>
                    </div>
                    {/* Progress Bar */}
                    <div className="h-1.5 bg-white/[0.08] rounded-full overflow-hidden w-full">
                      <div 
                        className="h-full bg-emerald-500 rounded-full" 
                        style={{ width: `${successRate}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Author/Creator details */}
          <div className="flex items-center justify-between gap-3 text-[10px] text-slate-500 pt-3 border-t border-white/[0.06]">
            <div className="flex items-center gap-2">
              <User size={13} className="text-indigo-400" />
              <span>Created by: <strong className="text-slate-300">{question.author_name}</strong></span>
            </div>
            <div className="flex items-center gap-2 text-slate-400">
              <Calendar size={13} />
              <span>Submitted: {new Date(question.created_at).toLocaleDateString()}</span>
            </div>
          </div>

        </div>

        {/* Footer actions */}
        <div className="p-5 border-t border-white/[0.06] bg-white/[0.01] flex flex-col gap-3 shrink-0">
          
          {/* Inline Review Inputs (Approve/Reject triggers for admin) */}
          {showReviewAction && actionType && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              className="space-y-3 border-b border-border/80 pb-4"
            >
              <label className="block text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Review Comments / {actionType === "reject" ? "Rejection Reason (Required)" : "Approvals Log"}
              </label>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={actionType === "reject" ? "Please state the reason why this question is being rejected..." : "Approve comments..."}
                rows={2}
                className="w-full p-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-indigo-500"
              />
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    setShowReviewAction(false);
                    setActionType(null);
                    setReviewComment("");
                  }}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
                {actionType === "approve" ? (
                  <Button
                    size="xs"
                    onClick={handleApproveSubmit}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                  >
                    Confirm Approval
                  </Button>
                ) : (
                  <Button
                    size="xs"
                    disabled={reviewComment.trim() === ""}
                    onClick={handleRejectSubmit}
                    className="bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Confirm Rejection
                  </Button>
                )}
              </div>
            </motion.div>
          )}

          {/* Action buttons row */}
          {!showReviewAction && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {/* Admin review controls */}
                {role === "admin" && question.status === "pending_review" && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => {
                        setActionType("approve");
                        setShowReviewAction(true);
                      }}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setActionType("reject");
                        setShowReviewAction(true);
                      }}
                      className="bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                    >
                      <AlertCircle className="w-3.5 h-3.5 mr-1.5" />
                      Reject
                    </Button>
                  </>
                )}
              </div>
              
              <div className="flex items-center gap-2 ml-auto">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onClose}
                  className="font-semibold cursor-pointer"
                >
                  Close
                </Button>
                {/* Edit capability */}
                {onEdit && (role === "admin" || (role === "expert" && question.status !== "approved")) && (
                  <Button
                    size="sm"
                    onClick={onEdit}
                    className="bg-indigo-650 hover:bg-indigo-750 text-white font-semibold cursor-pointer"
                  >
                    Edit Question
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* Zoom Image Overlay */}
      <AnimatePresence>
        {zoomImage && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setZoomImage(null)}
              className="absolute inset-0 bg-black/85 backdrop-blur-xs cursor-zoom-out"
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
                className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl border border-slate-800"
              />
              <button
                type="button"
                onClick={() => setZoomImage(null)}
                className="absolute top-4 right-4 p-2 bg-slate-900/60 hover:bg-slate-900 text-white rounded-full transition-all cursor-pointer border border-slate-700/50"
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
