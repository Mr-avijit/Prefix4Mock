"use client";

import React, { useState, useRef } from "react";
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
  HelpCircle,
  Trash2,
  Eye,
  RefreshCw,
  FolderOpen
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import { uploadQuestionImage, formatBytes, UploadProgressInfo } from "@/lib/services/media.service";
import RichTextToolbar from "./RichTextToolbar";

export type ContentMode = "text" | "image" | "mixed";

export interface QuestionOption {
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

// ─── Image Uploader Component with Polished Uploading & Preview States ───────
export interface UploaderProps {
  imageUrl: string | null;
  onUpload: (url: string, mediaId?: string) => void;
  onClear: () => void;
  hint?: string;
  compact?: boolean;
  context?: "statement" | "option" | "explanation";
  layout?: "split" | "standalone" | "inline";
}

export function ImageUploader({
  imageUrl,
  onUpload,
  onClear,
  hint = "Drag & drop an image here or click to browse",
  compact = false,
  context = "statement",
  layout = "standalone"
}: UploaderProps) {
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [currentFileName, setCurrentFileName] = useState<string>("image.png");
  const [currentFileSize, setCurrentFileSize] = useState<number>(0);
  const [progressInfo, setProgressInfo] = useState<UploadProgressInfo | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    setCurrentFileName(file.name);
    setCurrentFileSize(file.size);
    setUploading(true);

    try {
      const result = await uploadQuestionImage(
        file,
        context,
        (info) => setProgressInfo(info)
      );

      onUpload(result.url, result.id);
      setCurrentFileSize(result.fileSize || file.size);
      toast.success(`Image uploaded successfully (${formatBytes(result.fileSize || file.size)}).`);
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

  // UPLOADING ANIMATION STATE (Requirement 11)
  if (uploading) {
    const percent = progressInfo?.progressPercent || 35;
    const stageMessage = progressInfo?.message || "Uploading image...";

    return (
      <div className="w-full flex flex-col items-center justify-center p-4 rounded-2xl border border-purple-500/40 bg-purple-950/20 shadow-md">
        <div className="flex items-center gap-2 mb-2">
          <Loader2 className="w-4 h-4 text-purple-400 animate-spin" />
          <span className="text-xs font-bold text-white">{stageMessage}</span>
        </div>
        <p className="text-[11px] font-mono text-purple-200 mb-2 truncate max-w-xs">{currentFileName}</p>
        <div className="w-full max-w-sm bg-white/10 rounded-full h-1.5 overflow-hidden mb-1.5">
          <motion.div
            className="bg-gradient-to-r from-purple-500 to-indigo-500 h-full rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${percent}%` }}
            transition={{ ease: "easeOut" }}
          />
        </div>
        <div className="flex items-center justify-between w-full max-w-sm text-[10px] text-purple-300 font-mono">
          <span>{formatBytes(currentFileSize)}</span>
          <span className="font-bold">{percent}%</span>
        </div>
      </div>
    );
  }

  // UPLOADED PREVIEW STATE (Matching Reference Image 4 & 5)
  if (imageUrl) {
    return (
      <>
        <div className="flex items-center justify-between p-3 rounded-2xl border border-white/[0.08] bg-[#0c1322] gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div 
              onClick={() => setPreviewModalOpen(true)}
              className="w-16 h-12 rounded-xl bg-black/40 border border-white/[0.1] overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:border-purple-500 transition-colors"
            >
              <img src={imageUrl} alt="Uploaded diagram" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate max-w-[200px] sm:max-w-[280px]">
                {currentFileName}
              </p>
              <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                {currentFileSize > 0 ? formatBytes(currentFileSize) : "Ready"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewModalOpen(true)}
              title="Preview Image"
              className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <Eye className="w-4 h-4" />
            </button>
            <label
              title="Replace Image"
              className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-purple-300 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && processUpload(e.target.files[0])}
              />
            </label>
            <button
              type="button"
              onClick={onClear}
              title="Remove Image"
              className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Full Image Preview Modal */}
        <AnimatePresence>
          {previewModalOpen && (
            <div 
              onClick={() => setPreviewModalOpen(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 cursor-pointer"
            >
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                onClick={(e) => e.stopPropagation()}
                className="relative max-w-3xl max-h-[85vh] bg-[#0f172a] border border-white/[0.1] rounded-2xl p-2 overflow-hidden shadow-2xl cursor-default"
              >
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(false)}
                  className="absolute top-4 right-4 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
                <img src={imageUrl} alt="Full diagram" className="max-w-full max-h-[80vh] object-contain rounded-xl" />
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </>
    );
  }

  // EMPTY DRAG & DROP UPLOAD ZONE (Matching Reference Image 3, 4 & 5)
  return (
    <div className="flex flex-col gap-1 w-full">
      <div
        onDragEnter={(e) => { e.preventDefault(); setDrag(true); }}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (e.dataTransfer.files[0]) processUpload(e.dataTransfer.files[0]);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border-2 border-dashed transition-all cursor-pointer select-none ${
          drag
            ? "border-purple-400 bg-purple-500/10 text-purple-300"
            : lastError
            ? "border-rose-500/50 bg-rose-500/[0.04] text-rose-300"
            : "border-purple-500/30 hover:border-purple-500/60 bg-gradient-to-b from-[#11192e]/80 to-[#0c1220]/80 hover:bg-[#121c33]"
        } ${compact ? "min-h-[90px] py-3" : "min-h-[140px]"}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && processUpload(e.target.files[0])}
        />

        <div className="w-10 h-10 rounded-xl bg-purple-600/20 border border-purple-500/30 text-purple-400 flex items-center justify-center shrink-0">
          <ImageIcon className="w-5 h-5" />
        </div>

        <div className="text-center">
          <p className="text-xs font-bold text-white tracking-wide">
            {context === "statement" ? "Upload Question Image" : hint}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">
            Drag & drop an image here or click to browse
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            fileInputRef.current?.click();
          }}
          className="mt-1 px-4 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-md shadow-purple-600/30 flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Choose Image</span>
        </button>
      </div>

      {lastError && (
        <span className="text-[10px] text-rose-400 px-1 font-semibold">
          {lastError} (Click to retry)
        </span>
      )}
    </div>
  );
}

