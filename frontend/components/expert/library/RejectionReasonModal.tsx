"use client";

import React from "react";
import {
  X,
  AlertTriangle,
  FileEdit,
  Info,
  CheckCircle2,
  Clock,
  Sparkles,
  BookOpen,
} from "lucide-react";
import { LibraryResource } from "@/lib/services/library.service";

interface RejectionReasonModalProps {
  isOpen: boolean;
  resource: LibraryResource | null;
  onClose: () => void;
  onEdit: (resource: LibraryResource) => void;
}

export default function RejectionReasonModal({
  isOpen,
  resource,
  onClose,
  onEdit,
}: RejectionReasonModalProps) {
  if (!isOpen || !resource) return null;

  const reason = resource.rejection_reason || "Admin requested revisions before this resource can be published.";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 bg-red-50/50 dark:bg-red-950/20">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white text-base">
                Revision Required
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Feedback from Admin Editorial Moderation
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {/* Resource Title & Details */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              <BookOpen className="w-3.5 h-3.5 text-indigo-500" />
              <span>Resource Title</span>
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {resource.title}
            </p>
            <div className="flex items-center gap-2 mt-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="capitalize px-2 py-0.5 rounded-md bg-slate-200/60 dark:bg-slate-700/60 font-medium">
                {resource.resource_type.replace(/_/g, " ")}
              </span>
              <span>•</span>
              <span className="capitalize px-2 py-0.5 rounded-md bg-slate-200/60 dark:bg-slate-700/60 font-medium">
                {resource.access_type === "subscription_protected" ? "Premium" : "Free"}
              </span>
              <span>•</span>
              <span>Version {resource.version || 1}</span>
            </div>
          </div>

          {/* Feedback Reason Box */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400 mb-2">
              Reviewer Notes & Feedback
            </label>
            <div className="p-4 rounded-xl bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50">
              <p className="text-sm text-red-900 dark:text-red-200 leading-relaxed font-medium">
                {reason}
              </p>
            </div>
          </div>

          {/* Guidelines Checklist */}
          <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400 bg-amber-50/50 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-200/50 dark:border-amber-900/40">
            <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
              <Info className="w-4 h-4" />
              <span>Next Steps to Get Approved</span>
            </div>
            <ul className="space-y-1.5 pl-5 list-disc text-slate-600 dark:text-slate-300">
              <li>Open the resource editor and resolve the issues noted above.</li>
              <li>You can update the metadata or upload a revised file document.</li>
              <li>Once updated, click <strong>"Submit for Moderation"</strong> to re-enter the queue.</li>
              <li>Approved resources earn contributor points and qualify for monthly reward payouts.</li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(resource);
            }}
            className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition active:scale-95"
          >
            <FileEdit className="w-4 h-4" />
            <span>Edit & Resubmit</span>
          </button>
        </div>
      </div>
    </div>
  );
}
