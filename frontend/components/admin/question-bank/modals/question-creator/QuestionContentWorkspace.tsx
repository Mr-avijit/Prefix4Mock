"use client";

import React, { useState } from "react";
import { CheckCircle2, Loader2, ImageIcon, Pencil, Lightbulb, X, Check, AlertCircle } from "lucide-react";
import { motion } from "framer-motion";
import toast from "react-hot-toast";

type ContentMode = "text" | "image" | "mixed";

interface QuestionOption {
  option_key: string;
  option_text: string;
  option_image_url?: string | null;
  is_correct: boolean;
  sort_order: number;
}

interface QuestionContentWorkspaceProps {
  contentMode: ContentMode;
  setContentMode: (mode: ContentMode) => void;
  questionText: string;
  setQuestionText: (v: string) => void;
  questionImage: string | null;
  setQuestionImage: (v: string | null) => void;
  options: QuestionOption[];
  handleOptionTextChange: (key: string, text: string) => void;
  handleOptionImageChange: (key: string, base64: string | null) => void;
  handleCorrectOptionSelect: (key: string) => void;
  explanationText: string;
  setExplanationText: (v: string) => void;
  explanationImage: string | null;
  setExplanationImage: (v: string | null) => void;
  errors: Record<string, string>;
  hasAttemptedSubmit: boolean;
  // Actions
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
  isSubmitting: boolean;
  mode: "create" | "edit";
  validationMessage: string | null;
  showCloseButton?: boolean;
}

// ─── Compact Image Uploader ───────────────────────────────────────────────────
interface UploaderProps {
  imageUrl: string | null;
  onUpload: (b64: string) => void;
  onClear: () => void;
  hint?: string;
  compact?: boolean;
}

