"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Pin,
  MoreVertical,
  Eye,
  Edit,
  Copy,
  Send,
  Calendar,
  Archive,
  RotateCcw,
  Trash2,
  AlertTriangle,
  AlertCircle,
  Info,
  Users,
  BarChart2,
  Paperclip,
  CheckCircle2,
  Clock,
  Briefcase,
  ShieldCheck,
  Building2,
} from "lucide-react";
import { AnnouncementItem, AnnouncementPriority, AnnouncementStatus } from "@/types/announcements";

interface AnnouncementTableProps {
  announcements: AnnouncementItem[];
  isLoading: boolean;
  onView: (item: AnnouncementItem) => void;
  onEdit: (item: AnnouncementItem) => void;
  onDuplicate: (item: AnnouncementItem) => void;
  onTogglePin: (item: AnnouncementItem) => void;
  onStatusChange: (item: AnnouncementItem, status: AnnouncementStatus) => void;
  onDelete: (item: AnnouncementItem) => void;
  onOpenAnalytics: (item: AnnouncementItem) => void;
  onReview?: (item: AnnouncementItem, action: "approve" | "reject", reason?: string) => void;
  onOpenReview?: (item: AnnouncementItem) => void;
}

export default function AnnouncementTable({
  announcements,
  isLoading,
  onView,
  onEdit,
  onDuplicate,
  onTogglePin,
  onStatusChange,
  onDelete,
  onOpenAnalytics,
  onReview,
  onOpenReview,
}: AnnouncementTableProps) {
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="w-full space-y-3 py-4">
        {[1, 2, 3, 4, 5].map((n) => (
          <div
            key={n}
            className="h-16 w-full rounded-xl bg-slate-100 dark:bg-slate-800/40 animate-pulse border border-slate-200/50 dark:border-slate-800/50"
          />
        ))}
      </div>
    );
  }

  if (announcements.length === 0) {
    return (
      <div className="w-full py-16 flex flex-col items-center justify-center text-center bg-slate-50/50 dark:bg-slate-900/30 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
        <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-3">
          <Info className="w-6 h-6" />
        </div>
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No Announcements Found</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
          No announcements match your selected filters or active tab criteria.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900 shadow-2xs">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
            <th className="py-3.5 px-4">Title & Details</th>
            <th className="py-3.5 px-3">Audience</th>
            <th className="py-3.5 px-3">Priority</th>
            <th className="py-3.5 px-3">Status</th>
            <th className="py-3.5 px-3">Published / Expired</th>
            <th className="py-3.5 px-3">Read Rate</th>
            <th className="py-3.5 px-3">Creator</th>
            <th className="py-3.5 px-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
          {announcements.map((item) => (
            <tr
              key={item.id}
              className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group ${
                item.is_pinned ? "bg-amber-500/5 dark:bg-amber-500/10" : ""
              }`}
            >
              {/* TITLE & DETAILS */}
              <td className="py-3.5 px-4 min-w-[240px] max-w-[320px]">
                <div className="flex items-start gap-2.5">
                  {item.is_pinned && (
                    <span className="p-1 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0 mt-0.5" title="Pinned Announcement">
                      <Pin className="w-3.5 h-3.5 fill-current" />
                    </span>
                  )}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h4
                        onClick={() => onView(item)}
                        className="font-bold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer transition-colors line-clamp-1"
                      >
                        {item.title}
                      </h4>
                      {item.attachments && item.attachments.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 dark:text-slate-500" title={`${item.attachments.length} Attachment(s)`}>
                          <Paperclip className="w-3 h-3" />
                          <span>{item.attachments.length}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      {stripHtml(item.content)}
                    </p>
                    {item.job_details && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[10px]">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold uppercase text-[9px]">
                          <Briefcase className="w-2.5 h-2.5" />
                          <span>{item.job_details.opportunity_type || "Job"}</span>
                        </span>
                        {item.job_details.organization_name && (
                          <span className="font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[120px]">
                            {item.job_details.organization_name}
                          </span>
                        )}
                        {item.job_details.is_verified ? (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                            <ShieldCheck className="w-2.5 h-2.5" />
                            <span>Verified</span>
                          </span>
                        ) : (
                          <span className="text-[9px] text-slate-400">Unverified</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </td>

              {/* AUDIENCE BADGE */}
              <td className="py-3.5 px-3 shrink-0 whitespace-nowrap">
                <AudienceBadge targets={item.targets} />
              </td>

              {/* PRIORITY BADGE */}
              <td className="py-3.5 px-3 shrink-0 whitespace-nowrap">
                <PriorityBadge priority={item.priority} />
              </td>

              {/* STATUS BADGE */}
              <td className="py-3.5 px-3 shrink-0 whitespace-nowrap">
                <StatusBadge status={item.status} />
              </td>

              {/* PUBLISHED / EXPIRED */}
              <td className="py-3.5 px-3 shrink-0 text-slate-600 dark:text-slate-400 text-[11px] whitespace-nowrap">
                {item.status === "scheduled" && item.scheduled_for ? (
                  <span className="text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {new Date(item.scheduled_for).toLocaleDateString()}
                  </span>
                ) : item.published_at ? (
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {new Date(item.published_at).toLocaleDateString()}
                    </div>
                    {item.expires_at && (
                      <div className="text-[10px] text-slate-400">
                        Exp: {new Date(item.expires_at).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-slate-400 italic">—</span>
                )}
              </td>

              {/* READ RATE % */}
              <td className="py-3.5 px-3 shrink-0 whitespace-nowrap">
                <div
                  onClick={() => onOpenAnalytics(item)}
                  className="cursor-pointer group/stat hover:opacity-80 transition-opacity"
                  title="Click to view full analytics"
                >
                  <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200 text-xs">
                    <span>{item.read_percentage}%</span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      ({item.read_count}/{item.recipient_count || 0})
                    </span>
                  </div>
                  <div className="w-20 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-1">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${item.read_percentage || 0}%` }}
                    />
                  </div>
                </div>
              </td>

              {/* CREATOR */}
              <td className="py-3.5 px-3 shrink-0 text-slate-600 dark:text-slate-400 text-[11px] whitespace-nowrap">
                {item.creator_name || "Admin"}
              </td>

              {/* ACTIONS */}
              <td className="py-3.5 px-3 text-right shrink-0 whitespace-nowrap">
                <div className="flex items-center justify-end gap-1.5">
                  {(item.status === "pending_review" || item.status === "changes_requested" || item.job_details) && onOpenReview && (
                    <button
                      onClick={() => onOpenReview(item)}
                      className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-colors cursor-pointer"
                      title="Inspect full submission, verify source & review"
                    >
                      Review
                    </button>
                  )}
                  {item.status === "pending_review" && onReview && (
                    <>
                      <button
                        onClick={() => onReview(item, "approve")}
                        className="px-2 py-1 text-[11px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
                        title="Quick Approve Submission"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => {
                          const reason = prompt("Enter rejection reason / feedback for expert:") || "";
                          onReview(item, "reject", reason);
                        }}
                        className="px-2 py-1 text-[11px] font-bold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer"
                        title="Quick Reject"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  <ActionMenu
                    item={item}
                    isOpen={activeMenuId === item.id}
                    onToggle={() => setActiveMenuId(activeMenuId === item.id ? null : item.id)}
                    onClose={() => setActiveMenuId(null)}
                    onView={() => onView(item)}
                    onEdit={() => onEdit(item)}
                    onDuplicate={() => onDuplicate(item)}
                    onTogglePin={() => onTogglePin(item)}
                    onStatusChange={(status) => onStatusChange(item, status)}
                    onDelete={() => onDelete(item)}
                    onOpenAnalytics={() => onOpenAnalytics(item)}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Helper to strip HTML tags for text preview */
function stripHtml(html: string): string {
  if (!html) return "";
  return html.replace(/<[^>]*>?/gm, "").trim();
}

/** Audience Badge Renderer */
function AudienceBadge({ targets }: { targets: any[] }) {
  if (!targets || targets.length === 0) {
    return (
      <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
        Everyone
      </span>
    );
  }

  const primaryTarget = targets[0];
  const type = primaryTarget?.target_type || "all";

  const labels: Record<string, string> = {
    all: "Everyone",
    everyone: "Everyone",
    student: "Students",
    aspirant: "Aspirants",
    expert: "Experts",
    specific_users: "Specific Users",
  };

  const countBadge = targets.length > 1 ? ` (+${targets.length - 1})` : "";

  return (
    <span className="px-2.5 py-1 text-[11px] font-extrabold rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 inline-flex items-center gap-1">
      <Users className="w-3 h-3" />
      <span>
        {labels[type] || type}
        {countBadge}
      </span>
    </span>
  );
}

/** Priority Badge Renderer (Icon + Label + Visual Indicator) */
function PriorityBadge({ priority }: { priority: AnnouncementPriority }) {
  if (priority === "urgent") {
    return (
      <span className="px-2.5 py-1 text-[11px] font-extrabold rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 inline-flex items-center gap-1.5">
        <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400 animate-bounce" />
        <span>URGENT</span>
      </span>
    );
  }

  if (priority === "important") {
    return (
      <span className="px-2.5 py-1 text-[11px] font-extrabold rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 inline-flex items-center gap-1.5">
        <AlertCircle className="w-3 h-3 text-amber-500" />
        <span>IMPORTANT</span>
      </span>
    );
  }

  return (
    <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 inline-flex items-center gap-1">
      <Info className="w-3 h-3" />
      <span>Normal</span>
    </span>
  );
}

/** Status Badge Renderer */
function StatusBadge({ status }: { status: AnnouncementStatus }) {
  const configs: Record<AnnouncementStatus, { label: string; className: string }> = {
    draft: {
      label: "Draft",
      className: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700",
    },
    pending_review: {
      label: "In Review",
      className: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
    },
    scheduled: {
      label: "Scheduled",
      className: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
    },
    published: {
      label: "Published",
      className: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    },
    rejected: {
      label: "Rejected",
      className: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
    },
    changes_requested: {
      label: "Changes Requested",
      className: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
    },
    expired: {
      label: "Expired",
      className: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
    },
    archived: {
      label: "Archived",
      className: "bg-slate-200/60 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700",
    },
  };

  const config = configs[status] || configs.draft;

  return (
    <span className={`px-2.5 py-1 text-[11px] font-extrabold rounded-md border ${config.className}`}>
      {config.label}
    </span>
  );
}

/** Action Dropdown Menu */
function ActionMenu({
  item,
  isOpen,
  onToggle,
  onClose,
  onView,
  onEdit,
  onDuplicate,
  onTogglePin,
  onStatusChange,
  onDelete,
  onOpenAnalytics,
}: {
  item: AnnouncementItem;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onView: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onTogglePin: () => void;
  onStatusChange: (status: AnnouncementStatus) => void;
  onDelete: () => void;
  onOpenAnalytics: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, onClose]);

  return (
    <div className="relative inline-block text-left" ref={menuRef}>
      <button
        onClick={onToggle}
        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        title="More options"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-1 w-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 py-1 text-left animate-in fade-in zoom-in-95 duration-150">
          <button
            onClick={() => {
              onView();
              onClose();
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>View Preview</span>
          </button>

          <button
            onClick={() => {
              onOpenAnalytics();
              onClose();
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>Analytics</span>
          </button>

          {/* Edit (Draft, Scheduled, Published) */}
          {["draft", "scheduled", "published"].includes(item.status) && (
            <button
              onClick={() => {
                onEdit();
                onClose();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Edit className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          )}

          {/* Pin / Unpin (Published) */}
          {item.status === "published" && (
            <button
              onClick={() => {
                onTogglePin();
                onClose();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
            >
              <Pin className="w-3.5 h-3.5" />
              <span>{item.is_pinned ? "Unpin" : "Pin to Top"}</span>
            </button>
          )}

          {/* Publish Action (Draft) */}
          {item.status === "draft" && (
            <button
              onClick={() => {
                onStatusChange("published");
                onClose();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Publish Now</span>
            </button>
          )}

          {/* Cancel Schedule Action (Scheduled) */}
          {item.status === "scheduled" && (
            <button
              onClick={() => {
                onStatusChange("draft");
                onClose();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Cancel Schedule</span>
            </button>
          )}

          {/* Duplicate */}
          <button
            onClick={() => {
              onDuplicate();
              onClose();
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate</span>
          </button>

          {/* Archive (Published, Expired) */}
          {["published", "expired"].includes(item.status) && (
            <button
              onClick={() => {
                onStatusChange("archived");
                onClose();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Archive</span>
            </button>
          )}

          {/* Restore (Archived) */}
          {item.status === "archived" && (
            <button
              onClick={() => {
                onStatusChange("draft");
                onClose();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore to Draft</span>
            </button>
          )}

          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

          {/* Delete (Draft, Archived) */}
          {["draft", "archived"].includes(item.status) && (
            <button
              onClick={() => {
                onDelete();
                onClose();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
