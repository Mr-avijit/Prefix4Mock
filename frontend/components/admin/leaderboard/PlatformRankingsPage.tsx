"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Trophy,
  TrendingUp,
  GraduationCap,
  CheckCircle,
  Download,
  Filter,
  Search,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Star,
  User,
  Clock,
  Settings,
  AlertTriangle,
  Trash2,
  Edit2,
  ShieldAlert,
  Eye,
  FileText,
  X,
  Calendar,
  Mail,
  Phone,
  MapPin,
  Activity,
  Check,
  RotateCcw,
  Sparkles,
  Info,
  Target,
  Award,
  Zap,
  BookOpen,
  Users,
  Layers,
  Loader2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";

// Actions
import {
  getRankingsSummary,
  getRankingsList,
  getRankingsTaxonomy,
  getUserRankingsAnalytics,
  saveUserRankingsNotes,
  getUserNotes,
  createUserNote,
  updateUserNote,
  deleteUserNote,
  CandidateNoteItem,
  executeRankingsBulkAction,
  updateCandidateStatus,
  exportRankingsCSV,
  RankingsSummary as SummaryType,
  RankingListItem,
  RankingsTaxonomy,
  UserRankingsAnalytics
} from "@/lib/actions/rankings";

// Layout & Components
import PageContainer from "@/components/dashboard/layout/PageContainer";
import { Button } from "@/components/ui/button";

