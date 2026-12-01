"use client";

import React from "react";
import { Eye, Edit2, Trash2, Calendar, ImageIcon } from "lucide-react";
import { Question } from "@/types/question";
import QuestionRichText from "./QuestionRichText";
import QuestionImage from "./QuestionImage";
import UserAvatar from "@/components/shared/profile/UserAvatar";
import { resolveQuestionSlotMedia } from "@/lib/utils/questionMedia";
import { resolveQuestionAuthor } from "@/lib/utils/questionAuthor";
import {
  formatQuestionDate,
  getDifficultyBadge,
  getQuestionStatusBadge,
  getQuestionTypeBadge,
} from "./questionBankHelpers";

interface QuestionBankGridCardProps {
  question: Question;
  serialNo: string;
  role: "admin" | "expert";
  onView: (q: Question) => void;
  onEdit: (q: Question) => void;
  onDelete: (id: string) => void;
}

export default function QuestionBankGridCard({
  question: q,
  serialNo,
  role,
  onView,
  onEdit,
  onDelete,
}: QuestionBankGridCardProps) {
  const isOwner = q.created_by === "system" || q.author_role === "You";
  const canModify = role === "admin" || (isOwner && q.status !== "approved");
  const stmtMedia = resolveQuestionSlotMedia(q, "statement");
  const previewImage = stmtMedia.url || "";
  const authorInfo = resolveQuestionAuthor(q);
  const taxonomyLabel = q.class_name || q.exam_category_name || q.exam_name || "";

  return (
    <article
      className="group relative flex flex-col justify-between min-h-[168px] p-4 rounded-xl border border-slate-200 dark:border-slate-800/90 hover:border-violet-400/60 dark:hover:border-violet-500/40 bg-white dark:bg-[#0d1527] hover:bg-slate-50/70 dark:hover:bg-[#111c33] shadow-xs dark:shadow-none transition-[background-color,border-color] duration-150 select-text"
    >
      {/* Header: Identifiers, Metadata Pills & Actions */}
      <div className="flex items-start justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <span className="text-[11px] font-mono font-semibold text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/70 px-2 py-0.5 rounded-md border border-violet-200 dark:border-violet-700/40 tabular-nums shrink-0">
            {serialNo}
          </span>

          {q.question_code && (
            <span
              title={q.question_code}
              className="text-[11px] font-mono font-medium text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/60 truncate max-w-[160px] shrink-0"
            >
              {q.question_code}
            </span>
          )}

          {getQuestionTypeBadge(q.question_type)}

          <span className="px-2 py-0.5 rounded-md bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-800/40 text-[10px] font-semibold shrink-0 capitalize">
            {q.session_type === "mock" ? "Mock" : "Quiz"}
          </span>

          {q.subject_name && (
            <span
              title={q.subject_name}
              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 text-[10px] font-medium truncate max-w-[105px] shrink-0"
            >
              {q.subject_name}
            </span>
          )}

          {taxonomyLabel && (
            <span
              title={taxonomyLabel}
              className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 text-[10px] font-medium truncate max-w-[95px] shrink-0"
            >
              {taxonomyLabel}
            </span>
          )}

          {q.language_name && (
            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 text-[10px] font-medium shrink-0">
              {q.language_name}
            </span>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onView(q)}
            title="View Question Details"
            aria-label={`View question ${q.question_code || serialNo}`}
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            <Eye className="w-4 h-4" />
          </button>

          {canModify && (
            <button
              type="button"
              onClick={() => onEdit(q)}
              title="Edit Question"
              aria-label={`Edit question ${q.question_code || serialNo}`}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-violet-700 dark:hover:text-violet-400 hover:bg-violet-50 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            >
              <Edit2 className="w-4 h-4" />
            </button>
          )}

          {canModify && (
            <button
              type="button"
              onClick={() => onDelete(q.id)}
              title="Delete Question"
              aria-label={`Delete question ${q.question_code || serialNo}`}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Body: Rendered Question Preview & Optional Diagram */}
      <div className="flex-1 my-3 flex items-center justify-between gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onView(q)}
          className="text-left flex-1 min-w-0 cursor-pointer group/text focus-visible:outline-none focus-visible:underline"
        >
          <p className="text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100 group-hover/text:text-violet-700 dark:group-hover/text:text-violet-300 transition-colors line-clamp-2 break-words">
            {stmtMedia.text ? (
              <QuestionRichText text={stmtMedia.text} />
            ) : previewImage || stmtMedia.mediaId ? (
              <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <ImageIcon className="w-3.5 h-3.5" /> Diagram-only question (click to inspect)
              </span>
            ) : (
              <span className="text-slate-400">(Question statement empty)</span>
            )}
          </p>
        </button>

        {(previewImage || stmtMedia.mediaId) && (
          <button
            type="button"
            onClick={() => onView(q)}
            title="Preview diagram"
            className="shrink-0 w-20 h-14 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-900 overflow-hidden flex items-center justify-center cursor-pointer hover:border-violet-500 transition-colors"
          >
            <QuestionImage
              src={previewImage}
              mediaId={stmtMedia.mediaId}
              alt="Question diagram preview"
              compact
              loading="lazy"
              className="w-full h-full object-contain"
            />
          </button>
        )}
      </div>

      {/* Footer: Difficulty, Status, Author, Date */}
      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 mt-auto shrink-0 select-none flex-wrap">
        <div className="flex items-center gap-2.5">
          {getDifficultyBadge(q.difficulty_name)}
          {getQuestionStatusBadge(q.status)}
        </div>

        <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400 min-w-0">
          <span
            title={authorInfo.name}
            className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 min-w-0"
          >
            <UserAvatar name={authorInfo.name} avatarUrl={authorInfo.avatarUrl} size="xs" />
            <span className="truncate max-w-[120px]">{authorInfo.name}</span>
            {authorInfo.roleLabel && (
              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shrink-0">
                {authorInfo.roleLabel}
              </span>
            )}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {formatQuestionDate(q.updated_at || q.created_at)}
          </span>
        </div>
      </div>
    </article>
  );
}
