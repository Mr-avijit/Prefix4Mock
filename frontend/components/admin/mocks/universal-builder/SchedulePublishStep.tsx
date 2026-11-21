"use client";

import React, { useState, useMemo, useRef } from "react";
import Image from "next/image";
import {
  Calendar,
  Clock,
  Timer,
  FileText,
  Type,
  Users,
  Languages as LanguagesIcon,
  BookOpen,
  GraduationCap,
  Trophy,
  BarChart2,
  Crosshair,
  ShieldAlert,
  MapPin,
  Lock,
  UploadCloud,
  Edit2,
  Check,
  AlertCircle,
  Sparkles,
  Zap,
  Save,
  Eye,
  ArrowLeft,
  Loader2,
  Info,
  Send,
  Rocket,
  ShieldCheck,
  KeyRound,
  X,
} from "lucide-react";
import {
  SessionConfigSummary,
  SessionScheduleConfig,
  BuilderMetadataOptions,
  TargetAudience,
  BuilderDifficulty,
} from "./types";

interface SchedulePublishStepProps {
  config: SessionConfigSummary;
  schedule: SessionScheduleConfig;
  metadata: BuilderMetadataOptions;
  selectedCount: number;
  totalMarks: number;
  role: "admin" | "expert";
  publishing: boolean;
  savingDraft: boolean;
  lastSavedAt: string | null;
  hasUnsavedChanges: boolean;
  onChangeConfig: (updater: (prev: SessionConfigSummary) => SessionConfigSummary) => void;
  onChangeSchedule: (updater: (prev: SessionScheduleConfig) => SessionScheduleConfig) => void;
  onBackToQuestions: () => void;
  onSaveDraft: () => Promise<void>;
  onPreviewSession: () => void;
  onPublish: () => Promise<void>;
  apiPrefix: string;
}

