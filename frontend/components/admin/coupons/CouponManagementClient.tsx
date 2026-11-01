// components/admin/coupons/CouponManagementClient.tsx
"use client";

import React, { useState, useEffect } from "react";
import { 
  Ticket, Plus, Trash2, Calendar, ShieldAlert, Sparkles, CheckCircle2, 
  ChevronLeft, ChevronRight, Info, SlidersHorizontal, List, Grid2X2, 
  Eye, Copy, Check, Search, Lock, Settings, BarChart3, RotateCcw, X
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

interface Coupon {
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
  allowed_plans: string[];
  portal_roles: string[];
  education_groups: string[];
  user_categories: string[];
  excluded_plans: string[];
  excluded_coupons: string[];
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

export default function CouponManagementClient() {
  const [activeTab, setActiveTab] = useState<"all" | "active" | "scheduled" | "expired" | "draft" | "archived" | "analytics" | "settings">("all");
  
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
    expiring_soon: 0
  });
  const [plansList, setPlansList] = useState<PlanMetadata[]>([]);
  const [availableCoupons, setAvailableCoupons] = useState<{ id: string; code: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [metadataLoading, setMetadataLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Search & Filter Panel State
  const [showFilters, setShowFilters] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterPortal, setFilterPortal] = useState("all");
  const [filterPlan, setFilterPlan] = useState("all");
  const [filterDateStart, setFilterDateStart] = useState("");
  const [filterDateEnd, setFilterDateEnd] = useState("");

  // Pagination & Layout State
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalRecords, setTotalRecords] = useState(0);
  const [viewMode, setViewMode] = useState<"table" | "grid" | "list">("table");
  const [density, setDensity] = useState<"normal" | "compact" | "spacious">("normal");

  // Selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Wizard Creation Form State
  const [showWizard, setShowWizard] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);

  // Form Fields State
  const [formCode, setFormCode] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formInternalNotes, setFormInternalNotes] = useState("");
  const [formDiscountType, setFormDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [formDiscountValue, setFormDiscountValue] = useState("");
  const [formMaxDiscount, setFormMaxDiscount] = useState("");
  const [formMinOrderValue, setFormMinOrderValue] = useState("");
  const [formPortalRoles, setFormPortalRoles] = useState<string[]>(["STUDENT", "ASPIRANT"]);
  const [formUserCategories, setFormUserCategories] = useState<string[]>(["new_user", "existing_user"]);
  const [formEducationGroups, setFormEducationGroups] = useState<string[]>(["primary", "madhyamik", "higher_secondary", "competitive"]);
  const [formAllowedPlans, setFormAllowedPlans] = useState<string[]>([]);
  const [formExcludedPlans, setFormExcludedPlans] = useState<string[]>([]);
  const [formExcludedCoupons, setFormExcludedCoupons] = useState<string[]>([]);
  const [formStartsAt, setFormStartsAt] = useState("");
  const [formEndsAt, setFormEndsAt] = useState("");
  const [formUsageLimit, setFormUsageLimit] = useState("1000");
  const [formPerUserLimit, setFormPerUserLimit] = useState("1");
  const [formStatus, setFormStatus] = useState<"active" | "paused" | "draft">("active");

  // Details Drawer state
  const [selectedDrawerCoupon, setSelectedDrawerCoupon] = useState<Coupon | null>(null);

  // Fetch Coupons list
  const fetchCoupons = async () => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams({
        search: searchTerm,
        status: activeTab,
        discount_type: filterType,
        page: page.toString(),
        limit: limit.toString()
      });

      const res = await fetch(`/api/admin/coupons?${queryParams.toString()}`);
      const json = await res.json();
      if (json.status === "success") {
        setCoupons(json.data.list || []);
        setTotalRecords(json.data.totalRecords || 0);
      } else {
        toast.error(json.message || "Failed to fetch coupons list.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Error connecting to server.");
    } finally {
      setLoading(false);
    }
  };

  // Fetch KPIs summary statistics
  const fetchKPIs = async () => {
    try {
      const res = await fetch("/api/admin/coupons/overview");
      const json = await res.json();
      if (json.status === "success") {
        setKpis(json.data);
      }
    } catch (err) {
      console.error("Error loading KPIs:", err);
    }
  };

  // Fetch setups metadata (plans list & coupon index)
  const fetchMetadata = async () => {
    setMetadataLoading(true);
    try {
      const res = await fetch("/api/admin/coupons/metadata");
      const json = await res.json();
      if (json.status === "success") {
        setPlansList(json.data.plans || []);
        setAvailableCoupons(json.data.coupons || []);
      }
    } catch (err) {
      console.error("Error loading pricing plans list:", err);
    } finally {
      setMetadataLoading(false);
    }
  };

  useEffect(() => {
    fetchCoupons();
    fetchKPIs();
  }, [activeTab, page, limit, filterType]);

  useEffect(() => {
    fetchMetadata();
  }, []);

  // Trigger search on parameter updates
  const handleFilterSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchCoupons();
  };

  const clearFilters = () => {
    setSearchTerm("");
    setFilterType("all");
    setFilterPortal("all");
    setFilterPlan("all");
    setFilterDateStart("");
    setFilterDateEnd("");
    setPage(1);
    fetchCoupons();
  };

  // Copy coupon code to clipboard
  const copyCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    toast.success(`Coupon code ${code} copied to clipboard!`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Status toggle handler
  const handleToggleStatus = async (id: string, currentStatus: string) => {
    try {
      const res = await fetch(`/api/admin/coupons/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle", currentStatus })
      });
      const json = await res.json();
      if (json.status === "success") {
        toast.success(json.message);
        fetchCoupons();
        fetchKPIs();
      } else {
        toast.error(json.message);
      }
    } catch (err) {
      toast.error("Failed to update status.");
    }
  };

  // Delete coupon handler
  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this coupon? This is a soft delete and will preserve redemption archives.")) return;
    try {
      const res = await fetch(`/api/admin/coupons/${id}`, {
        method: "DELETE"
      });
      const json = await res.json();
      if (json.status === "success") {
        toast.success(json.message);
        fetchCoupons();
        fetchKPIs();
      } else {
        toast.error(json.message);
      }
    } catch (err) {
      toast.error("Deletion failed.");
    }
  };

  // Bulk status update
  const handleBulkStatus = async (status: "active" | "paused") => {
    if (selectedIds.length === 0) return;
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bulk_status", ids: selectedIds, status })
      });
      const json = await res.json();
      if (json.status === "success") {
        toast.success(json.message);
        setSelectedIds([]);
        fetchCoupons();
        fetchKPIs();
      } else {
        toast.error(json.message);
      }
    } catch (err) {
      toast.error("Bulk update failed.");
    }
  };

  // Bulk delete
  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Are you sure you want to soft-delete ${selectedIds.length} coupons?`)) return;
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds })
      });
      const json = await res.json();
      if (json.status === "success") {
        toast.success(json.message);
        setSelectedIds([]);
        fetchCoupons();
        fetchKPIs();
      } else {
        toast.error(json.message);
      }
    } catch (err) {
      toast.error("Bulk delete failed.");
    }
  };

  // Open creation wizard
  const openCreateWizard = () => {
    setEditingCouponId(null);
    setWizardStep(1);
    
    // Reset Form Fields to defaults
    setFormCode("");
    setFormTitle("");
    setFormDescription("");
    setFormInternalNotes("");
    setFormDiscountType("percentage");
    setFormDiscountValue("");
    setFormMaxDiscount("");
    setFormMinOrderValue("");
    setFormPortalRoles(["STUDENT", "ASPIRANT"]);
    setFormUserCategories(["new_user", "existing_user"]);
    setFormEducationGroups(["primary", "madhyamik", "higher_secondary", "competitive"]);
    setFormAllowedPlans([]);
    setFormExcludedPlans([]);
    setFormExcludedCoupons([]);
    
    // Dates defaults
    const start = new Date();
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + 30);
    setFormStartsAt(start.toISOString().substring(0, 16));
    setFormEndsAt(expiry.toISOString().substring(0, 16));
    
    setFormUsageLimit("1000");
    setFormPerUserLimit("1");
    setFormStatus("active");

    setShowWizard(true);
  };

  // Open Edit Mode
  const openEditWizard = (coupon: Coupon) => {
    setEditingCouponId(coupon.id);
    setWizardStep(1);

    // Populate Fields
    setFormCode(coupon.code);
    setFormTitle(coupon.code); // campaigns title mapped to code
    setFormDescription("");
    setFormInternalNotes(coupon.internal_notes || "");
    setFormDiscountType(coupon.discount_type);
    setFormDiscountValue(coupon.discount_value.toString());
    setFormMaxDiscount(coupon.max_discount ? coupon.max_discount.toString() : "");
    setFormMinOrderValue(coupon.minimum_order_value ? coupon.minimum_order_value.toString() : "");
    setFormPortalRoles(coupon.portal_roles || []);
    setFormUserCategories(coupon.user_categories || []);
    setFormEducationGroups(coupon.education_groups || []);
    setFormAllowedPlans(coupon.allowed_plans || []);
    setFormExcludedPlans(coupon.excluded_plans || []);
    setFormExcludedCoupons(coupon.excluded_coupons || []);
    setFormStartsAt(coupon.starts_at ? new Date(coupon.starts_at).toISOString().substring(0, 16) : "");
    setFormEndsAt(coupon.ends_at ? new Date(coupon.ends_at).toISOString().substring(0, 16) : "");
    setFormUsageLimit(coupon.usage_limit ? coupon.usage_limit.toString() : "1000");
    setFormPerUserLimit(coupon.per_user_limit.toString());
    setFormStatus(coupon.status === "paused" ? "paused" : "active");

    setShowWizard(true);
  };

  // Step Navigations
  const nextStep = () => {
    if (wizardStep === 1) {
      if (!formCode.trim()) return toast.error("Coupon code is required.");
      if (/\s/.test(formCode)) return toast.error("Coupon code cannot contain spaces.");
    }
    if (wizardStep === 2) {
      const val = parseFloat(formDiscountValue);
      if (isNaN(val) || val <= 0) return toast.error("Discount value must be greater than zero.");
      if (formDiscountType === "percentage" && val > 100) return toast.error("Percentage discount cannot exceed 100%.");
    }
    if (wizardStep === 3) {
      if (formPortalRoles.length === 0 && formUserCategories.length === 0 && formEducationGroups.length === 0) {
        return toast.error("Please select at least one portal, segment, or education target.");
      }
    }
    if (wizardStep === 5) {
      if (formStartsAt && formEndsAt && formEndsAt < formStartsAt) {
        return toast.error("Expiry date cannot be prior to start date.");
      }
      const limitVal = parseInt(formUsageLimit);
      const perUserVal = parseInt(formPerUserLimit);
      if (isNaN(limitVal) || limitVal < 1) return toast.error("Usage limit must be at least 1.");
      if (isNaN(perUserVal) || perUserVal < 1) return toast.error("Per-user limit must be at least 1.");
    }

    setWizardStep(prev => Math.min(prev + 1, 6));
  };

  const prevStep = () => {
    setWizardStep(prev => Math.max(prev - 1, 1));
  };

  // Submit Wizard creation/update
  const handleWizardSubmit = async () => {
    try {
      const payload = {
        code: formCode.toUpperCase().trim(),
        discount_type: formDiscountType,
        discount_value: parseFloat(formDiscountValue),
        max_discount: formMaxDiscount ? parseFloat(formMaxDiscount) : null,
        minimum_order_value: formMinOrderValue ? parseFloat(formMinOrderValue) : null,
        starts_at: new Date(formStartsAt).toISOString(),
        ends_at: new Date(formEndsAt).toISOString(),
        status: formStatus,
        usage_limit: formUsageLimit ? parseInt(formUsageLimit) : null,
        per_user_limit: parseInt(formPerUserLimit) || 1,
        internal_notes: formInternalNotes || null,
        allowed_plans: formAllowedPlans,
        portal_roles: formPortalRoles,
        education_groups: formEducationGroups,
        user_categories: formUserCategories,
        excluded_plans: formExcludedPlans,
        excluded_coupons: formExcludedCoupons
      };

      const url = editingCouponId ? `/api/admin/coupons/${editingCouponId}` : "/api/admin/coupons";
      const method = editingCouponId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (json.status === "success") {
        toast.success(editingCouponId ? "Coupon updated successfully!" : "Coupon published successfully!");
        setShowWizard(false);
        fetchCoupons();
        fetchKPIs();
        fetchMetadata(); // update dropdown list
      } else {
        toast.error(json.message || "Failed to save coupon.");
      }
    } catch (err) {
      toast.error("Connection error saving coupon.");
    }
  };

  // Checkbox handlers
  const toggleArrayItem = (list: any[], setList: Function, item: any) => {
    if (list.includes(item)) {
      setList(list.filter(i => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <Toaster position="top-right" />

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-slate-900/60 dark:bg-slate-950/40 border border-slate-200/50 dark:border-slate-800/80 p-4 rounded-2xl shadow-sm space-y-1">
          <p className="text-[10px] font-bold text-slate-450 uppercase tracking-wider">Total Coupons</p>
          <div className="flex items-baseline justify-between">
            <h4 className="text-xl font-black text-slate-900 dark:text-white">{kpis.total_coupons}</h4>
            <span className="text-[10px] text-slate-400">Campaigns</span>
          </div>
        </div>

        <div className="bg-slate-900/60 dark:bg-slate-950/40 border border-slate-200/50 dark:border-slate-800/80 p-4 rounded-2xl shadow-sm space-y-1">
          <p className="text-[10px] font-bold text-slate-450 uppercase tracking-wider">Active Campaigns</p>
          <div className="flex items-baseline justify-between">
            <h4 className="text-xl font-black text-emerald-500">{kpis.active_coupons}</h4>
            <span className="text-[10px] text-emerald-500/80 font-semibold">Live offer</span>
          </div>
        </div>

        <div className="bg-slate-900/60 dark:bg-slate-950/40 border border-slate-200/50 dark:border-slate-800/80 p-4 rounded-2xl shadow-sm space-y-1">
          <p className="text-[10px] font-bold text-slate-450 uppercase tracking-wider">Total Redemptions</p>
          <div className="flex items-baseline justify-between">
            <h4 className="text-xl font-black text-amber-500">{kpis.total_redemptions}</h4>
            <span className="text-[10px] text-amber-500/80 font-semibold">Uses</span>
          </div>
        </div>

        <div className="bg-slate-900/60 dark:bg-slate-950/40 border border-slate-200/50 dark:border-slate-800/80 p-4 rounded-2xl shadow-sm space-y-1">
          <p className="text-[10px] font-bold text-slate-450 uppercase tracking-wider">Revenue / Discount</p>
          <div className="flex items-baseline justify-between">
            <h4 className="text-sm font-black text-slate-900 dark:text-white">
              ₹{kpis.revenue_generated.toLocaleString()}
            </h4>
            <span className="text-[10px] text-rose-500 font-semibold">
              -₹{kpis.discount_given.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Segmented Tab Navigation */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 pb-1">
        <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar min-w-[500px]">
          {(["all", "active", "scheduled", "expired", "draft", "archived", "analytics"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => { setActiveTab(tab); setPage(1); }}
              className={`px-4 py-2 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer ${
                activeTab === tab
                  ? "bg-slate-900/80 dark:bg-slate-800 text-white shadow-sm"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {tab === "archived" ? "Paused" : tab}
            </button>
          ))}
        </div>

        <button
          onClick={openCreateWizard}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-md shadow-blue-500/10 transition flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" /> Create Coupon
        </button>
      </div>

      {/* Collapsible Filters Header */}
      <div className="bg-slate-900/60 dark:bg-slate-950/40 border border-slate-200/50 dark:border-slate-800/80 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-slate-500" />
            <h5 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Workspace Filters</h5>
          </div>
          <button 
            onClick={() => setShowFilters(!showFilters)}
            className="text-xs text-blue-500 hover:underline"
          >
            {showFilters ? "Hide Advanced Filters" : "Show Advanced Filters"}
          </button>
        </div>

        <form onSubmit={handleFilterSearch} className={`mt-4 space-y-4 text-xs transition-all ${showFilters ? "block" : "hidden"}`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Search Coupon Code</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-500" />
                <input
                  type="text"
                  placeholder="e.g. WELCOME"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Discount Type</label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
              >
                <option value="all">All Types</option>
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Flat (₹)</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Allowed Portal Role</label>
              <select
                value={filterPortal}
                onChange={(e) => setFilterPortal(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
              >
                <option value="all">All Roles</option>
                <option value="STUDENT">Student</option>
                <option value="ASPIRANT">Aspirant</option>
                <option value="EXPERT">Expert</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Target Plans</label>
              <select
                value={filterPlan}
                onChange={(e) => setFilterPlan(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
              >
                <option value="all">All Plans</option>
                {plansList.map(plan => (
                  <option key={plan.id} value={plan.id}>{plan.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={clearFilters}
              className="px-4 py-2 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-355 rounded-xl font-bold transition flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Clear Filters
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition flex items-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" /> Search
            </button>
          </div>
        </form>
      </div>

      {/* Bulk actions panel when items are selected */}
      {selectedIds.length > 0 && (
        <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex items-center justify-between text-xs animate-fade-in-sub">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-blue-500" />
            <span className="font-bold text-slate-800 dark:text-slate-250">
              {selectedIds.length} coupons selected for bulk operations
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleBulkStatus("active")}
              className="px-3 py-1.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-lg hover:bg-emerald-500/20 font-bold transition"
            >
              Activate Selected
            </button>
            <button
              onClick={() => handleBulkStatus("paused")}
              className="px-3 py-1.5 bg-slate-500/10 text-slate-400 border border-slate-500/20 rounded-lg hover:bg-slate-500/20 font-bold transition"
            >
              Pause Selected
            </button>
            <button
              onClick={handleBulkDelete}
              className="px-3 py-1.5 bg-rose-500/10 text-rose-500 border border-rose-500/20 rounded-lg hover:bg-rose-500/20 font-bold transition flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Selected
            </button>
          </div>
        </div>
      )}

      {/* Main List Registry */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-2xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400 space-y-2">
            <div className="w-8 h-8 rounded-full border-4 border-slate-200 border-t-blue-500 animate-spin mx-auto"></div>
            <p>Loading coupons list...</p>
          </div>
        ) : coupons.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/30 text-amber-500 flex items-center justify-center mx-auto">
              <Ticket className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">No Coupons Found</h3>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              No matching records conform to the filter options selected.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-slate-400 font-bold uppercase tracking-wider">
                  <th className="p-4 w-12">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === coupons.length}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(coupons.map(c => c.id));
                        } else {
                          setSelectedIds([]);
                        }
                      }}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </th>
                  <th className="p-4">Coupon Code</th>
                  <th className="p-4">Benefit Amount</th>
                  <th className="p-4">Validity Period</th>
                  <th className="p-4">Usage/Limits</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {coupons.map((c) => {
                  const isExpired = new Date(c.ends_at) < new Date();
                  const statusText = isExpired ? "expired" : c.status;
                  const isSelected = selectedIds.includes(c.id);

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                      <td className="p-4 w-12">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleArrayItem(selectedIds, setSelectedIds, c.id)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                      </td>
                      <td className="p-4 font-bold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-1.5">
                          <Ticket className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span className="font-mono uppercase tracking-wide">{c.code}</span>
                        </div>
                      </td>
                      <td className="p-4 text-slate-700 dark:text-slate-350">
                        {c.discount_type === "percentage" ? (
                          <span className="font-semibold">{c.discount_value}% Off</span>
                        ) : (
                          <span className="font-semibold">₹{c.discount_value} Flat</span>
                        )}
                        {c.max_discount && (
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            Max: ₹{c.max_discount}
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">
                        <div className="flex items-center gap-1 text-[11px]">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>
                            {new Date(c.starts_at).toLocaleDateString()} - {new Date(c.ends_at).toLocaleDateString()}
                          </span>
                        </div>
                      </td>
                      <td className="p-4 text-slate-650 dark:text-slate-400 space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span>Redeemed: {c.times_redeemed}</span>
                          {c.usage_limit && <span className="text-slate-400">Cap: {c.usage_limit}</span>}
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1 rounded overflow-hidden">
                          <div 
                            className="bg-amber-500 h-full"
                            style={{ width: `${c.usage_limit ? Math.min(100, (c.times_redeemed / c.usage_limit) * 100) : 0}%` }}
                          ></div>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border ${
                          statusText === "active"
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-450 border-emerald-500/20"
                            : statusText === "expired"
                            ? "bg-rose-500/10 text-rose-600 dark:text-rose-450 border-rose-500/20"
                            : statusText === "paused"
                            ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
                            : "bg-slate-500/10 text-slate-500 border-slate-500/20"
                        }`}>
                          {statusText === "paused" ? "Paused" : statusText}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => copyCode(c.code, c.id)}
                            className="p-1 text-slate-400 hover:text-blue-500 hover:bg-blue-500/10 rounded"
                            title="Copy Code"
                          >
                            {copiedId === c.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            onClick={() => setSelectedDrawerCoupon(c)}
                            className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                            title="Quick View Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => openEditWizard(c)}
                            className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-750 font-bold border border-slate-200 dark:border-slate-700 rounded text-[10px]"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleToggleStatus(c.id, c.status)}
                            disabled={isExpired}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border transition ${
                              c.status === "active"
                                ? "bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/10 hover:text-rose-500 hover:border-rose-500/20 text-slate-600 dark:text-slate-350 border-slate-200 dark:border-slate-800"
                                : "bg-emerald-500/10 text-emerald-450 border-emerald-500/20 hover:bg-emerald-500/20"
                            } disabled:opacity-50`}
                          >
                            {c.status === "active" ? "Pause" : "Resume"}
                          </button>
                          <button
                            onClick={() => handleDelete(c.id)}
                            className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 rounded"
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
          <div className="p-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
            <span className="text-slate-400">
              Showing {(page - 1) * limit + 1} to {Math.min(totalRecords, page * limit)} of {totalRecords} records
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
                className="p-1.5 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={page * limit >= totalRecords}
                onClick={() => setPage(page + 1)}
                className="p-1.5 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================
          6-STEP CREATION WIZARD DIALOG
          ======================================================== */}
      {showWizard && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl animate-scale-in text-xs">
            {/* Header */}
            <div className="p-4 border-b border-slate-850 flex items-center justify-between bg-slate-950/40">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <h4 className="text-sm font-black uppercase text-white tracking-wider">
                  {editingCouponId ? "Edit Promotion Coupon" : "Create Promotion Coupon"}
                </h4>
              </div>
              <button 
                onClick={() => setShowWizard(false)}
                className="p-1 text-slate-500 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Connecting Step Indicators */}
            <div className="bg-slate-950/20 p-4 border-b border-slate-850 flex items-center justify-between">
              {[
                "Profile", "Benefit", "Target", "Coverage", "Validity", "Publish"
              ].map((label, idx) => {
                const stepNum = idx + 1;
                const isActive = wizardStep === stepNum;
                const isCompleted = wizardStep > stepNum;

                return (
                  <div key={label} className="flex-1 flex items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-black ${
                        isActive 
                          ? "bg-blue-600 text-white shadow-md shadow-blue-500/20 scale-105"
                          : isCompleted
                          ? "bg-emerald-500 text-white"
                          : "bg-slate-800 text-slate-400"
                      }`}>
                        {isCompleted ? <Check className="w-3 h-3" /> : stepNum}
                      </span>
                      <span className={`font-bold hidden sm:inline ${isActive ? "text-white" : "text-slate-500"}`}>
                        {label}
                      </span>
                    </div>
                    {idx < 5 && <div className="flex-1 h-px bg-slate-800 mx-2 hidden md:block"></div>}
                  </div>
                );
              })}
            </div>

            {/* Steps Container Panel */}
            <div className="p-6 max-h-[500px] overflow-y-auto custom-scrollbar space-y-4">
              
              {/* STEP 1: CAMPAIGN PROFILE */}
              {wizardStep === 1 && (
                <div className="space-y-4 animate-fade-in-sub">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Coupon Code *</label>
                      <input
                        type="text"
                        placeholder="e.g. MONSOON30"
                        value={formCode}
                        disabled={!!editingCouponId}
                        onChange={(e) => setFormCode(e.target.value.toUpperCase().replace(/\s/g, ""))}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white font-mono uppercase tracking-wider disabled:opacity-40"
                      />
                      <p className="text-[9px] text-slate-500 mt-1">Trims spacing and forces upper case. Unchangeable once created.</p>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Campaign Name *</label>
                      <input
                        type="text"
                        placeholder="e.g. Monsoon Promotion Offer"
                        value={formTitle}
                        onChange={(e) => setFormTitle(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Campaign Description</label>
                    <textarea
                      placeholder="Enter external user facing campaign descriptions..."
                      value={formDescription}
                      onChange={(e) => setFormDescription(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white h-16"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Internal Administration Notes</label>
                    <textarea
                      placeholder="E.g. Approved by CFO for Q3 marketing budgets..."
                      value={formInternalNotes}
                      onChange={(e) => setFormInternalNotes(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white h-16"
                    />
                  </div>
                </div>
              )}

              {/* STEP 2: BENEFIT CONFIGURATION */}
              {wizardStep === 2 && (
                <div className="space-y-4 animate-fade-in-sub">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Discount Type</label>
                      <select
                        value={formDiscountType}
                        onChange={(e) => setFormDiscountType(e.target.value as "percentage" | "fixed")}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white"
                      >
                        <option value="percentage">Percentage Off (%)</option>
                        <option value="fixed">Flat Amount Discount (₹)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">
                        Discount Value ({formDiscountType === "percentage" ? "%" : "₹"}) *
                      </label>
                      <input
                        type="number"
                        placeholder={formDiscountType === "percentage" ? "e.g. 15" : "e.g. 250"}
                        value={formDiscountValue}
                        onChange={(e) => setFormDiscountValue(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Maximum Discount Cap (₹)</label>
                      <input
                        type="number"
                        placeholder="Optional cap for percentage discount"
                        value={formMaxDiscount}
                        onChange={(e) => setFormMaxDiscount(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Minimum Cart/Order Value (₹)</label>
                      <input
                        type="number"
                        placeholder="Optional purchase threshold"
                        value={formMinOrderValue}
                        onChange={(e) => setFormMinOrderValue(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: USER TARGET RESTRICTIONS */}
              {wizardStep === 3 && (
                <div className="space-y-6 animate-fade-in-sub">
                  {/* Portal roles */}
                  <div className="space-y-2">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Applicable Portal Roles</label>
                    <div className="grid grid-cols-3 gap-3 bg-slate-950 p-4 rounded-xl border border-slate-850">
                      {["STUDENT", "ASPIRANT", "EXPERT"].map((role) => (
                        <label key={role} className="flex items-center gap-2 cursor-pointer text-slate-300">
                          <input
                            type="checkbox"
                            checked={formPortalRoles.includes(role)}
                            onChange={() => toggleArrayItem(formPortalRoles, setFormPortalRoles, role)}
                            className="rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-500"
                          />
                          <span>{role}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* User category */}
                  <div className="space-y-2">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">User Categories Segment</label>
                    <div className="grid grid-cols-2 gap-3 bg-slate-950 p-4 rounded-xl border border-slate-850">
                      {[
                        { key: "new_user", label: "New User (No prior purchase)" },
                        { key: "existing_user", label: "Existing User (Prior purchase)" },
                        { key: "trial_user", label: "Trial User (On trial active plans)" },
                        { key: "premium_user", label: "Premium User (On paid active plans)" }
                      ].map((item) => (
                        <label key={item.key} className="flex items-center gap-2 cursor-pointer text-slate-300">
                          <input
                            type="checkbox"
                            checked={formUserCategories.includes(item.key)}
                            onChange={() => toggleArrayItem(formUserCategories, setFormUserCategories, item.key)}
                            className="rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-500"
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Education levels */}
                  <div className="space-y-2">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Education Level Groups</label>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-950 p-4 rounded-xl border border-slate-850">
                      {[
                        { key: "primary", label: "Primary (Class 1-4)" },
                        { key: "madhyamik", label: "Madhyamik (Class 5-10)" },
                        { key: "higher_secondary", label: "HS (Class 11-12)" },
                        { key: "competitive", label: "Competitive (Aspirants)" }
                      ].map((item) => (
                        <label key={item.key} className="flex items-center gap-2 cursor-pointer text-slate-300">
                          <input
                            type="checkbox"
                            checked={formEducationGroups.includes(item.key)}
                            onChange={() => toggleArrayItem(formEducationGroups, setFormEducationGroups, item.key)}
                            className="rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="truncate">{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 4: SUBSCRIPTION COVERAGE */}
              {wizardStep === 4 && (
                <div className="space-y-6 animate-fade-in-sub">
                  {metadataLoading ? (
                    <div className="p-8 text-center text-slate-400">Loading plan metadata...</div>
                  ) : (
                    <>
                      {/* Allowed Plans list */}
                      <div className="space-y-2">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Applicable Specific Plans (Inclusions)</label>
                        <p className="text-[10px] text-slate-500 font-medium">Select plans where this coupon is allowed. If none are selected, it applies universally.</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 bg-slate-950 p-4 rounded-xl border border-slate-850 max-h-36 overflow-y-auto custom-scrollbar">
                          {plansList.map(plan => (
                            <label key={plan.id} className="flex items-center gap-2 cursor-pointer text-slate-300">
                              <input
                                type="checkbox"
                                checked={formAllowedPlans.includes(plan.id)}
                                onChange={() => toggleArrayItem(formAllowedPlans, setFormAllowedPlans, plan.id)}
                                className="rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-500"
                              />
                              <span className="truncate">{plan.name}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      {/* Excluded Plans list */}
                      <div className="space-y-2">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Explicit Exclusions (Excluded Plans)</label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 bg-slate-950 p-4 rounded-xl border border-slate-850 max-h-36 overflow-y-auto custom-scrollbar">
                          {plansList.map(plan => (
                            <label key={plan.id} className="flex items-center gap-2 cursor-pointer text-slate-300">
                              <input
                                type="checkbox"
                                checked={formExcludedPlans.includes(plan.id)}
                                onChange={() => toggleArrayItem(formExcludedPlans, setFormExcludedPlans, plan.id)}
                                className="rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-500"
                              />
                              <span className="truncate">{plan.name}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      {/* Anti-Stacking configuration */}
                      <div className="space-y-2">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Anti-Stacking Block List (Excluded Coupons)</label>
                        <p className="text-[10px] text-slate-500 font-medium">Select coupons that cannot be stacked with this offer code in checkout.</p>
                        <select
                          multiple
                          value={formExcludedCoupons}
                          onChange={(e) => setFormExcludedCoupons(Array.from(e.target.selectedOptions).map(opt => opt.value))}
                          className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white h-24 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        >
                          {availableCoupons.filter(ac => ac.code !== formCode).map(ac => (
                            <option key={ac.id} value={ac.code}>{ac.code}</option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* STEP 5: BUDGET & VALIDITY */}
              {wizardStep === 5 && (
                <div className="space-y-4 animate-fade-in-sub">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Start Date & Time</label>
                      <input
                        type="datetime-local"
                        value={formStartsAt}
                        onChange={(e) => setFormStartsAt(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Expiry Date & Time</label>
                      <input
                        type="datetime-local"
                        value={formEndsAt}
                        onChange={(e) => setFormEndsAt(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Total Usage Limit</label>
                      <input
                        type="number"
                        value={formUsageLimit}
                        onChange={(e) => setFormUsageLimit(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Per User Redemption Limit</label>
                      <input
                        type="number"
                        value={formPerUserLimit}
                        onChange={(e) => setFormPerUserLimit(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-450 uppercase mb-1.5">Publish Status</label>
                      <select
                        value={formStatus}
                        onChange={(e) => setFormStatus(e.target.value as "active" | "paused" | "draft")}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-white"
                      >
                        <option value="active">Active (Immediate / Scheduled)</option>
                        <option value="paused">Paused (Inactive / In reserve)</option>
                        <option value="draft">Draft (Unreleased)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 6: COMPILED SUMMARY */}
              {wizardStep === 6 && (
                <div className="space-y-4 animate-fade-in-sub text-slate-350">
                  <h5 className="font-bold text-white uppercase text-xs tracking-wider mb-2">Campaign Parameters Review</h5>
                  
                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-850 grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[10px] text-slate-500 font-bold uppercase">Coupon Code</p>
                      <span className="text-white font-mono font-bold tracking-wide uppercase text-sm">{formCode}</span>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 font-bold uppercase">Discount Rate</p>
                      <span className="text-white font-bold">
                        {formDiscountType === "percentage" ? `${formDiscountValue}%` : `₹${formDiscountValue}`} 
                        {formDiscountType === "percentage" && formMaxDiscount ? ` (Cap: ₹${formMaxDiscount})` : ""}
                      </span>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 font-bold uppercase">Target Portals</p>
                      <span className="text-white font-semibold">{formPortalRoles.join(", ") || "None selected"}</span>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 font-bold uppercase">Educational Groups</p>
                      <span className="text-white font-semibold">{formEducationGroups.join(", ") || "None selected"}</span>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 font-bold uppercase">Start Date</p>
                      <span className="text-white font-semibold">{new Date(formStartsAt).toLocaleString()}</span>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 font-bold uppercase">Expiration Date</p>
                      <span className="text-white font-semibold">{new Date(formEndsAt).toLocaleString()}</span>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 font-bold uppercase">Usage limits</p>
                      <span className="text-white font-semibold">Total cap: {formUsageLimit} | Limit per User: {formPerUserLimit}</span>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 font-bold uppercase">Publish State</p>
                      <span className="text-white font-bold capitalize">{formStatus}</span>
                    </div>
                  </div>
                </div>
              )}

            </div>

            {/* Footer Buttons */}
            <div className="p-4 border-t border-slate-850 bg-slate-950/40 flex items-center justify-between">
              <button
                type="button"
                onClick={prevStep}
                disabled={wizardStep === 1}
                className="px-4 py-2 border border-slate-850 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl font-bold transition disabled:opacity-40"
              >
                Back
              </button>
              
              {wizardStep === 6 ? (
                <button
                  type="button"
                  onClick={handleWizardSubmit}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" /> Publish Promotion
                </button>
              ) : (
                <button
                  type="button"
                  onClick={nextStep}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition flex items-center gap-1.5"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          COUPON QUICK VIEW SIDE-DRAWER PANEL
          ======================================================== */}
      {selectedDrawerCoupon && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-md bg-slate-950 border-l border-slate-800/80 h-full p-6 shadow-2xl flex flex-col text-xs text-slate-350">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-850">
              <div className="flex items-center gap-2">
                <Ticket className="w-4 h-4 text-amber-500 animate-pulse" />
                <h4 className="text-sm font-black uppercase text-white tracking-wider">Coupon Configuration Details</h4>
              </div>
              <button 
                onClick={() => setSelectedDrawerCoupon(null)}
                className="p-1 text-slate-500 hover:text-white rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Badge simulation mockup */}
            <div className="mt-6 p-6 rounded-2xl bg-gradient-to-br from-amber-500/10 to-orange-500/10 border border-amber-500/20 text-center relative overflow-hidden flex flex-col items-center justify-center space-y-2">
              <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-2xl"></div>
              <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black tracking-widest bg-amber-500 text-slate-950 uppercase border border-amber-450/40">
                PROMOTION CODE
              </span>
              <h3 className="font-mono text-lg font-black text-white uppercase tracking-widest my-1">
                {selectedDrawerCoupon.code}
              </h3>
              <p className="text-[11px] font-bold text-amber-400">
                {selectedDrawerCoupon.discount_type === "percentage" 
                  ? `${selectedDrawerCoupon.discount_value}% OFF DISCOUNT` 
                  : `₹${selectedDrawerCoupon.discount_value} FLAT REDUCTION`}
              </p>
              {selectedDrawerCoupon.max_discount && (
                <p className="text-[9px] text-slate-500">Up to ₹{selectedDrawerCoupon.max_discount} on plans</p>
              )}
            </div>

            {/* Parameter list */}
            <div className="mt-6 flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-1">
              <div className="space-y-1">
                <p className="text-[10px] text-slate-500 font-bold uppercase">System Identifier</p>
                <span className="text-slate-200 block font-mono bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-850">
                  {selectedDrawerCoupon.id}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-[10px] text-slate-500 font-bold uppercase">Portal Roles Restrictions</p>
                  <span className="text-slate-200 font-semibold">{selectedDrawerCoupon.portal_roles?.join(", ") || "No restrictions"}</span>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] text-slate-500 font-bold uppercase">Education Levels Target</p>
                  <span className="text-slate-200 font-semibold">{selectedDrawerCoupon.education_groups?.join(", ") || "No restrictions"}</span>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] text-slate-500 font-bold uppercase">Applicable User Categories</p>
                <span className="text-slate-200 font-semibold">{selectedDrawerCoupon.user_categories?.join(", ") || "No restrictions"}</span>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] text-slate-500 font-bold uppercase">Budget Redemption Tracker</p>
                <div className="flex items-center justify-between text-slate-200 font-semibold">
                  <span>Usage: {selectedDrawerCoupon.times_redeemed}</span>
                  {selectedDrawerCoupon.usage_limit && <span>Quota Cap: {selectedDrawerCoupon.usage_limit}</span>}
                </div>
              </div>

              {selectedDrawerCoupon.internal_notes && (
                <div className="space-y-1 bg-slate-900/60 p-3 rounded-xl border border-slate-850">
                  <p className="text-[10px] text-slate-500 font-bold uppercase flex items-center gap-1">
                    <Info className="w-3.5 h-3.5" /> Administration notes
                  </p>
                  <p className="text-slate-300 italic">{selectedDrawerCoupon.internal_notes}</p>
                </div>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="pt-4 border-t border-slate-850 flex items-center gap-2">
              <button
                onClick={() => { setSelectedDrawerCoupon(null); openEditWizard(selectedDrawerCoupon); }}
                className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-center transition"
              >
                Edit Parameters
              </button>
              <button
                onClick={() => { setSelectedDrawerCoupon(null); handleDelete(selectedDrawerCoupon.id); }}
                className="py-2 px-3 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/20 rounded-xl font-bold transition"
              >
                Delete
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
