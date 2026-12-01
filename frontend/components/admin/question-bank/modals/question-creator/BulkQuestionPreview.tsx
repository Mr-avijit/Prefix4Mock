"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  ImageIcon,
  Lightbulb,
  ArrowLeft,
  Sparkles,
  Maximize2,
  X,
} from "lucide-react";
import {
  BulkDraftQuestion,
  getBulkQuestionDetailedStatus,
  CONTENT_FORMAT_OPTIONS,
} from "./bulk-types";
import QuestionRichText from "../../QuestionRichText";

interface BulkQuestionPreviewProps {
  questions: BulkDraftQuestion[];
  initialIndex?: number;
  onEditQuestion: (index: number) => void;
  onBackToEditor: () => void;
  commonParameters?: {
    sessionType: "quiz" | "mock";
    languageName?: string;
    difficultyName?: string;
    subjectName?: string;
    className?: string;
    examCategoryName?: string;
    marks: number;
    negativeMarks: number;
  };
}

export default function BulkQuestionPreview({
  questions,
  initialIndex = 0,
  onEditQuestion,
  onBackToEditor,
  commonParameters,
}: BulkQuestionPreviewProps) {
  const [currentIndex, setCurrentIndex] = useState(
    Math.min(Math.max(0, initialIndex), Math.max(0, questions.length - 1))
  );
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  const total = questions.length;
  const currentQ = questions[currentIndex] || questions[0];
  const status = currentQ
    ? getBulkQuestionDetailedStatus(currentQ)
    : { isReady: false, statusLabel: "Empty", missingFields: [] };
  const readyCount = questions.filter((q) => getBulkQuestionDetailedStatus(q).isReady).length;

  if (!currentQ) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center h-full bg-white dark:bg-[#0d1527]">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          No questions available to preview.
        </p>
        <button
          type="button"
          onClick={onBackToEditor}
          className="mt-4 px-4 py-2 bg-violet-600 hover:bg-violet-500 rounded-xl text-xs font-semibold text-white cursor-pointer"
        >
          Return to Editor
        </button>
      </div>
    );
  }

  const format = currentQ.content_format || "text";
  const formatConfig =
    CONTENT_FORMAT_OPTIONS.find((f) => f.format === format) || CONTENT_FORMAT_OPTIONS[0];

  const handlePrev = () => setCurrentIndex((prev) => Math.max(0, prev - 1));
  const handleNext = () => setCurrentIndex((prev) => Math.min(total - 1, prev + 1));
  const isOptionCorrect = (optKey: string) => currentQ.correct_option === optKey;

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-[#080d1a] text-slate-900 dark:text-slate-100 select-text relative">
      {/* Top Bar */}
      <div className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] flex items-center justify-between gap-3 shrink-0 select-none">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToEditor}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft size={13} />
            Back to Editor
          </button>

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block" />

          <div className="flex items-center gap-2 tabular-nums">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Question {currentIndex + 1} of {total}
            </span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              {readyCount}/{total} Ready
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={handlePrev}
              title="Previous Question"
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              disabled={currentIndex === total - 1}
              onClick={handleNext}
              title="Next Question"
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onEditQuestion(currentIndex)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Edit3 size={13} />
            Edit this Question
          </button>
        </div>
      </div>

      {/* Main Preview Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[240px_1fr] overflow-hidden">
        {/* Left Navigator Sidebar */}
        <div className="border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] overflow-y-auto p-3 space-y-1.5 hidden md:block select-none">
          <div className="px-2 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Questions Overview
          </div>
          {questions.map((q, idx) => {
            const st = getBulkQuestionDetailedStatus(q);
            const isSelected = idx === currentIndex;
            const qFmt = q.content_format || "text";

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                  isSelected
                    ? "bg-violet-50 dark:bg-violet-500/15 border-violet-300 dark:border-violet-500/50 text-violet-900 dark:text-white"
                    : "bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-xs">#{idx + 1}</span>
                    <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-semibold text-slate-600 dark:text-slate-400">
                      {qFmt === "image" ? "Image" : qFmt === "mixed" ? "Mixed" : "Text"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[140px] mt-0.5">
                    {q.statement.trim() || (q.image_url ? "(Diagram Image)" : "(Empty question)")}
                  </p>
                </div>

                {st.isReady ? (
                  <CheckCircle2
                    size={14}
                    className="text-emerald-600 dark:text-emerald-400 shrink-0"
                  />
                ) : (
                  <AlertCircle size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Right Main Preview Area */}
        <div className="overflow-y-auto p-6 space-y-6">
          <div className="max-w-[850px] mx-auto space-y-6">
            {status.isReady ? (
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 text-emerald-800 dark:text-emerald-300 select-none">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <h5 className="text-xs font-bold text-slate-900 dark:text-white">
                      Ready for Batch Creation
                    </h5>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300/80">
                      All statement, diagram, and option requirements are met.
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-semibold">
                  Valid
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 text-amber-800 dark:text-amber-300 select-none">
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div>
                    <h5 className="text-xs font-bold text-slate-900 dark:text-white">
                      Incomplete Question Details
                    </h5>
                    <p className="text-[11px] text-amber-700 dark:text-amber-300/80">
                      Missing: {status.missingFields.join(", ")}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onEditQuestion(currentIndex)}
                  className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  Fix Now
                </button>
              </div>
            )}

            {/* Question Card */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 space-y-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800 select-none">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold font-mono px-2.5 py-1 rounded-lg bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/25">
                    Question #{currentIndex + 1}
                  </span>

                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center gap-1.5">
                    {format === "text" && <FileText size={12} className="text-violet-600" />}
                    {format === "image" && <ImageIcon size={12} className="text-sky-600" />}
                    {format === "mixed" && <Sparkles size={12} className="text-violet-600" />}
                    <span>{formatConfig.label}</span>
                  </span>

                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-500/20">
                    MCQ
                  </span>

                  <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    {commonParameters?.sessionType === "mock" ? "Mock Session" : "Quiz Session"}
                  </span>
                </div>

                {commonParameters && (
                  <div className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 tabular-nums">
                    +{commonParameters.marks} / -{commonParameters.negativeMarks} marks
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none block">
                  Question Statement
                </span>

                {(format === "text" || format === "mixed") && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-800 text-sm sm:text-base font-medium text-slate-900 dark:text-white leading-relaxed break-words">
                    {currentQ.statement.trim() ? (
                      <QuestionRichText text={currentQ.statement} />
                    ) : (
                      <span className="text-slate-400 italic">
                        No question statement entered yet.
                      </span>
                    )}
                  </div>
                )}

                {(format === "image" || format === "mixed") && (
                  <div className="space-y-1.5">
                    {currentQ.image_url ? (
                      <div className="relative max-w-lg w-full border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-slate-50 dark:bg-[#0a1020] p-2 group">
                        <img
                          src={currentQ.image_url}
                          alt="Question diagram"
                          className="w-full max-h-72 object-contain rounded-lg cursor-zoom-in"
                          onClick={() => setZoomImage(currentQ.image_url || null)}
                        />
                        <button
                          type="button"
                          onClick={() => setZoomImage(currentQ.image_url || null)}
                          className="absolute bottom-3 right-3 p-1.5 rounded-lg bg-black/75 hover:bg-black text-white text-[10px] font-semibold flex items-center gap-1 transition-opacity cursor-pointer"
                        >
                          <Maximize2 size={11} /> Enlarge
                        </button>
                      </div>
                    ) : (
                      <div className="p-6 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/20 text-center text-slate-400 text-xs">
                        <ImageIcon size={24} className="mx-auto mb-1.5 opacity-50 text-sky-500" />
                        <span>No question diagram uploaded yet.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between select-none">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Answer Options (4 Options)
                  </span>
                  <span className="text-[11px] text-slate-400">Single correct choice</span>
                </div>

                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
                  {currentQ.options.map((opt) => {
                    const isCorrect = isOptionCorrect(opt.option_key);
                    return (
                      <div
                        key={opt.option_key}
                        className={`p-3.5 rounded-xl border flex items-start gap-3 transition-colors ${
                          isCorrect
                            ? "border-emerald-300 dark:border-emerald-500/70 bg-emerald-50 dark:bg-emerald-500/[0.08] text-slate-900 dark:text-white"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-lg text-xs font-mono font-bold flex items-center justify-center shrink-0 border select-none ${
                            isCorrect
                              ? "bg-emerald-600 text-white border-emerald-500"
                              : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {opt.option_key}
                        </span>

                        <div className="flex-1 min-w-0 pt-0.5 space-y-1.5">
                          {(format === "text" || format === "mixed") && opt.option_text?.trim() && (
                            <div className="text-xs sm:text-sm font-medium break-words">
                              <QuestionRichText text={opt.option_text.trim()} />
                            </div>
                          )}

                          {(format === "image" || format === "mixed") && opt.option_image_url && (
                            <div className="relative group/optimg max-w-xs">
                              <img
                                src={opt.option_image_url}
                                alt={`Option ${opt.option_key} diagram`}
                                className="max-h-36 w-full object-contain rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0a1020] cursor-zoom-in"
                                onClick={() => setZoomImage(opt.option_image_url || null)}
                              />
                            </div>
                          )}

                          {!opt.option_text?.trim() && !opt.option_image_url && (
                            <span className="text-slate-400 italic text-xs">Empty option</span>
                          )}
                        </div>

                        {isCorrect && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 text-[10px] font-semibold uppercase tracking-wider shrink-0 select-none">
                            Correct
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5 select-none">
                  <Lightbulb size={13} className="text-amber-500" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Step-by-Step Explanation
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed break-words">
                  {currentQ.explanation.trim() ? (
                    <QuestionRichText text={currentQ.explanation} />
                  ) : (
                    <span className="text-slate-400 italic">
                      No explanation provided for this question (optional).
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Image Zoom Modal */}
      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 cursor-zoom-out select-none"
        >
          <div className="relative max-w-4xl max-h-[90vh] bg-black/90 p-2 rounded-2xl border border-white/20">
            <button
              type="button"
              onClick={() => setZoomImage(null)}
              aria-label="Close diagram preview"
              className="absolute top-4 right-4 p-2 rounded-full bg-black/60 hover:bg-black text-white cursor-pointer transition-colors"
            >
              <X size={18} />
            </button>
            <img
              src={zoomImage}
              alt="Enlarged diagram"
              className="max-h-[85vh] max-w-full object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