export default function SchedulePublishStep({
  config,
  schedule,
  metadata,
  selectedCount,
  totalMarks,
  role,
  publishing,
  savingDraft,
  lastSavedAt,
  hasUnsavedChanges,
  onChangeConfig,
  onChangeSchedule,
  onBackToQuestions,
  onSaveDraft,
  onPreviewSession,
  onPublish,
  apiPrefix,
}: SchedulePublishStepProps) {
  const isQuiz = config.sessionType === "quiz";
  const profileFileInputRef = useRef<HTMLInputElement>(null);
  const bannerFileInputRef = useRef<HTMLInputElement>(null);

  const [uploadingProfile, setUploadingProfile] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Compute calculated End Time in 12-hour format: e.g. "10:00" + 60m => "11:00 AM"
  const formattedEndTime = useMemo(() => {
    try {
      const raw = schedule.startTime || "10:00";
      const clean = raw.includes("T") ? raw.split("T")[1] : raw;
      const [hhStr, mmStr] = clean.split(":");
      let hh = parseInt(hhStr, 10);
      let mm = parseInt(mmStr, 10);
      if (isNaN(hh) || isNaN(mm)) return "11:00 AM";

      const totalMinutes = hh * 60 + mm + (Number(config.durationMins) || 60);
      const endHh24 = Math.floor(totalMinutes / 60) % 24;
      const endMm = totalMinutes % 60;

      const period = endHh24 >= 12 ? "PM" : "AM";
      const endHh12 = endHh24 % 12 === 0 ? 12 : endHh24 % 12;
      return `${String(endHh12).padStart(2, "0")}:${String(endMm).padStart(2, "0")} ${period}`;
    } catch {
      return "11:00 AM";
    }
  }, [schedule.startTime, config.durationMins]);

  // Compute total negative marks for the session summary tile
  const calculatedNegativeMarks = useMemo(() => {
    const negRate = parseFloat(config.negativeMarks || "0.33") || 0;
    const total = selectedCount * negRate;
    return total > 0 ? `-${total.toFixed(2)}` : "0.00";
  }, [selectedCount, config.negativeMarks]);

  // Handle client-side image selection & R2 upload
  const handleFileSelected = async (file: File, mediaType: "poster" | "banner") => {
    setUploadError(null);
    const isProfile = mediaType === "poster";
    const maxBytes = isProfile ? 2 * 1024 * 1024 : 5 * 1024 * 1024;
    const maxMb = isProfile ? "2 MB" : "5 MB";

    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      setUploadError(`Invalid format (${file.type}). Only JPG, PNG, and WebP are supported.`);
      return;
    }

    if (file.size > maxBytes) {
      setUploadError(`File exceeds maximum size of ${maxMb} (Selected: ${(file.size / (1024 * 1024)).toFixed(2)} MB).`);
      return;
    }

    if (isProfile) setUploadingProfile(true);
    else setUploadingBanner(true);

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const base64Data = (reader.result as string).split(",")[1];
          const res = await fetch(`${apiPrefix}/upload-media`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mediaType,
              fileName: file.name,
              mimeType: file.type,
              base64Data,
            }),
          });

          const json = await res.json();
          if (!res.ok || !json.success) {
            throw new Error(json.error || json.message || "Failed to upload to Cloudflare R2.");
          }

          const publicUrl = json.data?.publicUrl || json.publicUrl;
          if (isProfile) {
            onChangeSchedule((prev) => ({ ...prev, profileImageUrl: publicUrl }));
            onChangeConfig((prev) => ({ ...prev, profileImageUrl: publicUrl }));
          } else {
            onChangeSchedule((prev) => ({ ...prev, bannerImageUrl: publicUrl }));
            onChangeConfig((prev) => ({ ...prev, bannerImageUrl: publicUrl }));
          }
        } catch (uploadErr: any) {
          setUploadError(uploadErr.message || "Image upload failed.");
        } finally {
          if (isProfile) setUploadingProfile(false);
          else setUploadingBanner(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setUploadError(err.message || "Could not read image file.");
      if (isProfile) setUploadingProfile(false);
      else setUploadingBanner(false);
    }
  };

  const handleDrop = (e: React.DragEvent, mediaType: "poster" | "banner") => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0], mediaType);
    }
  };

  return (
    <div className="space-y-4" data-testid="schedule-publish-step-root">
      {/* Upload Error Banner */}
      {uploadError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 flex items-start justify-between gap-3 text-xs text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{uploadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="p-1 text-rose-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main 2-Column Schedule & Summary Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* ════════════════ LEFT COLUMN: MAIN FORM ════════════════ */}
        <div className="xl:col-span-8 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-[#18233C] bg-white dark:bg-[#0D1528] p-4 sm:p-5 shadow-xs transition-colors space-y-5">
            {/* Form Card Header */}
            <div className="flex items-start gap-3.5 pb-4 border-b border-slate-200 dark:border-[#16213A]">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                  isQuiz
                    ? "bg-purple-500/15 border-purple-500/30 text-purple-600 dark:text-purple-400"
                    : "bg-blue-500/15 border-blue-500/30 text-blue-600 dark:text-blue-400"
                }`}
              >
                <Calendar className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  {isQuiz ? "Schedule Quiz Session" : "Schedule Mock Session"}
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#7E90B2] mt-0.5">
                  {isQuiz
                    ? "Set the final session details, venue location, and publishing options."
                    : "Set the final session details, schedule, and publishing options."}
                </p>
              </div>
            </div>

            {/* Row 1: Session Title & Read-only Session Type Badge */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
              <div className="md:col-span-9 space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Session Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  data-testid="session-title-input"
                  value={config.title}
                  onChange={(e) => onChangeConfig((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder={
                    isQuiz
                      ? "e.g. Geography Chapter-wise Quiz – Set 01"
                      : "e.g. Comprehensive Full-Length Mock Exam – Stage 1"
                  }
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/40 transition-colors"
                />
              </div>

              <div className="md:col-span-3 space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Session Type
                </label>
                <div
                  className={`h-10 px-3.5 rounded-xl border flex items-center gap-2 font-semibold text-xs tracking-wide select-none ${
                    isQuiz
                      ? "bg-[#281845]/90 border-purple-500/40 text-purple-300"
                      : "bg-[#0E2045]/90 border-blue-500/40 text-blue-300"
                  }`}
                >
                  {isQuiz ? <Zap className="w-3.5 h-3.5" /> : <BookOpen className="w-3.5 h-3.5" />}
                  <span>{isQuiz ? "Quiz Session" : "Mock Session"}</span>
                </div>
              </div>
            </div>

            {/* Row 2: Description / Instructions with Character Count */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-slate-700 dark:text-slate-200">
                  Description / Instructions
                </label>
                <span className="text-[11px] text-slate-500 dark:text-[#7E90B2] tabular-nums">
                  {config.instructions?.length || 0} / 500
                </span>
              </div>
              <textarea
                rows={3}
                maxLength={500}
                data-testid="session-instructions-textarea"
                value={config.instructions || ""}
                onChange={(e) => onChangeConfig((prev) => ({ ...prev, instructions: e.target.value }))}
                placeholder="A chapter-wise quiz on Geography for Class 10. Read all instructions carefully before starting the quiz."
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs resize-none focus:outline-none focus:ring-2 focus:ring-purple-500/40 transition-colors leading-relaxed"
              />
            </div>

            {/* Row 3: Image Uploads (Profile 1:1 + Banner Wide) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Profile Image (1:1) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Profile Image <span className="text-rose-500">*</span>{" "}
                  <span className="text-[11px] font-normal text-slate-500 dark:text-[#7E90B2]">(Square, 1:1)</span>
                </label>
                <div className="flex items-stretch gap-2.5">
                  {/* Thumbnail box */}
                  <div className="w-24 h-24 rounded-xl border border-slate-200 dark:border-[#1F2D4B] bg-slate-100 dark:bg-[#070D1A] relative shrink-0 overflow-hidden flex items-center justify-center group">
                    {schedule.profileImageUrl || config.profileImageUrl ? (
                      <img
                        src={(schedule.profileImageUrl || config.profileImageUrl)!}
                        alt="Profile Preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-400 dark:text-[#506385]">
                        <BookOpen className="w-6 h-6 opacity-60" />
                        <span className="text-[9px] mt-1 font-medium">No Image</span>
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label="Upload profile image"
                      onClick={() => profileFileInputRef.current?.click()}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/80 border border-white/20 text-white flex items-center justify-center hover:bg-purple-600 cursor-pointer transition-colors shadow-xs"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Dropzone */}
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDrop(e, "poster")}
                    onClick={() => profileFileInputRef.current?.click()}
                    className="flex-1 rounded-xl border-2 border-dashed border-slate-300 dark:border-[#1F2D4B] hover:border-purple-500/60 dark:hover:border-purple-500/60 bg-slate-50 dark:bg-[#091120] p-2.5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors group"
                  >
                    <input
                      type="file"
                      ref={profileFileInputRef}
                      className="hidden"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={(e) => e.target.files?.[0] && handleFileSelected(e.target.files[0], "poster")}
                    />
                    {uploadingProfile ? (
                      <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
                    ) : (
                      <UploadCloud className="w-5 h-5 text-purple-500 dark:text-purple-400 group-hover:scale-110 transition-transform mb-1" />
                    )}
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      Drag & drop image here
                    </p>
                    <p className="text-[10px] text-blue-500 dark:text-blue-400 underline">or click to browse</p>
                    <p className="text-[9px] text-slate-500 dark:text-[#64748B] mt-0.5">JPG, PNG, WebP (Max 2 MB)</p>
                  </div>
                </div>
              </div>

              {/* Banner Image (16:9 or 21:9) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Banner Image <span className="text-rose-500">*</span>{" "}
                  <span className="text-[11px] font-normal text-slate-500 dark:text-[#7E90B2]">(Wide, 16:9 or 21:9)</span>
                </label>
                <div className="flex items-stretch gap-2.5">
                  {/* Thumbnail box */}
                  <div className="w-32 h-24 rounded-xl border border-slate-200 dark:border-[#1F2D4B] bg-slate-100 dark:bg-[#070D1A] relative shrink-0 overflow-hidden flex items-center justify-center group">
                    {schedule.bannerImageUrl || config.bannerImageUrl ? (
                      <img
                        src={(schedule.bannerImageUrl || config.bannerImageUrl)!}
                        alt="Banner Preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-400 dark:text-[#506385]">
                        <Trophy className="w-6 h-6 opacity-60" />
                        <span className="text-[9px] mt-1 font-medium">No Banner</span>
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label="Upload banner image"
                      onClick={() => bannerFileInputRef.current?.click()}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/80 border border-white/20 text-white flex items-center justify-center hover:bg-purple-600 cursor-pointer transition-colors shadow-xs"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Dropzone */}
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDrop(e, "banner")}
                    onClick={() => bannerFileInputRef.current?.click()}
                    className="flex-1 rounded-xl border-2 border-dashed border-slate-300 dark:border-[#1F2D4B] hover:border-purple-500/60 dark:hover:border-purple-500/60 bg-slate-50 dark:bg-[#091120] p-2.5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors group"
                  >
                    <input
                      type="file"
                      ref={bannerFileInputRef}
                      className="hidden"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={(e) => e.target.files?.[0] && handleFileSelected(e.target.files[0], "banner")}
                    />
                    {uploadingBanner ? (
                      <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
                    ) : (
                      <UploadCloud className="w-5 h-5 text-purple-500 dark:text-purple-400 group-hover:scale-110 transition-transform mb-1" />
                    )}
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      Drag & drop image here
                    </p>
                    <p className="text-[10px] text-blue-500 dark:text-blue-400 underline">or click to browse</p>
                    <p className="text-[9px] text-slate-500 dark:text-[#64748B] mt-0.5">JPG, PNG, WebP (Max 5 MB)</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 4: Academic Configuration Grid (8 Fields) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t border-slate-200 dark:border-[#16213A]">
              {/* Target Audience */}
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Target Audience <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Users className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" />
                  <select
                    value={config.targetRole}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        targetRole: e.target.value as TargetAudience,
                      }))
                    }
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                  >
                    <option value="all">Student + Aspirant</option>
                    <option value="student">Student Only</option>
                    <option value="aspirant">Aspirant Only</option>
                  </select>
                </div>
              </div>

              {/* Language */}
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Language <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <LanguagesIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" />
                  <select
                    value={config.language}
                    onChange={(e) => onChangeConfig((prev) => ({ ...prev, language: e.target.value }))}
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                  >
                    <option value="Bengali">Bengali</option>
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                  </select>
                </div>
              </div>

              {/* Subject */}
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Subject <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <BookOpen className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" />
                  <select
                    value={config.subjectId}
                    onChange={(e) => {
                      const sel = metadata.subjects.find((s) => s.id === e.target.value);
                      onChangeConfig((prev) => ({
                        ...prev,
                        subjectId: e.target.value,
                        subject: sel?.name || prev.subject,
                      }));
                    }}
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                  >
                    <option value="">Select Subject</option>
                    {metadata.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Class Level */}
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Class Level <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <GraduationCap className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" />
                  <select
                    value={config.classId}
                    onChange={(e) => {
                      const sel = metadata.classes.find((c) => c.id === e.target.value);
                      onChangeConfig((prev) => ({
                        ...prev,
                        classId: e.target.value,
                        classLevel: sel?.name || prev.classLevel,
                      }));
                    }}
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                  >
                    <option value="">Select Class</option>
                    {metadata.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Exam Category */}
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Exam Category <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Trophy className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" />
                  <select
                    value={config.examCategoryId}
                    onChange={(e) => {
                      const sel = metadata.examCategories.find((cat) => cat.id === e.target.value);
                      onChangeConfig((prev) => ({
                        ...prev,
                        examCategoryId: e.target.value,
                        examCategory: sel?.name || prev.examCategory,
                      }));
                    }}
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                  >
                    <option value="">Select Category</option>
                    {metadata.examCategories.map((ec) => (
                      <option key={ec.id} value={ec.id}>
                        {ec.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Difficulty */}
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Difficulty
                </label>
                <div className="relative">
                  <BarChart2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" />
                  <select
                    value={config.difficulty}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        difficulty: e.target.value as BuilderDifficulty,
                      }))
                    }
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                    <option value="Mixed">Mixed</option>
                  </select>
                </div>
              </div>

              {/* Marks per Question */}
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Marks per Question <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Crosshair className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" />
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    value={config.marksPerQuestion}
                    onChange={(e) => onChangeConfig((prev) => ({ ...prev, marksPerQuestion: e.target.value }))}
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                  />
                </div>
              </div>

              {/* Negative Marks */}
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Negative Marks <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <ShieldAlert className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={config.negativeMarks}
                    onChange={(e) => onChangeConfig((prev) => ({ ...prev, negativeMarks: e.target.value }))}
                    className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Row 5: Schedule Sub-panel */}
            <div className="rounded-xl border border-slate-200 dark:border-[#1A2744] bg-slate-50/70 dark:bg-[#091122] p-4 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Calendar className="w-4 h-4 text-blue-500" />
                <span>Schedule</span>
              </div>

              {/* Sub-row 1: Date, Start Time, Duration, End Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Exam Date <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" />
                    <input
                      type="date"
                      data-testid="schedule-exam-date"
                      value={schedule.examDate}
                      onChange={(e) => onChangeSchedule((prev) => ({ ...prev, examDate: e.target.value }))}
                      className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Start Time <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" />
                    <input
                      type="time"
                      data-testid="schedule-start-time"
                      value={schedule.startTime}
                      onChange={(e) => onChangeSchedule((prev) => ({ ...prev, startTime: e.target.value }))}
                      className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Duration <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Timer className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" />
                    <select
                      value={config.durationMins}
                      onChange={(e) =>
                        onChangeConfig((prev) => ({
                          ...prev,
                          durationMins: parseInt(e.target.value, 10) || 60,
                        }))
                      }
                      className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                    >
                      <option value="15">15 Minutes</option>
                      <option value="30">30 Minutes</option>
                      <option value="45">45 Minutes</option>
                      <option value="60">60 Minutes</option>
                      <option value="90">90 Minutes</option>
                      <option value="120">120 Minutes</option>
                      <option value="180">180 Minutes</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    End Time
                  </label>
                  <div className="relative">
                    <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3 pointer-events-none" />
                    <input
                      type="text"
                      readOnly
                      value={formattedEndTime}
                      className="w-full h-9 pl-8 pr-8 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-slate-100 dark:bg-[#070D1A] text-slate-500 dark:text-slate-300 text-xs cursor-not-allowed select-none"
                    />
                    <Lock className="w-3 h-3 text-slate-400 absolute right-2.5 top-3 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Sub-row 2: QUIZ ONLY VENUE & REGISTRATION ROW */}
              {isQuiz && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-2 border-t border-slate-200/80 dark:border-[#15203A]">
                  <div className="sm:col-span-2 lg:col-span-5 space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Quiz Location (Venue) <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="w-3.5 h-3.5 text-purple-400 absolute left-2.5 top-3 pointer-events-none" />
                      <input
                        type="text"
                        data-testid="quiz-venue-input"
                        value={schedule.venue}
                        onChange={(e) => {
                          const val = e.target.value;
                          onChangeSchedule((prev) => ({ ...prev, venue: val }));
                          onChangeConfig((prev) => ({ ...prev, venue: val }));
                        }}
                        placeholder="e.g. Dhaka City College, Dhanmondi, Dhaka – 1205"
                        className="w-full h-9 pl-8 pr-3 rounded-lg border border-purple-500/30 dark:border-purple-500/40 bg-white dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-purple-500"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-3 space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Registration Start
                    </label>
                    <input
                      type="datetime-local"
                      value={schedule.registrationStart}
                      onChange={(e) => onChangeSchedule((prev) => ({ ...prev, registrationStart: e.target.value }))}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-3 space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Registration End
                    </label>
                    <input
                      type="datetime-local"
                      value={schedule.registrationEnd}
                      onChange={(e) => onChangeSchedule((prev) => ({ ...prev, registrationEnd: e.target.value }))}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-1 space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      Max Participants
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={schedule.maxParticipants}
                      onChange={(e) => onChangeSchedule((prev) => ({ ...prev, maxParticipants: e.target.value }))}
                      className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-[#1F2D4B] bg-white dark:bg-[#0B1221] text-slate-900 dark:text-white text-xs focus:outline-none text-center"
                    />
                  </div>
                </div>
              )}

              {/* QUIZ ONLY: Quiz Entry Key Information Card (Pre-publishing) */}
              {isQuiz && (
                <div
                  data-testid="quiz-entry-key-info-card"
                  className="rounded-xl border border-purple-500/30 bg-purple-500/5 dark:bg-[#1A1230]/70 p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          Quiz Entry Key
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-500/15 border border-purple-500/30 text-purple-600 dark:text-purple-300">
                          Automated Security
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#9A9EB8] mt-0.5 leading-relaxed">
                        A secure 4-character uppercase key will be generated for participants when this quiz session is published. You will be able to copy or regenerate it after publishing.
                      </p>
                    </div>
                  </div>
                  <div className="px-3 py-1.5 rounded-lg border border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300 text-[11px] font-semibold shrink-0 flex items-center gap-1.5 self-stretch sm:self-auto justify-center text-center">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Automatically generated after successful publishing</span>
                  </div>
                </div>
              )}

              {/* Sub-row 3: Result Visibility & Additional Options */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2 border-t border-slate-200/80 dark:border-[#15203A]">
                {/* Result Visibility */}
                <div className="md:col-span-6 space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Result Visibility
                  </label>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 dark:text-slate-300">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="result_visibility"
                        checked={schedule.resultVisibility === "immediately"}
                        onChange={() => onChangeSchedule((prev) => ({ ...prev, resultVisibility: "immediately" }))}
                        className="text-purple-600 focus:ring-purple-500"
                      />
                      <span>Immediately after submission</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="result_visibility"
                        checked={schedule.resultVisibility === "after_review"}
                        onChange={() => onChangeSchedule((prev) => ({ ...prev, resultVisibility: "after_review" }))}
                        className="text-purple-600 focus:ring-purple-500"
                      />
                      <span>After review</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="result_visibility"
                        checked={schedule.resultVisibility === "specific_date"}
                        onChange={() => onChangeSchedule((prev) => ({ ...prev, resultVisibility: "specific_date" }))}
                        className="text-purple-600 focus:ring-purple-500"
                      />
                      <span>On a specific date</span>
                    </label>
                  </div>
                </div>

                {/* Additional Options */}
                <div className="md:col-span-6 space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Additional Options
                  </label>
                  <div className="flex flex-col gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={schedule.showExplanation}
                        onChange={(e) => onChangeSchedule((prev) => ({ ...prev, showExplanation: e.target.checked }))}
                        className="rounded border-slate-400 text-purple-600 focus:ring-purple-500"
                      />
                      <span>Show question explanation after result</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={schedule.allowReattempt}
                        onChange={(e) => onChangeSchedule((prev) => ({ ...prev, allowReattempt: e.target.checked }))}
                        className="rounded border-slate-400 text-purple-600 focus:ring-purple-500"
                      />
                      <span>Allow re-attempt (as per policy)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={schedule.sendNotification}
                        onChange={(e) => onChangeSchedule((prev) => ({ ...prev, sendNotification: e.target.checked }))}
                        className="rounded border-slate-400 text-purple-600 focus:ring-purple-500"
                      />
                      <span>Send notification to eligible users</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ════════════════ RIGHT COLUMN: SUMMARY & PUBLISHING ════════════════ */}
        <div className="xl:col-span-4 space-y-4">
          {/* Card 1: Session Summary */}
          <div className="rounded-2xl border border-slate-200 dark:border-[#18233C] bg-white dark:bg-[#0D1528] p-4 sm:p-5 shadow-xs transition-colors space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                Session Summary
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase ${
                  isQuiz
                    ? "bg-purple-500/15 border border-purple-500/30 text-purple-400"
                    : "bg-blue-500/15 border border-blue-500/30 text-blue-400"
                }`}
              >
                {isQuiz ? "Quiz Session" : "Mock Session"}
              </span>
            </div>

            {/* Visual Thumbnail & Metadata Box */}
            <div className="rounded-xl border border-slate-200 dark:border-[#1A2744] bg-slate-50 dark:bg-[#070D1A] p-3 flex items-center gap-3">
              <div className="w-16 h-14 rounded-lg border border-slate-300 dark:border-[#1F2D4B] bg-[#0E172B] overflow-hidden shrink-0 flex items-center justify-center relative">
                {schedule.profileImageUrl || schedule.bannerImageUrl || config.profileImageUrl ? (
                  <img
                    src={(schedule.profileImageUrl || schedule.bannerImageUrl || config.profileImageUrl)!}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <BookOpen className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {config.title || (isQuiz ? "Untitled Quiz Session" : "Untitled Mock Session")}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-[#7E90B2] truncate">
                  {config.subject || "General"} • {config.classLevel || "All Classes"} • {config.examCategory || "SSC"}
                </p>
                <div>
                  <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-200 dark:bg-[#131F3A] text-slate-700 dark:text-slate-300">
                    Draft
                  </span>
                </div>
              </div>
            </div>

            {/* 4 Metric Tiles (2x2 Grid) */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Questions */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1A2744] bg-slate-50 dark:bg-[#070D1A] p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-[#7E90B2] text-[11px]">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Questions</span>
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {selectedCount}
                </div>
              </div>

              {/* Total Marks */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1A2744] bg-slate-50 dark:bg-[#070D1A] p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-[#7E90B2] text-[11px]">
                  <Type className="w-3.5 h-3.5" />
                  <span>Total Marks</span>
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {totalMarks.toFixed(2)}
                </div>
              </div>

              {/* Negative Marks */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1A2744] bg-slate-50 dark:bg-[#070D1A] p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-[#7E90B2] text-[11px]">
                  <Timer className="w-3.5 h-3.5" />
                  <span>Negative Marks</span>
                </div>
                <div className="text-lg font-bold text-rose-500 dark:text-rose-400 tabular-nums">
                  {calculatedNegativeMarks}
                </div>
              </div>

              {/* Duration */}
              <div className="rounded-xl border border-slate-200 dark:border-[#1A2744] bg-slate-50 dark:bg-[#070D1A] p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-[#7E90B2] text-[11px]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Duration</span>
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {config.durationMins} Minutes
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Publishing Options */}
          <div className="rounded-2xl border border-slate-200 dark:border-[#18233C] bg-white dark:bg-[#0D1528] p-4 sm:p-5 shadow-xs transition-colors space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-[#16213A]">
              <ShieldCheck className="w-4 h-4 text-purple-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                Publishing Options
              </h3>
            </div>

            {/* Radio Choices */}
            <div className="space-y-3">
              {/* Option 1: Direct Publish (Quiz/Admin Mock) OR Submit for Approval (Expert Mock) */}
              <label
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                  schedule.publishingAction !== "draft"
                    ? isQuiz
                      ? "border-purple-500/50 bg-purple-500/10"
                      : "border-blue-500/50 bg-blue-500/10"
                    : "border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#070D1A]"
                }`}
              >
                <input
                  type="radio"
                  name="publishing_action"
                  checked={schedule.publishingAction !== "draft"}
                  onChange={() => onChangeSchedule((prev) => ({ ...prev, publishingAction: "direct" }))}
                  className="mt-1 text-purple-600 focus:ring-purple-500"
                />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 dark:text-white">
                    {isQuiz ? (
                      <>
                        <Zap className="w-3.5 h-3.5 text-purple-400" />
                        <span>Publish Quiz (Direct)</span>
                      </>
                    ) : role === "expert" ? (
                      <>
                        <Send className="w-3.5 h-3.5 text-blue-400" />
                        <span>Submit for Approval</span>
                      </>
                    ) : (
                      <>
                        <Rocket className="w-3.5 h-3.5 text-blue-400" />
                        <span>Publish Mock (Direct)</span>
                      </>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#7E90B2] leading-relaxed">
                    {isQuiz
                      ? "This quiz will be published as per the scheduled date & time."
                      : role === "expert"
                      ? "Submit to Admin for review. Questions remain reserved while under review."
                      : "This mock exam will be published as per the scheduled date & time."}
                  </p>
                </div>
              </label>

              {/* Option 2: Save as Draft */}
              <label
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                  schedule.publishingAction === "draft"
                    ? "border-purple-500/50 bg-purple-500/10"
                    : "border-slate-200 dark:border-[#1F2D4B] bg-slate-50 dark:bg-[#070D1A]"
                }`}
              >
                <input
                  type="radio"
                  name="publishing_action"
                  checked={schedule.publishingAction === "draft"}
                  onChange={() => onChangeSchedule((prev) => ({ ...prev, publishingAction: "draft" }))}
                  className="mt-1 text-purple-600 focus:ring-purple-500"
                />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 dark:text-white">
                    <Save className="w-3.5 h-3.5 text-slate-400" />
                    <span>Save as Draft</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#7E90B2] leading-relaxed">
                    Save now and publish later.
                  </p>
                </div>
              </label>
            </div>

            {/* Info Callout Box */}
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 dark:bg-[#0E1A33] p-3 flex items-start gap-2.5 text-[11px] text-blue-800 dark:text-[#90B8F8] leading-relaxed">
              <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div>
                {isQuiz ? (
                  <span>
                    Quiz sessions do not require admin approval. They will go live automatically on the scheduled date &
                    time at the specified location (venue).
                  </span>
                ) : role === "expert" ? (
                  <span>
                    Expert mock sessions require Admin approval before going live. Questions will remain reserved while
                    under review. Once approved, the session will be published as scheduled.
                  </span>
                ) : (
                  <span>
                    Mock sessions created by Admin do not require approval. They will go live automatically on the
                    scheduled date & time.
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ════════════════ BOTTOM PERSISTENT ACTION BAR ════════════════ */}
      <div className="px-4 py-3.5 rounded-2xl border border-slate-200 dark:border-[#18233C] bg-white dark:bg-[#080E1E] flex flex-wrap items-center justify-between gap-3 shadow-xs">
        {/* Left: Saved Status Indicator */}
        <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-[#7E90B2]">
          <span className="inline-flex items-center gap-1.5">
            <UploadCloud className="w-4 h-4 text-emerald-500" />
            <span>Draft saved at {lastSavedAt || "10:24 AM"}</span>
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
            {savingDraft ? "Saving changes..." : hasUnsavedChanges ? "Unsaved changes" : "All changes saved"}
          </span>
        </div>

        {/* Right Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="previous-step-btn"
            onClick={onBackToQuestions}
            className="h-9 px-4 rounded-xl border border-slate-300 dark:border-[#243558] bg-white dark:bg-[#0D162B] hover:bg-slate-50 dark:hover:bg-[#131F3A] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Previous: Add Questions</span>
          </button>

          <button
            type="button"
            data-testid="step3-save-draft-btn"
            onClick={onSaveDraft}
            disabled={savingDraft}
            className="h-9 px-4 rounded-xl border border-slate-300 dark:border-[#243558] bg-white dark:bg-[#0D162B] hover:bg-slate-50 dark:hover:bg-[#131F3A] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
          >
            {savingDraft ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{savingDraft ? "Saving..." : "Save as Draft"}</span>
          </button>

          <button
            type="button"
            data-testid="step3-preview-session-btn"
            onClick={onPreviewSession}
            className="h-9 px-4 rounded-xl border border-slate-300 dark:border-[#243558] bg-white dark:bg-[#0D162B] hover:bg-slate-50 dark:hover:bg-[#131F3A] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Session</span>
          </button>

          <button
            type="button"
            data-testid="step3-publish-final-btn"
            disabled={publishing}
            onClick={onPublish}
            className={`h-9 px-5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-all shadow-md ${
              isQuiz
                ? "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-purple-900/30"
                : "bg-[#1D6BFF] hover:bg-[#155AE0] shadow-blue-900/30"
            }`}
          >
            {publishing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {schedule.publishingAction === "draft" ? (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Save as Draft</span>
              </>
            ) : isQuiz ? (
              <>
                <Zap className="w-3.5 h-3.5" />
                <span>Publish Quiz Session</span>
              </>
            ) : role === "expert" ? (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Submit for Approval</span>
              </>
            ) : (
              <>
                <Rocket className="w-3.5 h-3.5" />
                <span>Publish Mock Session</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
