"use client";

import React, { useState } from "react";
import { 
  CheckCircle2, 
  Loader2, 
  ImageIcon, 
  Pencil, 
  Lightbulb, 
  X, 
  Check, 
  AlertCircle,
  UploadCloud,
  FileText,
  Sparkles,
  HelpCircle
} from "lucide-react";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import { uploadQuestionImage, formatBytes, UploadProgressInfo } from "@/lib/services/media.service";

export type ContentMode = "text" | "image" | "mixed";

interface QuestionOption {
  option_key: string;
  option_text: string;
  option_image_url?: string | null;
  media_id?: string | null;
  is_correct: boolean;
  sort_order: number;
}

interface QuestionContentWorkspaceProps {
  contentMode: ContentMode;
  setContentMode: (mode: ContentMode) => void;
  questionText: string;
  setQuestionText: (v: string) => void;
  questionImage: string | null;
  setQuestionImage: (v: string | null, mediaId?: string) => void;
  options: QuestionOption[];
  handleOptionTextChange: (key: string, text: string) => void;
  handleOptionImageChange: (key: string, url: string | null, mediaId?: string | null) => void;
  handleCorrectOptionSelect: (key: string) => void;
  explanationText: string;
  setExplanationText: (v: string) => void;
  explanationImage: string | null;
  setExplanationImage: (v: string | null, mediaId?: string) => void;
  errors: Record<string, string>;
  hasAttemptedSubmit: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
  isSubmitting: boolean;
  mode: "create" | "edit";
  validationMessage: string | null;
  showCloseButton?: boolean;
}

// ─── Liquid Glass Image Uploader with Cloudflare R2 Storage Backend ───────────
export interface UploaderProps {
  imageUrl: string | null;
  onUpload: (url: string, mediaId?: string) => void;
  onClear: () => void;
  hint?: string;
  compact?: boolean;
  context?: "statement" | "option" | "explanation";
}

