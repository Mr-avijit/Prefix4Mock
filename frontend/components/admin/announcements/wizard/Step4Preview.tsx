"use client";

import React from "react";
import {
  Pin,
  AlertTriangle,
  AlertCircle,
  Info,
  Users,
  Clock,
  Paperclip,
  CheckSquare,
  ShieldCheck,
  Megaphone,
} from "lucide-react";
import { AnnouncementPriority, AudienceType } from "@/types/announcements";

interface Step4PreviewProps {
  title: string;
  content: string;
  priority: AnnouncementPriority;
  audienceType: AudienceType;
  publishMode: "now" | "schedule";
  scheduledFor: string;
  hasExpiry: boolean;
  expiresAt: string;
  isPinned: boolean;
  requiresAck: boolean;
  attachments: { file_name: string; file_size: number }[];
}

export default function Step4Preview({
  title,
  content,
  priority,
  audienceType,
  publishMode,
  scheduledFor,
  hasExpiry,
  expiresAt,
  isPinned,
  requiresAck,
  attachments,
}: Step4PreviewProps) {
  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs font-semibold text-indigo-700 dark:text-indigo-300 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-indigo-600" />
          <span>Realistic User View Preview</span>
        </div>
        <span className="text-[10px] uppercase tracking-wider font-extrabold bg-indigo-600 text-white px-2 py-0.5 rounded-full">
          {publishMode === "now" ? "Ready to Publish" : "Ready to Schedule"}
        </span>
      </div>

      {/* User-Facing Announcement Card Preview */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden p-5 space-y-4">
        {/* Top Badges Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            {/* Priority Badge */}
            {priority === "urgent" ? (
              <span className="px-2.5 py-1 text-[10px] font-extrabold rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 animate-bounce" />
                <span>URGENT</span>
              </span>
            ) : priority === "important" ? (
              <span className="px-2.5 py-1 text-[10px] font-extrabold rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                <span>IMPORTANT</span>
              </span>
            ) : (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center gap-1">
                <Info className="w-3 h-3" />
                <span>Normal</span>
              </span>
            )}

            {isPinned && (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1">
                <Pin className="w-3 h-3 fill-current" />
                <span>Pinned</span>
              </span>
            )}

            {requiresAck && (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 flex items-center gap-1">
                <CheckSquare className="w-3 h-3" />
                <span>Requires Ack</span>
              </span>
            )}
          </div>

          <div className="text-[10px] text-slate-400 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>
              {publishMode === "now"
                ? "Publishing Immediately"
                : `Scheduled for: ${new Date(scheduledFor).toLocaleString()}`}
            </span>
          </div>
        </div>

        {/* Title */}
        <h2 className="text-lg font-black text-slate-900 dark:text-slate-100 leading-snug">
          {title || "Untitled Announcement"}
        </h2>

        {/* Content Body */}
        <div
          dangerouslySetInnerHTML={{ __html: content || "<p class='text-slate-400 italic'>No content provided yet.</p>" }}
          className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed prose dark:prose-invert max-w-none"
        />

        {/* Attachments Section */}
        {attachments.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-2 flex items-center gap-1">
              <Paperclip className="w-3.5 h-3.5 text-indigo-500" />
              <span>Attachments ({attachments.length})</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {attachments.map((att, i) => (
                <div
                  key={i}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {att.file_name}
                  </span>
                  <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold shrink-0 ml-2">
                    Download
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Button Simulation */}
        {requiresAck && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
            <button
              disabled
              className="px-4 py-2 text-xs font-bold rounded-xl bg-indigo-600 text-white opacity-70 cursor-not-allowed flex items-center gap-1.5"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>I Understand (Acknowledge)</span>
            </button>
          </div>
        )}
      </div>

      {/* Target & Expiry Metadata Footer Summary */}
      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs">
        <div>
          <span className="text-[10px] font-extrabold uppercase text-slate-400 block">Target Audience</span>
          <span className="font-bold text-slate-800 dark:text-slate-200 capitalize">
            {audienceType.replace("_", " ")}
          </span>
        </div>
        <div>
          <span className="text-[10px] font-extrabold uppercase text-slate-400 block">Expiration</span>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {hasExpiry && expiresAt ? new Date(expiresAt).toLocaleDateString() : "Never Expires"}
          </span>
        </div>
      </div>
    </div>
  );
}
