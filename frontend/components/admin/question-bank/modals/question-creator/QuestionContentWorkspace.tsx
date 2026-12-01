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
  FileText,
  Trash2,
  Eye,
  RefreshCw,
  FolderOpen,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import {
  uploadQuestionImage,
  formatBytes,
  UploadProgressInfo,
} from "@/lib/services/media.service";
import RichTextToolbar from "./RichTextToolbar";
import QuestionImage from "../../QuestionImage";

export type ContentMode = "text" | "image" | "mixed";
export type ImageUploadLifecycleState =
  | "idle"
  | "validating"
  | "uploading"
  | "success"
  | "error";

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
  questionImageMediaId?: string | null;
  setQuestionImage: (v: string | null, mediaId?: string) => void;
  options: QuestionOption[];
  handleOptionTextChange: (key: string, text: string) => void;
  handleOptionImageChange: (key: string, url: string | null, mediaId?: string | null) => void;
  handleCorrectOptionSelect: (key: string) => void;
  explanationText: string;
  setExplanationText: (v: string) => void;
  explanationImage: string | null;
  explanationImageMediaId?: string | null;
  setExplanationImage: (v: string | null, mediaId?: string) => void;
  questionId?: string;
  onUploadingChange?: (isUploading: boolean) => void;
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

export interface UploaderProps {
  imageUrl: string | null;
  mediaId?: string | null;
  questionId?: string;
  onUpload: (url: string, mediaId?: string) => void;
  onClear: () => void;
  onUploadStateChange?: (uploading: boolean) => void;
  hint?: string;
  compact?: boolean;
  inline?: boolean;
  context?: "statement" | "option" | "explanation";
  layout?: "split" | "standalone" | "inline";
}