export default function PlatformRankingsPage() {
  // --- STATE ---
  const [role, setRole] = useState<"student" | "aspirant" | "expert">("student");
  const [selectedPeriod, setSelectedPeriod] = useState<"7d" | "30d" | "90d" | "all">("30d");
  const [search, setSearch] = useState("");
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState("rank");
  const [sortOrder, setSortOrder] = useState<"ASC" | "DESC">("ASC");

  // Advanced Filters State
  const [selectedFilters, setSelectedFilters] = useState<{
    board: string;
    class: string;
    stream: string;
    subject: string;
    exam: string;
    examCategory: string;
    language: string;
    status: string;
    state: string;
    country: string;
  }>({
    board: "",
    class: "",
    stream: "",
    subject: "",
    exam: "",
    examCategory: "",
    language: "",
    status: "",
    state: "",
    country: ""
  });

  // Dynamic Taxonomy State
  const [taxonomy, setTaxonomy] = useState<RankingsTaxonomy | null>(null);
  const [isTaxonomyLoading, setIsTaxonomyLoading] = useState(false);

  // Data State
  const [summaryData, setSummaryData] = useState<SummaryType | null>(null);
  const [listRows, setListRows] = useState<RankingListItem[]>([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    pages: 1,
    hasNext: false,
    hasPrev: false
  });

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isStatsLoading, setIsStatsLoading] = useState(true);

  // Phase 6: Bulk Actions & Operational State
  const [bulkConfirmAction, setBulkConfirmAction] = useState<"verify" | "suspend" | null>(null);
  const [isExecutingBulkAction, setIsExecutingBulkAction] = useState(false);
  const [bulkActionReason, setBulkActionReason] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Drawer Profile State
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [profileData, setProfileData] = useState<UserRankingsAnalytics | null>(null);
  const [isProfileLoading, setIsProfileLoading] = useState(false);

  // Persistent Admin Notes State inside drawer
  const [adminNotes, setAdminNotes] = useState("");
  const [expertFeedback, setExpertFeedback] = useState("");
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [notesHistory, setNotesHistory] = useState<CandidateNoteItem[]>([]);
  const [notesViewMode, setNotesViewMode] = useState<"quick" | "log">("quick");
  const [newLogContent, setNewLogContent] = useState("");
  const [newLogType, setNewLogType] = useState<"admin_note" | "expert_feedback">("admin_note");
  const [isCreatingLog, setIsCreatingLog] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");
  const [isUpdatingNote, setIsUpdatingNote] = useState(false);
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);
  const [isDeletingNote, setIsDeletingNote] = useState(false);

  // Jump page input
  const [jumpPageInput, setJumpPageInput] = useState("");

  // Refs for count animation timestamps
  const [lastUpdatedTime, setLastUpdatedTime] = useState("");

  // Clear selection on page change, role change, filter change, or sort change
  useEffect(() => {
    setSelectedIds([]);
  }, [role, currentPage, selectedFilters, search, sortBy, sortOrder]);

  // --- FETCHING DYNAMIC TAXONOMY ---
  useEffect(() => {
    let isMounted = true;
    const fetchTaxonomyData = async () => {
      setIsTaxonomyLoading(true);
      try {
        const res = await getRankingsTaxonomy();
        if (isMounted && res.success && res.data) {
          setTaxonomy(res.data);
        }
      } catch (err) {
        console.error("Failed to load taxonomy:", err);
      } finally {
        if (isMounted) setIsTaxonomyLoading(false);
      }
    };
    fetchTaxonomyData();
    return () => {
      isMounted = false;
    };
  }, []);

  // --- FETCHING SUMMARY STATS ---
  const fetchSummary = async (targetPeriod: "7d" | "30d" | "90d" | "all" = selectedPeriod) => {
    setIsStatsLoading(true);
    try {
      const res = await getRankingsSummary(role, targetPeriod);
      if (res.success && res.data) {
        setSummaryData(res.data);
        setLastUpdatedTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      } else {
        toast.error("Failed to load rankings summary.");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsStatsLoading(false);
    }
  };

  // --- FETCHING RANKINGS LIST ---
  const fetchRankings = async (targetPeriod: "7d" | "30d" | "90d" | "all" = selectedPeriod) => {
    setIsLoading(true);
    try {
      const res = await getRankingsList({
        role,
        search,
        page: currentPage,
        limit: pageSize,
        sortBy,
        sortOrder,
        period: targetPeriod,
        filters: selectedFilters
      });

      if (res.success && res.rows) {
        setListRows(res.rows);
        setIsSuperAdmin(res.isSuperAdmin || false);
        if (res.pagination) {
          setPagination({
            total: res.pagination.total,
            page: res.pagination.page,
            limit: res.pagination.limit,
            pages: res.pagination.pages,
            hasNext: res.pagination.hasNext,
            hasPrev: res.pagination.hasPrev
          });
        }
      } else {
        toast.error(res.error || "Failed to load rankings.");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch when dependency changes
  useEffect(() => {
    fetchSummary(selectedPeriod);
  }, [role, selectedPeriod]);

  useEffect(() => {
    fetchRankings(selectedPeriod);
  }, [role, search, currentPage, pageSize, sortBy, sortOrder, selectedFilters, selectedPeriod]);

  // Reset pagination on tab/role switch
  const handleRoleChange = (newRole: "student" | "aspirant" | "expert") => {
    setRole(newRole);
    setCurrentPage(1);
    setSortBy("rank");
    setSortOrder("ASC");
    setSelectedIds([]);
  };

  // Clear search field
  const handleClearSearch = () => {
    setSearch("");
    setCurrentPage(1);
  };

  // Filter change handlers
  const handleFilterChange = (key: string, value: string) => {
    setSelectedFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  // Cascading Handler: Class -> Stream
  const handleClassChange = (newClass: string) => {
    setSelectedFilters(prev => {
      const next = { ...prev, class: newClass };
      if (newClass && taxonomy?.classes) {
        const classObj = taxonomy.classes.find(c => c.name.toLowerCase() === newClass.toLowerCase());
        if (classObj && prev.stream && taxonomy.academic_streams) {
          const streamObj = taxonomy.academic_streams.find(
            s => s.name.toLowerCase() === prev.stream.toLowerCase() || s.code.toLowerCase() === prev.stream.toLowerCase()
          );
          if (
            streamObj &&
            (streamObj.min_class_sort_order > classObj.sort_order || streamObj.max_class_sort_order < classObj.sort_order)
          ) {
            next.stream = ""; // Auto-reset stream if out of class sort order bounds!
          }
        }
      }
      return next;
    });
    setCurrentPage(1);
  };

  // Cascading Handler: Exam Category -> Target Exam
  const handleExamCategoryChange = (newCategory: string) => {
    setSelectedFilters(prev => {
      const next = { ...prev, examCategory: newCategory };
      if (newCategory && taxonomy?.exam_categories && prev.exam && taxonomy.exams) {
        const catObj = taxonomy.exam_categories.find(
          c => c.name.toLowerCase() === newCategory.toLowerCase() || c.code.toLowerCase() === newCategory.toLowerCase()
        );
        if (catObj) {
          const examObj = taxonomy.exams.find(e => e.name.toLowerCase() === prev.exam.toLowerCase());
          const isMatch =
            examObj &&
            (examObj.id === catObj.exam_id ||
              examObj.exam_type.toLowerCase() === catObj.name.toLowerCase() ||
              examObj.name.toLowerCase().includes(catObj.name.toLowerCase()));
          if (!isMatch) {
            next.exam = ""; // Auto-reset exam if outside chosen category!
          }
        }
      }
      return next;
    });
    setCurrentPage(1);
  };

  const handleClearAllFilters = () => {
    setSelectedFilters({
      board: "",
      class: "",
      stream: "",
      subject: "",
      exam: "",
      examCategory: "",
      language: "",
      status: "",
      state: "",
      country: ""
    });
    setCurrentPage(1);
  };

  // Active filter count
  const activeFilterCount = Object.entries(selectedFilters).filter(([_, val]) => Boolean(val && val.trim().length > 0)).length;

  // Selection handlers with Set deduplication
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      const pageIds = listRows.map(r => r.id);
      setSelectedIds(prev => Array.from(new Set([...prev, ...pageIds])));
    } else {
      const pageIdSet = new Set(listRows.map(r => r.id));
      setSelectedIds(prev => prev.filter(id => !pageIdSet.has(id)));
    }
  };

  const handleSelectRow = (id: string, checked: boolean) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return Array.from(next);
    });
  };

  // Sorting handlers
  const handleSort = (column: string) => {
    if (sortBy === column) {
      setSortOrder(prev => (prev === "ASC" ? "DESC" : "ASC"));
    } else {
      setSortBy(column);
      const isAscFirst = column === "rank" || column === "air" || column === "name" || column === "class";
      setSortOrder(isAscFirst ? "ASC" : "DESC");
    }
    setCurrentPage(1);
  };

  // Jump page submission
  const handleJumpPage = (e: React.FormEvent) => {
    e.preventDefault();
    const pageNum = parseInt(jumpPageInput);
    if (isNaN(pageNum) || pageNum < 1 || pageNum > pagination.pages) {
      toast.error(`Please enter a valid page number between 1 and ${pagination.pages}`);
      setJumpPageInput("");
      return;
    }
    setCurrentPage(pageNum);
    setJumpPageInput("");
  };

  // Open candidate details drawer
  const handleOpenDrawer = async (userId: string, name: string) => {
    setActiveProfileId(userId);
    setIsProfileLoading(true);
    setProfileData(null);
    setNotesHistory([]);
    setLastSavedTime(null);
    setEditingNoteId(null);
    setDeletingNoteId(null);
    try {
      const res = await getUserRankingsAnalytics(userId, role);
      if (res.success && res.data) {
        setProfileData(res.data);
        setAdminNotes(res.data.admin_notes || "");
        setExpertFeedback(res.data.expert_feedback || "");
        if (res.data.notes_history) {
          setNotesHistory(res.data.notes_history);
        }
      } else {
        toast.error(res.error || "Failed to load analytic profile.");
        setActiveProfileId(null);
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to connect to server.");
      setActiveProfileId(null);
    } finally {
      setIsProfileLoading(false);
    }
  };

  // Save notes inside drawer
  const handleSaveNotes = async () => {
    if (!activeProfileId) return;
    if (adminNotes.trim() === "" && expertFeedback.trim() === "") {
      toast.error("Please enter admin notes or academic feedback.");
      return;
    }
    setIsSavingNotes(true);
    try {
      const res = await saveUserRankingsNotes(activeProfileId, adminNotes, expertFeedback);
      if (res.success) {
        toast.success("Candidate notes persisted successfully.");
        setLastSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        // Refresh notes history from server
        const notesRes = await getUserNotes(activeProfileId);
        if (notesRes.success && notesRes.data) {
          setNotesHistory(notesRes.data);
        }
        if (profileData) {
          setProfileData({
            ...profileData,
            admin_notes: adminNotes,
            expert_feedback: expertFeedback
          });
        }
      } else {
        toast.error(res.error || "Failed to persist notes.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Network error while saving notes. Draft preserved.");
    } finally {
      setIsSavingNotes(false);
    }
  };

  // Create single note entry in log
  const handleCreateLogNote = async () => {
    if (!activeProfileId) return;
    if (!newLogContent.trim()) {
      toast.error("Note content cannot be empty.");
      return;
    }
    setIsCreatingLog(true);
    try {
      const res = await createUserNote(activeProfileId, newLogContent.trim(), newLogType);
      if (res.success && res.data) {
        toast.success("Note record created.");
        setNotesHistory([res.data, ...notesHistory]);
        setNewLogContent("");
        if (newLogType === "admin_note") setAdminNotes(res.data.content);
        if (newLogType === "expert_feedback") setExpertFeedback(res.data.content);
      } else {
        toast.error(res.error || "Failed to create note.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Error creating note. Draft preserved.");
    } finally {
      setIsCreatingLog(false);
    }
  };

  // Update existing note
  const handleSaveEditNote = async (noteId: string) => {
    if (!editingContent.trim()) {
      toast.error("Note content cannot be empty.");
      return;
    }
    setIsUpdatingNote(true);
    try {
      const res = await updateUserNote(noteId, editingContent.trim());
      if (res.success && res.data) {
        toast.success("Note updated successfully.");
        setNotesHistory(notesHistory.map(n => n.id === noteId ? { ...n, content: res.data!.content, updated_at: res.data!.updated_at } : n));
        setEditingNoteId(null);
        setEditingContent("");
      } else {
        toast.error(res.error || "Failed to update note.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Error updating note.");
    } finally {
      setIsUpdatingNote(false);
    }
  };

  // Delete note
  const handleConfirmDeleteNote = async (noteId: string) => {
    setIsDeletingNote(true);
    try {
      const res = await deleteUserNote(noteId);
      if (res.success) {
        toast.success("Note removed.");
        setNotesHistory(notesHistory.filter(n => n.id !== noteId));
        setDeletingNoteId(null);
      } else {
        toast.error(res.error || "Failed to delete note.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Error deleting note.");
    } finally {
      setIsDeletingNote(false);
    }
  };

  // Helper: Trigger browser file download from CSV text
  const triggerCSVDownload = (csvContent: string, filename: string) => {
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Bulk Actions
  const handleBulkVerify = () => {
    if (!isSuperAdmin) {
      toast.error("Access Denied: Only Super Admins can execute batch verification.");
      return;
    }
    if (selectedIds.length === 0) {
      toast.error("Please select at least one candidate.");
      return;
    }
    setBulkActionReason("");
    setBulkConfirmAction("verify");
  };

  const handleBulkSuspend = () => {
    if (!isSuperAdmin) {
      toast.error("Access Denied: Only Super Admins can suspend users from the platform.");
      return;
    }
    if (selectedIds.length === 0) {
      toast.error("Please select at least one candidate.");
      return;
    }
    setBulkActionReason("");
    setBulkConfirmAction("suspend");
  };

  const handleConfirmBulkAction = async () => {
    if (!bulkConfirmAction || selectedIds.length === 0) return;
    setIsExecutingBulkAction(true);
    try {
      const res = await executeRankingsBulkAction(
        bulkConfirmAction,
        selectedIds,
        bulkActionReason.trim() || undefined
      );
      if (res.success) {
        toast.success(
          `Successfully ${bulkConfirmAction === "verify" ? "verified" : "suspended"} ${res.processedCount || selectedIds.length} candidate(s).`
        );
        if (res.failedCount && res.failedCount > 0) {
          toast.error(`${res.failedCount} candidate(s) could not be updated.`);
        }
        setSelectedIds([]);
        setBulkConfirmAction(null);
        setBulkActionReason("");
        fetchRankings(selectedPeriod);
        fetchSummary(selectedPeriod);
      } else {
        toast.error(res.error || `Failed to execute bulk ${bulkConfirmAction}.`);
      }
    } catch (err: any) {
      console.error("Bulk action failed:", err);
      toast.error("Network error while executing bulk action.");
    } finally {
      setIsExecutingBulkAction(false);
    }
  };

  const handleBulkExport = async () => {
    if (selectedIds.length === 0) {
      toast.error("Please select at least one candidate to export.");
      return;
    }
    setIsExporting(true);
    const toastId = toast.loading(`Preparing CSV export for ${selectedIds.length} selected candidate(s)...`);
    try {
      const res = await exportRankingsCSV({
        role,
        period: selectedPeriod,
        search,
        filters: selectedFilters,
        userIds: selectedIds,
      });
      if (res.success && res.csv) {
        triggerCSVDownload(res.csv, res.filename || `platform_rankings_${role}_selected.csv`);
        toast.success(`Exported ${selectedIds.length} candidate record(s) successfully.`, { id: toastId });
      } else {
        toast.error(res.error || "Failed to generate CSV export.", { id: toastId });
      }
    } catch (err: any) {
      console.error("Bulk export error:", err);
      toast.error("Network error while exporting data.", { id: toastId });
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportData = async () => {
    setIsExporting(true);
    const toastId = toast.loading(`Preparing platform rankings CSV (${role.toUpperCase()})...`);
    try {
      const res = await exportRankingsCSV({
        role,
        period: selectedPeriod,
        search,
        filters: selectedFilters,
      });
      if (res.success && res.csv) {
        triggerCSVDownload(res.csv, res.filename || `platform_rankings_${role}_${selectedPeriod}.csv`);
        toast.success("Platform rankings exported successfully.", { id: toastId });
      } else {
        toast.error(res.error || "Failed to export ranking data.", { id: toastId });
      }
    } catch (err: any) {
      console.error("Export error:", err);
      toast.error("Network error while exporting rankings.", { id: toastId });
    } finally {
      setIsExporting(false);
    }
  };

  // Individual Candidate Status Update
  const handleUpdateCandidateStatus = async (
    targetUserId: string,
    newStatus: "approved" | "suspended" | "active"
  ) => {
    if (!isSuperAdmin) {
      toast.error("Access Denied: Only Super Admins can modify candidate status.");
      return;
    }
    setIsUpdatingStatus(true);
    try {
      const res = await updateCandidateStatus(targetUserId, newStatus);
      if (res.success && res.data) {
        toast.success(`Candidate status changed to ${newStatus}.`);
        if (profileData && profileData.id === targetUserId) {
          setProfileData({ ...profileData, account_status: newStatus });
        }
        fetchRankings(selectedPeriod);
        fetchSummary(selectedPeriod);
      } else {
        toast.error(res.error || "Failed to update candidate status.");
      }
    } catch (err: any) {
      console.error("Status update error:", err);
      toast.error("Network error while updating candidate status.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Sparkline calculation
  const getSparklinePath = (points: number[]) => {
    if (!points || points.length === 0) return "";
    const w = 80;
    const h = 32;
    const min = Math.min(...points);
    const max = Math.max(...points);
    const range = max - min === 0 ? 1 : max - min;
    const coords = points.map((val, idx) => {
      const x = (idx / (points.length - 1)) * w;
      const y = h - ((val - min) / range) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `M ${coords.join(" L ")}`;
  };

  return (
    <PageContainer>
      {/* Header section with Period Selector */}
      <div className="mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Trophy className="text-primary w-6 h-6" /> Platform Rankings
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Monitor and manage verified candidate rankings, authentic performance logs, and temporal metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period Selector Button Group */}
          <div className="flex items-center p-1 bg-[#060814] border border-[#161F30] rounded-xl select-none h-10 shadow-sm">
            {(
              [
                { id: "7d", label: "7 Days" },
                { id: "30d", label: "30 Days" },
                { id: "90d", label: "90 Days" },
                { id: "all", label: "All Time" },
              ] as const
            ).map(item => (
              <button
                key={item.id}
                onClick={() => {
                  setSelectedPeriod(item.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold focus:outline-none transition-all ${
                  selectedPeriod === item.id
                    ? "bg-[#161F30] text-primary border border-primary/30 font-bold shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <Button
            onClick={handleExportData}
            variant="outline"
            disabled={isExporting}
            className="bg-[#0B0F19] hover:bg-[#161F30] border-[#161F30] text-white hover:text-white flex items-center gap-2 h-10 px-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
          >
            {isExporting ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : <Download className="w-4 h-4" />}
            {isExporting ? "Exporting..." : "Export Data"}
          </Button>
        </div>
      </div>

      {/* KPI Stats cards - Dynamic & Role-Aware */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {/* Card 1: Top Ranking Candidate */}
        <div className="bg-[#0B0F19]/90 border border-[#161F30] p-4 rounded-2xl shadow-md relative overflow-hidden group hover:border-[#233648] hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              {role === "student" ? "Rank #1 Student" : role === "expert" ? "Top SME Expert" : "AIR #1 Aspirant"}
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 group-hover:scale-110 transition-transform">
              <Trophy className="w-4 h-4" />
            </div>
          </div>
          {isStatsLoading || !summaryData ? (
            <div className="animate-pulse flex items-center gap-3 py-2">
              <div className="w-9 h-9 rounded-full bg-slate-800"></div>
              <div className="flex-1 space-y-2">
                <div className="h-3 bg-slate-800 rounded w-2/3"></div>
                <div className="h-2.5 bg-slate-800 rounded w-1/2"></div>
              </div>
            </div>
          ) : (
            (() => {
              const currentTop =
                role === "student"
                  ? summaryData.student.top_student
                  : role === "expert"
                  ? summaryData.expert.top_expert
                  : summaryData.aspirant.top_aspirant;

              if (!currentTop) {
                return (
                  <div className="py-2 text-xs text-slate-400 text-left">
                    <p className="font-semibold text-slate-300">No attempts recorded yet</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">Top rank will update as candidates complete mock exams.</p>
                  </div>
                );
              }

              return (
                <div className="flex items-center gap-3 py-1">
                  <img
                    src={currentTop.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(currentTop.name)}&background=1e293b&color=94a3b8`}
                    alt="User Avatar"
                    className="w-10 h-10 rounded-full object-cover border-2 border-amber-500/40 shadow-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white truncate">
                      {currentTop.name}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {role === "student" ? ((currentTop as any).school || "Enrolled Institution") : ""}
                      {role === "aspirant" ? ((currentTop as any).exam || "Competitive Exam") : ""}
                      {role === "expert" ? ((currentTop as any).subject || "Subject Expert") : ""}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 text-[10px] font-black bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-md">
                        {role === "expert" ? (currentTop as any).rating : (currentTop as any).score}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()
          )}
          <div className="mt-2 pt-2 border-t border-[#161F30]/60 flex items-center justify-between text-[10px] text-slate-500">
            <span>Verified Candidate</span>
            <span>{lastUpdatedTime || "--:--"}</span>
          </div>
        </div>

        {/* Card 2: Primary Performance Score */}
        <div className="bg-[#0B0F19]/90 border border-[#161F30] p-4 rounded-2xl shadow-md relative overflow-hidden group hover:border-[#233648] hover:shadow-lg hover:shadow-blue-500/5 transition-all duration-300 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-blue-400" />
              {role === "student" ? "Avg. Student Score" : role === "expert" ? "Questions Created" : "Avg. Mock Score"}
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 group-hover:scale-110 transition-transform">
              {role === "expert" ? <Layers className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
            </div>
          </div>
          {isStatsLoading || !summaryData ? (
            <div className="animate-pulse space-y-2 py-2">
              <div className="h-6 bg-slate-800 rounded w-1/3"></div>
              <div className="h-2.5 bg-slate-800 rounded w-1/2"></div>
            </div>
          ) : (
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black tracking-tight text-white">
                  {role === "student" ? summaryData.student.avg_score : ""}
                  {role === "expert" ? summaryData.expert.questions_created.toLocaleString() : ""}
                  {role === "aspirant" ? summaryData.aspirant.avg_mock_score : ""}
                </span>
                {(role === "student" || role === "aspirant") && (
                  <span className="text-xs text-slate-400 font-semibold">pts</span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {role === "student" ? "Platform academic mean score" : ""}
                {role === "expert" ? "Total questions in global bank" : ""}
                {role === "aspirant" ? "Mean score across competitive mocks" : ""}
              </p>
            </div>
          )}
          {summaryData && (
            <div className="absolute top-10 right-2 w-20 h-10 opacity-35 pointer-events-none">
              <svg className="w-full h-full">
                <path
                  d={getSparklinePath(
                    role === "student"
                      ? summaryData.student.sparkline
                      : role === "expert"
                      ? summaryData.expert.sparkline
                      : summaryData.aspirant.sparkline
                  )}
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          )}
          <div className="mt-2 pt-2 border-t border-[#161F30]/60 flex items-center justify-between text-[10px] text-slate-500">
            <span className="text-slate-400 font-medium">
              {summaryData?.period_label ||
                (selectedPeriod === "7d"
                  ? "7-Day Trend"
                  : selectedPeriod === "90d"
                  ? "90-Day Trend"
                  : selectedPeriod === "all"
                  ? "12-Month Trend"
                  : "30-Day Trend")}
            </span>
            <span>{lastUpdatedTime || "--:--"}</span>
          </div>
        </div>

        {/* Card 3: Quality & Accuracy / Attendance */}
        <div className="bg-[#0B0F19]/90 border border-[#161F30] p-4 rounded-2xl shadow-md relative overflow-hidden group hover:border-[#233648] hover:shadow-lg hover:shadow-purple-500/5 transition-all duration-300 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-purple-400 flex items-center gap-1.5">
              {role === "student" ? "Completion Rate" : role === "expert" ? "QA Approval Rate" : "Peak Accuracy"}
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 group-hover:scale-110 transition-transform">
              {role === "student" ? <GraduationCap className="w-4 h-4" /> : role === "aspirant" ? <Target className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
            </div>
          </div>
          {isStatsLoading || !summaryData ? (
            <div className="animate-pulse space-y-2 py-2">
              <div className="h-6 bg-slate-800 rounded w-1/3"></div>
              <div className="h-2.5 bg-slate-800 rounded w-1/2"></div>
            </div>
          ) : (
            <div>
              <span className="text-2xl font-black tracking-tight text-white">
                {role === "student" ? (summaryData.student.attendance !== null && summaryData.student.attendance !== undefined ? summaryData.student.attendance + "%" : "N/A") : ""}
                {role === "expert" ? summaryData.expert.approval_rate + "%" : ""}
                {role === "aspirant" ? summaryData.aspirant.highest_accuracy + "%" : ""}
              </span>
              <p className="text-[11px] text-slate-400 mt-1">
                {role === "student" ? "Submitted vs started assessment sessions" : ""}
                {role === "expert" ? "Verified pool acceptances" : ""}
                {role === "aspirant" ? "Highest mock accuracy recorded" : ""}
              </p>
            </div>
          )}
          <div className="mt-2 pt-2 border-t border-[#161F30]/60 flex items-center justify-between text-[10px] text-slate-500">
            <span className="text-purple-400 font-medium">Session Metric</span>
            <span>{lastUpdatedTime || "--:--"}</span>
          </div>
        </div>

        {/* Card 4: Activity & Volume */}
        <div className="bg-[#0B0F19]/90 border border-[#161F30] p-4 rounded-2xl shadow-md relative overflow-hidden group hover:border-[#233648] hover:shadow-lg hover:shadow-orange-500/5 transition-all duration-300 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-orange-400 flex items-center gap-1.5">
              {role === "student" ? "Assignments Done" : role === "expert" ? "Approved Questions" : "Active Testers"}
            </span>
            <div className="w-8 h-8 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-400 group-hover:scale-110 transition-transform">
              {role === "student" ? <BookOpen className="w-4 h-4" /> : role === "aspirant" ? <Users className="w-4 h-4" /> : <Award className="w-4 h-4" />}
            </div>
          </div>
          {isStatsLoading || !summaryData ? (
            <div className="animate-pulse space-y-2 py-2">
              <div className="h-6 bg-slate-800 rounded w-1/3"></div>
              <div className="h-2.5 bg-slate-800 rounded w-1/2"></div>
            </div>
          ) : (
            <div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-black tracking-tight text-white">
                  {role === "student" ? summaryData.student.assignments.toLocaleString() : ""}
                  {role === "expert" ? (summaryData.expert.approved_questions ?? 0).toLocaleString() : ""}
                  {role === "aspirant" ? (summaryData.aspirant.active_testers ?? 0).toLocaleString() : ""}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {role === "student" ? "Submissions across all active classes" : ""}
                {role === "expert" ? "Verified questions approved into pool" : ""}
                {role === "aspirant" ? "Aspirants actively attempting mocks" : ""}
              </p>
            </div>
          )}
          <div className="mt-2 pt-2 border-t border-[#161F30]/60 flex items-center justify-between text-[10px] text-slate-500">
            <span className="text-emerald-400 font-bold">Active Stream</span>
            <span>{lastUpdatedTime || "--:--"}</span>
          </div>
        </div>
      </div>

      {/* Table Container */}
      <div className="bg-[#0B0F19] border border-[#161F30] rounded-2xl shadow-sm overflow-hidden flex flex-col min-h-[500px]">
        {/* Filter bar */}
        <div className="border-b border-[#161F30] p-4 bg-[#0B0F19] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Segment control */}
            <div className="flex items-center p-1 bg-[#060814] border border-[#161F30] rounded-xl select-none h-10">
              <button
                onClick={() => handleRoleChange("student")}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold focus:outline-none transition-all ${
                  role === "student"
                    ? "bg-[#161F30] text-primary font-bold shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Students
              </button>
              <button
                onClick={() => handleRoleChange("aspirant")}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold focus:outline-none transition-all ${
                  role === "aspirant"
                    ? "bg-[#161F30] text-primary font-bold shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Aspirants
              </button>
              <button
                onClick={() => handleRoleChange("expert")}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold focus:outline-none transition-all ${
                  role === "expert"
                    ? "bg-[#161F30] text-primary font-bold shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Experts
              </button>
            </div>

            {/* Search Input */}
            <div className="relative w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
              <input
                type="text"
                placeholder="Search by name, email, ID..."
                value={search}
                onChange={e => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full bg-[#0B0F19] border border-[#161F30] rounded-xl py-2 pl-9 pr-8 text-xs font-medium text-white placeholder-slate-500 focus:outline-none focus:border-primary transition-all h-10"
              />
              {search && (
                <button
                  onClick={handleClearSearch}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-500"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Advanced Filters Button */}
          <Button
            onClick={() => setFiltersExpanded(!filtersExpanded)}
            variant="outline"
            className="border-[#161F30] bg-[#0B0F19] hover:bg-[#161F30] text-slate-300 hover:text-white hover:border-primary flex items-center gap-2 h-10 px-4 rounded-xl select-none"
          >
            <Filter className="w-4 h-4 text-primary" />
            <span>Advanced Filters</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-primary/20 text-primary border border-primary/30 rounded-full">
                {activeFilterCount}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                filtersExpanded ? "rotate-180" : ""
              }`}
            />
          </Button>
        </div>

        {/* Collapsible Advanced Filters Panel */}
        <AnimatePresence>
          {filtersExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="px-4 pb-4 border-b border-[#161F30] bg-[#0B0F19]/40 overflow-hidden"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 pt-3">
                {/* 1. STUDENT ROLE SPECIFIC FILTERS */}
                {role === "student" && (
                  <>
                    {/* Board Filter */}
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Board
                      </label>
                      <select
                        value={selectedFilters.board}
                        onChange={e => handleFilterChange("board", e.target.value)}
                        className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-primary cursor-pointer"
                      >
                        <option value="">All Boards</option>
                        {taxonomy?.boards.map(b => (
                          <option key={b.id} value={b.name}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Class Level Filter (with cascading reset to stream) */}
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Class Level
                      </label>
                      <select
                        value={selectedFilters.class}
                        onChange={e => handleClassChange(e.target.value)}
                        className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-primary cursor-pointer"
                      >
                        <option value="">All Classes</option>
                        {taxonomy?.classes.map(c => (
                          <option key={c.id} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Academic Stream Filter (cascading from class) */}
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Stream
                      </label>
                      <select
                        value={selectedFilters.stream}
                        onChange={e => handleFilterChange("stream", e.target.value)}
                        className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-primary cursor-pointer"
                      >
                        <option value="">All Streams</option>
                        {(() => {
                          const selectedClassObj = taxonomy?.classes.find(
                            c => c.name.toLowerCase() === selectedFilters.class.toLowerCase()
                          );
                          const streams = taxonomy?.academic_streams.filter(s => {
                            if (!selectedClassObj) return true;
                            return (
                              s.min_class_sort_order <= selectedClassObj.sort_order &&
                              s.max_class_sort_order >= selectedClassObj.sort_order
                            );
                          }) || [];
                          return streams.map(s => (
                            <option key={s.id} value={s.name}>
                              {s.name}
                            </option>
                          ));
                        })()}
                      </select>
                    </div>
                  </>
                )}

                {/* 2. ASPIRANT ROLE SPECIFIC FILTERS */}
                {role === "aspirant" && (
                  <>
                    {/* Exam Category Filter (with cascading reset to exam) */}
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Exam Category
                      </label>
                      <select
                        value={selectedFilters.examCategory}
                        onChange={e => handleExamCategoryChange(e.target.value)}
                        className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-primary cursor-pointer"
                      >
                        <option value="">All Categories</option>
                        {taxonomy?.exam_categories.map(c => (
                          <option key={c.id} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Target Exam Filter (cascading from Exam Category) */}
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Target Exam
                      </label>
                      <select
                        value={selectedFilters.exam}
                        onChange={e => handleFilterChange("exam", e.target.value)}
                        className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-primary cursor-pointer"
                      >
                        <option value="">All Exams</option>
                        {(() => {
                          const catObj = taxonomy?.exam_categories.find(
                            c =>
                              c.name.toLowerCase() === selectedFilters.examCategory.toLowerCase() ||
                              c.code.toLowerCase() === selectedFilters.examCategory.toLowerCase()
                          );
                          const exams = taxonomy?.exams.filter(e => {
                            if (!catObj) return true;
                            return (
                              e.id === catObj.exam_id ||
                              e.exam_type.toLowerCase() === catObj.name.toLowerCase() ||
                              e.name.toLowerCase().includes(catObj.name.toLowerCase())
                            );
                          }) || [];
                          return exams.map(e => (
                            <option key={e.id} value={e.name}>
                              {e.name}
                            </option>
                          ));
                        })()}
                      </select>
                    </div>
                  </>
                )}

                {/* 3. EXPERT ROLE SPECIFIC FILTERS */}
                {role === "expert" && (
                  <>
                    {/* Subject / Specialization Filter */}
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Specialization
                      </label>
                      <select
                        value={selectedFilters.subject}
                        onChange={e => handleFilterChange("subject", e.target.value)}
                        className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-primary cursor-pointer"
                      >
                        <option value="">All Specializations</option>
                        {taxonomy?.subjects.map(s => (
                          <option key={s.id} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Target Class Filter */}
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Target Class
                      </label>
                      <select
                        value={selectedFilters.class}
                        onChange={e => handleFilterChange("class", e.target.value)}
                        className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-primary cursor-pointer"
                      >
                        <option value="">All Classes</option>
                        {taxonomy?.classes.map(c => (
                          <option key={c.id} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {/* Common Subject Filter for Students/Aspirants */}
                {role !== "expert" && (
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                      Subject
                    </label>
                    <select
                      value={selectedFilters.subject}
                      onChange={e => handleFilterChange("subject", e.target.value)}
                      className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-primary cursor-pointer"
                    >
                      <option value="">All Subjects</option>
                      {taxonomy?.subjects.map(s => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Common Language Filter */}
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Language
                  </label>
                  <select
                    value={selectedFilters.language}
                    onChange={e => handleFilterChange("language", e.target.value)}
                    className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-primary cursor-pointer"
                  >
                    <option value="">All Languages</option>
                    {taxonomy?.languages.map(l => (
                      <option key={l.id} value={l.name}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Common Account Status Filter */}
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Account Status
                  </label>
                  <select
                    value={selectedFilters.status}
                    onChange={e => handleFilterChange("status", e.target.value)}
                    className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-primary cursor-pointer"
                  >
                    <option value="">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </div>

                {/* Common State Filter */}
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    State
                  </label>
                  <select
                    value={selectedFilters.state}
                    onChange={e => handleFilterChange("state", e.target.value)}
                    className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-primary cursor-pointer"
                  >
                    <option value="">All States</option>
                    {taxonomy?.states.map(s => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Common Country Filter */}
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Country
                  </label>
                  <select
                    value={selectedFilters.country}
                    onChange={e => handleFilterChange("country", e.target.value)}
                    className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-primary cursor-pointer"
                  >
                    <option value="">All Countries</option>
                    <option value="India">India</option>
                  </select>
                </div>
              </div>

              {/* Clear filters row with active count indication */}
              <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#161F30]">
                <div className="text-[11px] text-slate-400">
                  {isTaxonomyLoading ? (
                    <span className="text-amber-400 animate-pulse">Loading dynamic taxonomy...</span>
                  ) : activeFilterCount > 0 ? (
                    <span className="text-primary font-medium">{activeFilterCount} active filter{activeFilterCount > 1 ? "s" : ""} applied</span>
                  ) : (
                    <span>No filters active</span>
                  )}
                </div>
                <Button
                  onClick={handleClearAllFilters}
                  variant="ghost"
                  className="text-slate-400 hover:text-white text-xs h-8"
                >
                  <RotateCcw className="w-3.5 h-3.5 mr-1" /> Clear All Filters
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Table Content Area */}
        <div className="overflow-x-auto relative flex-1 min-h-[350px]">
          {isLoading ? (
            /* Skeleton Loader */
            <div className="absolute inset-0 bg-[#0B0F19]/70 backdrop-blur-xs z-30 flex items-center justify-center flex-col gap-3">
              <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent"></div>
              <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">
                Fetching Rankings...
              </p>
            </div>
          ) : listRows.length === 0 ? (
            /* Empty state */
            <div className="absolute inset-0 flex items-center justify-center flex-col p-8 text-center bg-[#0B0F19]">
              <AlertTriangle className="w-12 h-12 text-slate-500 mb-2" />
              <h4 className="text-sm font-bold text-white">No Results Found</h4>
              <p className="text-xs text-slate-400 max-w-sm mt-1">
                We couldn't find any rankings matching your filters or search terms. Try clearing filters.
              </p>
              <div className="flex items-center gap-2 mt-4">
                <Button
                  onClick={handleClearAllFilters}
                  variant="outline"
                  className="bg-[#161F30] border-[#161F30] text-white hover:bg-[#233648] hover:text-white text-xs rounded-xl h-8 px-4"
                >
                  Clear Filters
                </Button>
                <Button
                  onClick={() => fetchRankings()}
                  className="bg-primary text-white hover:bg-primary/95 text-xs rounded-xl h-8 px-4"
                >
                  Retry
                </Button>
              </div>
            </div>
          ) : (
            <>
              {/* Desktop Table View */}
              <table className="w-full text-left table-layout-fixed hidden md:table">
                <thead className="bg-[#0B0F19] text-slate-400 text-xs uppercase tracking-wider font-semibold border-b border-[#161F30] sticky top-0 z-10">
                  <tr>
                    <th className="px-6 py-4 w-12 text-center">
                      <input
                        type="checkbox"
                        checked={
                          listRows.length > 0 &&
                          listRows.every(row => selectedIds.includes(row.id))
                        }
                        onChange={e => handleSelectAll(e.target.checked)}
                        className="rounded border-[#161F30] bg-[#0B0F19] text-primary focus:ring-primary h-4 w-4 outline-none cursor-pointer"
                      />
                    </th>
                    <th
                      className="px-6 py-4 w-20 text-center cursor-pointer select-none"
                      onClick={() => handleSort("rank")}
                    >
                      <span className="flex items-center justify-center gap-1">
                        Rank
                        {sortBy === "rank" && (
                          <span className="text-primary text-xs">
                            {sortOrder === "ASC" ? "▲" : "▼"}
                          </span>
                        )}
                      </span>
                    </th>
                    <th
                      className="px-6 py-4 w-72 cursor-pointer select-none"
                      onClick={() => handleSort("name")}
                    >
                      <span className="flex items-center gap-1">
                        {role === "expert" ? "Expert Name" : role === "student" ? "Student Name" : "Candidate Name"}
                        {sortBy === "name" && (
                          <span className="text-primary text-xs">
                            {sortOrder === "ASC" ? "▲" : "▼"}
                          </span>
                        )}
                      </span>
                    </th>

                    {/* Dynamic Headers based on role */}
                    {role === "student" && (
                      <>
                        <th
                          className="px-6 py-4 text-center cursor-pointer select-none w-36"
                          onClick={() => handleSort("class")}
                        >
                          <span className="flex items-center justify-center gap-1">
                            Class
                            {sortBy === "class" && (
                              <span className="text-primary text-xs">
                                {sortOrder === "ASC" ? "▲" : "▼"}
                              </span>
                            )}
                          </span>
                        </th>
                        <th className="px-6 py-4 text-center w-52">School</th>
                        <th
                          className="px-6 py-4 text-center cursor-pointer select-none w-36"
                          onClick={() => handleSort("assignments")}
                        >
                          <span className="flex items-center justify-center gap-1">
                            Assignments
                            {sortBy === "assignments" && (
                              <span className="text-primary text-xs">
                                {sortOrder === "ASC" ? "▲" : "▼"}
                              </span>
                            )}
                          </span>
                        </th>
                        <th
                          className="px-6 py-4 text-center cursor-pointer select-none w-36"
                          onClick={() => handleSort("attendance")}
                        >
                          <span className="flex items-center justify-center gap-1">
                            Completion
                            {sortBy === "attendance" && (
                              <span className="text-primary text-xs">
                                {sortOrder === "ASC" ? "▲" : "▼"}
                              </span>
                            )}
                          </span>
                        </th>
                        <th
                          className="px-6 py-4 text-center cursor-pointer select-none w-44"
                          onClick={() => handleSort("accuracy")}
                        >
                          <span className="flex items-center justify-center gap-1">
                            Accuracy
                            {sortBy === "accuracy" && (
                              <span className="text-primary text-xs">
                                {sortOrder === "ASC" ? "▲" : "▼"}
                              </span>
                            )}
                          </span>
                        </th>
                      </>
                    )}

                    {role === "aspirant" && (
                      <>
                        <th className="px-6 py-4 text-center w-40">Target Exam</th>
                        <th
                          className="px-6 py-4 text-center cursor-pointer select-none w-32"
                          onClick={() => handleSort("mocks")}
                        >
                          <span className="flex items-center justify-center gap-1">
                            Mocks
                            {sortBy === "mocks" && (
                              <span className="text-primary text-xs">
                                {sortOrder === "ASC" ? "▲" : "▼"}
                              </span>
                            )}
                          </span>
                        </th>
                        <th
                          className="px-6 py-4 text-center cursor-pointer select-none w-40"
                          onClick={() => handleSort("accuracy")}
                        >
                          <span className="flex items-center justify-center gap-1">
                            Accuracy
                            {sortBy === "accuracy" && (
                              <span className="text-primary text-xs">
                                {sortOrder === "ASC" ? "▲" : "▼"}
                              </span>
                            )}
                          </span>
                        </th>
                        <th
                          className="px-6 py-4 text-center cursor-pointer select-none w-32"
                          onClick={() => handleSort("air")}
                        >
                          <span className="flex items-center justify-center gap-1">
                            AIR
                            {sortBy === "air" && (
                              <span className="text-primary text-xs">
                                {sortOrder === "ASC" ? "▲" : "▼"}
                              </span>
                            )}
                          </span>
                        </th>
                        <th
                          className="px-6 py-4 text-center cursor-pointer select-none w-36"
                          onClick={() => handleSort("percentile")}
                        >
                          <span className="flex items-center justify-center gap-1">
                            Percentile
                            {sortBy === "percentile" && (
                              <span className="text-primary text-xs">
                                {sortOrder === "ASC" ? "▲" : "▼"}
                              </span>
                            )}
                          </span>
                        </th>
                      </>
                    )}

                    {role === "expert" && (
                      <>
                        <th
                          className="px-6 py-4 text-center cursor-pointer select-none w-36"
                          onClick={() => handleSort("questions")}
                        >
                          <span className="flex items-center justify-center gap-1">
                            Questions
                            {sortBy === "questions" && (
                              <span className="text-primary text-xs">
                                {sortOrder === "ASC" ? "▲" : "▼"}
                              </span>
                            )}
                          </span>
                        </th>
                        <th
                          className="px-6 py-4 text-center cursor-pointer select-none w-36"
                          onClick={() => handleSort("approvals")}
                        >
                          <span className="flex items-center justify-center gap-1">
                            Approvals
                            {sortBy === "approvals" && (
                              <span className="text-primary text-xs">
                                {sortOrder === "ASC" ? "▲" : "▼"}
                              </span>
                            )}
                          </span>
                        </th>
                        <th
                          className="px-6 py-4 text-center cursor-pointer select-none w-36"
                          onClick={() => handleSort("rating")}
                        >
                          <span className="flex items-center justify-center gap-1">
                            QA Rate
                            {sortBy === "rating" && (
                              <span className="text-primary text-xs">
                                {sortOrder === "ASC" ? "▲" : "▼"}
                              </span>
                            )}
                          </span>
                        </th>
                        <th
                          className="px-6 py-4 text-center cursor-pointer select-none w-40"
                          onClick={() => handleSort("score")}
                        >
                          <span className="flex items-center justify-center gap-1">
                            Contribution
                            {sortBy === "score" && (
                              <span className="text-primary text-xs">
                                {sortOrder === "ASC" ? "▲" : "▼"}
                              </span>
                            )}
                          </span>
                        </th>
                      </>
                    )}

                    <th className="px-6 py-4 text-right w-28">Actions</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-[#161F30]">
                  {listRows.map(row => {
                    const isSelected = selectedIds.includes(row.id);
                    return (
                      <tr
                        key={row.id}
                        onClick={() => handleOpenDrawer(row.id, row.name)}
                        className={`hover:bg-[#161F30]/40 transition-colors cursor-pointer ${
                          isSelected ? "bg-primary/5" : ""
                        }`}
                      >
                        <td
                          className="px-6 py-4 text-center"
                          onClick={e => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={e => handleSelectRow(row.id, e.target.checked)}
                            className="rounded border-[#161F30] bg-[#0B0F19] text-primary focus:ring-primary h-4 w-4 outline-none cursor-pointer"
                          />
                        </td>
                        <td className="px-6 py-4 text-center font-bold text-slate-400">
                          #{row.rank}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={row.avatar}
                              alt="Avatar"
                              className="w-9 h-9 rounded-full object-cover border border-[#161F30] flex-shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-white truncate">{row.name}</p>
                              <p className="text-[10px] text-slate-500 uppercase tracking-wider mt-0.5">
                                {row.unique_id}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Student Metrics */}
                        {role === "student" && (
                          <>
                            <td className="px-6 py-4 text-center font-semibold text-slate-400">
                              {row.class}
                            </td>
                            <td
                              className="px-6 py-4 text-center font-medium truncate max-w-[150px]"
                              title={row.school_name}
                            >
                              {row.school_name}
                            </td>
                            <td className="px-6 py-4 text-center font-medium text-white">
                              {row.assignments}
                            </td>
                            <td className="px-6 py-4 text-center font-bold text-primary">
                              {row.attendance}%
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center justify-center gap-2">
                                <div className="w-16 bg-[#161F30] h-1.5 rounded-full overflow-hidden">
                                  <div
                                    className="bg-emerald-500 h-full"
                                    style={{ width: `${row.accuracy}%` }}
                                  ></div>
                                </div>
                                <span className="text-xs font-bold text-emerald-500">
                                  {row.accuracy}%
                                </span>
                              </div>
                            </td>
                          </>
                        )}

                        {/* Aspirant Metrics */}
                        {role === "aspirant" && (
                          <>
                            <td className="px-6 py-4 text-center font-semibold text-slate-400">
                              {row.target_exam}
                            </td>
                            <td className="px-6 py-4 text-center font-medium text-white">
                              {row.mocks}
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center justify-center gap-2">
                                <div className="w-16 bg-[#161F30] h-1.5 rounded-full overflow-hidden">
                                  <div
                                    className="bg-emerald-500 h-full"
                                    style={{ width: `${row.accuracy}%` }}
                                  ></div>
                                </div>
                                <span className="text-xs font-bold text-emerald-500">
                                  {row.accuracy}%
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-center font-bold text-slate-400">
                              #{row.air}
                            </td>
                            <td className="px-6 py-4 text-center font-bold text-primary">
                              {row.percentile}%
                            </td>
                          </>
                        )}

                        {/* Expert Metrics */}
                        {role === "expert" && (
                          <>
                            <td className="px-6 py-4 text-center font-medium text-white">
                              {row.questions}
                            </td>
                            <td className="px-6 py-4 text-center font-medium text-slate-400">
                              {row.approvals}
                            </td>
                            <td className="px-6 py-4 text-center font-bold text-amber-500">
                              {row.rating}
                            </td>
                            <td className="px-6 py-4 text-center font-bold text-primary">
                              {row.score}
                            </td>
                          </>
                        )}

                        <td
                          className="px-6 py-4 text-right"
                          onClick={e => e.stopPropagation()}
                        >
                          <Button
                            onClick={() => handleOpenDrawer(row.id, row.name)}
                            variant="outline"
                            className="text-xs font-bold bg-[#161F30] hover:bg-primary border-[#161F30] hover:border-primary text-slate-300 hover:text-white px-3 py-1.5 rounded-lg transition-all shadow-sm h-8"
                          >
                            View Stats
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Mobile stacked Card Layout */}
              <div className="md:hidden space-y-3 p-4">
                {listRows.map(row => {
                  const isSelected = selectedIds.includes(row.id);
                  return (
                    <div
                      key={row.id}
                      onClick={() => handleOpenDrawer(row.id, row.name)}
                      className={`p-4 bg-[#0e1824]/40 border border-[#161F30] rounded-2xl flex flex-col gap-3 relative transition-all ${
                        isSelected ? "border-primary bg-primary/5" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={e => handleSelectRow(row.id, e.target.checked)}
                            onClick={e => e.stopPropagation()}
                            className="rounded border-[#161F30] bg-[#0B0F19] text-primary focus:ring-primary h-4 w-4 outline-none cursor-pointer"
                          />
                          <span className="text-xs font-bold text-slate-400">#{row.rank}</span>
                          <img
                            src={row.avatar}
                            alt="Avatar"
                            className="w-8 h-8 rounded-full object-cover border border-[#161F30]"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-white truncate">{row.name}</p>
                            <p className="text-[9px] text-slate-500 uppercase tracking-wider">
                              {row.unique_id}
                            </p>
                          </div>
                        </div>
                        <Button
                          onClick={e => {
                            e.stopPropagation();
                            handleOpenDrawer(row.id, row.name);
                          }}
                          variant="outline"
                          className="text-[11px] font-bold bg-[#161F30] hover:bg-primary border-[#161F30] hover:border-primary text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg h-7"
                        >
                          Details
                        </Button>
                      </div>

                      {role === "student" && (
                        <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1 border-t border-[#161F30]/50">
                          <div>
                            <p className="text-slate-500 text-[9px] uppercase font-bold">Class</p>
                            <p className="font-bold text-white mt-0.5">{row.class}</p>
                          </div>
                          <div>
                            <p className="text-slate-500 text-[9px] uppercase font-bold">
                              Assignments
                            </p>
                            <p className="font-bold text-white mt-0.5">{row.assignments}</p>
                          </div>
                          <div>
                            <p className="text-slate-500 text-[9px] uppercase font-bold">
                              Completion
                            </p>
                            <p className="font-bold text-primary mt-0.5">{row.attendance}%</p>
                          </div>
                        </div>
                      )}

                      {role === "aspirant" && (
                        <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1 border-t border-[#161F30]/50">
                          <div>
                            <p className="text-slate-500 text-[9px] uppercase font-bold">Mocks</p>
                            <p className="font-bold text-white mt-0.5">{row.mocks}</p>
                          </div>
                          <div>
                            <p className="text-slate-500 text-[9px] uppercase font-bold">AIR</p>
                            <p className="font-bold text-slate-400 mt-0.5">#{row.air}</p>
                          </div>
                          <div>
                            <p className="text-slate-500 text-[9px] uppercase font-bold">
                              Percentile
                            </p>
                            <p className="font-bold text-primary mt-0.5">{row.percentile}%</p>
                          </div>
                        </div>
                      )}

                      {role === "expert" && (
                        <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1 border-t border-[#161F30]/50">
                          <div>
                            <p className="text-slate-500 text-[9px] uppercase font-bold">Questions</p>
                            <p className="font-bold text-white mt-0.5">{row.questions}</p>
                          </div>
                          <div>
                            <p className="text-slate-500 text-[9px] uppercase font-bold">Approvals</p>
                            <p className="font-bold text-white mt-0.5">{row.approvals}</p>
                          </div>
                          <div>
                            <p className="text-slate-500 text-[9px] uppercase font-bold">QA Rate</p>
                            <p className="font-bold text-amber-500 mt-0.5">{row.rating}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Enterprise Pagination footer */}
        {/* Desktop Layout */}
        <div className="hidden md:flex flex-col lg:flex-row items-center justify-between gap-4 w-full select-none px-6 py-4 bg-[#0B0F19] border-t border-[#161F30]">
          {/* Record details */}
          <div className="flex items-center gap-4 text-xs text-slate-400 font-medium">
            <span>
              Showing{" "}
              <span className="text-white font-bold">
                {pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}–
                {Math.min(pagination.page * pagination.limit, pagination.total)}
              </span>{" "}
              of <span className="text-white font-bold">{pagination.total}</span> Records
            </span>
            {selectedIds.length > 0 && (
              <span className="px-2.5 py-0.5 text-[10px] bg-primary/10 text-primary font-bold rounded-full border border-primary/20 animate-fade-in">
                {selectedIds.length} Selected
              </span>
            )}
          </div>

          {/* Central page numbers pagination */}
          <div className="flex items-center justify-center gap-1.5">
            <Button
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={!pagination.hasPrev || isLoading}
              variant="outline"
              className="px-3 h-10 border-[#161F30] text-slate-300 bg-[#060814] hover:bg-[#161F30] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed rounded-xl text-xs font-bold"
            >
              Previous
            </Button>

            {/* Pagination Range */}
            {Array.from({ length: pagination.pages }, (_, i) => i + 1)
              .filter(p => {
                if (pagination.pages <= 6) return true;
                return Math.abs(p - pagination.page) <= 1 || p === 1 || p === pagination.pages;
              })
              .map((p, idx, arr) => {
                const showEllipsis = idx > 0 && p - arr[idx - 1] > 1;
                return (
                  <React.Fragment key={p}>
                    {showEllipsis && (
                      <span className="w-10 h-10 flex items-center justify-center text-slate-500 font-bold">
                        ...
                      </span>
                    )}
                    <button
                      onClick={() => setCurrentPage(p)}
                      disabled={isLoading}
                      className={`w-10 h-10 rounded-xl text-xs font-bold transition-all focus:outline-none ${
                        p === pagination.page
                          ? "bg-primary text-white shadow-md shadow-primary/25 scale-105"
                          : "border border-[#161F30] text-slate-300 bg-[#060814] hover:bg-[#161F30] hover:text-white"
                      }`}
                    >
                      {p}
                    </button>
                  </React.Fragment>
                );
              })}

            <Button
              onClick={() => setCurrentPage(prev => Math.min(pagination.pages, prev + 1))}
              disabled={!pagination.hasNext || isLoading}
              variant="outline"
              className="px-3 h-10 border-[#161F30] text-slate-300 bg-[#060814] hover:bg-[#161F30] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed rounded-xl text-xs font-bold"
            >
              Next
            </Button>
          </div>

          {/* Page size jump page selection */}
          <div className="flex items-center gap-4 text-xs text-slate-400 font-medium">
            <div className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                value={pageSize}
                onChange={e => {
                  setPageSize(parseInt(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-[#060814] border border-[#161F30] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none h-9 cursor-pointer"
              >
                <option value="10">10</option>
                <option value="25">25</option>
                <option value="50">50</option>
              </select>
            </div>
            <div className="h-4 w-px bg-[#161F30]"></div>
            <form onSubmit={handleJumpPage} className="flex items-center gap-1.5">
              <span>Go To Page</span>
              <input
                type="number"
                min="1"
                max={pagination.pages}
                value={jumpPageInput}
                onChange={e => setJumpPageInput(e.target.value)}
                placeholder="Page"
                className="w-14 text-center bg-[#060814] border border-[#161F30] rounded-xl py-1 px-2 text-xs font-semibold outline-none focus:border-primary transition-all text-white h-9 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <Button
                type="submit"
                className="bg-primary hover:bg-primary/95 text-white text-xs font-bold rounded-xl h-9 px-3"
              >
                Go
              </Button>
            </form>
          </div>
        </div>

        {/* Mobile Layout Pagination */}
        <div className="md:hidden flex flex-col items-stretch gap-3 w-full select-none px-4 py-4 bg-[#0B0F19] border-t border-[#161F30]">
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold border-b border-[#161F30]/50 pb-2">
            <span>
              Showing{" "}
              <span className="text-white">
                {pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}–
                {Math.min(pagination.page * pagination.limit, pagination.total)}
              </span>{" "}
              of <span className="text-white">{pagination.total}</span>
            </span>
            <span>
              Page <span className="text-white">{pagination.page}</span> /{" "}
              <span className="text-white">{pagination.pages}</span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <Button
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={!pagination.hasPrev || isLoading}
              className="flex-1 h-10 border border-[#161F30] rounded-xl text-slate-300 font-bold text-xs bg-[#060814] hover:bg-[#161F30] active:scale-98 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Previous
            </Button>
            <div className="w-10 h-10 flex items-center justify-center bg-primary text-white font-black text-xs rounded-xl shadow-md border border-primary">
              {pagination.page}
            </div>
            <Button
              onClick={() => setCurrentPage(prev => Math.min(pagination.pages, prev + 1))}
              disabled={!pagination.hasNext || isLoading}
              className="flex-1 h-10 border border-[#161F30] rounded-xl text-slate-300 font-bold text-xs bg-[#060814] hover:bg-[#161F30] active:scale-98 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next
            </Button>
          </div>
        </div>
      </div>

      {/* Floating Bulk Actions Panel */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ y: 100, x: "-50%", opacity: 0 }}
            animate={{ y: 0, x: "-50%", opacity: 1 }}
            exit={{ y: 100, x: "-50%", opacity: 0 }}
            className="fixed bottom-6 left-1/2 z-[99] bg-[#0E1824] border border-[#1E3A52] rounded-2xl py-3 px-5 shadow-2xl flex items-center gap-4 text-white"
          >
            <span className="text-xs font-bold text-slate-400">
              <span className="text-primary font-black mr-1">{selectedIds.length}</span> selected
            </span>
            <div className="h-4 w-px bg-slate-700"></div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleBulkVerify}
                disabled={isExecutingBulkAction}
                className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold rounded-lg transition-colors flex items-center gap-1 shadow-sm active:scale-95 cursor-pointer focus:outline-none disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" /> Verify
              </button>
              <button
                onClick={handleBulkSuspend}
                disabled={isExecutingBulkAction}
                className="px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-bold rounded-lg transition-colors flex items-center gap-1 shadow-sm active:scale-95 cursor-pointer focus:outline-none disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" /> Suspend
              </button>
              <button
                onClick={handleBulkExport}
                disabled={isExporting}
                className="px-3 py-1.5 bg-[#161F30] border border-[#1E3A52] text-white text-[11px] font-bold rounded-lg transition-colors flex items-center gap-1 shadow-sm active:scale-95 cursor-pointer focus:outline-none hover:bg-[#233648] disabled:opacity-50"
              >
                {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                {isExporting ? "Exporting..." : "Export"}
              </button>
            </div>
            <button
              onClick={() => setSelectedIds([])}
              disabled={isExecutingBulkAction}
              className="text-slate-400 hover:text-white transition-colors text-[10px] uppercase font-bold pl-2 cursor-pointer focus:outline-none disabled:opacity-40"
            >
              Clear
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirmation Dialog for Bulk Actions */}
      <AnimatePresence>
        {bulkConfirmAction && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isExecutingBulkAction && setBulkConfirmAction(null)}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-[#0B0F19] border border-[#1E293B] rounded-2xl w-full max-w-md p-6 text-white shadow-2xl relative z-10 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                    bulkConfirmAction === "suspend"
                      ? "bg-rose-500/10 text-rose-400 border border-rose-500/30"
                      : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                  }`}
                >
                  {bulkConfirmAction === "suspend" ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <CheckCircle className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    {bulkConfirmAction === "suspend" ? "Confirm Account Suspension" : "Confirm Batch Verification"}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {bulkConfirmAction === "suspend" ? (
                      <>
                        Are you sure you want to suspend{" "}
                        <span className="text-rose-400 font-bold">{selectedIds.length}</span> selected candidate(s)?
                        Suspended users will be barred from attempting tests or accessing platform features.
                      </>
                    ) : (
                      <>
                        Are you sure you want to verify{" "}
                        <span className="text-emerald-400 font-bold">{selectedIds.length}</span> selected candidate(s)?
                        Their account status will be set to approved.
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-300">
                  Reason for Action (Optional audit trail)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Identity verified / Term violation..."
                  value={bulkActionReason}
                  onChange={e => setBulkActionReason(e.target.value)}
                  disabled={isExecutingBulkAction}
                  className="w-full bg-[#060814] border border-[#161F30] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-primary placeholder:text-slate-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#161F30]">
                <button
                  type="button"
                  onClick={() => setBulkConfirmAction(null)}
                  disabled={isExecutingBulkAction}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmBulkAction}
                  disabled={isExecutingBulkAction}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                    bulkConfirmAction === "suspend"
                      ? "bg-rose-600 hover:bg-rose-500 text-white"
                      : "bg-emerald-600 hover:bg-emerald-500 text-white"
                  } disabled:opacity-50`}
                >
                  {isExecutingBulkAction && (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  )}
                  {bulkConfirmAction === "suspend"
                    ? `Suspend (${selectedIds.length})`
                    : `Verify (${selectedIds.length})`}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Centered Profile Analytics Executive Popup Modal */}
      <AnimatePresence>
        {activeProfileId && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            {/* Backdrop Overlay with Blur */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActiveProfileId(null)}
              className="fixed inset-0 bg-black/80 backdrop-blur-md z-[-1]"
            />

            {/* Modal Card Dialog Container */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 15 }}
              transition={{ type: "spring", duration: 0.3, bounce: 0.1 }}
              className="bg-[#090D16] border border-[#1E293B] rounded-3xl w-full max-w-5xl xl:max-w-6xl max-h-[90vh] shadow-2xl shadow-black/80 flex flex-col text-white overflow-hidden my-auto relative z-10"
            >
              {/* Header Gradient Top Line */}
              <div className="h-1 w-full bg-gradient-to-r from-primary via-blue-500 to-indigo-500"></div>

              {/* Modal Header */}
              <div className="p-5 px-6 border-b border-[#1E293B] flex items-center justify-between bg-[#0B0F19]/90 backdrop-blur-md flex-shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary shadow-sm shadow-primary/20">
                    <Activity className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-white tracking-wide">
                        Candidate Profile Analytics
                      </h3>
                      {profileData && (
                        <span className="px-2 py-0.5 text-[10px] font-black bg-primary/15 text-primary border border-primary/30 rounded-md">
                          {profileData.role}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 font-medium mt-0.5">
                      Comprehensive candidate performance metrics, activity logs & internal admin notes
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveProfileId(null)}
                  className="text-slate-400 hover:text-white transition-all focus:outline-none p-2 rounded-xl hover:bg-rose-500/10 hover:border-rose-500/30 border border-transparent text-slate-400 hover:text-rose-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Scrollable Body (Scrollbar Hidden) */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                {isProfileLoading || !profileData ? (
                  /* Loading Spinner State */
                  <div className="flex flex-col items-center justify-center h-80 gap-3 text-slate-400">
                    <div className="animate-spin rounded-full h-10 w-10 border-2 border-primary border-t-transparent"></div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Loading candidate profile analytics...
                    </p>
                  </div>
                ) : (
                  /* 2-Column Responsive Layout */
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left Column: Profile Card & Quick Info (col-span-4) */}
                    <div className="lg:col-span-4 space-y-5">
                      {/* Hero Profile Card */}
                      <div className="p-5 bg-[#0B0F19] border border-[#161F30] rounded-2xl flex flex-col items-center text-center relative overflow-hidden group">
                        <div className="absolute top-3 right-3 flex items-center gap-1">
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${
                              profileData.online_status === "online"
                                ? "bg-emerald-500 shadow-sm shadow-emerald-500/50"
                                : "bg-slate-500"
                            }`}
                          />
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            {profileData.online_status}
                          </span>
                        </div>

                        {/* Avatar Image with Fallback */}
                        <div className="relative mb-3">
                          <img
                            src={profileData.avatar}
                            alt={profileData.name}
                            onError={(e) => {
                              // Image fallback if unsplash fails
                              (e.target as HTMLElement).style.display = "none";
                              const fallback = (e.target as HTMLElement).nextElementSibling;
                              if (fallback) fallback.classList.remove("hidden");
                            }}
                            className="w-20 h-20 rounded-full object-cover border-2 border-primary/50 shadow-md shadow-primary/20"
                          />
                          <div className="hidden w-20 h-20 rounded-full bg-gradient-to-br from-primary via-blue-600 to-indigo-600 text-white font-black text-2xl flex items-center justify-center border-2 border-primary/50 shadow-md">
                            {profileData.name.charAt(0)}
                          </div>
                        </div>

                        <h4 className="text-lg font-bold text-white truncate max-w-full">
                          {profileData.name}
                        </h4>
                        <p className="text-xs text-slate-400 font-medium mt-0.5">
                          {role === "expert"
                            ? profileData.subject
                            : `${profileData.class} • ${profileData.subject}`}
                        </p>

                        <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3">
                          <span className="px-2.5 py-1 text-[10px] bg-primary/10 text-primary font-bold rounded-lg border border-primary/20">
                            {profileData.role}
                          </span>
                          <span className="px-2.5 py-1 text-[10px] bg-blue-500/10 text-blue-400 font-bold rounded-lg border border-blue-500/20">
                            {profileData.batch}
                          </span>
                          <span
                            className={`px-2.5 py-1 text-[10px] font-bold rounded-lg border ${
                              profileData.account_status === "suspended"
                                ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                                : profileData.account_status === "approved"
                                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                : "bg-blue-500/10 text-blue-400 border-blue-500/20"
                            }`}
                          >
                            Status: {profileData.account_status || "Active"}
                          </span>
                        </div>

                        {/* Quick Status Action Controls (Super Admin Only) */}
                        {isSuperAdmin && (
                          <div className="w-full mt-4 pt-3 border-t border-[#161F30] flex items-center justify-center gap-2">
                            {profileData.account_status !== "approved" && (
                              <button
                                onClick={() => handleUpdateCandidateStatus(profileData.id, "approved")}
                                disabled={isUpdatingStatus}
                                className="px-2.5 py-1 text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 rounded-lg transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title="Approve and verify candidate"
                              >
                                {isUpdatingStatus ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Verify
                              </button>
                            )}
                            {profileData.account_status !== "suspended" && (
                              <button
                                onClick={() => handleUpdateCandidateStatus(profileData.id, "suspended")}
                                disabled={isUpdatingStatus}
                                className="px-2.5 py-1 text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30 hover:bg-rose-500/20 rounded-lg transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title="Suspend candidate access"
                              >
                                {isUpdatingStatus ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />} Suspend
                              </button>
                            )}
                            {profileData.account_status === "suspended" && (
                              <button
                                onClick={() => handleUpdateCandidateStatus(profileData.id, "active")}
                                disabled={isUpdatingStatus}
                                className="px-2.5 py-1 text-[10px] font-bold bg-blue-500/10 text-blue-400 border border-blue-500/30 hover:bg-blue-500/20 rounded-lg transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title="Reactivate candidate account"
                              >
                                {isUpdatingStatus ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />} Activate
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Contact Info Card */}
                      <div className="p-4 bg-[#0B0F19] border border-[#161F30] rounded-2xl space-y-2.5 text-xs">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          Contact Details
                        </p>
                        <div className="p-2.5 bg-[#060814] border border-[#161F30] rounded-xl flex items-center gap-2.5">
                          <Mail className="w-4 h-4 text-primary flex-shrink-0" />
                          <span className="truncate text-slate-300 font-medium" title={profileData.email}>
                            {profileData.email}
                          </span>
                        </div>
                        <div className="p-2.5 bg-[#060814] border border-[#161F30] rounded-xl flex items-center gap-2.5">
                          <Phone className="w-4 h-4 text-primary flex-shrink-0" />
                          <span className="truncate text-slate-300 font-medium">{profileData.phone}</span>
                        </div>
                      </div>

                      {/* Rank Cards (Not for experts) */}
                      {role !== "expert" && (
                        <div className="grid grid-cols-3 gap-2.5 text-center">
                          <div className="p-3 bg-[#0B0F19] border border-[#161F30] rounded-2xl">
                            <p className="text-slate-500 text-[9px] uppercase font-bold">Global Rank</p>
                            <p className="text-lg font-black text-primary mt-1">{profileData.global_rank}</p>
                          </div>
                          <div className="p-3 bg-[#0B0F19] border border-[#161F30] rounded-2xl">
                            <p className="text-slate-500 text-[9px] uppercase font-bold">Monthly Rank</p>
                            <p className="text-lg font-black text-blue-400 mt-1">{profileData.monthly_rank}</p>
                          </div>
                          <div className="p-3 bg-[#0B0F19] border border-[#161F30] rounded-2xl">
                            <p className="text-slate-500 text-[9px] uppercase font-bold">Weekly Rank</p>
                            <p className="text-lg font-black text-purple-400 mt-1">{profileData.weekly_rank}</p>
                          </div>
                        </div>
                      )}

                      {/* Internal Admin Notes Section */}
                      <div className="p-4 bg-[#0B0F19] border border-[#161F30] rounded-2xl space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-primary" />
                            Internal Admin Notes
                          </p>
                          {lastSavedTime && (
                            <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                              <Check className="w-3 h-3" />
                              Saved at {lastSavedTime}
                            </span>
                          )}
                        </div>

                        {/* View Switcher: Quick Form vs Audit Log */}
                        <div className="flex items-center gap-1 bg-[#060814] p-1 rounded-xl border border-[#161F30]">
                          <button
                            type="button"
                            onClick={() => setNotesViewMode("quick")}
                            className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-bold transition-all ${
                              notesViewMode === "quick"
                                ? "bg-primary text-white shadow-sm"
                                : "text-slate-400 hover:text-white"
                            }`}
                          >
                            Quick Overview
                          </button>
                          <button
                            type="button"
                            onClick={() => setNotesViewMode("log")}
                            className={`flex-1 py-1 px-2 rounded-lg text-[10px] font-bold transition-all flex items-center justify-center gap-1 ${
                              notesViewMode === "log"
                                ? "bg-primary text-white shadow-sm"
                                : "text-slate-400 hover:text-white"
                            }`}
                          >
                            Audit Log
                            {notesHistory.length > 0 && (
                              <span className="px-1.5 py-0.2 bg-white/20 rounded-full text-[9px]">
                                {notesHistory.length}
                              </span>
                            )}
                          </button>
                        </div>

                        {notesViewMode === "quick" ? (
                          <div className="space-y-3">
                            <div className="space-y-1">
                              <label className="block text-[10px] font-semibold text-slate-400">
                                Admin Notes
                              </label>
                              <textarea
                                placeholder="Write persistent review notes..."
                                value={adminNotes}
                                onChange={e => setAdminNotes(e.target.value)}
                                className="w-full bg-[#060814] border border-[#161F30] rounded-xl p-2.5 text-white placeholder-slate-650 focus:outline-none focus:border-primary resize-y h-16 min-h-[50px] text-xs"
                              ></textarea>
                            </div>
                            <div className="space-y-1">
                              <label className="block text-[10px] font-semibold text-slate-400">
                                Academic Feedback
                              </label>
                              <textarea
                                placeholder="Write persistent solution feedback..."
                                value={expertFeedback}
                                onChange={e => setExpertFeedback(e.target.value)}
                                className="w-full bg-[#060814] border border-[#161F30] rounded-xl p-2.5 text-white placeholder-slate-650 focus:outline-none focus:border-primary resize-y h-16 min-h-[50px] text-xs"
                              ></textarea>
                            </div>
                            <Button
                              onClick={handleSaveNotes}
                              disabled={isSavingNotes}
                              className="w-full bg-primary hover:bg-primary/90 text-white font-bold h-9 rounded-xl text-xs flex items-center justify-center gap-1.5"
                            >
                              {isSavingNotes ? (
                                <>
                                  <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                                  Persisting Notes...
                                </>
                              ) : (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  Update & Persist Notes
                                </>
                              )}
                            </Button>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {/* New Note Form */}
                            <div className="p-2.5 bg-[#060814] border border-[#161F30] rounded-xl space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-semibold text-slate-400">Add Entry</span>
                                <select
                                  value={newLogType}
                                  onChange={e => setNewLogType(e.target.value as any)}
                                  className="bg-[#0B0F19] border border-[#161F30] rounded-lg px-2 py-0.5 text-[10px] text-slate-300 focus:outline-none"
                                >
                                  <option value="admin_note">Admin Note</option>
                                  <option value="expert_feedback">Academic Feedback</option>
                                </select>
                              </div>
                              <textarea
                                placeholder="Write a new audit note entry..."
                                value={newLogContent}
                                onChange={e => setNewLogContent(e.target.value)}
                                className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-2 text-white placeholder-slate-650 focus:outline-none focus:border-primary resize-y h-14 text-xs"
                              ></textarea>
                              <Button
                                onClick={handleCreateLogNote}
                                disabled={isCreatingLog || !newLogContent.trim()}
                                className="w-full bg-primary/80 hover:bg-primary text-white font-semibold h-7 rounded-lg text-[10px]"
                              >
                                {isCreatingLog ? "Adding..." : "+ Add Note to Log"}
                              </Button>
                            </div>

                            {/* Note History Timeline */}
                            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                              {notesHistory.length === 0 ? (
                                <div className="text-center py-4 text-slate-500 text-[11px] bg-[#060814] rounded-xl border border-dashed border-[#161F30]">
                                  No internal notes recorded yet.
                                </div>
                              ) : (
                                notesHistory.map(note => (
                                  <div
                                    key={note.id}
                                    className="p-2.5 bg-[#060814] border border-[#161F30] rounded-xl space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5">
                                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                          note.note_type === "expert_feedback"
                                            ? "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                                            : "bg-blue-500/20 text-blue-300 border border-blue-500/30"
                                        }`}>
                                          {note.note_type === "expert_feedback" ? "Academic" : "Admin"}
                                        </span>
                                        <span className="text-[10px] text-slate-400 font-medium truncate max-w-[100px]">
                                          {note.admin_name}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <span className="text-[9px] text-slate-500">
                                          {new Date(note.created_at).toLocaleDateString([], { month: "short", day: "numeric" })}
                                        </span>
                                        {editingNoteId !== note.id && (
                                          <button
                                            onClick={() => {
                                              setEditingNoteId(note.id);
                                              setEditingContent(note.content);
                                            }}
                                            className="p-1 hover:text-white text-slate-500 transition-colors"
                                            title="Edit note"
                                          >
                                            <Edit2 className="w-3 h-3" />
                                          </button>
                                        )}
                                        {deletingNoteId !== note.id && (
                                          <button
                                            onClick={() => setDeletingNoteId(note.id)}
                                            className="p-1 hover:text-rose-400 text-slate-500 transition-colors"
                                            title="Delete note"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    {editingNoteId === note.id ? (
                                      <div className="space-y-1.5 pt-1">
                                        <textarea
                                          value={editingContent}
                                          onChange={e => setEditingContent(e.target.value)}
                                          className="w-full bg-[#0B0F19] border border-[#161F30] rounded-lg p-1.5 text-white text-xs focus:outline-none focus:border-primary resize-y h-14"
                                        />
                                        <div className="flex items-center justify-end gap-1.5">
                                          <button
                                            onClick={() => setEditingNoteId(null)}
                                            className="px-2 py-0.5 rounded text-[10px] text-slate-400 hover:text-white"
                                          >
                                            Cancel
                                          </button>
                                          <button
                                            onClick={() => handleSaveEditNote(note.id)}
                                            disabled={isUpdatingNote}
                                            className="px-2.5 py-0.5 bg-primary text-white rounded text-[10px] font-bold"
                                          >
                                            {isUpdatingNote ? "Saving..." : "Save"}
                                          </button>
                                        </div>
                                      </div>
                                    ) : deletingNoteId === note.id ? (
                                      <div className="p-2 bg-rose-950/30 border border-rose-800/40 rounded-lg text-[10px] space-y-1">
                                        <p className="text-rose-300 font-semibold">Delete this note permanently?</p>
                                        <div className="flex items-center justify-end gap-2">
                                          <button
                                            onClick={() => setDeletingNoteId(null)}
                                            className="text-slate-400 hover:text-white text-[10px]"
                                          >
                                            Cancel
                                          </button>
                                          <button
                                            onClick={() => handleConfirmDeleteNote(note.id)}
                                            disabled={isDeletingNote}
                                            className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white rounded text-[10px] font-bold"
                                          >
                                            {isDeletingNote ? "Deleting..." : "Confirm Delete"}
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <p className="text-[11px] text-slate-200 break-words whitespace-pre-wrap leading-relaxed">
                                        {note.content}
                                      </p>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right Column: Performance Analytics & Charts (col-span-8) */}
                    <div className="lg:col-span-8 space-y-6">
                      {/* Top Performance Highlights */}
                      <div>
                        <h5 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
                          {role === "expert" ? "Expert Contribution Overview" : "Academic Performance Overview"}
                        </h5>
                        <div className="grid grid-cols-3 gap-3 text-center text-xs">
                          <div className="p-3.5 bg-[#0B0F19] border border-[#161F30] rounded-2xl">
                            <p className="text-slate-500 text-[10px] font-bold uppercase">
                              {role === "expert"
                                ? "Submissions"
                                : role === "student"
                                ? "Assignments"
                                : "Avg Accuracy"}
                            </p>
                            <p className="text-xl font-black text-white mt-1">
                              {role === "student" ? profileData.performance.correct + profileData.performance.wrong : ""}
                              {role === "expert" ? profileData.performance.correct + profileData.performance.wrong : ""}
                              {role === "aspirant" ? profileData.performance.avg_accuracy : ""}
                            </p>
                          </div>
                          <div className="p-3.5 bg-[#0B0F19] border border-[#161F30] rounded-2xl">
                            <p className="text-slate-500 text-[10px] font-bold uppercase">
                              {role === "expert" ? "Avg Rating" : "Avg Speed"}
                            </p>
                            <p className="text-xl font-black text-blue-400 mt-1">
                              {role === "expert" ? profileData.performance.avg_accuracy : profileData.performance.avg_time}
                            </p>
                          </div>
                          <div className="p-3.5 bg-[#0B0F19] border border-[#161F30] rounded-2xl">
                            <p className="text-slate-500 text-[10px] font-bold uppercase">
                              {role === "expert" ? "Reviewed Q" : "Completion Rate"}
                            </p>
                            <p className="text-xl font-black text-emerald-400 mt-1">
                              {role === "expert" ? profileData.performance.correct : "94.5%"}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Subject Performance Accuracies */}
                      <div className="p-4 bg-[#0B0F19] border border-[#161F30] rounded-2xl">
                        <h5 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
                          {role === "expert" ? "Subject Expertise Breakup" : "Subject Accuracies"}
                        </h5>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {profileData.subject_performance.map((sp, idx) => (
                            <div key={idx} className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs font-semibold">
                                <span className="text-slate-300">{sp.subject}</span>
                                <span className="text-primary font-bold">{sp.accuracy.toFixed(1)}%</span>
                              </div>
                              <div className="w-full bg-[#060814] border border-[#161F30] h-2 rounded-full overflow-hidden p-0.5">
                                <div
                                  className="bg-gradient-to-r from-primary to-blue-500 h-full rounded-full transition-all duration-500"
                                  style={{ width: `${sp.accuracy}%` }}
                                ></div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Difficulty and Language Split */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Difficulty */}
                        <div className="p-4 bg-[#0B0F19] border border-[#161F30] rounded-2xl text-xs space-y-2">
                          <p className="font-bold text-slate-400 text-[10px] uppercase tracking-wider mb-2">
                            Difficulty Distribution
                          </p>
                          <div className="space-y-2">
                            <div>
                              <div className="flex justify-between text-[10px] font-semibold text-slate-300 mb-1">
                                <span>Easy</span>
                                <span className="text-emerald-400 font-bold">{profileData.difficulty_distribution.easy}%</span>
                              </div>
                              <div className="w-full bg-[#060814] h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-emerald-500 h-full rounded-full"
                                  style={{ width: `${profileData.difficulty_distribution.easy}%` }}
                                ></div>
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-[10px] font-semibold text-slate-300 mb-1">
                                <span>Medium</span>
                                <span className="text-blue-400 font-bold">{profileData.difficulty_distribution.medium}%</span>
                              </div>
                              <div className="w-full bg-[#060814] h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-blue-400 h-full rounded-full"
                                  style={{ width: `${profileData.difficulty_distribution.medium}%` }}
                                ></div>
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-[10px] font-semibold text-slate-300 mb-1">
                                <span>Hard</span>
                                <span className="text-rose-400 font-bold">{profileData.difficulty_distribution.hard}%</span>
                              </div>
                              <div className="w-full bg-[#060814] h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-rose-500 h-full rounded-full"
                                  style={{ width: `${profileData.difficulty_distribution.hard}%` }}
                                ></div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Language */}
                        <div className="p-4 bg-[#0B0F19] border border-[#161F30] rounded-2xl text-xs space-y-2">
                          <p className="font-bold text-slate-400 text-[10px] uppercase tracking-wider mb-2">
                            Language Medium Distribution
                          </p>
                          <div className="space-y-3">
                            <div>
                              <div className="flex justify-between text-[10px] font-semibold text-slate-300 mb-1">
                                <span>English Medium</span>
                                <span className="text-primary font-bold">{profileData.language_distribution.English}%</span>
                              </div>
                              <div className="w-full bg-[#060814] h-2 rounded-full overflow-hidden">
                                <div
                                  className="bg-primary h-full rounded-full"
                                  style={{ width: `${profileData.language_distribution.English}%` }}
                                ></div>
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between text-[10px] font-semibold text-slate-300 mb-1">
                                <span>Bengali Medium</span>
                                <span className="text-indigo-400 font-bold">{profileData.language_distribution.Bengali}%</span>
                              </div>
                              <div className="w-full bg-[#060814] h-2 rounded-full overflow-hidden">
                                <div
                                  className="bg-indigo-500 h-full rounded-full"
                                  style={{ width: `${profileData.language_distribution.Bengali}%` }}
                                ></div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Mock History Table */}
                      <div>
                        <h5 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                          {role === "expert" ? "Recent Peer Review Logs" : "Mock Test History"}
                        </h5>
                        <div className="border border-[#161F30] rounded-2xl overflow-hidden text-xs bg-[#0B0F19]">
                          <table className="w-full text-left">
                            <thead className="bg-[#060814] text-slate-400 font-bold text-[10px] uppercase">
                              <tr>
                                <th className="p-3">Test Date</th>
                                <th className="p-3">Score Obtained</th>
                                <th className="p-3">Rank Achieved</th>
                                <th className="p-3 text-right">Accuracy Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#161F30]">
                              {profileData.mock_history.map((hist, idx) => (
                                <tr key={idx} className="hover:bg-[#161F30]/40 transition-colors">
                                  <td className="p-3 text-slate-300 font-medium">{hist.date}</td>
                                  <td className="p-3 font-bold text-white">{hist.score}</td>
                                  <td className="p-3 font-black text-primary">#{hist.rank}</td>
                                  <td className="p-3 text-right font-bold text-emerald-400">{hist.status}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Activity Timeline & Earned Badges */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Timeline */}
                        <div className="p-4 bg-[#0B0F19] border border-[#161F30] rounded-2xl text-xs space-y-3">
                          <h5 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                            Activity Timeline
                          </h5>
                          <div className="border-l border-[#161F30] ml-2 pl-3 space-y-3 relative">
                            {profileData.timeline.map((t, idx) => (
                              <div key={idx} className="relative pl-1">
                                <span className="absolute left-[-17px] top-1 w-2 h-2 rounded-full bg-primary border border-[#0B0F19]"></span>
                                <p className="font-bold text-white">{t.event}</p>
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                  {t.time} • {t.details}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Badges */}
                        <div className="p-4 bg-[#0B0F19] border border-[#161F30] rounded-2xl text-xs space-y-3">
                          <h5 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                            Earned Badges & Distinctions
                          </h5>
                          <div className="flex flex-col gap-2">
                            {profileData.achievements.badges.map((b, idx) => (
                              <div
                                key={idx}
                                className="flex items-center gap-2 p-2 bg-[#060814] border border-[#161F30] rounded-xl text-[11px] font-bold text-slate-200"
                              >
                                <div className="w-6 h-6 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 flex-shrink-0">
                                  <Sparkles className="w-3.5 h-3.5" />
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate font-bold text-white">{b.title}</p>
                                  <p className="text-[9px] text-slate-400 font-normal truncate">{b.desc}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </PageContainer>
  );
}
