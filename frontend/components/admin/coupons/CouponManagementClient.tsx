"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Ticket,
  Plus,
  Trash2,
  Calendar,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Info,
  SlidersHorizontal,
  Eye,
  Copy,
  Check,
  Search,
  Lock,
  Globe,
  RotateCcw,
  RefreshCw,
  Handshake,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Percent,
  Tag,
  AlertCircle,
  Filter,
  Edit,
  PlayCircle,
  PauseCircle,
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

import CreateCouponModal from "./CreateCouponModal";
import EditCouponModal from "./EditCouponModal";
import CouponDetailsDrawer from "./CouponDetailsDrawer";

export interface PartnerInfo {
  id: string;
  partner_code: string;
  display_name: string;
}

export interface Coupon {
  id: string;
  code: string;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  max_discount: number | null;
  minimum_order_value: number | null;
  usage_limit: number | null;
  per_user_limit: number;
  times_redeemed: number;
  starts_at: string;
  ends_at: string;
  status: "active" | "paused" | "expired" | "scheduled" | "draft";
  internal_notes: string | null;
  created_at: string;
  is_public?: boolean;
  campaign_name?: string | null;
  display_title?: string | null;
  display_description?: string | null;
  partner?: PartnerInfo | null;
  is_scheduled?: boolean;
  is_expired?: boolean;
  is_exhausted?: boolean;
  is_effectively_active?: boolean;
  allowed_plans?: string[];
  portal_roles?: string[];
  education_groups?: string[];
  user_categories?: string[];
  excluded_plans?: string[];
  excluded_coupons?: string[];
}

interface KPI {
  total_coupons: number;
  active_coupons: number;
  expired_coupons: number;
  total_redemptions: number;
  revenue_generated: number;
  discount_given: number;
  conversion_rate: number;
  expiring_soon: number;
}

interface PlanMetadata {
  id: string;
  name: string;
  code: string;
  price: number;
  duration_days: number;
}

interface AvailableCoupon {
  id: string;
  code: string;
}