export function ImageUploader({
  imageUrl,
  mediaId,
  questionId,
  onUpload,
  onClear,
  onUploadStateChange,
  hint = "Drag & drop an image here or click to browse",
  compact = false,
  inline = false,
  context = "statement",
}: UploaderProps) {
  const [drag, setDrag] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<ImageUploadLifecycleState>(
    imageUrl ? "success" : "idle"
  );
  const [currentFileName, setCurrentFileName] = useState<string>("diagram");
  const [currentFileSize, setCurrentFileSize] = useState<number>(0);
  const [progressInfo, setProgressInfo] = useState<UploadProgressInfo | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const lastFileRef = useRef<File | null>(null);
  const uploadingRef = useRef(false);

  const processUpload = async (file: File) => {
    if (uploadingRef.current) {
      return;
    }

    lastFileRef.current = file;
    setCurrentFileName(file.name);
    setCurrentFileSize(file.size);
    setLastError(null);
    setUploadStatus("validating");

    if (!file.type.startsWith("image/")) {
      const errMsg = "Only valid image files (JPG, PNG, WebP, GIF) are accepted.";
      setLastError(errMsg);
      setUploadStatus("error");
      toast.error(errMsg);
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      const errMsg = "Image file is too large (maximum 15 MB before compression).";
      setLastError(errMsg);
      setUploadStatus("error");
      toast.error(errMsg);
      return;
    }

    uploadingRef.current = true;
    onUploadStateChange?.(true);
    setUploadStatus("uploading");

    try {
      const result = await uploadQuestionImage(
        file,
        context,
        (info) => setProgressInfo(info),
        questionId
      );

      if (!result?.url || !result?.id) {
        throw new Error("Server did not return a confirmed image preview.");
      }

      onUpload(result.url, result.id);
      setCurrentFileSize(result.fileSize || file.size);
      setUploadStatus("success");
      toast.success(
        `Image uploaded successfully (${formatBytes(result.fileSize || file.size)}).`
      );
    } catch (err: any) {
      console.error("[ImageUploader] Upload failed:", err?.message || "Upload error");
      const msg = err?.message || "Image upload failed. Please retry.";
      setLastError(msg);
      setUploadStatus("error");
      toast.error(msg);
    } finally {
      uploadingRef.current = false;
      onUploadStateChange?.(false);
      setProgressInfo(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (replaceInputRef.current) replaceInputRef.current.value = "";
    }
  };

  const handleRetry = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (lastFileRef.current) {
      void processUpload(lastFileRef.current);
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    setLastError(null);
    setUploadStatus("idle");
    lastFileRef.current = null;
    onClear();
  };

  if (uploadStatus === "uploading") {
    const percent = progressInfo?.progressPercent || 25;
    const stageMessage = progressInfo?.message || "Uploading image...";

    return (
      <div
        className={`w-full flex flex-col items-center justify-center rounded-2xl border border-violet-300 dark:border-violet-500/40 bg-violet-50 dark:bg-violet-950/20 ${
          inline ? "p-2.5" : "p-4"
        }`}
      >
        <div className="flex items-center gap-2 mb-1.5">
          <Loader2 className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 animate-spin shrink-0" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">
            {stageMessage}
          </span>
        </div>
        <p className="text-[11px] font-mono text-violet-700 dark:text-violet-200 mb-1.5 truncate max-w-full">
          {currentFileName}
        </p>
        <div className="w-full max-w-sm bg-slate-200 dark:bg-white/10 rounded-full h-1.5 overflow-hidden mb-1">
          <motion.div
            className="bg-violet-600 h-full rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${percent}%` }}
            transition={{ ease: "easeOut" }}
          />
        </div>
        <div className="flex items-center justify-between w-full max-w-sm text-[10px] text-violet-700 dark:text-violet-300 font-mono tabular-nums">
          <span>{formatBytes(currentFileSize)}</span>
          <span className="font-bold">{percent}%</span>
        </div>
      </div>
    );
  }

  if (imageUrl && uploadStatus !== "error") {
    return (
      <>
        <div
          className={`flex items-center justify-between border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d1527] gap-2.5 ${
            inline ? "p-2 rounded-xl" : "p-3 rounded-2xl"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              onClick={() => setPreviewModalOpen(true)}
              className={`${
                inline ? "w-11 h-9 rounded-lg" : "w-16 h-12 rounded-xl"
              } bg-white dark:bg-[#0a1020] border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:border-violet-500 transition-colors`}
            >
              <QuestionImage
                src={imageUrl}
                mediaId={mediaId}
                alt="Uploaded diagram"
                compact={inline || compact}
                className="w-full h-full object-contain"
                onResolvedUrl={(freshUrl) => onUpload(freshUrl, mediaId || undefined)}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-[140px] sm:max-w-[220px]">
                  {currentFileName}
                </p>
                {uploadStatus === "success" && currentFileSize > 0 && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold shrink-0">
                    <CheckCircle2 className="w-2.5 h-2.5" />
                    Uploaded
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                {currentFileSize > 0 ? formatBytes(currentFileSize) : "Saved media"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewModalOpen(true)}
              title="Preview Image"
              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <label
              title="Replace Image"
              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <input
                ref={replaceInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && void processUpload(e.target.files[0])}
              />
            </label>
            <button
              type="button"
              onClick={handleRemove}
              title="Remove Image"
              className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <AnimatePresence>
          {previewModalOpen && (
            <div
              onClick={() => setPreviewModalOpen(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 cursor-pointer"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                onClick={(e) => e.stopPropagation()}
                className="relative max-w-3xl max-h-[85vh] bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-2xl p-2 overflow-hidden shadow-2xl cursor-default"
              >
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(false)}
                  aria-label="Close diagram preview"
                  className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/65 text-white hover:bg-black transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
                <QuestionImage
                  src={imageUrl}
                  mediaId={mediaId}
                  alt="Full diagram"
                  className="max-w-full max-h-[80vh] object-contain rounded-xl"
                  onResolvedUrl={(freshUrl) => onUpload(freshUrl, mediaId || undefined)}
                />
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </>
    );
  }

  if (inline) {
    return (
      <div className="flex flex-col gap-1.5 w-full">
        <div
          onClick={() => fileInputRef.current?.click()}
          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-dashed transition-colors cursor-pointer select-none ${
            uploadStatus === "error" || lastError
              ? "border-rose-400 dark:border-rose-500/50 bg-rose-50/70 dark:bg-rose-500/[0.06]"
              : "border-slate-300 dark:border-slate-700 hover:border-violet-400 text-slate-600 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-900/40"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && void processUpload(e.target.files[0])}
          />
          <div className="flex items-center gap-2 min-w-0">
            <ImageIcon className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
            <span className="text-[11px] font-semibold truncate">{hint}</span>
          </div>
          <span className="text-[10px] font-medium text-violet-600 dark:text-violet-400 shrink-0">
            Browse
          </span>
        </div>

        {(uploadStatus === "error" || lastError) && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-[11px] text-rose-700 dark:text-rose-300">
            <span className="truncate">{lastError || "Upload failed."}</span>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-semibold shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              Retry
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5 w-full">
      <div
        onDragEnter={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (e.dataTransfer.files[0]) void processUpload(e.dataTransfer.files[0]);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border-2 border-dashed transition-colors cursor-pointer select-none ${
          drag
            ? "border-violet-500 bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300"
            : lastError
            ? "border-rose-400 dark:border-rose-500/50 bg-rose-50 dark:bg-rose-500/[0.04]"
            : "border-slate-300 dark:border-slate-700 hover:border-violet-400 dark:hover:border-violet-500/60 bg-slate-50/70 dark:bg-slate-900/40"
        } ${compact ? "min-h-[90px] py-3" : "min-h-[140px]"}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && void processUpload(e.target.files[0])}
        />

        <div className="w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
          <ImageIcon className="w-5 h-5" />
        </div>

        <div className="text-center">
          <p className="text-xs font-semibold text-slate-900 dark:text-white">
            {context === "statement" ? "Upload Question Image" : hint}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Drag &amp; drop an image here or click to browse
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            fileInputRef.current?.click();
          }}
          className="mt-1 px-4 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Choose Image</span>
        </button>
      </div>

      {lastError && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-xs text-rose-700 dark:text-rose-300">
          <span className="font-medium truncate">{lastError}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Retry
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const OPTION_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  A: {
    bg: "bg-violet-500/10",
    text: "text-violet-700 dark:text-violet-300",
    border: "border-violet-500/30",
  },
  B: {
    bg: "bg-sky-500/10",
    text: "text-sky-700 dark:text-sky-300",
    border: "border-sky-500/30",
  },
  C: {
    bg: "bg-amber-500/10",
    text: "text-amber-700 dark:text-amber-300",
    border: "border-amber-500/30",
  },
  D: {
    bg: "bg-indigo-500/10",
    text: "text-indigo-700 dark:text-indigo-300",
    border: "border-indigo-500/30",
  },
};

export default function QuestionContentWorkspace({
  contentMode,
  setContentMode,
  questionText,
  setQuestionText,
  questionImage,
  questionImageMediaId,
  setQuestionImage,
  options,
  handleOptionTextChange,
  handleOptionImageChange,
  handleCorrectOptionSelect,
  explanationText,
  setExplanationText,
  explanationImage,
  explanationImageMediaId,
  setExplanationImage,
  questionId,
  onUploadingChange,
  errors,
  hasAttemptedSubmit,
  onClose,
  onSubmit,
  onCancel,
  isSubmitting,
  mode,
  showCloseButton = false,
}: QuestionContentWorkspaceProps) {
  const statementTextareaRef = useRef<HTMLTextAreaElement>(null);
  const explanationTextareaRef = useRef<HTMLTextAreaElement>(null);
  const activeUploadsRef = useRef(0);
  const [hasActiveUploads, setHasActiveUploads] = useState(false);

  const handleSlotUploadStateChange = (isSlotUploading: boolean) => {
    activeUploadsRef.current = Math.max(0, activeUploadsRef.current + (isSlotUploading ? 1 : -1));
    const anyUploading = activeUploadsRef.current > 0;
    setHasActiveUploads(anyUploading);
    onUploadingChange?.(anyUploading);
  };

  const handleInsertStatementSyntax = (
    prefix: string,
    suffix: string = "",
    defaultText: string = ""
  ) => {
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

  const handleInsertExplanationSyntax = (
    prefix: string,
    suffix: string = "",
    defaultText: string = ""
  ) => {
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
    <div className="w-full text-slate-900 dark:text-slate-100">
      <div className="p-4 sm:p-6 space-y-6 max-w-[1000px] mx-auto">
        {/* Content Format Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2 shrink-0">
              <FileText className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                Content Format
              </span>
            </div>
            <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 gap-1">
              {(["text", "image", "mixed"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setContentMode(m)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    contentMode === m
                      ? "bg-violet-600 text-white"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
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
              className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-colors cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* 1. Question Statement Section */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Pencil className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                {contentMode === "image" ? "Question Statement (Image)" : "Question Statement"}
              </span>
              <span className="text-xs text-rose-500 font-bold">*</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              {contentMode === "image"
                ? "Upload diagram image (Max 15MB)"
                : "Supports formulas ($...$) and subscripts"}
            </span>
          </div>

          {contentMode === "text" && (
            <div className="space-y-0 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 focus-within:border-violet-500 transition-colors">
              <RichTextToolbar onInsertSyntax={handleInsertStatementSyntax} />
              <textarea
                ref={statementTextareaRef}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="Enter question statement here... e.g. 'Calculate the electric field at distance r...'"
                rows={5}
                className={`w-full resize-none p-3.5 text-xs sm:text-sm bg-white dark:bg-[#0a101f] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none leading-relaxed ${
                  hasAttemptedSubmit && errors.questionText ? "bg-rose-50/40 dark:bg-rose-500/[0.03]" : ""
                }`}
              />
            </div>
          )}

          {contentMode === "image" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ImageUploader
                imageUrl={questionImage}
                mediaId={questionImageMediaId}
                questionId={questionId}
                onUpload={(url, mediaId) => setQuestionImage(url, mediaId)}
                onClear={() => setQuestionImage(null)}
                onUploadStateChange={handleSlotUploadStateChange}
                hint="Drag & drop an image here or click to browse"
                context="statement"
              />
              <div className="flex flex-col justify-center">
                {questionImage ? (
                  <div className="relative p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0d1527] flex flex-col items-center justify-center">
                    <button
                      type="button"
                      onClick={() => setQuestionImage(null)}
                      title="Remove image"
                      className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-black/60 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <QuestionImage
                      src={questionImage}
                      mediaId={questionImageMediaId}
                      alt="Question Statement"
                      className="max-h-48 object-contain rounded-lg"
                      onResolvedUrl={(freshUrl) =>
                        setQuestionImage(freshUrl, questionImageMediaId || undefined)
                      }
                    />
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-2">
                      Diagram Preview Ready
                    </span>
                  </div>
                ) : (
                  <div className="h-full min-h-[140px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/30 flex flex-col items-center justify-center text-slate-400 text-xs">
                    <span>No image uploaded yet</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {contentMode === "mixed" && (
            <div className="space-y-3">
              <div className="space-y-0 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 focus-within:border-violet-500 transition-colors">
                <RichTextToolbar onInsertSyntax={handleInsertStatementSyntax} />
                <textarea
                  ref={statementTextareaRef}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="Refer to the diagram and answer..."
                  rows={3}
                  className="w-full resize-none p-3.5 text-xs sm:text-sm bg-white dark:bg-[#0a101f] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <ImageUploader
                  imageUrl={questionImage}
                  mediaId={questionImageMediaId}
                  questionId={questionId}
                  onUpload={(url, mediaId) => setQuestionImage(url, mediaId)}
                  onClear={() => setQuestionImage(null)}
                  onUploadStateChange={handleSlotUploadStateChange}
                  hint="Upload Statement Image"
                  compact
                  context="statement"
                />
                <div className="p-3 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-[#0b1120] flex items-center justify-center text-center">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    JPG, PNG, WEBP (Max 15MB)
                  </span>
                </div>
              </div>
            </div>
          )}

          {hasAttemptedSubmit && errors.questionText && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> {errors.questionText}
            </p>
          )}
          {hasAttemptedSubmit && errors.questionImage && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> {errors.questionImage}
            </p>
          )}
        </section>

        {/* 2. Answer Options */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                Answer Options (Single Correct MCQ)
              </span>
              <span className="text-xs text-rose-500 font-bold">*</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
                Click any card or badge to mark correct answer
              </span>
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span>Correct:</span>
                {options.map((opt) => (
                  <button
                    key={opt.option_key}
                    type="button"
                    onClick={() => handleCorrectOptionSelect(opt.option_key)}
                    className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center transition-colors cursor-pointer ${
                      opt.is_correct
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    {opt.option_key}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {options.map((opt) => {
              const isCorrect = opt.is_correct;
              const hasError = hasAttemptedSubmit && errors[`option_${opt.option_key}`];
              const optStyle = OPTION_COLORS[opt.option_key] || OPTION_COLORS.A;

              return (
                <div
                  key={opt.option_key}
                  onClick={() => handleCorrectOptionSelect(opt.option_key)}
                  className={`group relative flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-colors ${
                    isCorrect
                      ? "border-violet-500 bg-violet-50/70 dark:bg-[#161c33] ring-1 ring-violet-500/30 text-slate-900 dark:text-white"
                      : hasError
                      ? "border-rose-400 bg-rose-50/70 dark:bg-rose-500/[0.04]"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1527] hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <span
                    className={`shrink-0 w-8 h-8 rounded-xl text-xs font-bold flex items-center justify-center border select-none transition-colors ${
                      isCorrect
                        ? "bg-violet-600 text-white border-violet-500"
                        : `${optStyle.bg} ${optStyle.text} ${optStyle.border}`
                    }`}
                  >
                    {opt.option_key}
                  </span>

                  <div className="flex-1 min-w-0 space-y-1.5" onClick={(e) => e.stopPropagation()}>
                    {(contentMode === "text" || contentMode === "mixed") && (
                      <input
                        type="text"
                        value={opt.option_text}
                        onChange={(e) => handleOptionTextChange(opt.option_key, e.target.value)}
                        placeholder={`Option ${opt.option_key} text...`}
                        className="w-full h-9 px-2 bg-transparent border-0 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                      />
                    )}

                    {(contentMode === "image" || contentMode === "mixed") && (
                      <ImageUploader
                        inline
                        compact
                        context="option"
                        imageUrl={opt.option_image_url || null}
                        mediaId={opt.media_id || null}
                        questionId={questionId}
                        hint={
                          contentMode === "image"
                            ? `Upload Option ${opt.option_key} Image`
                            : `Attach Option ${opt.option_key} Image (Optional)`
                        }
                        onUpload={(url, mediaId) =>
                          handleOptionImageChange(opt.option_key, url, mediaId ?? null)
                        }
                        onClear={() => handleOptionImageChange(opt.option_key, null, null)}
                        onUploadStateChange={handleSlotUploadStateChange}
                      />
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCorrectOptionSelect(opt.option_key);
                    }}
                    title={
                      isCorrect ? "Correct answer selected" : "Click to mark as correct answer"
                    }
                    className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      isCorrect
                        ? "bg-emerald-600 text-white"
                        : "border-2 border-slate-300 dark:border-slate-600 hover:border-slate-500"
                    }`}
                  >
                    {isCorrect && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </button>
                </div>
              );
            })}
          </div>

          {hasAttemptedSubmit && errors.correctAnswer && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1 pt-0.5">
              <AlertCircle className="w-3 h-3" /> {errors.correctAnswer}
            </p>
          )}
        </section>

        {/* 3. Step-by-Step Explanation */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
              Step-by-Step Explanation
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              Optional
            </span>
          </div>

          <div className="space-y-0 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 focus-within:border-violet-500 transition-colors">
            <RichTextToolbar onInsertSyntax={handleInsertExplanationSyntax} />
            <div className="bg-white dark:bg-[#0a101f]">
              <textarea
                ref={explanationTextareaRef}
                value={explanationText}
                onChange={(e) => setExplanationText(e.target.value)}
                placeholder="Explain the detailed solution and conceptual steps behind the correct answer..."
                rows={3}
                className="w-full resize-none p-3.5 text-xs sm:text-sm bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none leading-relaxed"
              />
              <div className="px-3 pb-3 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                <ImageUploader
                  inline
                  compact
                  context="explanation"
                  imageUrl={explanationImage}
                  mediaId={explanationImageMediaId}
                  questionId={questionId}
                  onUpload={(url, mediaId) => setExplanationImage(url, mediaId)}
                  onClear={() => setExplanationImage(null)}
                  onUploadStateChange={handleSlotUploadStateChange}
                  hint="Attach Explanation Diagram (Optional)"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 4. Footer Actions */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <X className="w-4 h-4" />
            <span>Discard</span>
          </button>

          <button
            type="button"
            onClick={onSubmit}
            disabled={isSubmitting || hasActiveUploads}
            className="w-full sm:w-auto px-8 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {hasActiveUploads ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Waiting for Image Upload...</span>
              </>
            ) : isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Question...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>{mode === "edit" ? "Save Changes" : "Create Question"}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
