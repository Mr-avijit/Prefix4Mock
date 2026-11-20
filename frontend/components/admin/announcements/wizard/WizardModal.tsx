"use client";

import React, { useState, useEffect } from "react";
import { X, ArrowLeft, ArrowRight, Save, Send, Calendar } from "lucide-react";
import WizardProgress from "./WizardProgress";
import Step1Content from "./Step1Content";
import Step2Audience from "./Step2Audience";
import Step3Schedule from "./Step3Schedule";
import Step4Preview from "./Step4Preview";
import { AnnouncementItem, AnnouncementPriority, AudienceType, CreateAnnouncementInput } from "@/types/announcements";
import { createAnnouncement, updateAnnouncement } from "@/lib/actions/announcements";
import toast from "react-hot-toast";

interface WizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialData?: AnnouncementItem | null;
}

export default function WizardModal({
  isOpen,
  onClose,
  onSuccess,
  initialData,
}: WizardModalProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = 4;
  const steps = ["Content", "Audience", "Schedule", "Preview"];

  // Form State
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<string>("general");
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [reactionsEnabled, setReactionsEnabled] = useState(true);
  const [audienceType, setAudienceType] = useState<AudienceType>("all");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [specificUserIds, setSpecificUserIds] = useState<string[]>([]);
  const [priority, setPriority] = useState<AnnouncementPriority>("normal");
  const [requiresAck, setRequiresAck] = useState(false);
  const [publishMode, setPublishMode] = useState<"now" | "schedule">("now");
  const [scheduledFor, setScheduledFor] = useState("");
  const [hasExpiry, setHasExpiry] = useState(false);
  const [expiresAt, setExpiresAt] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [attachments, setAttachments] = useState<{ file_name: string; file_path: string; file_type: string; file_size: number }[]>([]);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initialize form state when opening or when initialData changes
  useEffect(() => {
    if (initialData) {
      setTitle(initialData.title || "");
      setContent(initialData.content || "");
      setCategory(initialData.type || "general");
      setCommentsEnabled(initialData.comments_enabled ?? true);
      setReactionsEnabled(initialData.reactions_enabled ?? true);
      const primaryTarget = initialData.targets?.[0];
      setAudienceType(primaryTarget?.target_type || "all");
      setTargetId(primaryTarget?.target_id || null);
      if (primaryTarget?.target_type === "specific_users") {
        setSpecificUserIds(initialData.targets.map((t) => t.target_id).filter(Boolean) as string[]);
      }
      setPriority(initialData.priority || "normal");
      setRequiresAck(!!initialData.requires_acknowledgement);
      setPublishMode(initialData.status === "scheduled" ? "schedule" : "now");
      setScheduledFor(initialData.scheduled_for ? new Date(initialData.scheduled_for).toISOString().slice(0, 16) : "");
      setHasExpiry(!!initialData.expires_at);
      setExpiresAt(initialData.expires_at ? new Date(initialData.expires_at).toISOString().slice(0, 16) : "");
      setIsPinned(!!initialData.is_pinned);
      setAttachments(
        (initialData.attachments || []).map((att) => ({
          file_name: att.file_name,
          file_path: att.file_path,
          file_type: att.file_type,
          file_size: att.file_size,
        }))
      );
    } else {
      resetForm();
    }
  }, [initialData, isOpen]);

  const resetForm = () => {
    setCurrentStep(1);
    setTitle("");
    setContent("");
    setCategory("general");
    setCommentsEnabled(true);
    setReactionsEnabled(true);
    setAudienceType("all");
    setTargetId(null);
    setSpecificUserIds([]);
    setPriority("normal");
    setRequiresAck(false);
    setPublishMode("now");
    setScheduledFor("");
    setHasExpiry(false);
    setExpiresAt("");
    setIsPinned(false);
    setAttachments([]);
    setErrors({});
  };

  if (!isOpen) return null;

  // Step Validation
  const validateStep1 = () => {
    const errs: Record<string, string> = {};
    if (!title.trim()) errs.title = "Announcement title is required.";
    if (!content || content.replace(/<[^>]*>?/gm, "").trim() === "") errs.content = "Announcement content body is required.";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    if (currentStep === 1 && !validateStep1()) return;
    if (currentStep < totalSteps) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  // Submit Handler (Publish, Schedule, or Save Draft)
  const handleSubmit = async (overrideAsDraft = false) => {
    if (!validateStep1()) {
      setCurrentStep(1);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: CreateAnnouncementInput = {
        title,
        content,
        type: category,
        priority,
        is_pinned: isPinned,
        requires_acknowledgement: requiresAck,
        comments_enabled: commentsEnabled,
        reactions_enabled: reactionsEnabled,
        replies_enabled: commentsEnabled,
        author_role: "admin",
        audience_type: audienceType,
        target_id: targetId,
        specific_user_ids: specificUserIds,
        publish_mode: overrideAsDraft ? "now" : publishMode, // overridden if saving explicitly as draft
        scheduled_for: scheduledFor ? new Date(scheduledFor).toISOString() : null,
        has_expiry: hasExpiry,
        expires_at: hasExpiry && expiresAt ? new Date(expiresAt).toISOString() : null,
        attachments,
      };

      if (overrideAsDraft) {
        payload.publish_mode = "now"; // Handled on backend as draft if we send status draft, or set publish_mode
      }

      if (initialData?.id) {
        await updateAnnouncement(initialData.id, payload);
        toast.success("Announcement updated successfully!");
      } else {
        await createAnnouncement(payload);
        toast.success(overrideAsDraft ? "Draft saved successfully!" : "Announcement created successfully!");
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to save announcement.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-2xl h-[92vh] sm:h-auto sm:max-h-[90vh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        {/* FIXED HEADER */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              {initialData ? "Edit Announcement" : "Create Announcement"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Step {currentStep} of {totalSteps} — {steps[currentStep - 1]}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEPPER PROGRESS BAR */}
        <div className="px-5 pt-3 shrink-0">
          <WizardProgress currentStep={currentStep} totalSteps={totalSteps} steps={steps} />
        </div>

        {/* SCROLLABLE BODY ONLY (HIDDEN SCROLLBAR) */}
        <div className="p-5 overflow-y-auto flex-1 no-scrollbar">
          {currentStep === 1 && (
            <Step1Content
              title={title}
              setTitle={setTitle}
              content={content}
              setContent={setContent}
              category={category}
              setCategory={setCategory}
              commentsEnabled={commentsEnabled}
              setCommentsEnabled={setCommentsEnabled}
              reactionsEnabled={reactionsEnabled}
              setReactionsEnabled={setReactionsEnabled}
              attachments={attachments}
              setAttachments={setAttachments}
              errors={errors}
            />
          )}

          {currentStep === 2 && (
            <Step2Audience
              audienceType={audienceType}
              setAudienceType={setAudienceType}
              targetId={targetId}
              setTargetId={setTargetId}
              specificUserIds={specificUserIds}
              setSpecificUserIds={setSpecificUserIds}
            />
          )}

          {currentStep === 3 && (
            <Step3Schedule
              priority={priority}
              setPriority={setPriority}
              requiresAck={requiresAck}
              setRequiresAck={setRequiresAck}
              publishMode={publishMode}
              setPublishMode={setPublishMode}
              scheduledFor={scheduledFor}
              setScheduledFor={setScheduledFor}
              hasExpiry={hasExpiry}
              setHasExpiry={setHasExpiry}
              expiresAt={expiresAt}
              setExpiresAt={setExpiresAt}
              isPinned={isPinned}
              setIsPinned={setIsPinned}
            />
          )}

          {currentStep === 4 && (
            <Step4Preview
              title={title}
              content={content}
              priority={priority}
              audienceType={audienceType}
              publishMode={publishMode}
              scheduledFor={scheduledFor}
              hasExpiry={hasExpiry}
              expiresAt={expiresAt}
              isPinned={isPinned}
              requiresAck={requiresAck}
              attachments={attachments}
            />
          )}
        </div>

        {/* FIXED FOOTER NAVIGATION */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between shrink-0">
          <div>
            {currentStep > 1 && (
              <button
                type="button"
                onClick={handleBack}
                disabled={isSubmitting}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Save Draft Option */}
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              disabled={isSubmitting}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Draft</span>
            </button>

            {currentStep < totalSteps ? (
              <button
                type="button"
                onClick={handleNext}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                disabled={isSubmitting}
                className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg text-white shadow-md transition-all cursor-pointer ${
                  publishMode === "now"
                    ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20"
                    : "bg-sky-600 hover:bg-sky-700 shadow-sky-600/20"
                }`}
              >
                {publishMode === "now" ? <Send className="w-3.5 h-3.5" /> : <Calendar className="w-3.5 h-3.5" />}
                <span>{isSubmitting ? "Processing..." : publishMode === "now" ? "Publish Announcement" : "Schedule Announcement"}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