export default function CouponManagementClient() {
  // Tab Navigation: all, active, scheduled, paused, expired, exhausted, draft
  const [activeTab, setActiveTab] = useState<
    "all" | "active" | "scheduled" | "paused" | "expired" | "exhausted" | "draft"
  >("all");

  // Data States
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [kpis, setKpis] = useState<KPI>({
    total_coupons: 0,
    active_coupons: 0,
    expired_coupons: 0,
    total_redemptions: 0,
    revenue_generated: 0,
    discount_given: 0,
    conversion_rate: 0,
    expiring_soon: 0,
  });
  const [plansList, setPlansList] = useState<PlanMetadata[]>([]);
  const [availableCoupons, setAvailableCoupons] = useState<AvailableCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Search & Filters State
  const [searchTerm, setSearchTerm] = useState("");
  const [filterVisibility, setFilterVisibility] = useState<"all" | "public" | "private">("all");
  const [filterPartner, setFilterPartner] = useState<"all" | "assigned" | "unassigned">("all");
  const [filterType, setFilterType] = useState<"all" | "percentage" | "fixed">("all");
  const [filterPortal, setFilterPortal] = useState("all");
  const [filterPlan, setFilterPlan] = useState("all");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Pagination
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalRecords, setTotalRecords] = useState(0);

  // Selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals & Drawer State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [viewingCoupon, setViewingCoupon] = useState<Coupon | null>(null);

  // Fetch Coupons list
  const fetchCoupons = useCallback(async () => {
    setLoading(true);
    try {
      const qParams = new URLSearchParams();
      if (searchTerm.trim()) qParams.set("search", searchTerm.trim());
      if (activeTab !== "all") {
        qParams.set("status", activeTab === "paused" ? "paused" : activeTab);
      }
      if (filterType !== "all") qParams.set("discount_type", filterType);
      if (filterVisibility !== "all") qParams.set("visibility", filterVisibility);
      if (filterPartner !== "all") qParams.set("partner_assignment", filterPartner);
      if (filterPortal !== "all") qParams.set("portal_role", filterPortal);
      qParams.set("page", page.toString());
      qParams.set("limit", limit.toString());

      const res = await fetch(`/api/admin/coupons?${qParams.toString()}`);
      const json = await res.json();
      if (json.status === "success" || json.success) {
        const listData = json.data?.list || json.list || [];
        setCoupons(listData);
        setTotalRecords(json.data?.totalRecords ?? json.totalRecords ?? 0);
      } else {
        toast.error(json.message || "Failed to fetch coupons.");
      }
    } catch (err) {
      console.error("[fetchCoupons] Error:", err);
      toast.error("Error connecting to server.");
    } finally {
      setLoading(false);
    }
  }, [searchTerm, activeTab, filterType, filterVisibility, filterPartner, filterPortal, page, limit]);

  // Fetch KPIs
  const fetchKPIs = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/coupons/overview");
      const json = await res.json();
      if (json.status === "success" || json.success) {
        setKpis(json.data || json);
      }
    } catch (err) {
      console.error("[fetchKPIs] Error loading KPIs:", err);
    }
  }, []);

  // Fetch Metadata (Plans and Coupon index)
  const fetchMetadata = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/coupons/metadata");
      const json = await res.json();
      if (json.status === "success" || json.success) {
        setPlansList(json.data?.plans || []);
        setAvailableCoupons(json.data?.coupons || []);
      }
    } catch (err) {
      console.error("[fetchMetadata] Error loading metadata:", err);
    }
  }, []);

  useEffect(() => {
    fetchCoupons();
  }, [fetchCoupons]);

  useEffect(() => {
    fetchKPIs();
    fetchMetadata();
  }, [fetchKPIs, fetchMetadata]);

  // Copy code handler
  const copyCode = (codeText: string, id: string) => {
    navigator.clipboard.writeText(codeText);
    setCopiedId(id);
    toast.success(`Copied: ${codeText}`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Toggle status handler (Pause / Resume)
  const handleToggleStatus = async (id: string, currentStatus: string) => {
    const nextStatus = currentStatus === "active" ? "paused" : "active";
    try {
      const res = await fetch(`/api/admin/coupons/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (json.status === "success" || json.success) {
        toast.success(`Coupon ${nextStatus === "active" ? "resumed" : "paused"} successfully.`);
        fetchCoupons();
        fetchKPIs();
        if (viewingCoupon && viewingCoupon.id === id) {
          setViewingCoupon({ ...viewingCoupon, status: nextStatus });
        }
      } else {
        toast.error(json.message || "Failed to update coupon status.");
      }
    } catch (err) {
      toast.error("Failed to connect to the server.");
    }
  };

  // Delete handler
  const handleDelete = async (id: string) => {
    if (
      !window.confirm(
        "Are you sure you want to soft-delete this coupon? Active redemptions and accounting logs will be safely archived."
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/coupons/${id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.status === "success" || json.success) {
        toast.success("Coupon soft-deleted successfully.");
        if (viewingCoupon && viewingCoupon.id === id) {
          setViewingCoupon(null);
        }
        fetchCoupons();
        fetchKPIs();
      } else {
        toast.error(json.message || "Failed to delete coupon.");
      }
    } catch (err) {
      toast.error("Failed to delete coupon.");
    }
  };

  // Clear all filters
  const clearFilters = () => {
    setSearchTerm("");
    setFilterVisibility("all");
    setFilterPartner("all");
    setFilterType("all");
    setFilterPortal("all");
    setFilterPlan("all");
    setPage(1);
  };

  // Count active filters
  const activeFilterCount =
    (searchTerm.trim() ? 1 : 0) +
    (filterVisibility !== "all" ? 1 : 0) +
    (filterPartner !== "all" ? 1 : 0) +
    (filterType !== "all" ? 1 : 0) +
    (filterPortal !== "all" ? 1 : 0) +
    (filterPlan !== "all" ? 1 : 0);

  // Compute stats from current data
  const publicCount = coupons.filter((c) => c.is_public).length;
  const partnerCount = coupons.filter((c) => Boolean(c.partner)).length;

  return (
    <div className="space-y-6 pb-16">
      <Toaster position="top-right" />

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Coupon Management</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create, audit, and configure promotional campaigns, checkout discovery, and partner allocations
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              fetchCoupons();
              fetchKPIs();
              toast.success("Data refreshed.");
            }}
            disabled={loading}
            className="p-2 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-350 rounded-xl transition"
            title="Refresh coupons"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-sm flex items-center gap-2 transition"
          >
            <Plus className="w-4 h-4" /> Create Coupon
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
        {/* Total Coupons */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-450 block">Total Vouchers</span>
          <div className="flex items-baseline justify-between">
            <h3 className="text-xl font-black text-slate-900 dark:text-white">{kpis.total_coupons}</h3>
            <span className="text-[10px] text-slate-400 font-semibold">Registered</span>
          </div>
        </div>

        {/* Active Campaigns */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-450 block">Active Offers</span>
          <div className="flex items-baseline justify-between">
            <h3 className="text-xl font-black text-emerald-600 dark:text-emerald-450">{kpis.active_coupons}</h3>
            <span className="text-[10px] text-emerald-600/80 font-semibold">Live</span>
          </div>
        </div>

        {/* Public Discoverable */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 block">Public Checkout</span>
          <div className="flex items-baseline justify-between">
            <h3 className="text-xl font-black text-blue-600 dark:text-blue-400">{publicCount}</h3>
            <span className="text-[10px] text-blue-500/80 font-semibold">Discovery</span>
          </div>
        </div>

        {/* Partner Assigned */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400 block">Partner Allocated</span>
          <div className="flex items-baseline justify-between">
            <h3 className="text-xl font-black text-violet-600 dark:text-violet-400">{partnerCount}</h3>
            <span className="text-[10px] text-violet-500/80 font-semibold">Attributed</span>
          </div>
        </div>

        {/* Total Redemptions */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-sm space-y-1 col-span-2 md:col-span-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block">Redemptions</span>
          <div className="flex items-baseline justify-between">
            <h3 className="text-xl font-black text-amber-600 dark:text-amber-400">{kpis.total_redemptions}</h3>
            <span className="text-[10px] text-amber-500 font-semibold">₹{kpis.discount_given.toLocaleString()} saved</span>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800 custom-scrollbar">
        {[
          { key: "all", label: "All Coupons" },
          { key: "active", label: "Active" },
          { key: "scheduled", label: "Scheduled" },
          { key: "paused", label: "Paused" },
          { key: "expired", label: "Expired" },
          { key: "exhausted", label: "Exhausted" },
          { key: "draft", label: "Draft" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key as any);
              setPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
              activeTab === tab.key
                ? "bg-slate-900 dark:bg-slate-800 text-white shadow-sm"
                : "text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Filters Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Search by coupon code, campaign, or title..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={`px-3 py-2 border rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                showAdvancedFilters || activeFilterCount > 0
                  ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400"
                  : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-350 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center font-bold">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-3 py-2 text-xs font-bold text-slate-500 hover:text-rose-500 rounded-xl transition flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Clear
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Advanced Filters */}
        {showAdvancedFilters && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs animate-in fade-in duration-150">
            {/* Visibility Filter */}
            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1">Visibility Mode</label>
              <select
                value={filterVisibility}
                onChange={(e) => {
                  setFilterVisibility(e.target.value as any);
                  setPage(1);
                }}
                className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none text-slate-900 dark:text-white"
              >
                <option value="all">All Visibilities</option>
                <option value="public">Public (Checkout Discoverable)</option>
                <option value="private">Private (Direct Distribution)</option>
              </select>
            </div>

            {/* Partner Allocation Filter */}
            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1">Partner Allocation</label>
              <select
                value={filterPartner}
                onChange={(e) => {
                  setFilterPartner(e.target.value as any);
                  setPage(1);
                }}
                className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none text-slate-900 dark:text-white"
              >
                <option value="all">All Allocations</option>
                <option value="assigned">Partner Assigned Only</option>
                <option value="unassigned">Direct / Unassigned Only</option>
              </select>
            </div>

            {/* Discount Type */}
            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1">Discount Type</label>
              <select
                value={filterType}
                onChange={(e) => {
                  setFilterType(e.target.value as any);
                  setPage(1);
                }}
                className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none text-slate-900 dark:text-white"
              >
                <option value="all">All Types</option>
                <option value="percentage">Percentage Off (%)</option>
                <option value="fixed">Flat Reduction (₹)</option>
              </select>
            </div>

            {/* Portal Role */}
            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1">Portal Role</label>
              <select
                value={filterPortal}
                onChange={(e) => {
                  setFilterPortal(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none text-slate-900 dark:text-white"
              >
                <option value="all">All Portal Roles</option>
                <option value="STUDENT">Student</option>
                <option value="ASPIRANT">Aspirant</option>
                <option value="EXPERT">Expert</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Main Table Registry */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-16 text-center space-y-3">
            <div className="w-8 h-8 rounded-full border-2 border-slate-300 border-t-blue-600 animate-spin mx-auto" />
            <p className="text-xs text-slate-400">Loading coupon records...</p>
          </div>
        ) : coupons.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto">
              <Ticket className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">No Coupons Found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {activeFilterCount > 0
                ? "No coupon records match the selected filter parameters. Try clearing filters."
                : "No promotional coupons have been created yet."}
            </p>
            {activeFilterCount > 0 ? (
              <button
                type="button"
                onClick={clearFilters}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition"
              >
                Clear All Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(true)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Create First Coupon
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 text-slate-450 font-bold uppercase tracking-wider text-[10px]">
                  <th className="p-3.5 w-10">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === coupons.length && coupons.length > 0}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedIds(coupons.map((c) => c.id));
                        else setSelectedIds([]);
                      }}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </th>
                  <th className="p-3.5">Code</th>
                  <th className="p-3.5">Visibility</th>
                  <th className="p-3.5">Campaign</th>
                  <th className="p-3.5">Benefit</th>
                  <th className="p-3.5">Validity Window</th>
                  <th className="p-3.5">Quota / Usage</th>
                  <th className="p-3.5">Partner Allocation</th>
                  <th className="p-3.5">Effective State</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {coupons.map((c) => {
                  const isSelected = selectedIds.includes(c.id);
                  const now = new Date();
                  const startsAt = new Date(c.starts_at);
                  const endsAt = new Date(c.ends_at);

                  const isScheduled = c.is_scheduled ?? (now < startsAt && c.status !== "expired");
                  const isExpired = c.is_expired ?? (now > endsAt || c.status === "expired");
                  const isExhausted =
                    c.is_exhausted ?? (c.usage_limit !== null && c.times_redeemed >= c.usage_limit);

                  let statusBadgeText = "ACTIVE";
                  let statusBadgeClass =
                    "bg-emerald-500/10 text-emerald-600 dark:text-emerald-450 border-emerald-500/20";

                  if (c.status === "paused") {
                    statusBadgeText = "PAUSED";
                    statusBadgeClass = "bg-amber-500/10 text-amber-600 border-amber-500/20";
                  } else if (isExpired) {
                    statusBadgeText = "EXPIRED";
                    statusBadgeClass = "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
                  } else if (isExhausted) {
                    statusBadgeText = "EXHAUSTED";
                    statusBadgeClass = "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20";
                  } else if (isScheduled) {
                    statusBadgeText = "SCHEDULED";
                    statusBadgeClass = "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20";
                  } else if (c.status === "draft") {
                    statusBadgeText = "DRAFT";
                    statusBadgeClass = "bg-slate-500/10 text-slate-500 border-slate-500/20";
                  }

                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition text-slate-700 dark:text-slate-300"
                    >
                      <td className="p-3.5 w-10">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {
                            if (isSelected) setSelectedIds(selectedIds.filter((id) => id !== c.id));
                            else setSelectedIds([...selectedIds, c.id]);
                          }}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                      </td>

                      {/* Code */}
                      <td className="p-3.5 font-bold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs uppercase tracking-wide bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                            {c.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyCode(c.code, c.id)}
                            className="p-1 text-slate-400 hover:text-blue-500 rounded"
                            title="Copy Code"
                          >
                            {copiedId === c.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Visibility */}
                      <td className="p-3.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            c.is_public
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-450 border-emerald-500/20"
                              : "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20"
                          }`}
                        >
                          {c.is_public ? (
                            <>
                              <Globe className="w-2.5 h-2.5" /> Public
                            </>
                          ) : (
                            <>
                              <Lock className="w-2.5 h-2.5" /> Private
                            </>
                          )}
                        </span>
                      </td>

                      {/* Campaign */}
                      <td className="p-3.5">
                        {c.campaign_name ? (
                          <div>
                            <span className="font-semibold text-slate-900 dark:text-white block truncate max-w-[140px]">
                              {c.campaign_name}
                            </span>
                            {c.display_title && (
                              <span className="text-[10px] text-slate-450 block truncate max-w-[140px]">
                                {c.display_title}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </td>

                      {/* Benefit */}
                      <td className="p-3.5">
                        <span className="font-bold text-slate-900 dark:text-white block">
                          {c.discount_type === "percentage" ? `${c.discount_value}% Off` : `₹${c.discount_value} Flat`}
                        </span>
                        {c.max_discount && (
                          <span className="text-[10px] text-slate-400 block">Cap: ₹{c.max_discount}</span>
                        )}
                      </td>

                      {/* Validity Window */}
                      <td className="p-3.5 text-[11px] text-slate-500">
                        <div className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>
                            {startsAt.toLocaleDateString()} - {endsAt.toLocaleDateString()}
                          </span>
                        </div>
                      </td>

                      {/* Usage & Quota */}
                      <td className="p-3.5">
                        <div className="flex items-center justify-between text-[10px] mb-1">
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            {c.times_redeemed} uses
                          </span>
                          {c.usage_limit && <span className="text-slate-400">Cap: {c.usage_limit}</span>}
                        </div>
                        <div className="w-24 bg-slate-100 dark:bg-slate-800 h-1 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${isExhausted ? "bg-rose-500" : "bg-blue-600"}`}
                            style={{
                              width: `${c.usage_limit ? Math.min(100, (c.times_redeemed / c.usage_limit) * 100) : 0}%`,
                            }}
                          />
                        </div>
                      </td>

                      {/* Partner Allocation */}
                      <td className="p-3.5">
                        {c.partner ? (
                          <div className="flex items-center gap-1.5" title={`Partner: ${c.partner.display_name}`}>
                            <Handshake className="w-3 h-3 text-blue-500 shrink-0" />
                            <span className="font-mono text-[10px] font-bold text-blue-600 dark:text-blue-400 truncate max-w-[100px]">
                              {c.partner.partner_code}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">Direct</span>
                        )}
                      </td>

                      {/* Effective State */}
                      <td className="p-3.5">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border ${statusBadgeClass}`}>
                          {statusBadgeText}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingCoupon(c)}
                            className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="View Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingCoupon(c);
                              setIsEditModalOpen(true);
                            }}
                            className="p-1 text-slate-400 hover:text-blue-600 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Edit Coupon"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleStatus(c.id, c.status)}
                            disabled={isExpired}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border transition ${
                              c.status === "active"
                                ? "border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                                : "border-emerald-500/30 text-emerald-600 dark:text-emerald-450 hover:bg-emerald-500/10"
                            } disabled:opacity-40`}
                            title={c.status === "active" ? "Pause redemption" : "Resume coupon"}
                          >
                            {c.status === "active" ? "Pause" : "Resume"}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(c.id)}
                            className="p-1 text-slate-400 hover:text-rose-500 rounded hover:bg-rose-500/10"
                            title="Delete Coupon"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {totalRecords > limit && (
          <div className="p-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing {(page - 1) * limit + 1} to {Math.min(totalRecords, page * limit)} of {totalRecords} records
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
                className="p-1.5 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-bold text-slate-700 dark:text-slate-300">
                Page {page} of {Math.ceil(totalRecords / limit)}
              </span>
              <button
                type="button"
                disabled={page * limit >= totalRecords}
                onClick={() => setPage(page + 1)}
                className="p-1.5 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Creation Modal */}
      <CreateCouponModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={() => {
          fetchCoupons();
          fetchKPIs();
          fetchMetadata();
        }}
        plansList={plansList}
        availableCoupons={availableCoupons}
      />

      {/* Edit Modal */}
      <EditCouponModal
        isOpen={isEditModalOpen}
        coupon={editingCoupon}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingCoupon(null);
        }}
        onSuccess={() => {
          fetchCoupons();
          fetchKPIs();
        }}
        plansList={plansList}
      />

      {/* Details Slide-Over Drawer */}
      <CouponDetailsDrawer
        coupon={viewingCoupon}
        onClose={() => setViewingCoupon(null)}
        onEdit={(c) => {
          setViewingCoupon(null);
          setEditingCoupon(c);
          setIsEditModalOpen(true);
        }}
        onToggleStatus={handleToggleStatus}
        onDelete={handleDelete}
        plansList={plansList}
      />
    </div>
  );
}
