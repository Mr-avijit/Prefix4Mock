"use client";

import React, { useRef, useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Quote,
  Heading,
  Link,
  UploadCloud,
  FileText,
  File,
  X,
  CheckCircle2,
  AlertCircle,
  Paperclip,
} from "lucide-react";

interface Step1ContentProps {
  title: string;
  setTitle: (v: string) => void;
  content: string;
  setContent: (v: string) => void;
  attachments: { file_name: string; file_path: string; file_type: string; file_size: number }[];
  setAttachments: React.Dispatch<
    React.SetStateAction<{ file_name: string; file_path: string; file_type: string; file_size: number }[]>
  >;
  errors: Record<string, string>;
}

export default function Step1Content({
  title,
  setTitle,
  content,
  setContent,
  attachments,
  setAttachments,
  errors,
}: Step1ContentProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Formatting helpers for rich content editor
  const applyFormat = (command: string, value: string | undefined = undefined) => {
    document.execCommand(command, false, value);
    if (editorRef.current) {
      setContent(editorRef.current.innerHTML);
    }
  };

  const handleLinkPrompt = () => {
    const url = prompt("Enter URL:", "https://");
    if (url) {
      applyFormat("createLink", url);
    }
  };

  // Handle file selection
  const handleFiles = (files: FileList | File[]) => {
    setUploadError(null);
    const validExtensions = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "zip", "png", "jpg", "jpeg", "webp"];
    const maxSizeBytes = 10 * 1024 * 1024; // 10MB limit

    const newAtts = [...attachments];

    Array.from(files).forEach((file) => {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      if (!validExtensions.includes(ext)) {
        setUploadError(`Unsupported file format: .${ext}. Allowed: PDF, DOCX, XLSX, PPTX, ZIP, Images.`);
        return;
      }

      if (file.size > maxSizeBytes) {
        setUploadError(`File ${file.name} exceeds 10MB size limit.`);
        return;
      }

      // Convert file to object preview URL or simulation path
      const fileUrl = URL.createObjectURL(file);
      newAtts.push({
        file_name: file.name,
        file_path: fileUrl,
        file_type: file.type || ext,
        file_size: file.size,
      });
    });

    setAttachments(newAtts);
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Title Field */}
      <div>
        <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-1.5">
          Announcement Title <span className="text-rose-500">*</span>
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Schedule for WBCS Prelims Mock Test 2026"
          className={`w-full px-3.5 py-2.5 text-xs font-semibold bg-white dark:bg-slate-900 border ${
            errors.title ? "border-rose-500" : "border-slate-200 dark:border-slate-800"
          } rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all`}
        />
        {errors.title && <p className="text-[11px] font-semibold text-rose-500 mt-1">{errors.title}</p>}
      </div>

      {/* Rich Text Editor Field */}
      <div>
        <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-1.5">
          Content Body <span className="text-rose-500">*</span>
        </label>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-1 p-1.5 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-t-xl">
          <button
            type="button"
            onClick={() => applyFormat("bold")}
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
            title="Bold"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyFormat("italic")}
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
            title="Italic"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyFormat("underline")}
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
            title="Underline"
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1" />
          <button
            type="button"
            onClick={() => applyFormat("formatBlock", "<h3>")}
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
            title="Heading"
          >
            <Heading className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyFormat("insertUnorderedList")}
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
            title="Bullet List"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyFormat("insertOrderedList")}
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
            title="Numbered List"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyFormat("formatBlock", "<blockquote>")}
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
            title="Quote"
          >
            <Quote className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleLinkPrompt}
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
            title="Insert Link"
          >
            <Link className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Editable Content Area */}
        <div
          ref={editorRef}
          contentEditable
          onInput={(e) => setContent(e.currentTarget.innerHTML)}
          dangerouslySetInnerHTML={{ __html: content }}
          className={`w-full min-h-[160px] p-3.5 text-xs bg-white dark:bg-slate-900 border-x border-b ${
            errors.content ? "border-rose-500" : "border-slate-200 dark:border-slate-800"
          } rounded-b-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 leading-relaxed`}
        />
        {errors.content && <p className="text-[11px] font-semibold text-rose-500 mt-1">{errors.content}</p>}
      </div>

      {/* Attachments Section */}
      <div>
        <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-1.5">
          Attachments (Optional)
        </label>

        {/* Drag & Drop Box */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`p-5 rounded-xl border-2 border-dashed transition-all text-center cursor-pointer ${
            dragOver
              ? "border-indigo-500 bg-indigo-500/10"
              : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 hover:bg-slate-100/60 dark:hover:bg-slate-800/40"
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => e.target.files && handleFiles(e.target.files)}
            multiple
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.png,.jpg,.jpeg,.webp"
            className="hidden"
          />
          <UploadCloud className="w-8 h-8 text-indigo-500 mx-auto mb-2" />
          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Click to browse or drag & drop files
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">
            Supported: PDF, DOC, DOCX, XLS, XLSX, PPT, ZIP, Images (Max 10MB per file)
          </p>
        </div>

        {uploadError && (
          <div className="flex items-center gap-1.5 mt-2 text-xs text-rose-600 dark:text-rose-400">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* Selected Attachments List */}
        {attachments.length > 0 && (
          <div className="mt-3 space-y-2">
            {attachments.map((att, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs"
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <Paperclip className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {att.file_name}
                  </span>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    ({(att.file_size / 1024).toFixed(1)} KB)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => removeAttachment(idx)}
                  className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
