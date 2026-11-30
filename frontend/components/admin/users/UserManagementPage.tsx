"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Users,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Plus,
  Edit2,
  Trash2,
  AlertTriangle,
  RotateCcw,
  CheckCircle,
  X,
  ShieldAlert,
  Eye,
  FileText,
  Shield,
  Ban,
  Loader2,
  Home,
  Copy,
  Check,
  Layers,
  GraduationCap,
  Target,
  Briefcase,
  Mail,
  Phone,
  Calendar,
  CheckCircle2,
  HelpCircle,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";

import {
  getUsersList,
  createUser,
  updateUser,
  updateUserStatus,
  deleteUser,
  getFilterOptions,
  getUserStats,
  getBulkQueueStats,
  UserListItem,
  UserListFilters,
} from "@/lib/actions/users";
import { Button } from "@/components/ui/button";

// Modals
import UserModal from "./modals/UserModal";
import UserFormWizard from "./modals/UserFormWizard";
import UserViewModal from "./modals/UserViewModal";
import BulkQueueModal from "./modals/BulkQueueModal";

export default function UserManagementPage() {
  // --- STATE ---
  const [activeTab, setActiveTab] = useState<"student" | "aspirant" | "expert">("student");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isPageSizeReady, setIsPageSizeReady] = useState(false);

  // Tab Role Counts & Badges
  const [userStats, setUserStats] = useState<{
    student: number;
    aspirant: number;
    expert: number;
    admin: number;
    total: number;
  }>({ student: 0, aspirant: 0, expert: 0, admin: 0, total: 0 });

  // Filter Options Loaded from DB
  const [filterOptions, setFilterOptions] = useState<{
    boards: Array<{ id: string; name: string; code: string }>;
    classes: Array<{ id: string; name: string; code: string }>;
    exams: Array<{ id: string; name: string; code: string }>;
  }>({ boards: [], classes: [], exams: [] });

  // Selected Filters State
  const [selectedFilters, setSelectedFilters] = useState<UserListFilters>({});

  // Users Data
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [errorCode, setErrorCode] = useState("");

  // In-flight request ID tracker to prevent race conditions during rapid tab switches
  const activeRequestIdRef = useRef<number>(0);

  // Bulk Queue counts
  const [bulkQueueCount, setBulkQueueCount] = useState(0);

  // Copy email feedback tracker
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  // Unified Centered Modal Root State
  const [activeModal, setActiveModal] = useState<{
    type: "add" | "edit" | "view" | "bulk";
    user?: UserListItem | null;
  } | null>(null);

  const [isFormDirty, setIsFormDirty] = useState(false);
  const [isFormSubmitting, setIsFormSubmitting] = useState(false);

  // Dedicated Account Status Control Modal
  const [statusModal, setStatusModal] = useState<{
    isOpen: boolean;
    user: UserListItem;
    targetStatus: "active" | "suspended" | "blocked";
    reason: string;
    isSubmitting: boolean;
  } | null>(null);

  // Dedicated Delete User Confirmation Modal
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    user: UserListItem;
    confirmationInput: string;
    isSubmitting: boolean;
  } | null>(null);

  // Refs for tracking active tab to prevent cross-tab race conditions
  const activeTabRef = useRef<"student" | "aspirant" | "expert">(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Reset dirty state on modal type updates
  useEffect(() => {
    setIsFormDirty(false);
  }, [activeModal]);

  // --- 300ms SEARCH DEBOUNCE ---
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Initialize page-size stabilization on mount
  useEffect(() => {
    setIsPageSizeReady(true);
  }, []);

  // --- FETCHING TAB BADGE COUNTS ---
  const fetchStats = async () => {
    try {
      const res = await getUserStats();
      if (res.success && res.stats) {
        setUserStats(res.stats);
      }
    } catch (e) {
      console.error("[fetchStats] Failed to load role counts:", e);
    }
  };

  // --- FETCHING DATA ---
  const fetchUsers = async () => {
    const targetTab = activeTab;
    activeRequestIdRef.current += 1;
    const requestId = activeRequestIdRef.current;

    setIsLoading(true);
    setIsError(false);
    setErrorMessage("");
    setErrorCode("");

    try {
      const response = await getUsersList({
        role: targetTab,
        search: debouncedSearchQuery,
        page: currentPage,
        limit: pageSize,
        filters: selectedFilters,
      });

      // Guard: Discard response if newer request was launched or tab switched
      if (activeRequestIdRef.current !== requestId || activeTabRef.current !== targetTab) {
        return;
      }

      if (response.success && response.users) {
        setUsers(response.users);
        setTotalCount(response.totalCount ?? 0);
      } else {
        setIsError(true);
        setErrorMessage(response.error || "Failed to fetch users");
        setErrorCode(response.errorCode || "API_ERROR");
        toast.error(response.error || "Failed to fetch users");
      }
    } catch (err: any) {
      if (activeRequestIdRef.current !== requestId || activeTabRef.current !== targetTab) return;
      setIsError(true);
      setErrorMessage(err.message || "An unexpected error occurred.");
      setErrorCode("NETWORK_ERROR");
      console.error(err);
    } finally {
      if (activeRequestIdRef.current === requestId && activeTabRef.current === targetTab) {
        setIsLoading(false);
      }
    }
  };

  // Fetch users only once page size is stabilized, and when relevant state changes
  useEffect(() => {
    if (!isPageSizeReady) return;
    fetchUsers();
  }, [isPageSizeReady, activeTab, debouncedSearchQuery, currentPage, pageSize, selectedFilters]);

  // Fetch filter options, stats, and bulk queue counts on mount
  useEffect(() => {
    const loadMetadata = async () => {
      fetchStats();

      const filtersRes = await getFilterOptions();
      if (filtersRes.success) {
        setFilterOptions({
          boards: filtersRes.boards || [],
          classes: filtersRes.classes || [],
          exams: filtersRes.exams || [],
        });
      }

      const bulkRes = await getBulkQueueStats();
      if (bulkRes.success) {
        setBulkQueueCount(bulkRes.pendingCount || 0);
      }
    };
    loadMetadata();
  }, []);

  // Reset pagination and clear table when switching tabs
  const handleTabChange = (tab: "student" | "aspirant" | "expert") => {
    if (tab === activeTab) return;
    setActiveTab(tab);
    setCurrentPage(1);
    setSelectedFilters({});
    setSearchQuery("");
    setDebouncedSearchQuery("");
    setUsers([]);
    setIsLoading(true);
  };

  const handleApplyFilters = (newFilters: UserListFilters) => {
    setSelectedFilters(newFilters);
    setCurrentPage(1);
  };

  const handleRemoveSingleFilter = (key: keyof UserListFilters) => {
    const updated = { ...selectedFilters };
    delete updated[key];
    setSelectedFilters(updated);
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    setSelectedFilters({});
    setCurrentPage(1);
    setSearchQuery("");
    setDebouncedSearchQuery("");
  };

  // --- MUTATIONS ---
  const handleCreateOrUpdateUser = async (formData: any) => {
    setIsFormSubmitting(true);
    try {
      if (activeModal?.type === "add") {
        const res = await createUser({
          role: activeTab,
          ...formData,
        });
        if (res.success) {
          toast.success(`${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} added successfully!`);
          setActiveModal(null);
          fetchStats();
          fetchUsers();
        } else {
          toast.error(res.error || "Failed to create user");
        }
      } else if (activeModal?.type === "edit" && activeModal.user) {
        const res = await updateUser(activeModal.user.id, {
          role: activeTab,
          ...formData,
        });
        if (res.success) {
          toast.success("User updated successfully!");
          setActiveModal(null);
          fetchStats();
          fetchUsers();
        } else {
          toast.error(res.error || "Failed to update user");
        }
      }
    } catch (err: any) {
      toast.error(err.message || "An error occurred");
    } finally {
      setIsFormSubmitting(false);
    }
  };

  const executeStatusChange = async () => {
    if (!statusModal) return;
    const { user, targetStatus, reason } = statusModal;
    setStatusModal((prev) => (prev ? { ...prev, isSubmitting: true } : null));

    try {
      const res = await updateUserStatus(user.id, targetStatus, reason.trim() || undefined);
      if (res.success) {
        toast.success(`User successfully updated to ${targetStatus}!`);
        setStatusModal(null);
        fetchStats();
        fetchUsers();
      } else {
        toast.error(res.error || "Failed to update account status");
        setStatusModal((prev) => (prev ? { ...prev, isSubmitting: false } : null));
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to update account status");
      setStatusModal((prev) => (prev ? { ...prev, isSubmitting: false } : null));
    }
  };

  const executeDeleteUser = async () => {
    if (!deleteModal) return;
    const { user, confirmationInput } = deleteModal;
    if (confirmationInput.trim().toLowerCase() !== user.email.toLowerCase()) {
      toast.error("Please enter the exact email address to confirm deletion.");
      return;
    }
    setDeleteModal((prev) => (prev ? { ...prev, isSubmitting: true } : null));

    try {
      const res = await deleteUser(user.id);
      if (res.success) {
        toast.success("User account successfully deleted!");
        setDeleteModal(null);
        fetchStats();
        fetchUsers();
      } else {
        toast.error(res.error || "Failed to delete user account");
        setDeleteModal((prev) => (prev ? { ...prev, isSubmitting: false } : null));
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to delete user account");
      setDeleteModal((prev) => (prev ? { ...prev, isSubmitting: false } : null));
    }
  };

  // --- RENDERING ASSISTANTS ---
  const handleCopyEmail = (email: string) => {
    navigator.clipboard.writeText(email);
    setCopiedEmail(email);
    toast.success("Email copied to clipboard");
    setTimeout(() => {
      setCopiedEmail(null);
    }, 2000);
  };

  const getAvatarInitials = (user: UserListItem) => {
    const first = user.profile?.first_name || "";
    const last = user.profile?.last_name || "";
    if (first || last) {
      return (first.charAt(0) + last.charAt(0)).toUpperCase();
    }
    return user.email.charAt(0).toUpperCase();
  };

  const getStatusBadge = (status: string) => {
    const style: Record<string, string> = {
      active:
        "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30",
      pending:
        "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30",
      suspended:
        "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30",
      blocked:
        "bg-slate-100 dark:bg-slate-700/40 text-slate-700 dark:text-slate-400 border-slate-200 dark:border-slate-600/40",
      deleted:
        "bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/30",
    };

    return (
      <span
        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border capitalize shrink-0 tracking-wide ${
          style[status] || style.pending
        }`}
      >
        {status}
      </span>
    );
  };

  // Active filter count calculation
  const activeFilterCount = Object.values(selectedFilters).filter(
    (v) => v !== undefined && v !== null && v !== ""
  ).length;

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="flex flex-col min-h-screen sm:min-h-0 h-full w-full max-w-full bg-slate-50 dark:bg-[#080d1a] text-slate-900 dark:text-slate-100 p-3 sm:p-5 lg:p-6 overflow-x-hidden select-none pb-24 sm:pb-6 box-border">
      {/* ── 1. Breadcrumb Navigation ── */}
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2.5 select-none">
        <div className="w-6 h-6 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 flex items-center justify-center text-slate-600 dark:text-slate-300">
          <Home className="w-3.5 h-3.5" />
        </div>
        <span className="hover:text-slate-800 dark:hover:text-slate-300 cursor-pointer">Admin</span>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
        <span className="text-slate-800 dark:text-slate-200 font-semibold">User Management</span>
      </div>

      {/* ── 2. Header Section ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-blue-50 dark:bg-[#131c31] border border-blue-200 dark:border-slate-700/80 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-xs shrink-0">
            <Users className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                User Management
              </h1>
              <span
                title="Active Platform Administration"
                className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center text-xs transition-colors cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Search, filter, and manage Students, Aspirants, and Experts across the platform.
            </p>
          </div>
        </div>

        {/* Action Controls (Bulk Queue + Add User) */}
        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {/* Bulk Queue Button */}
          <button
            onClick={() => setActiveModal({ type: "bulk" })}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#131c31] hover:bg-slate-50 dark:hover:bg-[#1a2540] text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700/60 text-xs font-semibold transition-all cursor-pointer shadow-xs"
          >
            <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Bulk Queue</span>
            {bulkQueueCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-blue-500 text-white text-[9px] font-black leading-none">
                {bulkQueueCount}
              </span>
            )}
          </button>

          {/* Contextual Add User Button */}
          <button
            onClick={() => setActiveModal({ type: "add", user: null })}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-all cursor-pointer shadow-md shadow-blue-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>Add {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}</span>
          </button>
        </div>
      </div>

      {/* ── 3. Role Switching Tabs ── */}
      <div className="flex items-center justify-between pb-3.5 mb-3 border-b border-slate-200 dark:border-slate-800/80 gap-3">
        {/* Role Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800/80 rounded-xl overflow-x-auto no-scrollbar max-w-full">
          {(["student", "aspirant", "expert"] as const).map((tab) => {
            const isActive = activeTab === tab;
            const tabLabel = tab === "student" ? "Students" : tab === "aspirant" ? "Aspirants" : "Experts";
            const tabCount = userStats[tab] ?? 0;
            return (
              <button
                key={tab}
                onClick={() => handleTabChange(tab)}
                className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold tracking-wide select-none cursor-pointer transition-all duration-200 flex items-center gap-2 whitespace-nowrap ${
                  isActive
                    ? "bg-blue-600 text-white shadow-xs border border-blue-600 dark:border-blue-500"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800/50"
                }`}
              >
                <span>{tabLabel}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300/60 dark:border-slate-700/50"
                  }`}
                >
                  {tabCount}
                </span>
              </button>
            );
          })}
        </div>

        {/* Total Records Counter */}
        <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>
            Total {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}s:{" "}
            <strong className="text-slate-900 dark:text-white font-semibold">{totalCount}</strong>
          </span>
        </div>
      </div>

      {/* ── 4. Search and Filters Bar ── */}
      <div className="flex flex-wrap items-center gap-2.5 mb-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={`Search ${activeTab}s by name, email, or phone...`}
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-10 pr-9 py-2 text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800/90 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filter Toggle Button (Desktop popover & Mobile sheet trigger) */}
        <button
          onClick={() => {
            if (typeof window !== "undefined" && window.innerWidth < 768) {
              setIsMobileFiltersOpen(true);
            } else {
              setFiltersExpanded(!filtersExpanded);
            }
          }}
          className={`flex items-center gap-2 px-3.5 py-2 border rounded-xl text-xs font-semibold select-none cursor-pointer transition-all ${
            filtersExpanded || activeFilterCount > 0
              ? "bg-blue-50 dark:bg-[#131d36] border-blue-300 dark:border-blue-500/60 text-blue-600 dark:text-blue-400 shadow-xs"
              : "bg-white dark:bg-[#0d1527] border-slate-200 dark:border-slate-800/90 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#131d36] hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-blue-500 text-white text-[9.5px] font-black">
              {activeFilterCount}
            </span>
          )}
          <ChevronDown
            className={`w-3 h-3 ml-0.5 transition-transform duration-200 ${
              filtersExpanded ? "rotate-180" : ""
            }`}
          />
        </button>

        {/* Reset Filters Button */}
        {(activeFilterCount > 0 || searchQuery !== "") && (
          <button
            onClick={handleClearFilters}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/15 border border-rose-200 dark:border-rose-500/20 rounded-xl transition-all cursor-pointer select-none"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* ── Active Filter Chips (Removable tags) ── */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 mb-3 px-0.5">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mr-1">Active filters:</span>
          {selectedFilters.account_status && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-300 text-[11px] font-medium">
              Status: <span className="font-semibold capitalize">{selectedFilters.account_status}</span>
              <button
                onClick={() => handleRemoveSingleFilter("account_status")}
                className="hover:text-blue-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {selectedFilters.gender && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-300 text-[11px] font-medium">
              Gender: <span className="font-semibold">{selectedFilters.gender}</span>
              <button
                onClick={() => handleRemoveSingleFilter("gender")}
                className="hover:text-blue-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {selectedFilters.class_id && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-300 text-[11px] font-medium">
              Class:{" "}
              <span className="font-semibold">
                {filterOptions.classes.find((c) => c.id === selectedFilters.class_id)?.name ||
                  selectedFilters.class_id}
              </span>
              <button
                onClick={() => handleRemoveSingleFilter("class_id")}
                className="hover:text-blue-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {selectedFilters.board_id && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-300 text-[11px] font-medium">
              Board:{" "}
              <span className="font-semibold">
                {filterOptions.boards.find((b) => b.id === selectedFilters.board_id)?.name ||
                  selectedFilters.board_id}
              </span>
              <button
                onClick={() => handleRemoveSingleFilter("board_id")}
                className="hover:text-blue-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {selectedFilters.target_exam_id && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-300 text-[11px] font-medium">
              Exam:{" "}
              <span className="font-semibold">
                {filterOptions.exams.find((e) => e.id === selectedFilters.target_exam_id)?.name ||
                  selectedFilters.target_exam_id}
              </span>
              <button
                onClick={() => handleRemoveSingleFilter("target_exam_id")}
                className="hover:text-blue-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {selectedFilters.preparation_level && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-300 text-[11px] font-medium">
              Prep: <span className="font-semibold capitalize">{selectedFilters.preparation_level}</span>
              <button
                onClick={() => handleRemoveSingleFilter("preparation_level")}
                className="hover:text-blue-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {selectedFilters.verification_status && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-300 text-[11px] font-medium">
              Verification:{" "}
              <span className="font-semibold capitalize">{selectedFilters.verification_status}</span>
              <button
                onClick={() => handleRemoveSingleFilter("verification_status")}
                className="hover:text-blue-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* ── 5. Desktop Collapsible Filter Panel ── */}
      <AnimatePresence initial={false}>
        {filtersExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeInOut" }}
            className="overflow-hidden bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800/80 rounded-2xl mb-4 shrink-0 shadow-xs"
          >
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5 items-end">
              {/* Common Status Filter */}
              <div className="space-y-1">
                <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Account Status
                </label>
                <select
                  value={selectedFilters.account_status || ""}
                  onChange={(e) =>
                    handleApplyFilters({ ...selectedFilters, account_status: e.target.value })
                  }
                  className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="pending">Pending</option>
                  <option value="suspended">Suspended</option>
                  <option value="blocked">Blocked</option>
                </select>
              </div>

              {/* Common Gender Filter */}
              <div className="space-y-1">
                <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Gender
                </label>
                <select
                  value={selectedFilters.gender || ""}
                  onChange={(e) =>
                    handleApplyFilters({ ...selectedFilters, gender: e.target.value })
                  }
                  className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="">All Genders</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {/* Role-Specific: Student Board / Class */}
              {activeTab === "student" && (
                <>
                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Academic Class
                    </label>
                    <select
                      value={selectedFilters.class_id || ""}
                      onChange={(e) =>
                        handleApplyFilters({ ...selectedFilters, class_id: e.target.value })
                      }
                      className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="">All Classes</option>
                      {filterOptions.classes.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Education Board
                    </label>
                    <select
                      value={selectedFilters.board_id || ""}
                      onChange={(e) =>
                        handleApplyFilters({ ...selectedFilters, board_id: e.target.value })
                      }
                      className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="">All Boards</option>
                      {filterOptions.boards.map((brd) => (
                        <option key={brd.id} value={brd.id}>
                          {brd.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {/* Role-Specific: Aspirant target exam / level */}
              {activeTab === "aspirant" && (
                <>
                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Target Exam
                    </label>
                    <select
                      value={selectedFilters.target_exam_id || ""}
                      onChange={(e) =>
                        handleApplyFilters({ ...selectedFilters, target_exam_id: e.target.value })
                      }
                      className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="">All Exams</option>
                      {filterOptions.exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Preparation Level
                    </label>
                    <select
                      value={selectedFilters.preparation_level || ""}
                      onChange={(e) =>
                        handleApplyFilters({ ...selectedFilters, preparation_level: e.target.value })
                      }
                      className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="">All Levels</option>
                      <option value="beginner">Beginner</option>
                      <option value="intermediate">Intermediate</option>
                      <option value="advanced">Advanced</option>
                    </select>
                  </div>
                </>
              )}

              {/* Role-Specific: Expert verification status */}
              {activeTab === "expert" && (
                <div className="space-y-1 col-span-2">
                  <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Verification Status
                  </label>
                  <select
                    value={selectedFilters.verification_status || ""}
                    onChange={(e) =>
                      handleApplyFilters({ ...selectedFilters, verification_status: e.target.value })
                    }
                    className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="">All Verification States</option>
                    <option value="pending">Pending Verification</option>
                    <option value="verified">Verified Expert</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── 6. User Data Content: Desktop Table & Mobile Card List ── */}
      <div className="flex-1 min-h-0 flex flex-col">
        {isLoading ? (
          /* Loading State Skeleton */
          <div className="space-y-3 p-4 bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800/80 rounded-2xl animate-pulse">
            <div className="h-10 bg-slate-100 dark:bg-slate-800/50 rounded-xl w-full mb-2" />
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 py-3 border-b border-slate-100 dark:border-slate-800/40">
                <div className="w-9 h-9 bg-slate-200 dark:bg-slate-800/80 rounded-full shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 bg-slate-200 dark:bg-slate-800/80 rounded-md w-1/4" />
                  <div className="h-2.5 bg-slate-100 dark:bg-slate-800/40 rounded-md w-1/3" />
                </div>
                <div className="hidden sm:block h-3.5 bg-slate-200 dark:bg-slate-800/60 rounded-md w-28 shrink-0" />
                <div className="h-5 bg-slate-100 dark:bg-slate-800/60 rounded-full w-20 shrink-0" />
                <div className="h-8 bg-slate-100 dark:bg-slate-800/60 rounded-xl w-28 shrink-0" />
              </div>
            ))}
          </div>
        ) : isError ? (
          /* Error State */
          <div className="flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800/80 rounded-2xl min-h-[320px]">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-4 ${
                errorCode === "AUTH_UNAUTHORIZED" || errorCode === "AUTH_FORBIDDEN"
                  ? "bg-amber-500/10 text-amber-500 dark:text-amber-400 border border-amber-500/20"
                  : "bg-rose-500/10 text-rose-500 dark:text-rose-400 border border-rose-500/20"
              }`}
            >
              {errorCode === "AUTH_UNAUTHORIZED" || errorCode === "AUTH_FORBIDDEN" ? (
                <ShieldAlert className="w-7 h-7" />
              ) : (
                <AlertTriangle className="w-7 h-7" />
              )}
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {errorCode === "AUTH_UNAUTHORIZED"
                ? "Authentication Required"
                : errorCode === "AUTH_FORBIDDEN"
                ? "Administrator Privileges Required"
                : "Unable to load users"}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-[380px] leading-relaxed">
              {errorMessage ||
                (errorCode === "AUTH_FORBIDDEN"
                  ? "Your account does not have permission to view or manage users. Sign in with an authorized admin account."
                  : "An error occurred while connecting to the database. Please try again.")}
            </p>
            {errorCode !== "AUTH_FORBIDDEN" && (
              <button
                onClick={() => {
                  fetchStats();
                  fetchUsers();
                }}
                className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-md shadow-blue-500/20 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry Connection</span>
              </button>
            )}
          </div>
        ) : users.length === 0 ? (
          /* Empty State */
          <div className="flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800/80 rounded-2xl min-h-[320px]">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-[#131c31] border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mb-4 shadow-inner">
              <Users className="w-7 h-7 text-slate-400" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white capitalize">No {activeTab}s Found</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-[340px] leading-relaxed">
              {activeFilterCount > 0 || searchQuery !== ""
                ? "No users match your active search or filters. Try adjusting your search query or reset the filters."
                : `No users registered as ${activeTab} exist in the database yet.`}
            </p>
            {(activeFilterCount > 0 || searchQuery !== "") && (
              <button
                onClick={handleClearFilters}
                className="mt-4 flex items-center gap-1.5 px-4 py-2 bg-blue-50 dark:bg-blue-600/15 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 hover:bg-blue-100 dark:hover:bg-blue-600/25 text-xs font-semibold rounded-xl transition-all cursor-pointer select-none"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear All Filters</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* ── 6A. DESKTOP DATA TABLE (hidden on mobile, visible md+) ── */}
            <div className="hidden md:block border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-xs bg-white dark:bg-[#0d1527]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#10192e] border-b border-slate-200 dark:border-slate-800/90 select-none">
                  <tr>
                    <th className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-400 text-[10.5px] uppercase tracking-wider">
                      User
                    </th>
                    <th className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-400 text-[10.5px] uppercase tracking-wider">
                      Email / Phone
                    </th>

                    {/* Dynamic Columns based on Role */}
                    {activeTab === "student" && (
                      <>
                        <th className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-400 text-[10.5px] uppercase tracking-wider">
                          Class / Board
                        </th>
                        <th className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-400 text-[10.5px] uppercase tracking-wider">
                          School
                        </th>
                      </>
                    )}
                    {activeTab === "aspirant" && (
                      <>
                        <th className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-400 text-[10.5px] uppercase tracking-wider">
                          Target Exam
                        </th>
                        <th className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-400 text-[10.5px] uppercase tracking-wider">
                          Prep Level
                        </th>
                      </>
                    )}
                    {activeTab === "expert" && (
                      <>
                        <th className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-400 text-[10.5px] uppercase tracking-wider">
                          Designation / Exp
                        </th>
                        <th className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-400 text-[10.5px] uppercase tracking-wider">
                          Verification
                        </th>
                      </>
                    )}

                    <th className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-400 text-[10.5px] uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-400 text-[10.5px] uppercase tracking-wider">
                      Registered
                    </th>
                    <th className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-400 text-[10.5px] uppercase tracking-wider text-right pr-6">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {users.map((user) => (
                    <tr
                      key={user.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#131d36]/70 group/row transition-colors duration-150"
                    >
                      {/* 1. User Identity */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          {user.profile?.avatar_url ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={user.profile.avatar_url}
                              alt={user.profile.display_name}
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700/80 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-500/30 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-xs shrink-0">
                              {getAvatarInitials(user)}
                            </div>
                          )}
                          <div className="flex flex-col">
                            <span
                              onClick={() => setActiveModal({ type: "view", user })}
                              className="font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer max-w-[170px] truncate"
                            >
                              {user.profile?.display_name || user.email}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                              Gender: {user.profile?.gender || "Not set"}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* 2. Email / Phone */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-800 dark:text-slate-200 font-medium select-all">
                              {user.email}
                            </span>
                            <button
                              onClick={() => handleCopyEmail(user.email)}
                              title="Copy email"
                              className="opacity-0 group-hover/row:opacity-100 hover:text-slate-900 dark:hover:text-white text-slate-400 dark:text-slate-500 transition-opacity cursor-pointer p-0.5"
                            >
                              {copiedEmail === user.email ? (
                                <Check className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono select-all">
                            {user.phone || "No phone linked"}
                          </span>
                        </div>
                      </td>

                      {/* 3 & 4. Dynamic Columns data */}
                      {activeTab === "student" && (
                        <>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="flex flex-col">
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {user.student_profile?.class_name || "Unassigned"}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                {user.student_profile?.board_name || "Unassigned Board"}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              title={user.student_profile?.school_name || "Not Specified"}
                              className="text-slate-700 dark:text-slate-300 font-medium max-w-[170px] truncate block"
                            >
                              {user.student_profile?.school_name || "Not Specified"}
                            </span>
                          </td>
                        </>
                      )}
                      {activeTab === "aspirant" && (
                        <>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="flex flex-col">
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {user.aspirant_profile?.exam_name || "Unassigned"}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                Target Year: {user.aspirant_profile?.target_year || "N/A"}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/40 text-blue-700 dark:text-blue-300 capitalize">
                              {user.aspirant_profile?.preparation_level || "intermediate"}
                            </span>
                          </td>
                        </>
                      )}
                      {activeTab === "expert" && (
                        <>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <div className="flex flex-col">
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {user.expert_profile?.designation || "Expert Faculty"}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                Exp:{" "}
                                {user.expert_profile?.experience_years
                                  ? `${user.expert_profile.experience_years} Yrs`
                                  : "N/A"}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border capitalize ${
                                user.expert_profile?.verification_status === "verified"
                                  ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30"
                                  : user.expert_profile?.verification_status === "rejected"
                                  ? "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/30"
                                  : "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                              }`}
                            >
                              {user.expert_profile?.verification_status || "pending"}
                            </span>
                          </td>
                        </>
                      )}

                      {/* 5. Status */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {getStatusBadge(user.account_status)}
                      </td>

                      {/* 6. Registration Date */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                        {new Date(user.created_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>

                      {/* 7. Actions */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-right pr-6">
                        <div className="flex items-center justify-end gap-1.5 opacity-90 group-hover/row:opacity-100 transition-opacity">
                          {/* View Profile */}
                          <button
                            onClick={() => setActiveModal({ type: "view", user })}
                            title="View Full Profile Details"
                            className="p-2 rounded-lg bg-slate-100 dark:bg-[#162039] hover:bg-blue-50 dark:hover:bg-blue-600/20 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 border border-slate-200 dark:border-slate-700/50 transition-all cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Edit User */}
                          <button
                            onClick={() => setActiveModal({ type: "edit", user })}
                            title="Edit User Profile"
                            className="p-2 rounded-lg bg-slate-100 dark:bg-[#162039] hover:bg-amber-50 dark:hover:bg-amber-600/20 text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 border border-slate-200 dark:border-slate-700/50 transition-all cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Account Access Control */}
                          <button
                            onClick={() =>
                              setStatusModal({
                                isOpen: true,
                                user,
                                targetStatus:
                                  user.account_status === "active" ? "suspended" : "active",
                                reason: "",
                                isSubmitting: false,
                              })
                            }
                            title={`Account Access Control (Current: ${user.account_status})`}
                            className={`p-2 rounded-lg bg-slate-100 dark:bg-[#162039] border border-slate-200 dark:border-slate-700/50 transition-all cursor-pointer ${
                              user.account_status === "active"
                                ? "hover:bg-purple-50 dark:hover:bg-purple-600/20 text-slate-500 dark:text-slate-400 hover:text-purple-600 dark:hover:text-purple-400"
                                : user.account_status === "suspended"
                                ? "hover:bg-emerald-50 dark:hover:bg-emerald-600/20 text-amber-600 dark:text-amber-400 hover:text-emerald-600 dark:hover:text-emerald-400"
                                : "hover:bg-emerald-50 dark:hover:bg-emerald-600/20 text-rose-600 dark:text-rose-400 hover:text-emerald-600 dark:hover:text-emerald-400"
                            }`}
                          >
                            {user.account_status === "active" ? (
                              <Shield className="w-3.5 h-3.5" />
                            ) : user.account_status === "suspended" ? (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            ) : (
                              <Ban className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {/* Delete User */}
                          <button
                            onClick={() =>
                              setDeleteModal({
                                isOpen: true,
                                user,
                                confirmationInput: "",
                                isSubmitting: false,
                              })
                            }
                            title="Delete User"
                            className="p-2 rounded-lg bg-slate-100 dark:bg-[#162039] hover:bg-rose-50 dark:hover:bg-rose-600/20 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700/50 transition-all cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* ── 6B. MOBILE RESPONSIVE CARD LIST (visible on mobile < md, hidden on md+) ── */}
            <div className="block md:hidden space-y-3">
              {users.map((user) => (
                <div
                  key={user.id}
                  className="bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 space-y-3.5 shadow-xs"
                >
                  {/* Card Header: Avatar + Name + Status */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {user.profile?.avatar_url ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={user.profile.avatar_url}
                          alt={user.profile.display_name}
                          className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-500/30 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-sm shrink-0">
                          {getAvatarInitials(user)}
                        </div>
                      )}
                      <div>
                        <h3
                          onClick={() => setActiveModal({ type: "view", user })}
                          className="font-semibold text-slate-900 dark:text-white text-sm hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer line-clamp-1"
                        >
                          {user.profile?.display_name || user.email}
                        </h3>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                          {activeTab} • {user.profile?.gender || "Gender not set"}
                        </span>
                      </div>
                    </div>
                    <div>{getStatusBadge(user.account_status)}</div>
                  </div>

                  {/* Card Contact Info Box */}
                  <div className="grid grid-cols-1 gap-1.5 text-xs bg-slate-50 dark:bg-[#10192e] p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800/60">
                    <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                      <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px]">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" /> Email:
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium truncate max-w-[170px] select-all text-right">
                          {user.email}
                        </span>
                        <button
                          onClick={() => handleCopyEmail(user.email)}
                          title="Copy email"
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer p-0.5"
                        >
                          {copiedEmail === user.email ? (
                            <Check className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>

                    {user.phone && (
                      <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                        <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px]">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" /> Phone:
                        </span>
                        <span className="font-medium font-mono select-all text-right">
                          {user.phone}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card Metadata Pills */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {activeTab === "student" && (
                      <>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-medium text-[11px]">
                          Class: {user.student_profile?.class_name || "Unassigned"}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-medium text-[11px]">
                          Board: {user.student_profile?.board_name || "Unassigned"}
                        </span>
                        {user.student_profile?.school_name && (
                          <span className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium text-[11px] truncate max-w-[200px]">
                            {user.student_profile.school_name}
                          </span>
                        )}
                      </>
                    )}
                    {activeTab === "aspirant" && (
                      <>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-medium text-[11px]">
                          Exam: {user.aspirant_profile?.exam_name || "Unassigned"}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/40 text-blue-700 dark:text-blue-300 font-medium text-[11px] capitalize">
                          Level: {user.aspirant_profile?.preparation_level || "intermediate"}
                        </span>
                      </>
                    )}
                    {activeTab === "expert" && (
                      <>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-medium text-[11px]">
                          {user.expert_profile?.designation || "Expert"}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium text-[11px]">
                          Exp: {user.expert_profile?.experience_years ?? 0} yrs
                        </span>
                      </>
                    )}
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 ml-auto flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                      {new Date(user.created_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </div>

                  {/* Card Action Buttons (Min 44px touch targets) */}
                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                    <button
                      onClick={() => setActiveModal({ type: "view", user })}
                      className="min-h-[44px] flex flex-col items-center justify-center p-2 rounded-xl bg-slate-50 dark:bg-[#131d36] hover:bg-blue-50 dark:hover:bg-blue-600/20 text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 border border-slate-200 dark:border-slate-700/60 transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span className="text-[10px] font-semibold mt-1">View</span>
                    </button>
                    <button
                      onClick={() => setActiveModal({ type: "edit", user })}
                      className="min-h-[44px] flex flex-col items-center justify-center p-2 rounded-xl bg-slate-50 dark:bg-[#131d36] hover:bg-amber-50 dark:hover:bg-amber-600/20 text-slate-700 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 border border-slate-200 dark:border-slate-700/60 transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span className="text-[10px] font-semibold mt-1">Edit</span>
                    </button>
                    <button
                      onClick={() =>
                        setStatusModal({
                          isOpen: true,
                          user,
                          targetStatus: user.account_status === "active" ? "suspended" : "active",
                          reason: "",
                          isSubmitting: false,
                        })
                      }
                      className="min-h-[44px] flex flex-col items-center justify-center p-2 rounded-xl bg-slate-50 dark:bg-[#131d36] hover:bg-purple-50 dark:hover:bg-purple-600/20 text-slate-700 dark:text-slate-300 hover:text-purple-600 dark:hover:text-purple-400 border border-slate-200 dark:border-slate-700/60 transition-colors cursor-pointer"
                    >
                      <Shield className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                      <span className="text-[10px] font-semibold mt-1">Status</span>
                    </button>
                    <button
                      onClick={() =>
                        setDeleteModal({
                          isOpen: true,
                          user,
                          confirmationInput: "",
                          isSubmitting: false,
                        })
                      }
                      className="min-h-[44px] flex flex-col items-center justify-center p-2 rounded-xl bg-slate-50 dark:bg-[#131d36] hover:bg-rose-50 dark:hover:bg-rose-600/20 text-slate-700 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700/60 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      <span className="text-[10px] font-semibold mt-1">Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* ── 7. Pagination Section ── */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-4 border-t border-slate-200 dark:border-slate-800/80 shrink-0">
        {/* Row Counts & Page Size Selector */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            Showing {totalCount > 0 ? (currentPage - 1) * pageSize + 1 : 0}–
            {Math.min(currentPage * pageSize, totalCount)} of {totalCount} users
          </span>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="hidden sm:inline">Per page:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="10">10</option>
              <option value="20">20</option>
              <option value="50">50</option>
            </select>
          </div>
        </div>

        {/* Dynamic Page Controls */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="xs"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
            className="cursor-pointer font-bold px-3 bg-white dark:bg-[#0d1527] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#131d36] hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
          >
            Previous
          </Button>

          {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
            const pageNum = i + 1;
            const isPageActive = currentPage === pageNum;
            return (
              <button
                key={pageNum}
                onClick={() => setCurrentPage(pageNum)}
                className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center transition-all cursor-pointer ${
                  isPageActive
                    ? "bg-blue-600 border border-blue-600 dark:border-blue-500 text-white shadow-xs"
                    : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1527] text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#131d36] hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {pageNum}
              </button>
            );
          })}

          <Button
            variant="outline"
            size="xs"
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((prev) => prev + 1)}
            className="cursor-pointer font-bold px-3 bg-white dark:bg-[#0d1527] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#131d36] hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
          >
            Next
          </Button>
        </div>
      </div>

      {/* ── 8. Mobile Filter Bottom Sheet ── */}
      <AnimatePresence>
        {isMobileFiltersOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:hidden">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileFiltersOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            />

            {/* Sheet Content */}
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="relative w-full bg-white dark:bg-[#0d1527] border-t border-slate-200 dark:border-slate-800 rounded-t-3xl p-5 space-y-4 max-h-[85vh] overflow-y-auto no-scrollbar z-10 text-left shadow-2xl"
            >
              {/* Drag Handle */}
              <div className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700/80 rounded-full mx-auto mb-2" />

              {/* Sheet Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Filter Users</h3>
                  {activeFilterCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-500 text-white text-[10px] font-bold">
                      {activeFilterCount} Active
                    </span>
                  )}
                </div>
                <button
                  onClick={() => setIsMobileFiltersOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Form Controls */}
              <div className="space-y-3.5">
                {/* Account Status */}
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Account Status
                  </label>
                  <select
                    value={selectedFilters.account_status || ""}
                    onChange={(e) =>
                      setSelectedFilters({ ...selectedFilters, account_status: e.target.value })
                    }
                    className="w-full h-11 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="suspended">Suspended</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </div>

                {/* Gender */}
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Gender
                  </label>
                  <select
                    value={selectedFilters.gender || ""}
                    onChange={(e) =>
                      setSelectedFilters({ ...selectedFilters, gender: e.target.value })
                    }
                    className="w-full h-11 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="">All Genders</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                {/* Role Specific Filters */}
                {activeTab === "student" && (
                  <>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Academic Class
                      </label>
                      <select
                        value={selectedFilters.class_id || ""}
                        onChange={(e) =>
                          setSelectedFilters({ ...selectedFilters, class_id: e.target.value })
                        }
                        className="w-full h-11 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="">All Classes</option>
                        {filterOptions.classes.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Education Board
                      </label>
                      <select
                        value={selectedFilters.board_id || ""}
                        onChange={(e) =>
                          setSelectedFilters({ ...selectedFilters, board_id: e.target.value })
                        }
                        className="w-full h-11 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="">All Boards</option>
                        {filterOptions.boards.map((brd) => (
                          <option key={brd.id} value={brd.id}>
                            {brd.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {activeTab === "aspirant" && (
                  <>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Target Exam
                      </label>
                      <select
                        value={selectedFilters.target_exam_id || ""}
                        onChange={(e) =>
                          setSelectedFilters({ ...selectedFilters, target_exam_id: e.target.value })
                        }
                        className="w-full h-11 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="">All Exams</option>
                        {filterOptions.exams.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Preparation Level
                      </label>
                      <select
                        value={selectedFilters.preparation_level || ""}
                        onChange={(e) =>
                          setSelectedFilters({ ...selectedFilters, preparation_level: e.target.value })
                        }
                        className="w-full h-11 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                      >
                        <option value="">All Levels</option>
                        <option value="beginner">Beginner</option>
                        <option value="intermediate">Intermediate</option>
                        <option value="advanced">Advanced</option>
                      </select>
                    </div>
                  </>
                )}

                {activeTab === "expert" && (
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Verification Status
                    </label>
                    <select
                      value={selectedFilters.verification_status || ""}
                      onChange={(e) =>
                        setSelectedFilters({ ...selectedFilters, verification_status: e.target.value })
                      }
                      className="w-full h-11 px-3 text-xs bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="">All Verification States</option>
                      <option value="pending">Pending Verification</option>
                      <option value="verified">Verified Expert</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Sheet Actions */}
              <div className="flex items-center gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    handleClearFilters();
                    setIsMobileFiltersOpen(false);
                  }}
                  className="flex-1 font-semibold text-xs border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px]"
                >
                  Clear All
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setCurrentPage(1);
                    setIsMobileFiltersOpen(false);
                  }}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs min-h-[44px]"
                >
                  Apply Filters
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── 9. Unified Modal Root (Add, Edit, View, Bulk) ── */}
      <AnimatePresence>
        {activeModal && (
          <UserModal
            isOpen={!!activeModal}
            onClose={() => setActiveModal(null)}
            title={
              activeModal.type === "bulk"
                ? "Bulk Queue"
                : activeModal.type === "view"
                ? `${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} Details`
                : activeModal.type === "edit"
                ? `Edit ${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}`
                : `Add ${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}`
            }
            description={
              activeModal.type === "bulk"
                ? "Background batch operations and import tasks queue."
                : activeModal.type === "view"
                ? "Complete user, academic, contact, and account verification record."
                : activeModal.type === "edit"
                ? "Update user profile details and role-specific taxonomy associations."
                : `Create a new registered ${activeTab} user with passwordless credentials.`
            }
            isDirty={isFormDirty}
            widthClass={activeModal.type === "bulk" ? "max-w-md" : "max-w-2xl"}
          >
            {activeModal.type === "bulk" && (
              <BulkQueueModal onClose={() => setActiveModal(null)} />
            )}

            {activeModal.type === "view" && (
              <UserViewModal
                role={activeTab}
                user={activeModal.user}
                onEdit={() => setActiveModal({ type: "edit", user: activeModal.user })}
                onClose={() => setActiveModal(null)}
              />
            )}

            {(activeModal.type === "add" || activeModal.type === "edit") && (
              <UserFormWizard
                role={activeTab}
                mode={activeModal.type === "add" ? "create" : "edit"}
                user={activeModal.user}
                filterOptions={filterOptions}
                onSubmit={handleCreateOrUpdateUser}
                isSubmitting={isFormSubmitting}
                onCancel={() => setActiveModal(null)}
                setIsDirty={setIsFormDirty}
              />
            )}
          </UserModal>
        )}
      </AnimatePresence>

      {/* ── 10. Account Status Access Control Modal ── */}
      <AnimatePresence>
        {statusModal?.isOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              onClick={() => setStatusModal(null)}
              className="absolute inset-0 bg-black/70 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-md bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4 z-10 text-left"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Account Access Control</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Manage account access, suspension, or restrictions
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setStatusModal(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Target User Info */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800/80 text-xs space-y-1">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {statusModal.user.profile?.display_name || statusModal.user.email}
                </div>
                <div className="text-slate-500 dark:text-slate-400 text-[11px] font-mono">{statusModal.user.email}</div>
                <div className="flex items-center gap-2 pt-1 text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Current Status:</span>
                  {getStatusBadge(statusModal.user.account_status)}
                </div>
              </div>

              {/* Status Choice */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Target Action</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setStatusModal({ ...statusModal, targetStatus: "active" })}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      statusModal.targetStatus === "active"
                        ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold"
                        : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#131d36]"
                    }`}
                  >
                    <CheckCircle className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                    <span>Reactivate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusModal({ ...statusModal, targetStatus: "suspended" })}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      statusModal.targetStatus === "suspended"
                        ? "border-amber-500 bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold"
                        : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#131d36]"
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                    <span>Suspend</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusModal({ ...statusModal, targetStatus: "blocked" })}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      statusModal.targetStatus === "blocked"
                        ? "border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 font-bold"
                        : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#131d36]"
                    }`}
                  >
                    <Ban className="w-4 h-4 text-rose-500 dark:text-rose-400" />
                    <span>Block</span>
                  </button>
                </div>
              </div>

              {/* Reason Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Reason for Status Change{" "}
                  <span className="text-slate-500 dark:text-slate-400 font-normal">(Audit log record)</span>
                </label>
                <textarea
                  rows={2}
                  value={statusModal.reason}
                  onChange={(e) => setStatusModal({ ...statusModal, reason: e.target.value })}
                  placeholder="e.g. Terms of service violation, administrative review..."
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#10192e] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              {/* Consequence Note */}
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {statusModal.targetStatus === "active"
                  ? "Restores the user's active status. The user will be able to log in and access authorized resources."
                  : "Immediately revokes all active browser sessions and blocks subsequent API authentication for this user."}
              </p>

              {/* Action Buttons */}
              <div className="flex items-center gap-2.5 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setStatusModal(null)}
                  className="flex-1 font-semibold text-xs border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={executeStatusChange}
                  disabled={statusModal.isSubmitting}
                  className={`flex-1 font-semibold text-xs text-white min-h-[40px] cursor-pointer ${
                    statusModal.targetStatus === "blocked"
                      ? "bg-rose-600 hover:bg-rose-700"
                      : statusModal.targetStatus === "suspended"
                      ? "bg-amber-600 hover:bg-amber-700"
                      : "bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  {statusModal.isSubmitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    `Confirm ${
                      statusModal.targetStatus === "active"
                        ? "Reactivation"
                        : statusModal.targetStatus === "suspended"
                        ? "Suspension"
                        : "Block"
                    }`
                  )}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── 11. Delete User Confirmation Modal ── */}
      <AnimatePresence>
        {deleteModal?.isOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteModal(null)}
              className="absolute inset-0 bg-black/70 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-sm bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4 z-10 text-center"
            >
              <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-500 dark:text-rose-400 flex items-center justify-center select-none border border-rose-500/20">
                <Trash2 className="w-6 h-6 text-rose-500 dark:text-rose-400" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Delete User Account</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Are you sure you want to delete{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {deleteModal.user.profile?.display_name || deleteModal.user.email}
                  </strong>
                  ?
                </p>
                <p className="text-[11px] text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 p-2.5 rounded-xl border border-rose-200 dark:border-rose-500/20 text-left leading-relaxed">
                  <strong>Warning:</strong> This deactivates the user account, immediately revokes all
                  active sessions, and excludes the user from all platform rosters.
                </p>
              </div>

              <div className="text-left space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Type{" "}
                  <span className="font-mono font-bold text-slate-900 dark:text-white select-all">
                    {deleteModal.user.email}
                  </span>{" "}
                  to confirm:
                </label>
                <input
                  type="text"
                  value={deleteModal.confirmationInput}
                  onChange={(e) =>
                    setDeleteModal({ ...deleteModal, confirmationInput: e.target.value })
                  }
                  placeholder="Enter email to confirm"
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#10192e] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDeleteModal(null)}
                  className="flex-1 font-semibold text-xs border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={executeDeleteUser}
                  disabled={
                    deleteModal.isSubmitting ||
                    deleteModal.confirmationInput.trim().toLowerCase() !==
                      deleteModal.user.email.toLowerCase()
                  }
                  className="flex-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-semibold text-xs min-h-[40px] cursor-pointer"
                >
                  {deleteModal.isSubmitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    "Delete Account"
                  )}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
