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
  Check, 
  Layers, 
  ArrowLeft,
  Sparkles,
  Maximize2,
  X
} from "lucide-react";
import { BulkDraftQuestion, getBulkQuestionDetailedStatus, CONTENT_FORMAT_OPTIONS } from "./bulk-types";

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
  commonParameters
}: BulkQuestionPreviewProps) {
  const [currentIndex, setCurrentIndex] = useState(
    Math.min(Math.max(0, initialIndex), Math.max(0, questions.length - 1))
  );
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  const total = questions.length;
  const currentQ = questions[currentIndex] || questions[0];
  const status = currentQ ? getBulkQuestionDetailedStatus(currentQ) : { isReady: false, statusLabel: "Empty", missingFields: [] };
  const readyCount = questions.filter(q => getBulkQuestionDetailedStatus(q).isReady).length;

  if (!currentQ) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center h-full">
        <p className="text-sm text-slate-400">No questions available to preview.</p>
        <button
          onClick={onBackToEditor}
          className="mt-4 px-4 py-2 bg-indigo-600 rounded-xl text-xs font-bold text-white cursor-pointer"
        >
          Return to Editor
        </button>
      </div>
    );
  }

  const format = currentQ.content_format || "text";
  const formatConfig = CONTENT_FORMAT_OPTIONS.find(f => f.format === format) || CONTENT_FORMAT_OPTIONS[0];

  const handlePrev = () => {
    setCurrentIndex(prev => Math.max(0, prev - 1));
  };

  const handleNext = () => {
    setCurrentIndex(prev => Math.min(total - 1, prev + 1));
  };

  const isOptionCorrect = (optKey: string) => {
    return currentQ.correct_option === optKey;
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-[#0a0f1d] text-slate-100 select-text relative">
      
      {/* ── Top Bar: Navigation & Action Controls ──────────────────── */}
      <div className="px-6 py-3.5 border-b border-white/[0.08] bg-white/[0.02] flex items-center justify-between gap-3 shrink-0 select-none">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToEditor}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white border border-white/[0.08] text-xs font-bold transition-all cursor-pointer"
          >
            <ArrowLeft size={13} />
            Back to Editor
          </button>

          <div className="h-4 w-px bg-white/[0.1] hidden sm:block" />

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-white">
              Question {currentIndex + 1} of {total}
            </span>
            <span className="text-slate-500">•</span>
            <span className="text-[11px] font-semibold text-emerald-400">
              {readyCount}/{total} Ready
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Previous / Next buttons */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={handlePrev}
              title="Previous Question"
              className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white border border-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-all"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              disabled={currentIndex === total - 1}
              onClick={handleNext}
              title="Next Question"
              className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white border border-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-all"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Jump to Edit Question */}
          <button
            type="button"
            onClick={() => onEditQuestion(currentIndex)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-500/20 transition-all cursor-pointer"
          >
            <Edit3 size={13} />
            Edit this Question
          </button>
        </div>
      </div>

      {/* ── Main Preview Split Workspace ───────────────────────────── */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[240px_1fr] overflow-hidden">
        
        {/* Left Navigator Sidebar */}
        <div className="border-r border-white/[0.08] bg-black/20 overflow-y-auto p-3 space-y-1.5 hidden md:block select-none" style={{ scrollbarWidth: "thin" }}>
          <div className="px-2 pb-2 text-[10px] font-black uppercase tracking-wider text-slate-400">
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
                className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  isSelected
                    ? "bg-indigo-600/20 border-indigo-500/50 text-white shadow-sm"
                    : "bg-white/[0.02] border-white/[0.06] hover:bg-white/[0.05] text-slate-300"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-xs">
                      #{idx + 1}
                    </span>
                    <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-white/[0.06] font-bold text-slate-400">
                      {qFmt === "image" ? "Image" : qFmt === "mixed" ? "Mixed" : "Text"}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 truncate max-w-[140px] mt-0.5">
                    {q.statement.trim() || (q.image_url ? "(Diagram Image)" : "(Empty question)")}
                  </p>
                </div>

                {st.isReady ? (
                  <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle size={14} className="text-amber-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Right Main Preview Area */}
        <div className="overflow-y-auto p-6 space-y-6" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.1) transparent" }}>
          <div className="max-w-[850px] mx-auto space-y-6">

            {/* Status Banner */}
            {status.isReady ? (
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 select-none">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <h5 className="text-xs font-bold text-white">Ready for Batch Creation</h5>
                    <p className="text-[11px] text-emerald-300/80">All statement, diagram and option requirements are met.</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                  Valid
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-300 select-none">
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
                  <div>
                    <h5 className="text-xs font-bold text-white">Incomplete Question Details</h5>
                    <p className="text-[11px] text-amber-300/80">
                      Missing: {status.missingFields.join(", ")}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onEditQuestion(currentIndex)}
                  className="px-3 py-1 rounded-lg bg-amber-500 text-black text-[11px] font-bold hover:bg-amber-400 transition-colors cursor-pointer"
                >
                  Fix Now
                </button>
              </div>
            )}

            {/* Question Card Box */}
            <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.08] space-y-5 shadow-xl">
              
              {/* Question Metadata Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.06] select-none">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black font-mono px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                    Question #{currentIndex + 1}
                  </span>

                  {/* Content Format Badge */}
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/[0.05] text-slate-200 border border-white/[0.1] flex items-center gap-1.5">
                    {format === "text" && <FileText size={12} className="text-indigo-400" />}
                    {format === "image" && <ImageIcon size={12} className="text-sky-400" />}
                    {format === "mixed" && <Sparkles size={12} className="text-purple-400" />}
                    <span>{formatConfig.label}</span>
                  </span>

                  {/* MCQ Badge */}
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/[0.03] text-indigo-300 border border-indigo-500/20">
                    MCQ
                  </span>

                  {/* Session Type */}
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white/[0.03] text-slate-400 border border-white/[0.06] capitalize">
                    {commonParameters?.sessionType === "mock" ? "Mock Session" : "Quiz Session"}
                  </span>
                </div>

                {/* Scoring / Marks Chip */}
                {commonParameters && (
                  <div className="text-xs font-mono font-bold text-emerald-400 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                    +{commonParameters.marks} / -{commonParameters.negativeMarks} marks
                  </div>
                )}
              </div>

              {/* ── Statement & Image (Format-Aware) ── */}
              <div className="space-y-3">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 select-none block">
                  Question Statement
                </span>

                {/* Text Statement (Shown for text and mixed) */}
                {(format === "text" || format === "mixed") && (
                  <div className="p-4 rounded-xl bg-black/40 border border-white/[0.06] text-sm sm:text-base font-medium text-white leading-relaxed break-words whitespace-pre-wrap">
                    {currentQ.statement.trim() ? (
                      currentQ.statement
                    ) : (
                      <span className="text-slate-500 italic">No question statement entered yet.</span>
                    )}
                  </div>
                )}

                {/* Image Statement (Shown for image and mixed) */}
                {(format === "image" || format === "mixed") && (
                  <div className="space-y-1.5">
                    {currentQ.image_url ? (
                      <div className="relative max-w-lg w-full border border-white/[0.08] rounded-xl overflow-hidden shadow-sm bg-black/40 p-2 group">
                        <img
                          src={currentQ.image_url}
                          alt="Question diagram"
                          className="w-full max-h-72 object-contain rounded-lg cursor-zoom-in"
                          onClick={() => setZoomImage(currentQ.image_url || null)}
                        />
                        <button
                          type="button"
                          onClick={() => setZoomImage(currentQ.image_url || null)}
                          className="absolute bottom-3 right-3 p-1.5 rounded-lg bg-black/70 hover:bg-black text-white text-[10px] font-bold flex items-center gap-1 shadow-md transition-all cursor-pointer opacity-90 group-hover:opacity-100"
                        >
                          <Maximize2 size={11} /> Enlarge
                        </button>
                      </div>
                    ) : (
                      <div className="p-6 rounded-xl border border-dashed border-white/[0.1] bg-white/[0.01] text-center text-slate-500 text-xs">
                        <ImageIcon size={24} className="mx-auto mb-1.5 opacity-40 text-sky-400" />
                        <span>No question diagram uploaded yet.</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Options Section (Single Choice MCQ 4 Options) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between select-none">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                    Answer Options (4 Options)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Single correct choice
                  </span>
                </div>

                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
                  {currentQ.options.map((opt) => {
                    const isCorrect = isOptionCorrect(opt.option_key);
                    return (
                      <div
                        key={opt.option_key}
                        className={`p-3.5 rounded-xl border flex items-start gap-3 transition-all ${
                          isCorrect
                            ? "border-emerald-500/70 bg-emerald-500/[0.08] ring-1 ring-emerald-500/30 text-white"
                            : "border-white/[0.08] bg-black/30 text-slate-300"
                        }`}
                      >
                        <span className={`w-7 h-7 rounded-lg text-xs font-mono font-black flex items-center justify-center shrink-0 border select-none ${
                          isCorrect
                            ? "bg-emerald-500 text-white border-emerald-400 shadow-sm"
                            : "bg-white/[0.05] text-slate-400 border-white/[0.1]"
                        }`}>
                          {opt.option_key}
                        </span>

                        <div className="flex-1 min-w-0 pt-0.5 space-y-1.5">
                          {(format === "text" || format === "mixed") && opt.option_text?.trim() && (
                            <p className="text-xs sm:text-sm font-semibold break-words">
                              {opt.option_text.trim()}
                            </p>
                          )}

                          {(format === "image" || format === "mixed") && opt.option_image_url && (
                            <div className="relative group/optimg max-w-xs">
                              <img
                                src={opt.option_image_url}
                                alt={`Option ${opt.option_key} diagram`}
                                className="max-h-36 w-full object-contain rounded-lg border border-white/10 bg-black/40 cursor-zoom-in"
                                onClick={() => setZoomImage(opt.option_image_url || null)}
                              />
                              <button
                                type="button"
                                onClick={() => setZoomImage(opt.option_image_url || null)}
                                className="absolute bottom-2 right-2 p-1 rounded bg-black/70 hover:bg-black text-white text-[9px] font-bold flex items-center gap-1 opacity-0 group-hover/optimg:opacity-100 transition-opacity"
                              >
                                <Maximize2 size={10} /> Enlarge
                              </button>
                            </div>
                          )}

                          {(!opt.option_text?.trim() && !opt.option_image_url) && (
                            <span className="text-slate-500 italic text-xs">Empty option</span>
                          )}
                        </div>

                        {isCorrect && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-bold uppercase tracking-wider shrink-0 select-none">
                            Correct
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Step-by-Step Explanation */}
              <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                <div className="flex items-center gap-1.5 select-none">
                  <Lightbulb size={13} className="text-amber-400" />
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Step-by-Step Explanation
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-black/30 border border-white/[0.06] text-xs text-slate-300 leading-relaxed break-words">
                  {currentQ.explanation.trim() ? (
                    currentQ.explanation
                  ) : (
                    <span className="text-slate-500 italic">No explanation provided for this question (optional).</span>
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
              onClick={() => setZoomImage(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-black/60 hover:bg-black text-white cursor-pointer transition-all"
            >
              <X size={18} />
            </button>
            <img src={zoomImage} alt="Enlarged diagram" className="max-h-[85vh] max-w-full object-contain rounded-xl" />
          </div>
        </div>
      )}

    </div>
  );
}