function ImageUploader({ imageUrl, onUpload, onClear, hint = "Drag & drop or click to upload", compact = false }: UploaderProps) {
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  const process = (file: File) => {
    if (!file.type.startsWith("image/")) { toast.error("Only image files are accepted."); return; }
    if (file.size > 2 * 1024 * 1024) { toast.error("Max file size is 2 MB."); return; }
    setProgress(0);
    const reader = new FileReader();
    let p = 0;
    const iv = setInterval(() => {
      p += 25;
      setProgress(p);
      if (p >= 100) {
        clearInterval(iv);
        reader.onload = (e) => { if (e.target?.result) { onUpload(e.target.result as string); setProgress(null); } };
        reader.readAsDataURL(file);
      }
    }, 40);
  };

  if (progress !== null) {
    return (
      <div className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 ${compact ? "h-14" : "h-24"}`}>
        <Loader2 className="w-4 h-4 text-indigo-500 animate-spin" />
        <div className="w-24 h-0.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
          <div className="h-full bg-indigo-500 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>
    );
  }

  if (imageUrl) {
    return (
      <div className={`relative rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden group ${compact ? "h-14" : "h-24"}`}>
        <img src={imageUrl} alt="upload" className="w-full h-full object-contain bg-slate-50 dark:bg-slate-900/40 p-1" />
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
          <label className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[9px] font-black uppercase cursor-pointer">
            Replace <input type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && process(e.target.files[0])} />
          </label>
          <button type="button" onClick={onClear} className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[9px] font-black uppercase cursor-pointer">Remove</button>
        </div>
      </div>
    );
  }

  return (
    <label
      onDragEnter={e => { e.preventDefault(); setDrag(true); }}
      onDragOver={e => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files[0]) process(e.dataTransfer.files[0]); }}
      className={`flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed cursor-pointer transition-all ${compact ? "h-14" : "h-24"} ${drag ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-900/10 text-indigo-500" : "border-slate-250 dark:border-slate-800 text-slate-400 hover:border-indigo-400 hover:text-indigo-400 bg-slate-50/50 dark:bg-slate-900/10"}`}
    >
      <input type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && process(e.target.files[0])} />
      <ImageIcon className="w-4 h-4 opacity-60" />
      <span className="text-[9px] font-semibold text-center px-2 leading-tight opacity-80">{hint}</span>
    </label>
  );
}

// ─── Option Badge Colors ──────────────────────────────────────────────────────
const OPTION_COLORS: Record<string, string> = {
  A: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400",
  B: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  C: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  D: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400",
};

// ─── Main Component ───────────────────────────────────────────────────────────
export default function QuestionContentWorkspace({
  contentMode, setContentMode,
  questionText, setQuestionText,
  questionImage, setQuestionImage,
  options,
  handleOptionTextChange, handleOptionImageChange, handleCorrectOptionSelect,
  explanationText, setExplanationText,
  explanationImage, setExplanationImage,
  errors, hasAttemptedSubmit,
  onClose, onSubmit, onCancel, isSubmitting, mode, validationMessage, showCloseButton = true,
}: QuestionContentWorkspaceProps) {
  const correctKey = options.find(o => o.is_correct)?.option_key ?? null;

  return (
    <div className="w-full">
      <div className="p-6 space-y-5">

        {/* ── Top bar: title + content tabs + close button ───────── */}
        <div className="flex items-center justify-between gap-3">
          {/* Left: mode label + tabs */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest shrink-0">
              Content Type
            </p>
            <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200/60 dark:border-slate-800/60">
              {(["text", "image", "mixed"] as const).map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setContentMode(m)}
                  className={`px-3.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    contentMode === m
                      ? "bg-white dark:bg-slate-950 text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-200/80 dark:border-slate-800"
                      : "text-slate-500 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Right: animated close button */}
          {showCloseButton && (
            <motion.button
              type="button"
              onClick={onClose}
              whileHover={{ rotate: 90, scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              transition={{ type: "spring", stiffness: 300, damping: 18 }}
              className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-900 hover:bg-rose-100 dark:hover:bg-rose-900/30 text-slate-500 hover:text-rose-500 dark:text-slate-400 dark:hover:text-rose-400 transition-colors cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-4 h-4 stroke-[2.5]" />
            </motion.button>
          )}
        </div>

        {/* ── Question ──────────────────────────────────────────────── */}
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <Pencil className="w-3.5 h-3.5 text-indigo-500" />
            <span className="text-[10.5px] font-black text-slate-600 dark:text-slate-400 uppercase tracking-widest">Question</span>
          </div>

          <div className="space-y-2">
            {(contentMode === "text" || contentMode === "mixed") && (
              <textarea
                value={questionText}
                onChange={e => setQuestionText(e.target.value)}
                placeholder="Type your question here..."
                rows={contentMode === "mixed" ? 2 : 3}
                className={`w-full resize-none px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900/60 border rounded-xl text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all font-medium leading-relaxed ${
                  hasAttemptedSubmit && errors.questionText
                    ? "border-rose-400 dark:border-rose-700"
                    : "border-slate-200 dark:border-slate-800"
                }`}
              />
            )}
            {(contentMode === "image" || contentMode === "mixed") && (
              <ImageUploader imageUrl={questionImage} onUpload={setQuestionImage} onClear={() => setQuestionImage(null)} hint="Upload question image" compact={contentMode === "mixed"} />
            )}
            {hasAttemptedSubmit && errors.questionText && (
              <p className="text-[10px] text-rose-500 font-semibold">{errors.questionText}</p>
            )}
          </div>
        </section>

        {/* ── Answer Options 2×2 grid ───────────────────────────────── */}
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500" />
            <span className="text-[10.5px] font-black text-slate-600 dark:text-slate-400 uppercase tracking-widest">Answer Options</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {options.map(opt => {
              const isCorrect = opt.is_correct;
              const hasError = hasAttemptedSubmit && errors[`option_${opt.option_key}`];

              return (
                <div
                  key={opt.option_key}
                  onClick={() => handleCorrectOptionSelect(opt.option_key)}
                  className={`group relative flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    isCorrect
                      ? "border-emerald-400/60 dark:border-emerald-600/50 bg-emerald-50/60 dark:bg-emerald-900/10"
                      : hasError
                        ? "border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900/40"
                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <span className={`shrink-0 w-6 h-6 rounded-lg text-[10px] font-black flex items-center justify-center select-none mt-0.5 ${
                    isCorrect ? "bg-emerald-500 text-white" : OPTION_COLORS[opt.option_key]
                  }`}>
                    {opt.option_key}
                  </span>

                  <div className="flex-1 min-w-0 space-y-1.5" onClick={e => e.stopPropagation()}>
                    {contentMode === "text" && (
                      <input
                        type="text"
                        value={opt.option_text}
                        onChange={e => handleOptionTextChange(opt.option_key, e.target.value)}
                        placeholder={`Option ${opt.option_key}...`}
                        className="w-full h-7 bg-transparent border-none outline-none text-xs font-medium text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-600"
                      />
                    )}
                    {contentMode === "image" && (
                      <ImageUploader imageUrl={opt.option_image_url ?? null} onUpload={b => handleOptionImageChange(opt.option_key, b)} onClear={() => handleOptionImageChange(opt.option_key, null)} hint={`Option ${opt.option_key} image`} compact />
                    )}
                    {contentMode === "mixed" && (
                      <>
                        <input
                          type="text"
                          value={opt.option_text}
                          onChange={e => handleOptionTextChange(opt.option_key, e.target.value)}
                          placeholder={`Option ${opt.option_key}...`}
                          className="w-full h-7 bg-transparent border-none outline-none text-xs font-medium text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-600"
                        />
                        <ImageUploader imageUrl={opt.option_image_url ?? null} onUpload={b => handleOptionImageChange(opt.option_key, b)} onClear={() => handleOptionImageChange(opt.option_key, null)} hint="Optional image" compact />
                      </>
                    )}
                  </div>

                  {isCorrect && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  )}
                </div>
              );
            })}
          </div>

          {hasAttemptedSubmit && errors.correctAnswer && (
            <p className="text-[10px] text-rose-500 font-semibold">{errors.correctAnswer}</p>
          )}
          <p className="text-[9.5px] text-slate-400 dark:text-slate-600 font-medium">
            Tap a card to mark correct answer.
            {correctKey ? <span className="ml-1.5 font-black text-emerald-500">Option {correctKey} selected.</span> : null}
          </p>
        </section>

        {/* ── Explanation ───────────────────────────────────────────── */}
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
            <span className="text-[10.5px] font-black text-slate-600 dark:text-slate-400 uppercase tracking-widest">Explanation</span>
            <span className="text-[9px] text-slate-400 dark:text-slate-600 font-medium uppercase tracking-wide">Optional</span>
          </div>

          <div className="space-y-2">
            {(contentMode === "text" || contentMode === "mixed") && (
              <textarea
                value={explanationText}
                onChange={e => setExplanationText(e.target.value)}
                placeholder="Explain why this answer is correct..."
                rows={2}
                className="w-full resize-none px-3.5 py-2.5 text-xs bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-700 dark:text-slate-300 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all font-medium leading-relaxed"
              />
            )}
            {(contentMode === "image" || contentMode === "mixed") && (
              <ImageUploader imageUrl={explanationImage} onUpload={setExplanationImage} onClear={() => setExplanationImage(null)} hint="Upload explanation image" compact={contentMode === "mixed"} />
            )}
          </div>
        </section>

        {/* ── Action Buttons ────────────────────────────────────────── */}
        <div className="pt-2 space-y-3">
          {/* Validation hint */}
          {validationMessage && (
            <div className="flex items-center gap-1.5 text-[10.5px] text-rose-500 font-bold animate-pulse">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{validationMessage}</span>
            </div>
          )}

          <div className="flex items-center gap-3">
            {/* Discard */}
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="flex-1 h-10 flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900 hover:text-rose-500 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-900 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <X className="w-3.5 h-3.5" />
              Discard
            </button>

            {/* Create / Save */}
            <button
              type="button"
              onClick={onSubmit}
              disabled={isSubmitting}
              className="flex-[2] h-10 flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider shadow-md shadow-indigo-500/20 hover:shadow-indigo-500/30 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  {mode === "create" ? "Create Question" : "Save Changes"}
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
