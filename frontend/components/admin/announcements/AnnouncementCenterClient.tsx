"use client";

import React, { useState, useEffect, useCallback } from "react";
import AnnouncementHeader from "./AnnouncementHeader";
import AnnouncementTabs, { AnnouncementTabType } from "./AnnouncementTabs";
import AnnouncementFilters from "./AnnouncementFilters";
import AnnouncementTable from "./AnnouncementTable";
import AnnouncementAnalyticsModal from "./AnnouncementAnalyticsModal";
import ConfirmationDialog from "./ConfirmationDialog";
import WizardModal from "./wizard/WizardModal";
import AdminAnnouncementReviewModal from "./AdminAnnouncementReviewModal";
import {
  AnnouncementItem,
  AdminAnnouncementFilters,
  AnnouncementStatus,
} from "@/types/announcements";
import {
  getAdminAnnouncements,
  togglePinAnnouncement,
  updateAnnouncementStatus,
  deleteAnnouncement,
  duplicateAnnouncement,
  reviewExpertAnnouncement,
} from "@/lib/actions/announcements";
import ModerationQueue from "./ModerationQueue";
import AdminAnnouncementAnalyticsOverview from "./AdminAnnouncementAnalyticsOverview";
import toast from "react-hot-toast";

export default function AnnouncementCenterClient() {
  const [activeTab, setActiveTab] = useState<AnnouncementTabType>("all");
  const [filters, setFilters] = useState<AdminAnnouncementFilters>({
    search: "",
    audience: "all",
    priority: "all",
    status: "all",
    startDate: "",
    endDate: "",
    page: 1,
    limit: 10,
  });

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);

  // Tab counters
  const [tabCounts, setTabCounts] = useState<Partial<Record<AnnouncementTabType, number>>>({
    all: 0,
    published: 0,
    scheduled: 0,
    pending_review: 0,
    drafts: 0,
    expired: 0,
    archived: 0,
    moderation: 0,
  });

  // Modal & Dialog States
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AnnouncementItem | null>(null);

  const [analyticsId, setAnalyticsId] = useState<string | null>(null);
  const [viewingItem, setViewingItem] = useState<AnnouncementItem | null>(null);
  const [reviewItem, setReviewItem] = useState<AnnouncementItem | null>(null);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    type: "delete" | "archive" | "cancel_schedule";
    item: AnnouncementItem | null;
    title: string;
    message: string;
  }>({
    isOpen: false,
    type: "delete",
    item: null,
    title: "",
    message: "",
  });

  const [isProcessingAction, setIsProcessingAction] = useState(false);

  // Fetch Announcements from Server Action
  const loadAnnouncements = useCallback(async () => {
    if (activeTab === "moderation" || activeTab === "analytics") {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const result = await getAdminAnnouncements({
        ...filters,
        tab: activeTab as any,
      });

      setAnnouncements(result.announcements);
      setTotalCount(result.total);
      setTotalPages(result.totalPages);

      // Update tab counts
      setTabCounts((prev) => ({
        ...prev,
        [activeTab]: result.total,
      }));
    } catch (err: any) {
      toast.error(err.message || "Failed to load announcements.");
    } finally {
      setIsLoading(false);
    }
  }, [filters, activeTab]);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  // Tab Change Handler
  const handleTabChange = (tab: AnnouncementTabType) => {
    setActiveTab(tab);
    setFilters((prev) => ({ ...prev, page: 1 }));
  };

  // Reset Filters Handler
  const handleResetFilters = () => {
    setFilters({
      search: "",
      audience: "all",
      priority: "all",
      status: "all",
      startDate: "",
      endDate: "",
      page: 1,
      limit: 10,
    });
  };

  // Pin Toggle Handler
  const handleTogglePin = async (item: AnnouncementItem) => {
    try {
      await togglePinAnnouncement(item.id, !item.is_pinned);
      toast.success(item.is_pinned ? "Announcement unpinned" : "Announcement pinned to top");
      loadAnnouncements();
    } catch (err: any) {
      toast.error(err.message || "Failed to update pin state.");
    }
  };

  // Duplicate Handler
  const handleDuplicate = async (item: AnnouncementItem) => {
    try {
      await duplicateAnnouncement(item.id);
      toast.success("Draft copy created!");
      setActiveTab("drafts");
      loadAnnouncements();
    } catch (err: any) {
      toast.error(err.message || "Failed to duplicate announcement.");
    }
  };

  // Status Change Trigger (Opens Safety Dialog if destructive)
  const handleStatusChange = (item: AnnouncementItem, targetStatus: AnnouncementStatus) => {
    if (targetStatus === "archived") {
      setConfirmState({
        isOpen: true,
        type: "archive",
        item,
        title: "Archive Announcement",
        message: `Are you sure you want to archive "${item.title}"? It will no longer be visible to targeted users.`,
      });
    } else if (targetStatus === "draft" && item.status === "scheduled") {
      setConfirmState({
        isOpen: true,
        type: "cancel_schedule",
        item,
        title: "Cancel Scheduled Announcement",
        message: `Are you sure you want to cancel the scheduled release for "${item.title}"? It will revert to Draft.`,
      });
    } else {
      executeStatusUpdate(item.id, targetStatus);
    }
  };

  const handleReview = async (item: AnnouncementItem, action: "approve" | "reject", reason?: string) => {
    setIsProcessingAction(true);
    try {
      await reviewExpertAnnouncement(item.id, action, reason);
      toast.success(action === "approve" ? "Announcement approved & published!" : "Submission rejected.");
      loadAnnouncements();
    } catch (err: any) {
      toast.error(err.message || "Review action failed.");
    } finally {
      setIsProcessingAction(false);
    }
  };

  const executeStatusUpdate = async (id: string, newStatus: AnnouncementStatus) => {
    setIsProcessingAction(true);
    try {
      await updateAnnouncementStatus(id, newStatus);
      toast.success(`Announcement ${newStatus} successfully!`);
      loadAnnouncements();
    } catch (err: any) {
      toast.error(err.message || "Status update failed.");
    } finally {
      setIsProcessingAction(false);
      setConfirmState((prev) => ({ ...prev, isOpen: false }));
    }
  };

  // Delete Action Trigger
  const handleDeleteTrigger = (item: AnnouncementItem) => {
    setConfirmState({
      isOpen: true,
      type: "delete",
      item,
      title: "Delete Announcement",
      message: `Are you sure you want to permanently delete "${item.title}"? This action cannot be undone.`,
    });
  };

  const executeDelete = async (id: string) => {
    setIsProcessingAction(true);
    try {
      await deleteAnnouncement(id);
      toast.success("Announcement deleted!");
      loadAnnouncements();
    } catch (err: any) {
      toast.error(err.message || "Delete failed.");
    } finally {
      setIsProcessingAction(false);
      setConfirmState((prev) => ({ ...prev, isOpen: false }));
    }
  };

  // Export CSV Handler
  const handleExportCSV = () => {
    if (announcements.length === 0) {
      toast.error("No announcements to export.");
      return;
    }

    const headers = ["ID", "Title", "Status", "Priority", "Published At", "Expires At", "Read Rate %", "Creator"];
    const rows = announcements.map((a) => [
      a.id,
      `"${a.title.replace(/"/g, '""')}"`,
      a.status,
      a.priority,
      a.published_at || "",
      a.expires_at || "",
      `${a.read_percentage || 0}%`,
      `"${(a.creator_name || "").replace(/"/g, '""')}"`,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `announcements_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success("Announcements exported as CSV!");
  };

  return (
    <div className="w-full space-y-6">
      {/* Page Header */}
      <AnnouncementHeader
        onNewAnnouncement={() => {
          setEditingItem(null);
          setIsWizardOpen(true);
        }}
        onExport={handleExportCSV}
      />

      {/* Management Tabs */}
      <AnnouncementTabs
        activeTab={activeTab}
        onTabChange={handleTabChange}
        counts={tabCounts}
      />

      {/* Moderation Queue View OR Analytics Overview OR Main Table View */}
      {activeTab === "moderation" ? (
        <ModerationQueue />
      ) : activeTab === "analytics" ? (
        <AdminAnnouncementAnalyticsOverview />
      ) : (
        <>
          {/* Filter & Search Bar */}
          <AnnouncementFilters
            filters={filters}
            onFilterChange={setFilters}
            onReset={handleResetFilters}
          />

          {/* Main Table / Data View */}
          <AnnouncementTable
            announcements={announcements}
            isLoading={isLoading}
            onView={(item) => setViewingItem(item)}
            onEdit={(item) => {
              setEditingItem(item);
              setIsWizardOpen(true);
            }}
            onDuplicate={handleDuplicate}
            onTogglePin={handleTogglePin}
            onStatusChange={handleStatusChange}
            onDelete={handleDeleteTrigger}
            onOpenAnalytics={(item) => setAnalyticsId(item.id)}
            onReview={handleReview}
            onOpenReview={(item) => setReviewItem(item)}
          />

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Showing Page {filters.page || 1} of {totalPages} ({totalCount} items)
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={(filters.page || 1) <= 1}
                  onClick={() => setFilters((p) => ({ ...p, page: (p.page || 1) - 1 }))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 font-bold disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Previous
                </button>
                <button
                  disabled={(filters.page || 1) >= totalPages}
                  onClick={() => setFilters((p) => ({ ...p, page: (p.page || 1) + 1 }))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 font-bold disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Create / Edit Announcement Wizard Modal */}
      <WizardModal
        isOpen={isWizardOpen}
        onClose={() => {
          setIsWizardOpen(false);
          setEditingItem(null);
        }}
        onSuccess={() => loadAnnouncements()}
        initialData={editingItem}
      />

      {/* Analytics Modal */}
      <AnnouncementAnalyticsModal
        announcementId={analyticsId}
        onClose={() => setAnalyticsId(null)}
      />

      {/* Detailed Admin Announcement & Job Verification Review Modal */}
      <AdminAnnouncementReviewModal
        isOpen={Boolean(reviewItem)}
        announcement={reviewItem}
        onClose={() => setReviewItem(null)}
        onSuccess={() => loadAnnouncements()}
      />

      {/* Safety Confirmation Dialog */}
      <ConfirmationDialog
        isOpen={confirmState.isOpen}
        type={confirmState.type}
        title={confirmState.title}
        message={confirmState.message}
        isProcessing={isProcessingAction}
        onConfirm={() => {
          if (!confirmState.item) return;
          if (confirmState.type === "delete") {
            executeDelete(confirmState.item.id);
          } else if (confirmState.type === "archive") {
            executeStatusUpdate(confirmState.item.id, "archived");
          } else if (confirmState.type === "cancel_schedule") {
            executeStatusUpdate(confirmState.item.id, "draft");
          }
        }}
        onClose={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
