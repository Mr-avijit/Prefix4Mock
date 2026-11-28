"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Users,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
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
  UserListFilters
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

  // Refs for Viewport Height Calculation
  const containerRef = useRef<HTMLDivElement>(null);
  const headerSectionRef = useRef<HTMLDivElement>(null);
  const toolbarSectionRef = useRef<HTMLDivElement>(null);
  const filterSectionRef = useRef<HTMLDivElement>(null);
  const paginationSectionRef = useRef<HTMLDivElement>(null);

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

  // --- VIEWPORT AWARE ROW CALCULATION ---
  const calculatePageSize = useCallback(() => {
    if (typeof window === "undefined") return 10;

    const windowHeight = window.innerHeight;
    const containerRect = containerRef.current?.getBoundingClientRect();
    const containerTop = containerRect?.top || 150;

    // Heights of static sections
    const headerHeight = headerSectionRef.current?.getBoundingClientRect().height || 0;
    const toolbarHeight = toolbarSectionRef.current?.getBoundingClientRect().height || 0;
    const filterHeight = filtersExpanded ? (filterSectionRef.current?.getBoundingClientRect().height || 140) : 0;
    const paginationHeight = paginationSectionRef.current?.getBoundingClientRect().height || 60;
    
    const nonTableHeight = headerHeight + toolbarHeight + filterHeight + paginationHeight + 40; // Gaps and paddings
    const tableHeaderHeight = 44;
    const availableHeight = windowHeight - containerTop - nonTableHeight - tableHeaderHeight - 20; // Margin buffer
    
    const rowHeight = 56; // Standard comfortable height of a compact avatar row
    return Math.max(3, Math.min(25, Math.floor(availableHeight / rowHeight)));
  }, [filtersExpanded]);

  // Initial page-size stabilization on mount (ensures EXACTLY ONE fetch with final stable page size)
  useEffect(() => {
    const initialSize = calculatePageSize();
    setPageSize(initialSize);
    setIsPageSizeReady(true);
  }, [calculatePageSize]);

  // Debounced window resize handler (prevents ResizeObserver feedback loops from DOM table mutations)
  useEffect(() => {
    if (typeof window === "undefined") return;

    let resizeTimer: NodeJS.Timeout;
    const handleResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const computed = calculatePageSize();
        setPageSize((prev) => (computed !== prev ? computed : prev));
      }, 200);
    };

    window.addEventListener("resize", handleResize);
    return () => {
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", handleResize);
    };
  }, [calculatePageSize]);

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
      active: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
      pending: "bg-amber-500/10 text-amber-500 border-amber-500/20",
      suspended: "bg-rose-500/10 text-rose-500 border-rose-500/20",
      blocked: "bg-slate-500/15 text-slate-400 border-slate-700/30",
      deleted: "bg-red-500/10 text-red-500 border-red-500/20"
    };

    return (
      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border capitalize shrink-0 ${style[status] || style.pending}`}>
        {status}
      </span>
    );
  };

  return (
    <div ref={containerRef} className="flex flex-col h-full w-full bg-surface dark:bg-card p-4 sm:p-5 lg:p-6 overflow-hidden">
      
      {/* 1. Header Section */}
      <div ref={headerSectionRef} className="flex flex-col gap-1 pb-4">
        <h1 className="text-xl font-bold text-text-primary dark:text-white tracking-tight flex items-center gap-2 select-none">
          <Users className="w-5 h-5 text-indigo-500" />
          User Management
        </h1>
        <p className="text-xs text-text-secondary dark:text-slate-400 select-none">
          Redesigned administrative control panel to manage, verify, and monitor Student, Aspirant, and Expert accounts.
        </p>
      </div>

      {/* 2. Top Toolbar */}
      <div ref={toolbarSectionRef} className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between pb-4 border-b border-border dark:border-slate-800/80">
        
        {/* Tab Controls (Left) */}
        <div className="flex bg-slate-100 dark:bg-slate-900/60 p-1 rounded-xl w-fit border border-border/40 dark:border-slate-800/40 relative">
          {(["student", "aspirant", "expert"] as const).map((tab) => {
            const isActive = activeTab === tab;
            const tabLabel = tab === "student" ? "Students" : tab === "aspirant" ? "Aspirants" : "Experts";
            const tabCount = userStats[tab] ?? 0;
            return (
              <button
                key={tab}
                onClick={() => handleTabChange(tab)}
                className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider select-none cursor-pointer transition-all duration-200 flex items-center gap-1.5 ${
                  isActive
                    ? "text-indigo-600 dark:text-white z-10"
                    : "text-slate-500 dark:text-slate-400 hover:text-text-primary dark:hover:text-slate-200"
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="activeTabGlow"
                    className="absolute inset-0 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm rounded-lg -z-10"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
                <span>{tabLabel}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                    isActive
                      ? "bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700/50"
                      : "bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-300/40 dark:border-slate-700/30"
                  }`}
                >
                  {tabCount}
                </span>
              </button>
            );
          })}
        </div>

        {/* Action Controls (Right) */}
        <div className="flex items-center gap-2.5">
          {/* Bulk Queue Button */}
          <Button
            variant="outline"
            onClick={() => setActiveModal({ type: "bulk" })}
            className="relative pr-3 select-none"
          >
            <FileText className="w-4 h-4 mr-1.5 text-indigo-400 animate-pulse" />
            Bulk Queue
            {bulkQueueCount > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-indigo-500 text-white text-[9px] font-black leading-none">
                {bulkQueueCount}
              </span>
            )}
          </Button>

          {/* Contextual Add User Button */}
          <Button
            onClick={() => setActiveModal({ type: "add", user: null })}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold select-none shadow-md shadow-indigo-500/10 cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1" />
            Add {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}
          </Button>
        </div>
      </div>

      {/* 3. Search and Collapsible Filters Toggle */}
      <div className="flex flex-wrap items-center gap-3 py-4">
        
        {/* Search Input */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={`Search ${activeTab}s by Name, Email, or Phone...`}
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-10 pr-10 py-2 text-xs bg-slate-50 dark:bg-slate-950/60 border border-border dark:border-slate-800 rounded-xl placeholder:text-slate-400 focus:outline-none focus:border-indigo-500/80 focus:ring-2 focus:ring-indigo-500/10 text-foreground dark:text-slate-100 transition-all duration-150"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 p-0.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Collapsible Filter Toggle */}
        <button
          onClick={() => setFiltersExpanded(!filtersExpanded)}
          className={`flex items-center gap-2 px-4 py-2 border rounded-xl text-xs font-semibold select-none cursor-pointer transition-all duration-200 ${
            filtersExpanded
              ? "bg-slate-50 dark:bg-slate-900 border-indigo-500/50 text-indigo-500"
              : "border-border dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-900/40 text-text-primary dark:text-slate-350"
          }`}
        >
          <Filter className={`w-3.5 h-3.5 transition-transform ${filtersExpanded ? "rotate-18 hover:scale-110" : ""}`} />
          Filters
          {filtersExpanded ? <ChevronUp className="w-3 h-3 ml-0.5" /> : <ChevronDown className="w-3 h-3 ml-0.5" />}
        </button>

        {/* Clear Filters Button */}
        {(Object.keys(selectedFilters).length > 0 || searchQuery !== "") && (
          <button
            onClick={handleClearFilters}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-500 hover:text-rose-600 hover:bg-rose-500/5 border border-rose-500/10 rounded-xl transition-all cursor-pointer select-none"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filters
          </button>
        )}
      </div>

      {/* 4. Collapsible Filter Section */}
      <AnimatePresence initial={false}>
        {filtersExpanded && (
          <motion.div
            ref={filterSectionRef}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeInOut" }}
            className="overflow-hidden bg-slate-50/50 dark:bg-slate-950/20 border border-border/60 dark:border-slate-800/40 rounded-xl mb-4 shrink-0"
          >
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">
              
              {/* Common Status Filter */}
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Account Status
                </label>
                <select
                  value={selectedFilters.account_status || ""}
                  onChange={(e) => handleApplyFilters({ ...selectedFilters, account_status: e.target.value })}
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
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
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Gender
                </label>
                <select
                  value={selectedFilters.gender || ""}
                  onChange={(e) => handleApplyFilters({ ...selectedFilters, gender: e.target.value })}
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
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
                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Academic Class
                    </label>
                    <select
                      value={selectedFilters.class_id || ""}
                      onChange={(e) => handleApplyFilters({ ...selectedFilters, class_id: e.target.value })}
                      className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
                    >
                      <option value="">All Classes</option>
                      {filterOptions.classes.map((cls) => (
                        <option key={cls.id} value={cls.id}>{cls.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Education Board
                    </label>
                    <select
                      value={selectedFilters.board_id || ""}
                      onChange={(e) => handleApplyFilters({ ...selectedFilters, board_id: e.target.value })}
                      className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
                    >
                      <option value="">All Boards</option>
                      {filterOptions.boards.map((brd) => (
                        <option key={brd.id} value={brd.id}>{brd.name}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {/* Role-Specific: Aspirant target exam / level */}
              {activeTab === "aspirant" && (
                <>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Target Exam
                    </label>
                    <select
                      value={selectedFilters.target_exam_id || ""}
                      onChange={(e) => handleApplyFilters({ ...selectedFilters, target_exam_id: e.target.value })}
                      className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
                    >
                      <option value="">All Exams</option>
                      {filterOptions.exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>{ex.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Preparation Level
                    </label>
                    <select
                      value={selectedFilters.preparation_level || ""}
                      onChange={(e) => handleApplyFilters({ ...selectedFilters, preparation_level: e.target.value })}
                      className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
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
                  <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Verification Status
                  </label>
                  <select
                    value={selectedFilters.verification_status || ""}
                    onChange={(e) => handleApplyFilters({ ...selectedFilters, verification_status: e.target.value })}
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-border dark:border-slate-800 rounded-lg text-foreground dark:text-slate-100 focus:outline-none cursor-pointer"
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

      {/* 5. User Data Table / Views */}
      <div className="flex-1 min-h-0 relative border border-border dark:border-slate-800 rounded-xl overflow-hidden shadow-inner flex flex-col bg-background/50 dark:bg-slate-950/20">
        <div className="flex-1 overflow-x-auto overflow-y-auto no-scrollbar">
          
          {isLoading ? (
            /* Loading State Skeleton */
            <div className="p-4 space-y-4 animate-pulse">
              <div className="h-10 bg-slate-100 dark:bg-slate-900 rounded-lg w-full mb-3" />
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 py-2 border-b border-border/20">
                  <div className="w-8 h-8 bg-slate-100 dark:bg-slate-900 rounded-full shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 bg-slate-100 dark:bg-slate-900 rounded-md w-1/4" />
                    <div className="h-2.5 bg-slate-100 dark:bg-slate-900/50 rounded-md w-1/3" />
                  </div>
                  <div className="h-3.5 bg-slate-100 dark:bg-slate-900 rounded-md w-24 shrink-0" />
                  <div className="h-3.5 bg-slate-100 dark:bg-slate-900 rounded-md w-20 shrink-0" />
                  <div className="h-8 bg-slate-100 dark:bg-slate-900 rounded-md w-24 shrink-0" />
                </div>
              ))}
            </div>
          ) : isError ? (
            /* Error State with Category Recognition */
            <div className="flex flex-col items-center justify-center p-12 text-center h-full min-h-[300px]">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${
                errorCode === "AUTH_UNAUTHORIZED" || errorCode === "AUTH_FORBIDDEN"
                  ? "bg-amber-500/10 text-amber-500"
                  : "bg-rose-500/10 text-rose-500"
              }`}>
                {errorCode === "AUTH_UNAUTHORIZED" || errorCode === "AUTH_FORBIDDEN" ? (
                  <ShieldAlert className="w-8 h-8" />
                ) : (
                  <AlertTriangle className="w-8 h-8" />
                )}
              </div>
              <h3 className="text-sm font-bold text-text-primary dark:text-white">
                {errorCode === "AUTH_UNAUTHORIZED"
                  ? "Authentication Required"
                  : errorCode === "AUTH_FORBIDDEN"
                  ? "Administrator Privileges Required"
                  : "Unable to load users"}
              </h3>
              <p className="text-xs text-text-secondary dark:text-slate-400 mt-1 max-w-[360px]">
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
                  className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-md shadow-indigo-500/10 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retry Connection
                </button>
              )}
            </div>
          ) : users.length === 0 ? (
            /* Empty State */
            <div className="flex flex-col items-center justify-center p-12 text-center h-full min-h-[300px]">
              <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-905 text-slate-450 dark:text-slate-600 flex items-center justify-center mb-4">
                <Users className="w-8 h-8" />
              </div>
              <h3 className="text-sm font-bold text-text-primary dark:text-white capitalize">No {activeTab}s Found</h3>
              <p className="text-xs text-text-secondary dark:text-slate-400 mt-1 max-w-[280px]">
                {Object.keys(selectedFilters).length > 0 || searchQuery !== ""
                  ? "There are no users matching the applied filters. Try adjusting your search query or dropdown filters."
                  : `No users registered as ${activeTab} exist in the database yet.`}
              </p>
              {(Object.keys(selectedFilters).length > 0 || searchQuery !== "") && (
                <button
                  onClick={handleClearFilters}
                  className="mt-4 flex items-center gap-1.5 px-4 py-2 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-150 dark:border-indigo-900/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-xs font-semibold rounded-xl transition-all cursor-pointer select-none"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            /* Data Table */
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 border-b border-border dark:border-slate-800/80 z-10">
                <tr>
                  <th className="px-4 py-3 font-semibold text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider">User</th>
                  <th className="px-4 py-3 font-semibold text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider">Email/Phone</th>
                  
                  {/* Dynamic Columns based on Role */}
                  {activeTab === "student" && (
                    <>
                      <th className="px-4 py-3 font-semibold text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider">Class/Board</th>
                      <th className="px-4 py-3 font-semibold text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider">School</th>
                    </>
                  )}
                  {activeTab === "aspirant" && (
                    <>
                      <th className="px-4 py-3 font-semibold text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider">Target Exam</th>
                      <th className="px-4 py-3 font-semibold text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider">Prep Level</th>
                    </>
                  )}
                  {activeTab === "expert" && (
                    <>
                      <th className="px-4 py-3 font-semibold text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider">Designation / Experience</th>
                      <th className="px-4 py-3 font-semibold text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider">Verification</th>
                    </>
                  )}

                  <th className="px-4 py-3 font-semibold text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 font-semibold text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider">Registered</th>
                  <th className="px-4 py-3 font-semibold text-slate-500 dark:text-slate-400 text-[10px] uppercase tracking-wider text-right pr-6">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 dark:divide-slate-850/60">
                {users.map((user) => (
                  <tr
                    key={user.id}
                    className="hover:bg-slate-50/50 dark:hover:bg-slate-900/20 group/row transition-colors duration-150"
                  >
                    {/* User Identity */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        {user.profile?.avatar_url ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={user.profile.avatar_url}
                            alt={user.profile.display_name}
                            className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-800"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500/10 to-indigo-605/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs">
                            {getAvatarInitials(user)}
                          </div>
                        )}
                        <div className="flex flex-col">
                          <span className="font-semibold text-text-primary dark:text-slate-200 max-w-[150px] truncate">
                            {user.profile?.display_name || user.email}
                          </span>
                          <span className="text-[10px] text-text-secondary dark:text-slate-500 capitalize">
                            Gender: {user.profile?.gender || "Not Set"}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Email/Phone */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className="text-text-primary dark:text-slate-300 font-medium select-all">
                          {user.email}
                        </span>
                        <span className="text-[10px] text-text-secondary dark:text-slate-500 select-all">
                          {user.phone || "No phone linked"}
                        </span>
                      </div>
                    </td>

                    {/* Dynamic Columns data */}
                    {activeTab === "student" && (
                      <>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="font-medium text-text-primary dark:text-slate-300">
                              {user.student_profile?.class_name || "Unassigned"}
                            </span>
                            <span className="text-[10px] text-text-secondary dark:text-slate-500">
                              {user.student_profile?.board_name || "Unassigned Board"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="text-text-secondary dark:text-slate-400 font-medium max-w-[160px] truncate block">
                            {user.student_profile?.school_name || "Not Specified"}
                          </span>
                        </td>
                      </>
                    )}
                    {activeTab === "aspirant" && (
                      <>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="font-medium text-text-primary dark:text-slate-300">
                              {user.aspirant_profile?.exam_name || "Unassigned"}
                            </span>
                            <span className="text-[10px] text-text-secondary dark:text-slate-500">
                              Target Year: {user.aspirant_profile?.target_year || "N/A"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/30 text-indigo-600 dark:text-indigo-400 capitalize">
                            {user.aspirant_profile?.preparation_level || "intermediate"}
                          </span>
                        </td>
                      </>
                    )}
                    {activeTab === "expert" && (
                      <>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="font-medium text-text-primary dark:text-slate-300">
                              {user.expert_profile?.designation || "Expert"}
                            </span>
                            <span className="text-[10px] text-text-secondary dark:text-slate-500">
                              Exp: {user.expert_profile?.experience_years ? `${user.expert_profile.experience_years} Yrs` : "N/A"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border capitalize ${
                            user.expert_profile?.verification_status === "verified"
                              ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                              : user.expert_profile?.verification_status === "rejected"
                              ? "bg-rose-500/10 text-rose-500 border-rose-500/20"
                              : "bg-amber-500/10 text-amber-500 border-amber-500/20"
                          }`}>
                            {user.expert_profile?.verification_status || "pending"}
                          </span>
                        </td>
                      </>
                    )}

                    {/* Status */}
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {getStatusBadge(user.account_status)}
                    </td>

                    {/* Registration Date */}
                    <td className="px-4 py-3.5 whitespace-nowrap text-text-secondary dark:text-slate-400 font-medium">
                      {new Date(user.created_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>

                    {/* Actions Column */}
                    <td className="px-4 py-3.5 whitespace-nowrap text-right pr-6">
                      <div className="flex items-center justify-end gap-1 opacity-85 group-hover/row:opacity-100 transition-opacity">
                        
                        {/* View Profile */}
                        <button
                          onClick={() => setActiveModal({ type: "view", user })}
                          title="View Details"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-all cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {/* Edit User */}
                        <button
                          onClick={() => setActiveModal({ type: "edit", user })}
                          title="Edit User"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-all cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        {/* Account Access Control (Suspend, Block, Reactivate) */}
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
                          title={`Account Access Control (Current: ${user.account_status})`}
                          className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                            user.account_status === "active"
                              ? "text-slate-500 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                              : user.account_status === "suspended"
                              ? "text-amber-500 hover:text-emerald-500 hover:bg-amber-500/10"
                              : user.account_status === "blocked"
                              ? "text-rose-500 hover:text-emerald-500 hover:bg-rose-500/10"
                              : "text-blue-500 hover:text-emerald-500 hover:bg-blue-500/10"
                          }`}
                        >
                          {user.account_status === "active" ? (
                            <ShieldAlert className="w-3.5 h-3.5" />
                          ) : user.account_status === "suspended" ? (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          ) : user.account_status === "blocked" ? (
                            <Ban className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle className="w-3.5 h-3.5" />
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
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-all cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* 6. Pagination Section */}
      <div ref={paginationSectionRef} className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-border dark:border-slate-800/80 shrink-0">
        {/* Row Counts */}
        <span className="text-xs text-text-secondary dark:text-slate-400 font-medium">
          Showing {totalCount > 0 ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, totalCount)} of {totalCount} users
        </span>

        {/* Dynamic Page Controls */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="xs"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
            className="cursor-pointer font-bold px-3"
          >
            Previous
          </Button>

          {Array.from({ length: Math.min(5, Math.ceil(totalCount / pageSize)) }, (_, i) => {
            const pageNum = i + 1;
            const isPageActive = currentPage === pageNum;
            return (
              <button
                key={pageNum}
                onClick={() => setCurrentPage(pageNum)}
                className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center transition-all cursor-pointer ${
                  isPageActive
                    ? "bg-indigo-600 border border-indigo-500 text-white shadow-sm"
                    : "border border-border/80 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900/30 text-text-primary dark:text-slate-350"
                }`}
              >
                {pageNum}
              </button>
            );
          })}

          <Button
            variant="outline"
            size="xs"
            disabled={currentPage >= Math.ceil(totalCount / pageSize)}
            onClick={() => setCurrentPage(prev => prev + 1)}
            className="cursor-pointer font-bold px-3"
          >
            Next
          </Button>
        </div>
      </div>

      {/* --- UNIFIED MODAL controller root --- */}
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
                ? "Import operations running queue."
                : activeModal.type === "view"
                ? "Complete user, academic, location, and account verification record."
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

      {/* --- ACCOUNT STATUS ACCESS CONTROL MODAL --- */}
      <AnimatePresence>
        {statusModal?.isOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setStatusModal(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-md bg-white dark:bg-slate-950 border border-border dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4 z-10 text-left"
            >
              <div className="flex items-center justify-between pb-3 border-b border-border/60 dark:border-slate-800/60">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Account Access Control</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Manage account access, suspension, or restrictions</p>
                  </div>
                </div>
                <button
                  onClick={() => setStatusModal(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Target User Info */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-border/60 dark:border-slate-800/60 text-xs space-y-1">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {statusModal.user.profile?.display_name || statusModal.user.email}
                </div>
                <div className="text-slate-500 text-[11px] font-mono">{statusModal.user.email}</div>
                <div className="flex items-center gap-2 pt-1 text-[11px]">
                  <span className="text-slate-400 font-medium">Current Status:</span>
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
                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold"
                        : "border-border dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-900"
                    }`}
                  >
                    <CheckCircle className="w-4 h-4 text-emerald-500" />
                    <span>Reactivate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusModal({ ...statusModal, targetStatus: "suspended" })}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      statusModal.targetStatus === "suspended"
                        ? "border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold"
                        : "border-border dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-900"
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    <span>Suspend</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusModal({ ...statusModal, targetStatus: "blocked" })}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      statusModal.targetStatus === "blocked"
                        ? "border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold"
                        : "border-border dark:border-slate-800 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-900"
                    }`}
                  >
                    <Ban className="w-4 h-4 text-rose-500" />
                    <span>Block</span>
                  </button>
                </div>
              </div>

              {/* Reason Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Reason for Status Change <span className="text-slate-400 font-normal">(Audit log record)</span>
                </label>
                <textarea
                  rows={2}
                  value={statusModal.reason}
                  onChange={(e) => setStatusModal({ ...statusModal, reason: e.target.value })}
                  placeholder="e.g. Terms of service violation, administrative review..."
                  className="w-full text-xs p-2.5 rounded-xl border border-border dark:border-slate-800 bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* Consequence Note */}
              <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
                {statusModal.targetStatus === "active"
                  ? "Restores the user's active status. The user will be able to log in and access authorized resources."
                  : "Immediately revokes all active browser sessions and blocks subsequent API authentication for this user."}
              </p>

              {/* Action Buttons */}
              <div className="flex items-center gap-2.5 pt-2">
                <Button variant="outline" size="sm" onClick={() => setStatusModal(null)} className="flex-1 font-semibold text-xs cursor-pointer">
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={executeStatusChange}
                  disabled={statusModal.isSubmitting}
                  className={`flex-1 font-semibold text-xs text-white cursor-pointer ${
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
                    `Confirm ${statusModal.targetStatus === "active" ? "Reactivate" : statusModal.targetStatus === "suspended" ? "Suspension" : "Block"}`
                  )}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- DELETE USER CONFIRMATION MODAL --- */}
      <AnimatePresence>
        {deleteModal?.isOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteModal(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-sm bg-white dark:bg-slate-950 border border-border dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4 z-10 text-center"
            >
              <div className="mx-auto w-12 h-12 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center select-none">
                <Trash2 className="w-6 h-6 text-rose-500" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Delete User Account</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Are you sure you want to delete <strong className="text-slate-900 dark:text-white">{deleteModal.user.profile?.display_name || deleteModal.user.email}</strong>?
                </p>
                <p className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-500/10 p-2.5 rounded-xl border border-rose-500/20 text-left leading-relaxed">
                  <strong>Warning:</strong> This deactivates the user account, immediately revokes all active sessions, and excludes the user from all platform rosters.
                </p>
              </div>

              <div className="text-left space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Type <span className="font-mono font-bold text-slate-900 dark:text-white select-all">{deleteModal.user.email}</span> to confirm:
                </label>
                <input
                  type="text"
                  value={deleteModal.confirmationInput}
                  onChange={(e) => setDeleteModal({ ...deleteModal, confirmationInput: e.target.value })}
                  placeholder="Enter email to confirm"
                  className="w-full text-xs p-2.5 rounded-xl border border-border dark:border-slate-800 bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-rose-500"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <Button variant="outline" size="sm" onClick={() => setDeleteModal(null)} className="flex-1 font-semibold text-xs cursor-pointer">
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={executeDeleteUser}
                  disabled={deleteModal.isSubmitting || deleteModal.confirmationInput.trim().toLowerCase() !== deleteModal.user.email.toLowerCase()}
                  className="flex-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-semibold text-xs cursor-pointer"
                >
                  {deleteModal.isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Delete Account"}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
