"use client";

import React from "react";
import { Eye, Edit2, Trash2, ImageIcon } from "lucide-react";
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

interface QuestionBankListTableProps {
  questions: Question[];
  currentPage: number;
  pageSize: number;
  role: "admin" | "expert";
  onView: (q: Question) => void;
  onEdit: (q: Question) => void;
  onDelete: (id: string) => void;
}

export default function QuestionBankListTable({
  questions,
  currentPage,
  pageSize,
  role,
  onView,
  onEdit,
  onDelete,
}: QuestionBankListTableProps) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="Question Bank Table"
      className="w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0d1527] shadow-xs dark:shadow-none focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
    >
      <table className="w-full min-w-[760px] border-collapse text-left text-xs">
        <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#11192e] border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
          <tr>
            <th scope="col" className="py-3 px-3.5 font-semibold w-[28%]">
              Question
            </th>
            <th scope="col" className="py-3 px-2.5 font-semibold whitespace-nowrap">
              ID / Code
            </th>
            <th scope="col" className="py-3 px-2.5 font-semibold whitespace-nowrap">
              Type
            </th>
            <th scope="col" className="py-3 px-2.5 font-semibold whitespace-nowrap">
              Subject
            </th>
            <th scope="col" className="py-3 px-2.5 font-semibold whitespace-nowrap">
              Difficulty
            </th>
            <th scope="col" className="py-3 px-2.5 font-semibold whitespace-nowrap">
              Status
            </th>
            <th scope="col" className="py-3 px-2.5 font-semibold whitespace-nowrap">
              Updated
            </th>
            <th scope="col" className="py-3 px-3.5 font-semibold text-right whitespace-nowrap">
              Actions
            </th>
          </tr>
        </thead>

        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
          {questions.map((q, idx) => {
            const serialNo = "#" + String((currentPage - 1) * pageSize + idx + 1).padStart(3, "0");
            const isOwner = q.created_by === "system" || q.author_role === "You";
            const canModify = role === "admin" || (isOwner && q.status !== "approved");
            const stmtMedia = resolveQuestionSlotMedia(q, "statement");
            const previewImage = stmtMedia.url || "";
            const authorInfo = resolveQuestionAuthor(q);

            return (
              <tr
                key={q.id}
                className="group hover:bg-slate-50/80 dark:hover:bg-[#131d36]/70 transition-colors"
              >
                {/* Question */}
                <td className="py-3 px-3 align-middle max-w-[240px]">
                  <div className="flex items-center gap-3 min-w-0">
                    {(previewImage || stmtMedia.mediaId) && (
                      <div className="shrink-0 w-10 h-8 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 overflow-hidden flex items-center justify-center">
                        <QuestionImage
                          src={previewImage}
                          mediaId={stmtMedia.mediaId}
                          alt=""
                          compact
                          loading="lazy"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => onView(q)}
                      className="text-left min-w-0 flex-1 cursor-pointer group-hover:text-violet-700 dark:group-hover:text-violet-300 transition-colors"
                    >
                      <p className="text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate">
                        {stmtMedia.text ? (
                          <QuestionRichText text={stmtMedia.text} />
                        ) : previewImage || stmtMedia.mediaId ? (
                          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                            <ImageIcon className="w-3.5 h-3.5" /> Diagram-only question
                          </span>
                        ) : (
                          "(Empty statement)"
                        )}
                      </p>
                      <span className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 min-w-0">
                        <UserAvatar
                          name={authorInfo.name}
                          avatarUrl={authorInfo.avatarUrl}
                          size="xs"
                        />
                        <span
                          title={authorInfo.name}
                          className="truncate max-w-[130px] font-medium text-slate-600 dark:text-slate-300"
                        >
                          {authorInfo.name}
                        </span>
                        {authorInfo.roleLabel && (
                          <span className="px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shrink-0">
                            {authorInfo.roleLabel}
                          </span>
                        )}
                        <span className="shrink-0">· {q.language_name || "English"}</span>
                      </span>
                    </button>
                  </div>
                </td>

                {/* ID / Code */}
                <td className="py-3 px-2.5 align-middle whitespace-nowrap">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[11px] font-mono font-semibold text-violet-700 dark:text-violet-300 tabular-nums">
                      {serialNo}
                    </span>
                    <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                      {q.question_code || q.id.slice(0, 8)}
                    </span>
                  </div>
                </td>

                {/* Type */}
                <td className="py-3 px-2.5 align-middle whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {getQuestionTypeBadge(q.question_type)}
                    <span className="text-[11px] text-slate-600 dark:text-slate-300 capitalize">
                      {q.session_type === "mock" ? "Mock" : "Quiz"}
                    </span>
                  </div>
                </td>

                {/* Subject & Category */}
                <td className="py-3 px-2.5 align-middle whitespace-nowrap">
                  <div className="flex flex-col">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {q.subject_name || "General"}
                    </span>
                    {(q.class_name || q.exam_category_name || q.exam_name) && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {q.class_name || q.exam_category_name || q.exam_name}
                      </span>
                    )}
                  </div>
                </td>

                {/* Difficulty */}
                <td className="py-3 px-2.5 align-middle whitespace-nowrap">
                  {getDifficultyBadge(q.difficulty_name)}
                </td>

                {/* Status */}
                <td className="py-3 px-2.5 align-middle whitespace-nowrap">
                  {getQuestionStatusBadge(q.status)}
                </td>

                {/* Created / Updated Date */}
                <td className="py-3 px-2.5 align-middle whitespace-nowrap text-slate-600 dark:text-slate-400 tabular-nums">
                  {formatQuestionDate(q.updated_at || q.created_at)}
                </td>

                {/* Actions */}
                <td className="py-3 px-3 align-middle whitespace-nowrap text-right">
                  <div className="inline-flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => onView(q)}
                      title="View Question Details"
                      aria-label={`View question ${q.question_code || serialNo}`}
                      className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>

                    {canModify && (
                      <button
                        type="button"
                        onClick={() => onEdit(q)}
                        title="Edit Question"
                        aria-label={`Edit question ${q.question_code || serialNo}`}
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-violet-700 dark:hover:text-violet-400 hover:bg-violet-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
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
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