// ─── Option Letter Colors ──────────────────────────────────────────────────
const OPTION_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  A: { bg: "bg-purple-900/50", text: "text-purple-300", border: "border-purple-500/40" },
  B: { bg: "bg-blue-900/50", text: "text-blue-300", border: "border-blue-500/40" },
  C: { bg: "bg-amber-900/50", text: "text-amber-300", border: "border-amber-500/40" },
  D: { bg: "bg-purple-900/50", text: "text-purple-300", border: "border-purple-500/40" },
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
  const statementTextareaRef = useRef<HTMLTextAreaElement>(null);
  const explanationTextareaRef = useRef<HTMLTextAreaElement>(null);
  const correctKey = options.find(o => o.is_correct)?.option_key ?? null;

  // Insert formatting syntax at textarea cursor
  const handleInsertStatementSyntax = (prefix: string, suffix: string = "", defaultText: string = "") => {
    const el = statementTextareaRef.current;
    if (!el) {
      setQuestionText((questionText || "") + prefix + defaultText + suffix);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = el.value.substring(start, end) || defaultText;
    const replacement = prefix + selected + suffix;
    const nextVal = el.value.substring(0, start) + replacement + el.value.substring(end);
    setQuestionText(nextVal);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 50);
  };

  const handleInsertExplanationSyntax = (prefix: string, suffix: string = "", defaultText: string = "") => {
    const el = explanationTextareaRef.current;
    if (!el) {
      setExplanationText((explanationText || "") + prefix + defaultText + suffix);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = el.value.substring(start, end) || defaultText;
    const replacement = prefix + selected + suffix;
    const nextVal = el.value.substring(0, start) + replacement + el.value.substring(end);
    setExplanationText(nextVal);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 50);
  };

  return (
    <div className="w-full text-slate-100">
      <div className="p-4 sm:p-6 space-y-6 max-w-[1000px] mx-auto">

        {/* ── Top Bar: Content Format Segmented Control (Reference Image 1, 4, 5) ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2 shrink-0">
              <FileText className="w-4 h-4 text-purple-400" />
              <span className="text-[11px] font-black text-slate-200 uppercase tracking-widest">
                Content Format
              </span>
            </div>
            <div className="inline-flex items-center p-1 bg-white/[0.04] rounded-xl border border-white/[0.08]">
              {(["text", "image", "mixed"] as const).map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setContentMode(m)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    contentMode === m
                      ? "bg-purple-600 text-white shadow-md shadow-purple-600/30 border border-purple-400/40"
                      : "text-slate-400 hover:text-white hover:bg-white/[0.04]"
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

        {/* ── 1. Question Statement Section ─────────────────────────────── */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Pencil className="w-3.5 h-3.5 text-purple-400" />
              <span className="text-[11px] font-black text-slate-200 uppercase tracking-widest">
                {contentMode === "image" ? "Question Statement (Image)" : "Question Statement"}
              </span>
              <span className="text-[9px] text-rose-400 font-bold">*</span>
            </div>
            <span className="text-[9.5px] text-slate-400 font-mono">
              {contentMode === "image" ? "Upload the question image (Max 15MB)" : "Supports LaTeX ($...$) and Markdown"}
            </span>
          </div>

          {/* MODE A: TEXT ONLY */}
          {contentMode === "text" && (
            <div className="space-y-0 rounded-xl overflow-hidden border border-white/[0.1] focus-within:border-purple-500 transition-colors">
              <RichTextToolbar onInsertSyntax={handleInsertStatementSyntax} />
              <textarea
                ref={statementTextareaRef}
                value={questionText}
                onChange={e => setQuestionText(e.target.value)}
                placeholder="Enter question statement here... e.g. 'Calculate the electric field at distance r...'"
                rows={5}
                className={`w-full resize-none p-3.5 text-xs sm:text-sm bg-[#0a101f] text-white placeholder:text-slate-500 focus:outline-none transition-all font-medium leading-relaxed ${
                  hasAttemptedSubmit && errors.questionText ? "bg-rose-500/[0.02]" : ""
                }`}
              />
            </div>
          )}

          {/* MODE D: IMAGE ONLY (Reference Image 4) */}
          {contentMode === "image" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ImageUploader
                imageUrl={null}
                onUpload={(url, mediaId) => setQuestionImage(url, mediaId)}
                onClear={() => setQuestionImage(null)}
                hint="Drag & drop an image here or click to browse"
                context="statement"
              />
              <div className="flex flex-col justify-center">
                {questionImage ? (
                  <div className="relative p-3 rounded-2xl border border-white/[0.1] bg-[#0c1322] flex flex-col items-center justify-center">
                    <button
                      type="button"
                      onClick={() => setQuestionImage(null)}
                      title="Remove image"
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <img src={questionImage} alt="Question Statement" className="max-h-48 object-contain rounded-lg" />
                    <span className="text-[10px] text-slate-400 font-mono mt-2">Diagram Image Uploaded</span>
                  </div>
                ) : (
                  <div className="h-full min-h-[140px] rounded-2xl border border-white/[0.06] bg-black/20 flex flex-col items-center justify-center text-slate-500 text-xs">
                    <span>No image uploaded yet</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODE E: TEXT + IMAGE (Reference Image 5) */}
          {contentMode === "mixed" && (
            <div className="space-y-3">
              <div className="space-y-0 rounded-xl overflow-hidden border border-white/[0.1] focus-within:border-purple-500 transition-colors">
                <RichTextToolbar onInsertSyntax={handleInsertStatementSyntax} />
                <textarea
                  ref={statementTextareaRef}
                  value={questionText}
                  onChange={e => setQuestionText(e.target.value)}
                  placeholder="Refer to the following diagram of a flower and identify the part marked 'B'..."
                  rows={3}
                  className="w-full resize-none p-3.5 text-xs sm:text-sm bg-[#0a101f] text-white placeholder:text-slate-500 focus:outline-none transition-all font-medium leading-relaxed"
                />
              </div>

              {/* Dual image control below statement */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {questionImage ? (
                  <ImageUploader
                    imageUrl={questionImage}
                    onUpload={(url, mediaId) => setQuestionImage(url, mediaId)}
                    onClear={() => setQuestionImage(null)}
                    context="statement"
                  />
                ) : (
                  <ImageUploader
                    imageUrl={null}
                    onUpload={(url, mediaId) => setQuestionImage(url, mediaId)}
                    onClear={() => setQuestionImage(null)}
                    hint="Upload Statement Image"
                    compact
                    context="statement"
                  />
                )}
                <div className="p-3 rounded-2xl border border-dashed border-white/[0.1] bg-[#0b1120] flex items-center justify-center text-center">
                  <span className="text-[11px] text-slate-400">
                    JPG, PNG, WEBP (Max 15MB)
                  </span>
                </div>
              </div>
            </div>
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
        </section>

        {/* ── 2. Answer Options (2×2 Grid) ─────────────────────────────── */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-purple-400" />
              <span className="text-[11px] font-black text-slate-200 uppercase tracking-widest">
                Answer Options (Single Correct MCQ)
              </span>
              <span className="text-[9px] text-rose-400 font-bold">*</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-400 hidden sm:inline">
                Click any option or checkmark to select correct answer
              </span>
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                <span>Correct:</span>
                {options.map(opt => (
                  <button
                    key={opt.option_key}
                    type="button"
                    onClick={() => handleCorrectOptionSelect(opt.option_key)}
                    className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center transition-all cursor-pointer ${
                      opt.is_correct
                        ? "bg-emerald-500 text-white shadow-sm"
                        : "bg-white/[0.06] text-slate-400 hover:text-white"
                    }`}
                  >
                    {opt.option_key}
                  </button>
                ))}
              </div>
            </div>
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
                  className={`group relative flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all duration-200 ${
                    isCorrect
                      ? "border-purple-500/80 bg-[#161c33] ring-1 ring-purple-500/40 text-white shadow-lg shadow-purple-500/10"
                      : hasError
                        ? "border-rose-500/60 bg-rose-500/[0.04]"
                        : "border-white/[0.08] bg-[#0c1322] hover:border-white/[0.18]"
                  }`}
                >
                  {/* Option Badge A, B, C, D */}
                  <span className={`shrink-0 w-8 h-8 rounded-xl text-xs font-black flex items-center justify-center border select-none transition-all ${
                    isCorrect
                      ? "bg-purple-600 text-white border-purple-400 shadow-md shadow-purple-500/30"
                      : `${optStyle.bg} ${optStyle.text} ${optStyle.border}`
                  }`}>
                    {opt.option_key}
                  </span>

                  {/* Input area */}
                  <div className="flex-1 min-w-0" onClick={e => e.stopPropagation()}>
                    {/* TEXT INPUT in Text Only and Text+Image */}
                    {(contentMode === "text" || contentMode === "mixed") && (
                      <input
                        type="text"
                        value={opt.option_text}
                        onChange={e => handleOptionTextChange(opt.option_key, e.target.value)}
                        placeholder={`Option ${opt.option_key} text...`}
                        className="w-full h-9 px-3 bg-transparent border-0 text-xs font-medium text-white placeholder:text-slate-500 focus:outline-none"
                      />
                    )}

                    {/* IMAGE UPLOAD in Image Only */}
                    {contentMode === "image" && (
                      <div>
                        {opt.option_image_url ? (
                          <div className="flex items-center justify-between p-1">
                            <img src={opt.option_image_url} alt={`Option ${opt.option_key}`} className="h-8 object-contain rounded" />
                            <button
                              type="button"
                              onClick={() => handleOptionImageChange(opt.option_key, null, null)}
                              className="text-rose-400 p-1 hover:bg-rose-500/10 rounded"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-dashed border-white/[0.1] hover:border-purple-400 text-slate-400 hover:text-purple-300 text-[11px] font-semibold cursor-pointer">
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>Upload Option {opt.option_key} Image</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                if (!f) return;
                                try {
                                  const res = await uploadQuestionImage(f, "option");
                                  handleOptionImageChange(opt.option_key, res.url, res.id);
                                  toast.success(`Option ${opt.option_key} image uploaded.`);
                                } catch (err: any) {
                                  toast.error(err?.message || "Upload failed");
                                }
                              }}
                            />
                          </label>
                        )}
                      </div>
                    )}

                    {/* OPTIONAL IMAGE ATTACH in Text+Image Mode */}
                    {contentMode === "mixed" && opt.option_image_url && (
                      <div className="flex items-center gap-2 pt-1">
                        <img src={opt.option_image_url} alt="Option thumbnail" className="h-6 w-8 object-contain rounded bg-black/40" />
                        <button
                          type="button"
                          onClick={() => handleOptionImageChange(opt.option_key, null, null)}
                          className="text-rose-400 text-[10px] hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Actions (for mixed mode: attach image or trash) */}
                  {contentMode === "mixed" && !opt.option_image_url && (
                    <label 
                      onClick={e => e.stopPropagation()}
                      title="Attach option image"
                      className="p-1.5 text-slate-400 hover:text-white cursor-pointer rounded-lg hover:bg-white/[0.06]"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          try {
                            const res = await uploadQuestionImage(f, "option");
                            handleOptionImageChange(opt.option_key, res.url, res.id);
                            toast.success(`Option ${opt.option_key} image attached.`);
                          } catch (err: any) {
                            toast.error(err?.message || "Upload failed");
                          }
                        }}
                      />
                    </label>
                  )}

                  {/* Correct Answer Selection Toggle */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCorrectOptionSelect(opt.option_key);
                    }}
                    title={isCorrect ? "Correct answer selected" : "Click to mark as correct answer"}
                    className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      isCorrect
                        ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/30"
                        : "border-2 border-slate-600 hover:border-slate-400"
                    }`}
                  >
                    {isCorrect && <Check className="w-3.5 h-3.5 stroke-[3]" />}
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
        </section>

        {/* ── 3. Step-by-Step Explanation Section ──────────────────────── */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-[11px] font-black text-slate-200 uppercase tracking-widest">
              Step-by-Step Explanation
            </span>
            <span className="text-[9px] text-slate-400 font-semibold px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.06] uppercase tracking-wider">
              Optional
            </span>
          </div>

          <div className="space-y-0 rounded-xl overflow-hidden border border-white/[0.1] focus-within:border-purple-500 transition-colors">
            <RichTextToolbar onInsertSyntax={handleInsertExplanationSyntax} />
            <div className="flex flex-col sm:flex-row items-stretch bg-[#0a101f]">
              <textarea
                ref={explanationTextareaRef}
                value={explanationText}
                onChange={e => setExplanationText(e.target.value)}
                placeholder="Explain the detailed solution and conceptual steps behind the correct answer..."
                rows={3}
                className="flex-1 resize-none p-3.5 text-xs sm:text-sm bg-transparent text-white placeholder:text-slate-500 focus:outline-none transition-all font-medium leading-relaxed"
              />
              {explanationImage && (
                <div className="p-3 border-t sm:border-t-0 sm:border-l border-white/[0.08] flex items-center gap-2 shrink-0 bg-[#0d1424]">
                  <img src={explanationImage} alt="Explanation diagram" className="h-12 w-16 object-contain rounded bg-black/40" />
                  <button
                    type="button"
                    onClick={() => setExplanationImage(null)}
                    className="p-1 text-rose-400 hover:bg-rose-500/10 rounded"
                    title="Remove explanation image"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ── 4. Footer Actions (Matching Reference Image 1, 4, 5) ──────── */}
        <div className="pt-4 border-t border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl border border-white/[0.12] bg-[#121c33] hover:bg-[#1a2847] text-slate-300 hover:text-white text-xs font-bold uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <X className="w-4 h-4" />
            <span>Discard</span>
          </button>

          <button
            type="button"
            onClick={onSubmit}
            disabled={isSubmitting}
            className="w-full sm:w-auto px-8 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold uppercase tracking-wider shadow-lg shadow-purple-600/30 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Question...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Create Question</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
}
