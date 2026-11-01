"use client";

import React, { useState } from "react";
import {
  X,
  AlertTriangle,
  AlertCircle,
  Info,
  Pin,
  Clock,
  Paperclip,
  CheckSquare,
  Download,
  CheckCircle2,
} from "lucide-react";
import { AnnouncementItem } from "@/types/announcements";
import { markAnnouncementAsRead, acknowledgeAnnouncement } from "@/lib/actions/announcements";
import toast from "react-hot-toast";

interface UserAnnouncementDetailModalProps {
  item: AnnouncementItem | null;
  onClose: () => void;
  onStateUpdate: () => void;
}

export default function UserAnnouncementDetailModal({
  item,
  onClose,
  onStateUpdate,
}: UserAnnouncementDetailModalProps) {
  const [isProcessing, setIsProcessing] = useState(false);

  if (!item) return null;

  const handleAcknowledge = async () => {
    setIsProcessing(true);
    try {
      await acknowledgeAnnouncement(item.id);
      toast.success("Acknowledgement recorded!");
      onStateUpdate();
      onClose();
    } catch (err: any) {
      toast.error("Failed to acknowledge announcement.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMarkAsRead = async () => {
    try {
      await markAnnouncementAsRead(item.id);
      onStateUpdate();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-2xl max-h-[90vh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            {item.priority === "urgent" ? (
              <span className="px-2.5 py-1 text-[10px] font-extrabold rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 animate-bounce" />
                <span>URGENT</span>
              </span>
            ) : item.priority === "important" ? (
              <span className="px-2.5 py-1 text-[10px] font-extrabold rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                <span>IMPORTANT</span>
              </span>
            ) : (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center gap-1">
                <Info className="w-3 h-3" />
                <span>Notice</span>
              </span>
            )}

            {item.is_pinned && (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1">
                <Pin className="w-3 h-3 fill-current" />
                <span>Pinned</span>
              </span>
            )}
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          <h1 className="text-xl font-black text-slate-900 dark:text-slate-100 leading-snug">
            {item.title}
          </h1>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-3">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              <span>{item.published_at ? new Date(item.published_at).toLocaleDateString() : ""}</span>
            </span>
            <span>•</span>
            <span>By {item.creator_name || "Prefix4Mock Team"}</span>
          </div>

          <div
            dangerouslySetInnerHTML={{ __html: item.content }}
            className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed prose dark:prose-invert max-w-none"
          />

          {/* Attachments Section */}
          {item.attachments && item.attachments.length > 0 && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Paperclip className="w-4 h-4 text-indigo-500" />
                <span>Attachments ({item.attachments.length})</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {item.attachments.map((att, idx) => (
                  <a
                    key={idx}
                    href={att.file_path}
                    target="_blank"
                    rel="noreferrer"
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/40 flex items-center justify-between text-xs transition-all group"
                  >
                    <div className="flex items-center gap-2 overflow-hidden">
                      <Download className="w-3.5 h-3.5 text-indigo-500 group-hover:scale-110 transition-transform shrink-0" />
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {att.file_name}
                      </span>
                    </div>
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold shrink-0 ml-2">
                      Download
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between shrink-0">
          <div>
            {!item.is_read && (
              <button
                type="button"
                onClick={handleMarkAsRead}
                className="text-xs text-indigo-600 dark:text-indigo-400 font-bold hover:underline"
              >
                Mark as Read
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {item.requires_acknowledgement && !item.is_acknowledged ? (
              <button
                type="button"
                onClick={handleAcknowledge}
                disabled={isProcessing}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <CheckSquare className="w-4 h-4" />
                <span>{isProcessing ? "Saving..." : "I Understand (Acknowledge)"}</span>
              </button>
            ) : item.is_acknowledged ? (
              <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Acknowledged</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
              >
                Close
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
