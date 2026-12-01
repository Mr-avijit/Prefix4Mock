import React from "react";
import { CheckCircle2, Clock, FileText, AlertCircle, XCircle, Ban } from "lucide-react";
import { QuestionStatus } from "@/types/question";

/**
 * Parses serialized `{ text, image }` JSON or plain text question/explanation content.
 */
export function parseQuestionContent(val: string | null | undefined): {
  text: string;
  image: string;
  format: "text" | "image" | "mixed";
} {
  if (!val) return { text: "", image: "", format: "text" };
  const trimmed = val.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      const text = typeof parsed.text === "string" ? parsed.text : "";
      const image = typeof parsed.image === "string" ? parsed.image : "";
      const format = image && text ? "mixed" : image ? "image" : "text";
      return { text, image, format };
    } catch {
      // Fallback to raw text
    }
  }
  return { text: val, image: "", format: "text" };
}

export function formatQuestionDate(dateString?: string): string {
  if (!dateString) return "—";
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function getQuestionTypeLabel(qType?: string): string {
  const normalized = (qType || "single_choice").toLowerCase();
  switch (normalized) {
    case "true_false":
      return "T/F";
    case "multiple_choice":
      return "MSQ";
    case "image_based":
      return "Image";
    case "passage":
      return "Passage";
    case "mixed":
      return "Mixed";
    case "single_choice":
    default:
      return "MCQ";
  }
}

export function getQuestionTypeBadge(qType?: string) {
  const normalized = (qType || "single_choice").toLowerCase();
  const label = getQuestionTypeLabel(qType);

  if (normalized === "true_false") {
    return (
      <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40 text-[10px] font-semibold shrink-0">
        {label}
      </span>
    );
  }
  if (normalized === "multiple_choice") {
    return (
      <span className="px-2 py-0.5 rounded-md bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800/40 text-[10px] font-semibold shrink-0">
        {label}
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/40 text-[10px] font-semibold shrink-0">
      {label}
    </span>
  );
}

export function getQuestionStatusBadge(status: QuestionStatus | string) {
  switch (status) {
    case "approved":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 shrink-0">
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          Approved
        </span>
      );
    case "pending_review":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 shrink-0">
          <Clock className="w-3 h-3 shrink-0" />
          Pending Review
        </span>
      );
    case "draft":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/70 shrink-0">
          <FileText className="w-3 h-3 shrink-0" />
          Draft
        </span>
      );
    case "revision_requested":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-500/30 shrink-0">
          <AlertCircle className="w-3 h-3 shrink-0" />
          Needs Revision
        </span>
      );
    case "rejected":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 shrink-0">
          <XCircle className="w-3 h-3 shrink-0" />
          Rejected
        </span>
      );
    case "suspended":
    case "archived":
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 shrink-0 capitalize">
          <Ban className="w-3 h-3 shrink-0" />
          {String(status).replace(/_/g, " ")}
        </span>
      );
  }
}

export function getDifficultyBadge(diff?: string) {
  const key = (diff || "medium").toLowerCase();
  if (key === "easy") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
        <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 shrink-0" />
        Easy
      </span>
    );
  }
  if (key === "hard") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 shrink-0">
        <span className="w-2 h-2 rounded-full bg-rose-500 dark:bg-rose-400 shrink-0" />
        Hard
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 shrink-0">
      <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400 shrink-0" />
      Medium
    </span>
  );
}
