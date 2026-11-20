"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Megaphone,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  Edit3,
  Trash2,
  BarChart3,
  FileText,
  Send,
  Sparkles,
  BookOpen,
  GraduationCap,
  Award,
  Users,
  Eye,
  Info,
  Layers,
  X,
  MessageSquare,
  ThumbsUp,
  Briefcase,
  Building2,
  Calendar,
} from "lucide-react";
import {
  AnnouncementItem,
  AnnouncementCategory,
  AnnouncementPriority,
  AudienceType,
  CreateAnnouncementInput,
  AnnouncementAnalytics,
} from "@/types/announcements";
import {
  getExpertAnnouncements,
  createExpertAnnouncement,
  updateExpertAnnouncement,
  deleteExpertAnnouncement,
  getAnnouncementAnalytics,
  getTaxonomyForTargeting,
} from "@/lib/actions/announcements";
import UserAnnouncementCenter from "@/components/announcements/UserAnnouncementCenter";
import ExpertJobUpdateModal from "./ExpertJobUpdateModal";
import ConfirmationDialog from "@/components/admin/announcements/ConfirmationDialog";
import toast from "react-hot-toast";

export default function ExpertAnnouncementStudio() {
  const [activeView, setActiveView] = useState<"studio" | "feed">("studio");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Stats
  const [stats, setStats] = useState({
    total: 0,
    published: 0,
    pending: 0,
    drafts: 0,
  });

  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isJobModalOpen, setIsJobModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AnnouncementItem | null>(null);
  const [editingJobItem, setEditingJobItem] = useState<AnnouncementItem | null>(null);
  const [analyticsItem, setAnalyticsItem] = useState<AnnouncementAnalytics | null>(null);
  const [isAnalyticsLoading, setIsAnalyticsLoading] = useState(false);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<AnnouncementItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Escape key listener for modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (deleteConfirmItem) setDeleteConfirmItem(null);
        else if (analyticsItem) setAnalyticsItem(null);
        else if (isCreateModalOpen) setIsCreateModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [deleteConfirmItem, analyticsItem, isCreateModalOpen]);

  // Form states
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<AnnouncementCategory>("academic");
  const [priority, setPriority] = useState<AnnouncementPriority>("normal");
  const [audienceType, setAudienceType] = useState<AudienceType>("all");
  const [targetId, setTargetId] = useState<string>("");
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [reactionsEnabled, setReactionsEnabled] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Taxonomy for audience targets
  const [taxonomy, setTaxonomy] = useState<{
    classes: { id: string; name: string; code: string }[];
    exams: { id: string; name: string; code: string; type: string }[];
  }>({ classes: [], exams: [] });

  const loadTaxonomy = useCallback(async () => {
    try {
      const data = await getTaxonomyForTargeting();
      if (data) {
        setTaxonomy({
          classes: data.classes || [],
          exams: data.exams || [],
        });
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  const loadExpertAnnouncements = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await getExpertAnnouncements({
        tab: statusFilter !== "all" ? (statusFilter as any) : undefined,
        search: searchQuery,
      });

      const list: AnnouncementItem[] = res.announcements || [];
      setAnnouncements(list);

      // Calculate stats based on full list
      const total = res.total || list.length;
      const pub = list.filter((a) => a.status === "published").length;
      const pend = list.filter((a) => a.status === "pending_review").length;
      const dft = list.filter((a) => a.status === "draft").length;

      setStats({
        total,
        published: pub,
        pending: pend,
        drafts: dft,
      });
    } catch {
      toast.error("Failed to load your announcements.");
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    if (activeView === "studio") {
      loadExpertAnnouncements();
      loadTaxonomy();
    }
  }, [activeView, loadExpertAnnouncements, loadTaxonomy]);

  const openCreateModal = (item?: AnnouncementItem) => {
    if (item) {
      setEditingItem(item);
      setTitle(item.title);
      setContent(item.content);
      setCategory((item.type as AnnouncementCategory) || "academic");
      setPriority(item.priority || "normal");
      const primaryTarget = item.targets?.[0];
      setAudienceType(primaryTarget?.target_type || "all");
      setTargetId(primaryTarget?.target_id || "");
      setCommentsEnabled(item.comments_enabled ?? true);
      setReactionsEnabled(item.reactions_enabled ?? true);
    } else {
      setEditingItem(null);
      setTitle("");
      setContent("");
      setCategory("academic");
      setPriority("normal");
      setAudienceType("all");
      setTargetId("");
      setCommentsEnabled(true);
      setReactionsEnabled(true);
    }
    setIsCreateModalOpen(true);
  };

  const handleSaveAnnouncement = async (publishMode: "now" | "schedule", asDraft: boolean) => {
    if (!title.trim()) {
      toast.error("Please provide an announcement title.");
      return;
    }
    if (!content.trim()) {
      toast.error("Please provide announcement content.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: CreateAnnouncementInput = {
        title: title.trim(),
        content: content.trim(),
        type: category,
        priority: priority,
        audience_type: audienceType,
        target_id: (audienceType === "class" || audienceType === "exam") ? targetId : null,
        publish_mode: asDraft ? "schedule" : publishMode,
        comments_enabled: commentsEnabled,
        reactions_enabled: reactionsEnabled,
        replies_enabled: commentsEnabled,
        author_role: "expert",
      };

      if (editingItem) {
        await updateExpertAnnouncement(editingItem.id, payload);
        toast.success(asDraft ? "Draft updated successfully." : "Updated & submitted for admin review.");
      } else {
        await createExpertAnnouncement(payload);
        toast.success(
          asDraft
            ? "Announcement saved as draft."
            : "Announcement submitted to institutional admin for review."
        );
      }

      setIsCreateModalOpen(false);
      loadExpertAnnouncements();
    } catch (err: any) {
      toast.error(err.message || "Failed to save announcement.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmItem) return;
    setIsDeleting(true);
    try {
      await deleteExpertAnnouncement(deleteConfirmItem.id);
      toast.success("Announcement deleted successfully.");
      setDeleteConfirmItem(null);
      loadExpertAnnouncements();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete announcement.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleViewAnalytics = async (item: AnnouncementItem) => {
    setIsAnalyticsLoading(true);
    try {
      const data = await getAnnouncementAnalytics(item.id);
      setAnalyticsItem(data);
    } catch {
      toast.error("Analytics not available yet.");
    } finally {
      setIsAnalyticsLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "published":
        return {
          bg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
          icon: CheckCircle2,
          label: "Published",
        };
      case "pending_review":
        return {
          bg: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
          icon: Clock,
          label: "In Review",
        };
      case "draft":
        return {
          bg: "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20",
          icon: FileText,
          label: "Draft",
        };
      case "rejected":
        return {
          bg: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
          icon: XCircle,
          label: "Changes Requested",
        };
      default:
        return {
          bg: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700",
          icon: AlertCircle,
          label: status,
        };
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Top Banner & Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shadow-xs">
            <Award className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100">
              Expert Announcement Studio
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Publish academic guidance, syllabus notes, and exam insights to students & aspirants
            </p>
          </div>
        </div>

        {/* View Toggle */}
        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
          <button
            onClick={() => setActiveView("studio")}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              activeView === "studio"
                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            My Studio
          </button>
          <button
            onClick={() => setActiveView("feed")}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              activeView === "feed"
                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            Platform Feed
          </button>
        </div>
      </div>

      {/* FEED VIEW */}
      {activeView === "feed" ? (
        <UserAnnouncementCenter role="expert" />
      ) : (
        /* STUDIO VIEW */
        <div className="space-y-6">
          {/* Stats Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <span className="text-xs font-bold text-slate-500 uppercase">Total Notices</span>
              <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1">{stats.total}</p>
            </div>
            <div className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase">Published</span>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{stats.published}</p>
            </div>
            <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5">
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase">In Review</span>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{stats.pending}</p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <span className="text-xs font-bold text-slate-500 uppercase">Drafts</span>
              <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1">{stats.drafts}</p>
            </div>
          </div>

          {/* Action Row: Filters, Search, Create Button */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            {/* Status Tabs */}
            <div role="tablist" aria-label="Announcement status filters" className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full sm:w-auto">
              {[
                { id: "all", label: "All" },
                { id: "published", label: "Published" },
                { id: "pending_review", label: "In Review" },
                { id: "drafts", label: "Drafts" },
              ].map((tab) => {
                const isSelected = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isSelected
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              {/* Search */}
              <div className="relative flex-1 sm:w-60">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search my notices..."
                  aria-label="Search my notices"
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all shadow-2xs"
                />
              </div>

              {/* Create Buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setEditingJobItem(null);
                    setIsJobModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md shadow-emerald-600/20 whitespace-nowrap"
                >
                  <Briefcase className="w-4 h-4" />
                  <span>Post Job Update</span>
                </button>
                <button
                  onClick={() => openCreateModal()}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md shadow-indigo-600/20 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Notice</span>
                </button>
              </div>
            </div>
          </div>

          {/* Announcements Grid */}
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-44 rounded-2xl bg-slate-100 dark:bg-slate-800/40 animate-pulse border border-slate-200/50 dark:border-slate-800/50"
                />
              ))}
            </div>
          ) : announcements.length === 0 ? (
            <div className="py-16 text-center bg-slate-50/50 dark:bg-slate-900/30 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
              <Megaphone className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No Announcements Found</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Share your knowledge! Click "+ New Notice" to create an academic announcement.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {announcements.map((item) => {
                const statusMeta = getStatusBadge(item.status);
                const StatusIcon = statusMeta.icon;
                const isJobUpdate = Boolean(
                  item.job_details ||
                  item.type === "job_update" ||
                  item.type === "internship" ||
                  item.type === "apprenticeship"
                );

                return (
                  <div
                    key={item.id}
                    className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between"
                  >
                    <div>
                      {/* Top Header */}
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="flex items-center flex-wrap gap-1.5">
                          {/* Status Badge */}
                          <span
                            className={`flex items-center gap-1 px-2 py-0.5 text-[10px] font-extrabold rounded-md border ${statusMeta.bg}`}
                          >
                            <StatusIcon className="w-3 h-3" />
                            <span>{statusMeta.label}</span>
                          </span>

                          {/* Category Badge */}
                          {isJobUpdate ? (
                            <span className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 uppercase">
                              <Briefcase className="w-3 h-3" />
                              {item.job_details?.opportunity_type || item.type}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 uppercase">
                              {item.type}
                            </span>
                          )}

                          {/* Priority */}
                          {item.priority === "important" && (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              Important
                            </span>
                          )}
                        </div>

                        {/* Card Actions */}
                        <div className="flex items-center gap-1">
                          {item.status === "published" && (
                            <button
                              onClick={() => handleViewAnalytics(item)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                              title="View Analytics"
                              aria-label="View Analytics for this announcement"
                            >
                              <BarChart3 className="w-4 h-4" />
                            </button>
                          )}

                          <button
                            onClick={() => {
                              if (isJobUpdate) {
                                setEditingJobItem(item);
                                setIsJobModalOpen(true);
                              } else {
                                openCreateModal(item);
                              }
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                            title="Edit Announcement"
                            aria-label="Edit Announcement"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => setDeleteConfirmItem(item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                            title="Delete Announcement"
                            aria-label="Delete Announcement"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Title */}
                      <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 line-clamp-1">
                        {item.title}
                      </h3>

                      {/* Job Snippet if present */}
                      {item.job_details?.organization_name && (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mt-1">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{item.job_details.organization_name}</span>
                          {item.job_details.location && (
                            <span className="text-slate-400 shrink-0 text-[11px]">• {item.job_details.location}</span>
                          )}
                        </div>
                      )}

                      {/* Application Deadline if present */}
                      {item.job_details?.application_deadline && (
                        <div className="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-1">
                          <Calendar className="w-3 h-3 shrink-0" />
                          <span>Deadline: {new Date(item.job_details.application_deadline).toLocaleDateString()}</span>
                        </div>
                      )}

                      {/* Content Preview */}
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                        {item.content.replace(/<[^>]*>?/gm, "").trim()}
                      </p>

                      {/* Review Feedback note if rejected */}
                      {item.status === "rejected" && item.metadata?.review_feedback && (
                        <div className="mt-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs">
                          <span className="font-bold">Review Feedback:</span> {item.metadata.review_feedback}
                        </div>
                      )}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-between pt-3 mt-4 border-t border-slate-100 dark:border-slate-800/60 text-[11px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(item.created_at).toLocaleDateString()}</span>
                      </span>

                      <div className="flex items-center gap-3">
                        {item.reactions_enabled !== false && (
                          <span className="flex items-center gap-1">
                            <ThumbsUp className="w-3 h-3 text-indigo-500" />
                            <span>{item.reaction_summary?.total || 0}</span>
                          </span>
                        )}
                        {item.comments_enabled !== false && (
                          <span className="flex items-center gap-1">
                            <MessageSquare className="w-3 h-3 text-cyan-500" />
                            <span>{item.comments_count || 0}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CREATE / EDIT ANNOUNCEMENT MODAL */}
      {isCreateModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="expert-notice-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h2 id="expert-notice-modal-title" className="text-base font-black text-slate-900 dark:text-slate-100">
                  {editingItem ? "Edit Academic Notice" : "New Academic Notice"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close academic notice modal"
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-4">
              {/* Notice note */}
              <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-xs text-indigo-700 dark:text-indigo-300 flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Expert notices are reviewed by institutional admins before publication to ensure quality & academic alignment.
                </span>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., JEE Advanced 2026: Physics High-Yield Formulas & Exam Tips"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              {/* Category & Priority Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Academic Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="academic">Academic Notice / Course Notice</option>
                    <option value="exam_syllabus">Exam & Syllabus Update</option>
                    <option value="exam_strategy">Exam Strategy & Prep</option>
                    <option value="expert_insights">Expert Insights & Guidance</option>
                    <option value="study_tips">Study Tips & Routines</option>
                    <option value="learning_resources">Learning Resources & Notes</option>
                    <option value="career_guidance">Career Guidance & Pathways</option>
                    <option value="community">Educational Community Discussion</option>
                    <option value="exam">Exam Update (Legacy)</option>
                    <option value="expert">Expert Advice (Legacy)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as AnnouncementPriority)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                  </select>
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    (Urgent priority is reserved for Admin system alerts)
                  </span>
                </div>
              </div>

              {/* Audience Targeting */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Target Audience *
                  </label>
                  <select
                    value={audienceType}
                    onChange={(e) => {
                      setAudienceType(e.target.value as AudienceType);
                      setTargetId("");
                    }}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="all">Everyone (Students & Aspirants)</option>
                    <option value="student">All Students</option>
                    <option value="aspirant">All Aspirants</option>
                    <option value="class">Specific Student Class</option>
                    <option value="exam">Specific Target Exam</option>
                  </select>
                </div>

                {audienceType === "class" && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Select Class *
                    </label>
                    <select
                      value={targetId}
                      onChange={(e) => setTargetId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="">-- Choose Class --</option>
                      {taxonomy.classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {audienceType === "exam" && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Select Exam *
                    </label>
                    <select
                      value={targetId}
                      onChange={(e) => setTargetId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      <option value="">-- Choose Exam --</option>
                      {taxonomy.exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name} ({ex.code})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Content */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Content *
                </label>
                <textarea
                  rows={6}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write clear, comprehensive guidance, dates, references or recommendations..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              {/* Discussion & Reaction Toggles */}
              <div className="flex items-center gap-6 pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={commentsEnabled}
                    onChange={(e) => setCommentsEnabled(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                  />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Enable Student Discussions & Comments
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reactionsEnabled}
                    onChange={(e) => setReactionsEnabled(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                  />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Enable Reactions (Like, Helpful, etc.)
                  </span>
                </label>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              <button
                type="button"
                onClick={() => handleSaveAnnouncement("schedule", true)}
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer disabled:opacity-50"
              >
                Save as Draft
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveAnnouncement("now", false)}
                  disabled={isSubmitting}
                  className="flex items-center gap-1.5 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md shadow-indigo-600/20 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{editingItem ? "Update & Submit" : "Submit for Review"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ANALYTICS MODAL */}
      {/* ANNOUNCEMENT ANALYTICS MODAL */}
      {analyticsItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="expert-analytics-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h3 id="expert-analytics-modal-title" className="text-sm font-black text-slate-900 dark:text-slate-100">
                  Announcement Reach & Engagement
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close analytics modal"
                onClick={() => setAnalyticsItem(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 line-clamp-1">
                {analyticsItem.title}
              </h4>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Total Targeted</span>
                  <p className="text-lg font-black text-slate-900 dark:text-slate-100 mt-0.5">
                    {analyticsItem.total_recipients}
                  </p>
                </div>

                <div className="p-3 bg-indigo-500/5 dark:bg-indigo-500/10 rounded-xl border border-indigo-500/20">
                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase">
                    Read Rate
                  </span>
                  <p className="text-lg font-black text-indigo-600 dark:text-indigo-400 mt-0.5">
                    {analyticsItem.read_rate}% ({analyticsItem.read_count})
                  </p>
                </div>

                <div className="p-3 bg-emerald-500/5 dark:bg-emerald-500/10 rounded-xl border border-emerald-500/20">
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">
                    Acknowledged
                  </span>
                  <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {analyticsItem.acknowledged_count}
                  </p>
                </div>

                <div className="p-3 bg-cyan-500/5 dark:bg-cyan-500/10 rounded-xl border border-cyan-500/20">
                  <span className="text-[10px] font-bold text-cyan-600 dark:text-cyan-400 uppercase">
                    Attachments
                  </span>
                  <p className="text-lg font-black text-cyan-600 dark:text-cyan-400 mt-0.5">
                    {analyticsItem.attachments_count}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setAnalyticsItem(null)}
                className="px-4 py-2 text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION DIALOG FOR DELETE */}
      <ConfirmationDialog
        isOpen={Boolean(deleteConfirmItem)}
        type="delete"
        title="Delete Announcement"
        message={`Are you sure you want to delete "${deleteConfirmItem?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Permanently"
        isProcessing={isDeleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteConfirmItem(null)}
      />

      {/* EXPERT JOB UPDATE MODAL */}
      <ExpertJobUpdateModal
        isOpen={isJobModalOpen}
        onClose={() => {
          setIsJobModalOpen(false);
          setEditingJobItem(null);
        }}
        onSuccess={() => {
          loadExpertAnnouncements();
        }}
        initialItem={editingJobItem}
        taxonomy={taxonomy}
      />
    </div>
  );
}
