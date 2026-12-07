// components/admin/content/ContentManagementClient.tsx
"use client";

import React, { useState, useEffect, useCallback } from "react";
import { 
  Building2, Plus, SlidersHorizontal, Search, RotateCcw, 
  ChevronLeft, ChevronRight, Eye, Edit2, ShieldAlert,
  Loader2, CheckCircle2, XCircle, X, ExternalLink, MapPin
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

interface School {
  id: string;
  name: string;
  udise_code: string | null;
  address: { street?: string } | null;
  status: "active" | "inactive";
  state: string;
  district: string | null;
  block: string | null;
  management: string | null;
  category: string | null;
  pin_code: string | null;
  created_at: string;
  updated_at: string;
}

export default function ContentManagementClient() {
  // Lists States
  const [schools, setSchools] = useState<School[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorOccurred, setErrorOccurred] = useState(false);

  // Search & Filtering states
  const [searchTerm, setSearchTerm] = useState("");
  const [searchVal, setSearchVal] = useState("");
  const [filterDistrict, setFilterDistrict] = useState("all");
  const [filterBlock, setFilterBlock] = useState("all");
  const [filterManagement, setFilterManagement] = useState("all");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterPin, setFilterPin] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  // Metadata dropdowns
  const [districts, setDistricts] = useState<string[]>([]);
  const [blocks, setBlocks] = useState<string[]>([]);
  const [managements, setManagements] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loadingMetadata, setLoadingMetadata] = useState(true);

  // Pagination & Sorting
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [sortBy, setSortBy] = useState("name");
  const [sortOrder, setSortOrder] = useState<"ASC" | "DESC">("ASC");

  // Drawer / Modal states
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<"create" | "edit" | "view">("create");
  const [submitting, setSubmitting] = useState(false);

  // Form Fields
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formUdise, setFormUdise] = useState("");
  const [formStreet, setFormStreet] = useState("");
  const [formDistrict, setFormDistrict] = useState("");
  const [formBlock, setFormBlock] = useState("");
  const [formManagement, setFormManagement] = useState("");
  const [formCategory, setFormCategory] = useState("");
  const [formPin, setFormPin] = useState("");
  const [formStatus, setFormStatus] = useState<"active" | "inactive">("active");
  const [formCreatedAt, setFormCreatedAt] = useState("");
  const [formUpdatedAt, setFormUpdatedAt] = useState("");

  // Dependent Form blocks
  const [formBlocksList, setFormBlocksList] = useState<string[]>([]);
  const [loadingFormBlocks, setLoadingFormBlocks] = useState(false);

  // Validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  // 1. Fetch metadata (districts, categories, management)
  const fetchMetadata = async () => {
    try {
      setLoadingMetadata(true);
      const res = await fetch("/api/admin/content/schools/metadata");
      const json = await res.json();
      if (res.ok && (json.success || json.status === "success")) {
        const data = json.data || json;
        setDistricts(data.districts || []);
        setCategories(data.categories || []);
        setManagements(data.managements || []);
      }
    } catch (err) {
      console.error("Error loading school metadata:", err);
    } finally {
      setLoadingMetadata(false);
    }
  };

  // 2. Fetch blocks dynamically based on district selection
  const fetchBlocks = async (districtName: string, target: "filter" | "form") => {
    if (!districtName || districtName === "all") {
      if (target === "filter") setBlocks([]);
      else setFormBlocksList([]);
      return;
    }

    try {
      if (target === "form") setLoadingFormBlocks(true);
      const res = await fetch(`/api/admin/content/schools/blocks?district=${encodeURIComponent(districtName)}`);
      const json = await res.json();
      if (res.ok && (json.success || json.status === "success")) {
        const data = json.data || json;
        if (target === "filter") {
          setBlocks(data.blocks || []);
        } else {
          setFormBlocksList(data.blocks || []);
        }
      }
    } catch (err) {
      console.error("Error fetching blocks:", err);
    } finally {
      if (target === "form") setLoadingFormBlocks(false);
    }
  };

  // 3. Fetch schools list with search, filters, pagination, and sorting
  const fetchSchools = useCallback(async () => {
    setLoading(true);
    setErrorOccurred(false);
    try {
      const queryParams = new URLSearchParams({
        search: searchTerm,
        district: filterDistrict,
        block: filterBlock,
        management: filterManagement,
        category: filterCategory,
        status: filterStatus,
        pin_code: filterPin,
        page: page.toString(),
        limit: limit.toString(),
        sortBy,
        sortOrder
      });

      const res = await fetch(`/api/admin/content/schools?${queryParams.toString()}`);
      const json = await res.json();
      if (res.ok && (json.success || json.status === "success")) {
        const data = json.data || json;
        setSchools(data.list || []);
        setTotalRecords(data.totalRecords || 0);
        setTotalPages(data.totalPages || 0);
      } else {
        setErrorOccurred(true);
        toast.error(json.message || "Failed to load school list.");
      }
    } catch (err) {
      console.error(err);
      setErrorOccurred(true);
      toast.error("Error connecting to database server.");
    } finally {
      setLoading(false);
    }
  }, [searchTerm, filterDistrict, filterBlock, filterManagement, filterCategory, filterStatus, filterPin, page, limit, sortBy, sortOrder]);

  // Trigger loading schools on params update
  useEffect(() => {
    fetchSchools();
  }, [fetchSchools]);

  // Load distinct filters on mount
  useEffect(() => {
    fetchMetadata();
  }, []);

  // Debounce search input to prevent rapid querying on keypress
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchTerm(searchVal);
      setPage(1);
    }, 600);
    return () => clearTimeout(timer);
  }, [searchVal]);

  // Fetch blocks when filter district updates
  useEffect(() => {
    setFilterBlock("all");
    fetchBlocks(filterDistrict, "filter");
  }, [filterDistrict]);

  // Fetch blocks when form district updates
  useEffect(() => {
    if (drawerOpen && formDistrict) {
      fetchBlocks(formDistrict, "form");
    }
  }, [formDistrict, drawerOpen]);

  // Clear all filter values
  const clearFilters = () => {
    setSearchVal("");
    setSearchTerm("");
    setFilterDistrict("all");
    setFilterBlock("all");
    setFilterManagement("all");
    setFilterCategory("all");
    setFilterStatus("all");
    setFilterPin("");
    setPage(1);
  };

  // Handle pagination clicks
  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setPage(newPage);
    }
  };

  // Toggle sorting fields
  const handleSort = (column: string) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === "ASC" ? "DESC" : "ASC");
    } else {
      setSortBy(column);
      setSortOrder("ASC");
    }
    setPage(1);
  };

  // Open Drawer for Add/Edit/View
  const openDrawer = (mode: "create" | "edit" | "view", school?: School) => {
    setErrors({});
    setDrawerMode(mode);
    
    if (mode === "create") {
      setSelectedSchoolId(null);
      setFormName("");
      setFormUdise("");
      setFormStreet("");
      setFormDistrict("");
      setFormBlock("");
      setFormManagement("");
      setFormCategory("");
      setFormPin("");
      setFormStatus("active");
      setFormCreatedAt("");
      setFormUpdatedAt("");
      setFormBlocksList([]);
    } else if (school) {
      setSelectedSchoolId(school.id);
      setFormName(school.name || "");
      setFormUdise(school.udise_code || "");
      setFormStreet(school.address?.street || "");
      setFormDistrict(school.district || "");
      setFormBlock(school.block || "");
      setFormManagement(school.management || "");
      setFormCategory(school.category || "");
      setFormPin(school.pin_code || "");
      setFormStatus(school.status || "active");
      setFormCreatedAt(school.created_at || "");
      setFormUpdatedAt(school.updated_at || "");
      if (school.district) {
        fetchBlocks(school.district, "form");
      }
    }
    setDrawerOpen(true);
  };

  // Client-side validations
  const validateForm = (): boolean => {
    const tempErrors: Record<string, string> = {};

    if (!formName.trim()) {
      tempErrors.name = "School name is required.";
    }

    if (formUdise.trim() !== "") {
      if (!/^\d{11}$/.test(formUdise.trim())) {
        tempErrors.udise_code = "UDISE code must be exactly 11 digits.";
      }
    }

    if (formPin.trim() !== "") {
      if (!/^\d{6}$/.test(formPin.trim())) {
        tempErrors.pin_code = "PIN code must be exactly 6 digits.";
      }
    }

    setErrors(tempErrors);
    return Object.keys(tempErrors).length === 0;
  };

  // Handle Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (drawerMode === "view") return;

    if (!validateForm()) {
      toast.error("Please fix form errors before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: formName,
        udise_code: formUdise || null,
        address: formStreet ? { street: formStreet } : null,
        district: formDistrict || null,
        block: formBlock || null,
        management: formManagement || null,
        category: formCategory || null,
        pin_code: formPin || null,
        status: formStatus
      };

      const url = drawerMode === "create" 
        ? "/api/admin/content/schools" 
        : `/api/admin/content/schools/${selectedSchoolId}`;
      
      const method = drawerMode === "create" ? "POST" : "PUT";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (res.ok && (json.success || json.status === "success")) {
        toast.success(json.message || "School record saved successfully!");
        setDrawerOpen(false);
        fetchSchools();
        if (drawerMode === "create") {
          fetchMetadata(); // reload metadata dropdown choices
        }
      } else {
        toast.error(json.message || "Submission failed.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to connect to database API.");
    } finally {
      setSubmitting(false);
    }
  };

  // Toggle active/inactive status quickly
  const toggleSchoolStatus = async (school: School) => {
    const nextStatus = school.status === "active" ? "inactive" : "active";
    const confirmMsg = `Are you sure you want to ${nextStatus === 'inactive' ? 'deactivate' : 'activate'} "${school.name}"?`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await fetch(`/api/admin/content/schools/${school.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus })
      });
      const json = await res.json();
      if (res.ok && (json.success || json.status === "success")) {
        toast.success(`School ${nextStatus === 'inactive' ? 'deactivated' : 'activated'} successfully!`);
        fetchSchools();
      } else {
        toast.error(json.message || "Failed to update status.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to update status.");
    }
  };

  return (
    <div className="space-y-6 text-slate-900 dark:text-white pb-10">
      <Toaster position="top-right" />

      {/* Header section */}
      <div className="flex flex-col gap-1 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-500/10 text-blue-500 rounded-xl">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight uppercase">
                School Management
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Manage and maintain the school records stored in the platform database.
              </p>
            </div>
          </div>

          <button
            onClick={() => openDrawer("create")}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-md shadow-blue-500/10 transition flex items-center gap-1.5 shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" /> Add School
          </button>
        </div>
      </div>

      {/* Search & Filters Hub */}
      <div className="bg-slate-900/40 dark:bg-slate-950/20 border border-slate-250/60 dark:border-slate-800/80 rounded-2xl p-4 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-4">
          {/* Global search */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Search by school name or UDISE code... (Press Enter to search instantly)"
              value={searchVal}
              onChange={(e) => setSearchVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setSearchTerm(searchVal);
                  setPage(1);
                }
              }}
              className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs dark:text-white"
            />
          </div>

          {/* Quick Buttons */}
          <div className="flex items-center gap-3 self-end md:self-auto">
            <button 
              onClick={() => setShowFilters(!showFilters)}
              className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                showFilters 
                  ? "bg-slate-200 dark:bg-slate-850 text-slate-900 dark:text-white border-slate-350 dark:border-slate-700" 
                  : "bg-white/60 dark:bg-slate-900/40 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Filters
            </button>

            <button
              onClick={clearFilters}
              className="px-4 py-2.5 bg-white/60 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-600 dark:text-slate-400 rounded-xl font-bold text-xs transition flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Clear Filters
            </button>
          </div>
        </div>

        {/* Collapsible filters panel */}
        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800/80 text-xs">
            {/* District */}
            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">District</label>
              <select
                value={filterDistrict}
                onChange={(e) => setFilterDistrict(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
              >
                <option value="all">All Districts</option>
                {districts.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            {/* Block (dependent) */}
            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Block</label>
              <select
                value={filterBlock}
                onChange={(e) => setFilterBlock(e.target.value)}
                disabled={filterDistrict === "all"}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white disabled:opacity-50"
              >
                <option value="all">All Blocks</option>
                {blocks.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>

            {/* Management */}
            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Management Type</label>
              <select
                value={filterManagement}
                onChange={(e) => setFilterManagement(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
              >
                <option value="all">All Types</option>
                {managements.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            {/* Category */}
            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">School Category</label>
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {/* Status */}
            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Status</label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            {/* PIN Code */}
            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">PIN Code</label>
              <input
                type="text"
                maxLength={6}
                placeholder="e.g. 700091"
                value={filterPin}
                onChange={(e) => { setFilterPin(e.target.value); setPage(1); }}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* School Data Table Container */}
      <div className="bg-slate-900/40 dark:bg-slate-950/20 border border-slate-200/60 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/20 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th 
                  className="px-6 py-4 cursor-pointer hover:text-blue-500 select-none"
                  onClick={() => handleSort("name")}
                >
                  School Name {sortBy === "name" && (sortOrder === "ASC" ? "▲" : "▼")}
                </th>
                <th 
                  className="px-6 py-4 cursor-pointer hover:text-blue-500 select-none"
                  onClick={() => handleSort("udise_code")}
                >
                  UDISE Code {sortBy === "udise_code" && (sortOrder === "ASC" ? "▲" : "▼")}
                </th>
                <th 
                  className="px-6 py-4 cursor-pointer hover:text-blue-500 select-none"
                  onClick={() => handleSort("district")}
                >
                  District {sortBy === "district" && (sortOrder === "ASC" ? "▲" : "▼")}
                </th>
                <th 
                  className="px-6 py-4 cursor-pointer hover:text-blue-500 select-none"
                  onClick={() => handleSort("block")}
                >
                  Block {sortBy === "block" && (sortOrder === "ASC" ? "▲" : "▼")}
                </th>
                <th className="px-6 py-4">Category</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {loading ? (
                // Skeletons
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-6 py-4"><div className="h-4 bg-slate-200 dark:bg-slate-850 rounded w-48"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-slate-200 dark:bg-slate-850 rounded w-24"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-slate-200 dark:bg-slate-850 rounded w-28"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-slate-200 dark:bg-slate-850 rounded w-28"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-slate-200 dark:bg-slate-850 rounded w-32"></div></td>
                    <td className="px-6 py-4"><div className="h-4 bg-slate-200 dark:bg-slate-850 rounded w-16"></div></td>
                    <td className="px-6 py-4 text-right"><div className="h-8 bg-slate-200 dark:bg-slate-850 rounded w-24 ml-auto"></div></td>
                  </tr>
                ))
              ) : errorOccurred ? (
                // Error State
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <XCircle className="w-8 h-8 text-red-500" />
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-350">Unable to load school data.</p>
                      <button 
                        onClick={fetchSchools} 
                        className="mt-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  </td>
                </tr>
              ) : schools.length === 0 ? (
                // Empty State
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <ShieldAlert className="w-8 h-8 text-slate-400" />
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-350">No schools found.</p>
                      <p className="text-xs text-slate-500">Add your first school to get started.</p>
                      <button 
                        onClick={() => openDrawer("create")}
                        className="mt-3 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add School
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                // Data list
                schools.map((school) => (
                  <tr key={school.id} className="hover:bg-slate-100/50 dark:hover:bg-slate-900/20 transition-colors">
                    <td className="px-6 py-4 font-bold text-slate-900 dark:text-white max-w-xs truncate">
                      {school.name}
                    </td>
                    <td className="px-6 py-4 text-slate-500 font-mono">
                      {school.udise_code || "—"}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {school.district || "—"}
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {school.block || "—"}
                    </td>
                    <td className="px-6 py-4 text-slate-500 max-w-[150px] truncate">
                      {school.category || "—"}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide uppercase ${
                        school.status === "active" 
                          ? "bg-emerald-500/10 text-emerald-500" 
                          : "bg-red-500/10 text-red-500"
                      }`}>
                        {school.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2.5">
                        <button
                          onClick={() => openDrawer("view", school)}
                          title="View Details"
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-350 rounded-lg cursor-pointer transition"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openDrawer("edit", school)}
                          title="Edit School"
                          className="p-1.5 bg-blue-550/10 hover:bg-blue-500/20 text-blue-500 rounded-lg cursor-pointer transition"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => toggleSchoolStatus(school)}
                          title={school.status === "active" ? "Deactivate" : "Activate"}
                          className={`p-1.5 rounded-lg cursor-pointer transition ${
                            school.status === "active" 
                              ? "bg-amber-500/10 hover:bg-amber-500/20 text-amber-500" 
                              : "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500"
                          }`}
                        >
                          <ShieldAlert className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {!loading && !errorOccurred && schools.length > 0 && (
          <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/20 border-t border-slate-200 dark:border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-4">
              <span>
                Showing {((page - 1) * limit) + 1}–{Math.min(page * limit, totalRecords)} of {totalRecords} schools
              </span>
              <div className="flex items-center gap-1.5">
                <span>Rows per page:</span>
                <select
                  value={limit}
                  onChange={(e) => { setLimit(parseInt(e.target.value)); setPage(1); }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-0.5 focus:outline-none text-xs text-slate-700 dark:text-white"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handlePageChange(page - 1)}
                disabled={page === 1}
                className="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg disabled:opacity-40 transition cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-850"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2">Page {page} of {totalPages}</span>
              <button
                onClick={() => handlePageChange(page + 1)}
                disabled={page === totalPages}
                className="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg disabled:opacity-40 transition cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-850"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Pop-up Modal */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-[fade-in_0.2s_ease-out]">
          {/* Backdrop closer */}
          <div className="absolute inset-0" onClick={() => setDrawerOpen(false)} />

          {/* Modal content panel */}
          <div className="relative w-full max-w-[1100px] md:w-[min(1100px,calc(100vw-48px))] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col justify-between max-h-[90vh] overflow-hidden animate-[scale-in_0.2s_ease-out]">
            {/* Header */}
            <div className="px-6 py-5 border-b border-slate-800/80 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-100 uppercase tracking-wide flex items-center gap-2">
                  {drawerMode === "create" && "Add New School"}
                  {drawerMode === "edit" && "Edit School Record"}
                  {drawerMode === "view" && "School Details"}
                </h3>
                <p className="text-[10px] text-slate-400 mt-1">
                  {drawerMode === "create" && "Populate database fields to add a school to the directory."}
                  {drawerMode === "edit" && "Modify details of the existing school database record."}
                  {drawerMode === "view" && "Read-only inspection of the school database record."}
                </p>
              </div>

              <button 
                onClick={() => setDrawerOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-200 rounded-lg transition hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content Body: Conditional render based on View vs Edit/Create */}
            {drawerMode === "view" ? (
              // Premium View Details UI Layout
              <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 text-xs bg-[#0d1527] text-slate-100">
                {/* School Profile Hero */}
                <div className="p-4 bg-slate-950/60 border border-slate-800/80 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-wider">School Name</span>
                    <h4 className="text-sm font-extrabold text-slate-100 uppercase leading-snug">
                      {formName || "—"}
                    </h4>
                  </div>
                  <div className="flex items-center gap-6 shrink-0">
                    <div>
                      <span className="block text-[9px] text-slate-400 uppercase font-bold tracking-wide">UDISE Code</span>
                      <span className="font-mono text-xs font-extrabold text-slate-200">{formUdise || "—"}</span>
                    </div>
                    <div>
                      <span className="block text-[9px] text-slate-400 uppercase font-bold tracking-wide mb-0.5">Status</span>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-extrabold tracking-wide uppercase ${
                        formStatus === "active" 
                          ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" 
                          : "bg-red-500/10 text-red-400 border border-red-500/20"
                      }`}>
                        {formStatus}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Grid Sections */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  
                  {/* Location Information */}
                  <div className="p-4 bg-slate-950/40 border border-slate-800 rounded-xl space-y-4 shadow-sm">
                    <h5 className="text-[10px] font-black text-indigo-400 uppercase tracking-wider border-b border-slate-800 pb-2 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" /> Location Information
                    </h5>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="block text-[9px] text-slate-450 uppercase font-bold tracking-wide mb-0.5">State</span>
                        <span className="text-xs font-semibold text-slate-200">West Bengal</span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-450 uppercase font-bold tracking-wide mb-0.5">District</span>
                        <span className="text-xs font-semibold text-slate-200">{formDistrict || "—"}</span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-450 uppercase font-bold tracking-wide mb-0.5">Block</span>
                        <span className="text-xs font-semibold text-slate-200">{formBlock || "—"}</span>
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-450 uppercase font-bold tracking-wide mb-0.5">PIN Code</span>
                        <span className="font-mono text-xs font-semibold text-slate-200">{formPin || "—"}</span>
                      </div>
                    </div>
                  </div>

                  {/* Administrative Profile */}
                  <div className="p-4 bg-slate-950/40 border border-slate-800 rounded-xl space-y-4 shadow-sm">
                    <h5 className="text-[10px] font-black text-purple-400 uppercase tracking-wider border-b border-slate-800 pb-2 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" /> Administrative Profile
                    </h5>
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <span className="block text-[9px] text-slate-450 uppercase font-bold tracking-wide mb-0.5">Management Type</span>
                          <span className="text-xs font-semibold text-slate-200">{formManagement || "—"}</span>
                        </div>
                        <div>
                          <span className="block text-[9px] text-slate-450 uppercase font-bold tracking-wide mb-0.5">School Category</span>
                          <span className="text-xs font-semibold text-slate-200">{formCategory || "—"}</span>
                        </div>
                      </div>
                      <div>
                        <span className="block text-[9px] text-slate-450 uppercase font-bold tracking-wide mb-0.5">Address Street/Line</span>
                        <p className="text-xs font-semibold text-slate-200 whitespace-pre-wrap leading-relaxed">
                          {formStreet || "—"}
                        </p>
                      </div>
                    </div>
                  </div>

                </div>

                {/* System ID & Metadata */}
                <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl text-xs space-y-3">
                  <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-wider border-b border-slate-800 pb-2 flex items-center gap-1.5">
                    System / Database Information
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <span className="block text-[9px] text-slate-450 uppercase font-bold tracking-wide mb-0.5">System Database UUID</span>
                      <span className="font-mono text-xs text-slate-300 select-all">{selectedSchoolId || "—"}</span>
                    </div>
                    <div>
                      <span className="block text-[9px] text-slate-450 uppercase font-bold tracking-wide mb-0.5">Created At</span>
                      <span className="text-xs text-slate-300 font-semibold">
                        {formCreatedAt ? new Date(formCreatedAt).toLocaleString() : "—"}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] text-slate-450 uppercase font-bold tracking-wide mb-0.5">Updated At</span>
                      <span className="text-xs text-slate-300 font-semibold">
                        {formUpdatedAt ? new Date(formUpdatedAt).toLocaleString() : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              // Create / Edit Form UI
              <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-6 space-y-6 text-xs bg-[#0d1527] text-slate-200">
                {/* 1. BASIC INFORMATION */}
                <div className="space-y-4">
                  <h4 className="text-[10px] font-black text-indigo-400 uppercase tracking-wider border-b border-slate-800 pb-2">
                    Basic Information
                  </h4>

                  {/* School Name */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">
                      School Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="e.g. NAMOTALA FIELD PARA SSK"
                      className={`h-11 w-full px-3.5 py-2.5 bg-[#0b1220] border rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-xs text-slate-200 placeholder-slate-500 ${
                        errors.name ? "border-red-500" : "border-slate-800"
                      }`}
                    />
                    {errors.name && <p className="text-[10px] text-red-500 font-bold mt-1.5">{errors.name}</p>}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* UDISE Code */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">UDISE Code</label>
                      <input
                        type="text"
                        maxLength={11}
                        value={formUdise}
                        onChange={(e) => setFormUdise(e.target.value)}
                        placeholder="e.g. 19182506501"
                        className={`h-11 w-full px-3.5 py-2.5 bg-[#0b1220] border rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 font-mono text-xs text-slate-200 placeholder-slate-500 ${
                          errors.udise_code ? "border-red-500" : "border-slate-800"
                        }`}
                      />
                      {errors.udise_code && <p className="text-[10px] text-red-500 font-bold mt-1.5">{errors.udise_code}</p>}
                    </div>

                    {/* Status */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">Status</label>
                      <select
                        value={formStatus}
                        onChange={(e) => setFormStatus(e.target.value as "active" | "inactive")}
                        className="h-11 w-full px-3.5 py-2.5 bg-[#0b1220] border border-slate-800 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-xs text-slate-200"
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* 2. ADMINISTRATIVE INFORMATION */}
                <div className="space-y-4">
                  <h4 className="text-[10px] font-black text-purple-400 uppercase tracking-wider border-b border-slate-800 pb-2">
                    Administrative Information
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Management */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">Management Type</label>
                      <select
                        value={formManagement}
                        onChange={(e) => setFormManagement(e.target.value)}
                        className="h-11 w-full px-3.5 py-2.5 bg-[#0b1220] border border-slate-800 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-xs text-slate-200"
                      >
                        <option value="">Select Management</option>
                        {managements.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>

                    {/* Category */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">School Category</label>
                      <select
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value)}
                        className="h-11 w-full px-3.5 py-2.5 bg-[#0b1220] border border-slate-800 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-xs text-slate-200"
                      >
                        <option value="">Select Category</option>
                        {categories.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* 3. LOCATION & ADDRESS */}
                <div className="space-y-4">
                  <h4 className="text-[10px] font-black text-sky-400 uppercase tracking-wider border-b border-slate-800 pb-2">
                    Location & Address
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* State */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">State</label>
                      <input
                        type="text"
                        disabled
                        value="West Bengal"
                        className="h-11 w-full px-3.5 py-2.5 bg-[#0b1220] opacity-50 border border-slate-800 rounded-xl text-xs text-slate-400 cursor-not-allowed font-semibold animate-none"
                      />
                    </div>

                    {/* PIN Code */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">PIN Code</label>
                      <input
                        type="text"
                        maxLength={6}
                        value={formPin}
                        onChange={(e) => setFormPin(e.target.value)}
                        placeholder="e.g. 700091"
                        className={`h-11 w-full px-3.5 py-2.5 bg-[#0b1220] border rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-xs text-slate-200 placeholder-slate-500 ${
                          errors.pin_code ? "border-red-500" : "border-slate-800"
                        }`}
                      />
                      {errors.pin_code && <p className="text-[10px] text-red-500 font-bold mt-1.5">{errors.pin_code}</p>}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* District */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">District</label>
                      <select
                        value={formDistrict}
                        onChange={(e) => { setFormDistrict(e.target.value); setFormBlock(""); }}
                        className="h-11 w-full px-3.5 py-2.5 bg-[#0b1220] border border-slate-800 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-xs text-slate-200"
                      >
                        <option value="">Select District</option>
                        {districts.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>

                    {/* Block */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5 flex items-center justify-between">
                        <span>Block</span>
                        {loadingFormBlocks && <Loader2 className="w-3 h-3 animate-spin text-blue-500" />}
                      </label>
                      <select
                        disabled={!formDistrict}
                        value={formBlock}
                        onChange={(e) => setFormBlock(e.target.value)}
                        className="h-11 w-full px-3.5 py-2.5 bg-[#0b1220] border border-slate-800 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-xs text-slate-200 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <option value="">Select Block</option>
                        {formBlocksList.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Address Line */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wide mb-1.5">Address Street/Line</label>
                    <textarea
                      rows={3}
                      value={formStreet}
                      onChange={(e) => setFormStreet(e.target.value)}
                      placeholder="e.g. Village Namotala, Post Office Aiho"
                      className="w-full px-3.5 py-2.5 bg-[#0b1220] border border-slate-800 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-xs text-slate-200 placeholder-slate-500 resize-none"
                    />
                  </div>
                </div>
              </form>
            )}

            {/* Actions Footer */}
            <div className="px-6 py-4 border-t border-slate-800 bg-[#0d1527] flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-250 border border-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                {drawerMode === "view" ? "Close" : "Cancel"}
              </button>

              {drawerMode !== "view" && (
                <button
                  type="submit"
                  disabled={submitting}
                  onClick={handleSubmit}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/10 transition flex items-center gap-1.5 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...
                    </>
                  ) : (
                    drawerMode === "create" ? "Create School" : "Save Changes"
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