export function ImageUploader({
  imageUrl,
  onUpload,
  onClear,
  hint = "Drag & drop or click to upload",
  compact = false,
  context = "statement"
}: UploaderProps) {
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progressInfo, setProgressInfo] = useState<UploadProgressInfo | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const processUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Only image files (JPG, PNG, WebP, GIF) are accepted.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast.error("Image file is too large (maximum 15 MB before compression).");
      return;
    }

    setLastError(null);
    setUploading(true);
    try {
      const result = await uploadQuestionImage(
        file,
        context,
        (info) => setProgressInfo(info)
      );

      onUpload(result.url, result.id);

      let reductionMsg = "";
      if (result.fileSize && file.size && result.fileSize < file.size) {
        const pct = Math.round(((file.size - result.fileSize) / file.size) * 100);
        reductionMsg = ` (${formatBytes(file.size)} → ${formatBytes(result.fileSize)}, -${pct}%)`;
      }
      toast.success(`Image uploaded successfully.${reductionMsg}`);
    } catch (err: any) {
      console.error("[ImageUploader] Upload failed:", err?.message || "Upload error");
      const msg = err?.message || "Image upload failed. Please retry.";
      setLastError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
      setProgressInfo(null);
    }
  };

  if (uploading) {
    const percent = progressInfo?.progressPercent || 20;
    const stageMessage = progressInfo?.message || "Uploading image...";
    const sizeDisplay = progressInfo?.originalSize && progressInfo?.compressedSize && progressInfo.compressedSize < progressInfo.originalSize
      ? `${formatBytes(progressInfo.originalSize)} → ${formatBytes(progressInfo.compressedSize)}`
      : null;

    return (
      <div className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/[0.04] p-2 transition-all ${compact ? "h-16" : "h-24"}`}>
        <div className="flex items-center gap-2">
          <Loader2 className="w-4 h-4 text-indigo-400 animate-spin" />
          <span className="text-[10px] text-indigo-300 font-semibold">{stageMessage}</span>
          <span className="text-[9px] text-indigo-400 font-mono font-bold">{percent}%</span>
        </div>
        <div className="w-4/5 max-w-xs bg-white/[0.1] rounded-full h-1 overflow-hidden">
          <div
            className="bg-indigo-500 h-full rounded-full transition-all duration-300 ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>
        {sizeDisplay && (
          <span className="text-[8.5px] text-slate-400 font-mono">
            Compressed: {sizeDisplay}
          </span>
        )}
      </div>
    );
  }

  if (imageUrl) {
    return (
      <div className={`relative rounded-xl border border-white/[0.1] overflow-hidden group bg-black/40 ${compact ? "h-16" : "h-28"}`}>
        <img src={imageUrl} alt="upload" className="w-full h-full object-contain p-1" />
        <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
          <label className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[9px] font-black uppercase tracking-wider cursor-pointer transition-all shadow-sm">
            Replace
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={e => e.target.files?.[0] && processUpload(e.target.files[0])} />
          </label>
          <button
            type="button"
            onClick={onClear}
            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[9px] font-black uppercase tracking-wider cursor-pointer transition-all shadow-sm"
          >
            Remove
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1 w-full">
      <label
        onDragEnter={e => { e.preventDefault(); setDrag(true); }}
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files[0]) processUpload(e.dataTransfer.files[0]); }}
        className={`flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed cursor-pointer transition-all ${compact ? "h-14" : "h-24"} ${
          drag
            ? "border-indigo-400 bg-indigo-500/10 text-indigo-400"
            : lastError
            ? "border-rose-500/40 bg-rose-500/[0.03] text-rose-300 hover:border-rose-400"
            : "border-white/[0.12] text-slate-400 hover:border-indigo-400 hover:text-indigo-400 bg-white/[0.02]"
        }`}
      >
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={e => e.target.files?.[0] && processUpload(e.target.files[0])} />
        <UploadCloud className="w-4 h-4 opacity-75" />
        <span className="text-[9.5px] font-semibold text-center px-2 leading-tight opacity-90">{hint}</span>
      </label>
      {lastError && (
        <span className="text-[9px] text-rose-400 px-1 font-medium leading-tight">
          {lastError} (Click to retry)
        </span>
      )}
    </div>
  );
}

// ─── Option Letter Colors ──────────────────────────────────────────────────
const OPTION_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  A: { bg: "bg-indigo-500/15", text: "text-indigo-300", border: "border-indigo-500/30" },
  B: { bg: "bg-sky-500/15", text: "text-sky-300", border: "border-sky-500/30" },
  C: { bg: "bg-amber-500/15", text: "text-amber-300", border: "border-amber-500/30" },
  D: { bg: "bg-purple-500/15", text: "text-purple-300", border: "border-purple-500/30" },
};

export default function QuestionContentWorkspace({
  contentMode,
  setContentMode,
  questionText,
  setQuestionText,
  questionImage,
  setQuestionImage,
  options,
  handleOptionTextChange,
  handleOptionImageChange,
  handleCorrectOptionSelect,
  explanationText,
  setExplanationText,
  explanationImage,
  setExplanationImage,
  errors,
  hasAttemptedSubmit,
  onClose,
  onSubmit,
  onCancel,
  isSubmitting,
  mode,
  validationMessage,
  showCloseButton = false,
}: QuestionContentWorkspaceProps) {
  const correctKey = options.find(o => o.is_correct)?.option_key ?? null;

  return (
    <div className="w-full text-slate-100">
      <div className="p-6 space-y-6 max-w-[1000px] mx-auto">

        {/* ── Top bar: Content Format Segmented Control ───────────── */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <FileText className="w-3.5 h-3.5 text-indigo-400" />
              <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest">
                Content Format
              </p>
            </div>
            <div className="inline-flex items-center p-1 bg-white/[0.04] rounded-xl border border-white/[0.08]">
              {(["text", "image", "mixed"] as const).map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setContentMode(m)}
                  className={`px-3.5 py-1.5 rounded-lg text-[10.5px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    contentMode === m
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/25 border border-indigo-400/30"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {m === "text" ? "Text Only" : m === "image" ? "Image Only" : "Text + Image"}
                </button>
              ))}
            </div>
          </div>

          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/[0.1] text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* ── 1. Question Statement ──────────────────────────────────── */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Pencil className="w-3.5 h-3.5 text-indigo-400" />
              <span className="text-[11px] font-black text-slate-200 uppercase tracking-widest">
                Question Statement
              </span>
              <span className="text-[9px] text-rose-400 font-bold">*</span>
            </div>
            <span className="text-[9.5px] text-slate-500 font-mono">
              Supports LaTeX ($...$) and Markdown
            </span>
          </div>

          <div className="space-y-2">
            {(contentMode === "text" || contentMode === "mixed") && (
              <textarea
                value={questionText}
                onChange={e => setQuestionText(e.target.value)}
                placeholder="Enter question statement here... e.g. 'Calculate the electric field at distance r...'"
                rows={contentMode === "mixed" ? 3 : 4}
                className={`w-full resize-none px-4 py-3 text-xs sm:text-sm bg-[#111928] border rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all font-medium leading-relaxed ${
                  hasAttemptedSubmit && errors.questionText
                    ? "border-rose-500 ring-1 ring-rose-500/30"
                    : "border-white/[0.1]"
                }`}
              />
            )}

            {(contentMode === "image" || contentMode === "mixed") && (
              <ImageUploader
                imageUrl={questionImage}
                onUpload={(url, mediaId) => setQuestionImage(url, mediaId)}
                onClear={() => setQuestionImage(null)}
                hint="Upload Question statement diagram or image (Max 15MB)"
                compact={contentMode === "mixed"}
                context="statement"
              />
            )}

            {hasAttemptedSubmit && errors.questionText && (
              <p className="text-[10px] text-rose-400 font-bold flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> {errors.questionText}
              </p>
            )}
            {hasAttemptedSubmit && errors.questionImage && (
              <p className="text-[10px] text-rose-400 font-bold flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> {errors.questionImage}
              </p>
            )}
          </div>
        </section>

        {/* ── 2. Answer Options (2×2 Grid) ───────────────────────────── */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
              <span className="text-[11px] font-black text-slate-200 uppercase tracking-widest">
                Answer Options (Single Correct MCQ)
              </span>
              <span className="text-[9px] text-rose-400 font-bold">*</span>
            </div>
            <span className="text-[10px] text-slate-400 font-semibold flex items-center gap-1">
              Click any card or checkmark to select correct answer
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {options.map(opt => {
              const isCorrect = opt.is_correct;
              const hasError = hasAttemptedSubmit && errors[`option_${opt.option_key}`];
              const optStyle = OPTION_COLORS[opt.option_key] || OPTION_COLORS.A;

              return (
                <div
                  key={opt.option_key}
                  onClick={() => handleCorrectOptionSelect(opt.option_key)}
                  className={`group relative flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all duration-200 ${
                    isCorrect
                      ? "border-emerald-500/70 bg-emerald-500/[0.08] ring-1 ring-emerald-500/30 text-white shadow-lg shadow-emerald-500/10"
                      : hasError
                        ? "border-rose-500/60 bg-rose-500/[0.04]"
                        : "border-white/[0.08] bg-white/[0.02] hover:border-white/[0.18] hover:bg-white/[0.04]"
                  }`}
                >
                  {/* Option Badge */}
                  <span className={`shrink-0 w-8 h-8 rounded-xl text-xs font-black flex items-center justify-center border mt-0.5 select-none transition-all ${
                    isCorrect
                      ? "bg-emerald-500 text-white border-emerald-400 shadow-md shadow-emerald-500/30"
                      : `${optStyle.bg} ${optStyle.text} ${optStyle.border}`
                  }`}>
                    {opt.option_key}
                  </span>

                  {/* Input area */}
                  <div className="flex-1 min-w-0 space-y-2" onClick={e => e.stopPropagation()}>
                    {(contentMode === "text" || contentMode === "mixed") && (
                      <input
                        type="text"
                        value={opt.option_text}
                        onChange={e => handleOptionTextChange(opt.option_key, e.target.value)}
                        placeholder={`Option ${opt.option_key} text...`}
                        className={`w-full h-9 px-3 bg-black/40 border rounded-xl text-xs font-semibold text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/30 transition-all ${
                          hasError ? "border-rose-500/80" : "border-white/[0.08]"
                        }`}
                      />
                    )}

                    {(contentMode === "image" || contentMode === "mixed") && (
                      <ImageUploader
                        imageUrl={opt.option_image_url ?? null}
                        onUpload={(url, mediaId) => handleOptionImageChange(opt.option_key, url, mediaId)}
                        onClear={() => handleOptionImageChange(opt.option_key, null, null)}
                        hint={`Option ${opt.option_key} image`}
                        compact
                        context="option"
                      />
                    )}
                  </div>

                  {/* Correct Toggle Indicator */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCorrectOptionSelect(opt.option_key);
                    }}
                    title={isCorrect ? "Correct answer selected" : "Click to mark as correct answer"}
                    className={`shrink-0 w-7 h-7 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                      isCorrect
                        ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/30"
                        : "bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.08] border border-white/[0.08]"
                    }`}
                  >
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </div>
              );
            })}
          </div>

          {hasAttemptedSubmit && errors.correctAnswer && (
            <p className="text-[10px] text-rose-400 font-bold flex items-center gap-1 pt-0.5">
              <AlertCircle className="w-3 h-3" /> {errors.correctAnswer}
            </p>
          )}
          {correctKey && (
            <div className="flex items-center gap-2 p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Option {correctKey} is marked as the correct answer.</span>
            </div>
          )}
        </section>

        {/* ── 3. Step-by-Step Explanation (Optional) ──────────────────── */}
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-[11px] font-black text-slate-200 uppercase tracking-widest">
              Step-by-Step Explanation
            </span>
            <span className="text-[9px] text-slate-400 font-semibold px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.06] uppercase tracking-wider">
              Optional
            </span>
          </div>

          <div className="space-y-2">
            {(contentMode === "text" || contentMode === "mixed") && (
              <textarea
                value={explanationText}
                onChange={e => setExplanationText(e.target.value)}
                placeholder="Explain the detailed solution and conceptual steps behind the correct answer..."
                rows={3}
                className="w-full resize-none px-4 py-3 text-xs bg-[#111928] border border-white/[0.1] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/20 transition-all font-medium leading-relaxed"
              />
            )}
            {(contentMode === "image" || contentMode === "mixed") && (
              <ImageUploader
                imageUrl={explanationImage}
                onUpload={(url, mediaId) => setExplanationImage(url, mediaId)}
                onClear={() => setExplanationImage(null)}
                hint="Upload explanation diagram or formula sheet"
                compact={contentMode === "mixed"}
                context="explanation"
              />
            )}
          </div>
        </section>

        {/* ── 4. Action Buttons & Feedback ────────────────────────────── */}
        <div className="pt-2 space-y-3">
          {validationMessage && (
            <div className="flex items-center gap-2 text-xs text-rose-400 font-bold bg-rose-500/10 p-3 rounded-xl border border-rose-500/20">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{validationMessage}</span>
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="flex-1 h-11 flex items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.08] text-slate-300 hover:text-white text-xs font-bold uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
              Discard
            </button>

            <button
              type="button"
              onClick={onSubmit}
              disabled={isSubmitting}
              className="flex-[2] h-11 flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-indigo-500/25 transition-all cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving to Database...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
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
