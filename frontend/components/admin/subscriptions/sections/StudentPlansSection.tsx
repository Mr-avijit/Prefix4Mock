// frontend/components/admin/subscriptions/sections/StudentPlansSection.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  GraduationCap,
  Plus,
  Search,
  RefreshCw,
  Archive,
  Edit,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Filter,
  Star,
  Sparkles,
  LayoutGrid,
  Table as TableIcon,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import toast from "react-hot-toast";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";
import {
  SubscriptionPlan,
  CreateSubscriptionPlanInput,
  UpdateSubscriptionPlanInput,
} from "@/types/admin-subscription";
import SubscriptionPlanWizard from "../wizard/SubscriptionPlanWizard";
import ArchivePlanModal from "../modals/ArchivePlanModal";

export default function StudentPlansSection() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters & Views
  const [searchQuery, setSearchQuery] = useState("");
  const [trackFilter, setTrackFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [showMatrix, setShowMatrix] = useState(false);

  // Modal State
  const [showWizard, setShowWizard] = useState(false);
  const [planToEdit, setPlanToEdit] = useState<SubscriptionPlan | null>(null);
  const [planToArchive, setPlanToArchive] = useState<SubscriptionPlan | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadPlans = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    try {
      const data = await AdminSubscriptionApiService.listSubscriptionPlans({
        visibility_type: "student",
        status: statusFilter !== "all" ? statusFilter : undefined,
        include_archived: includeArchived,
      });
      // Also include "both" if present
      const bothPlans = await AdminSubscriptionApiService.listSubscriptionPlans({
        visibility_type: "both",
        status: statusFilter !== "all" ? statusFilter : undefined,
        include_archived: includeArchived,
      });
      const combined = [...data, ...bothPlans];
      // Deduplicate by ID
      const unique = Array.from(new Map(combined.map((p) => [p.id, p])).values());
      setPlans(unique);
    } catch (err: any) {
      toast.error("Failed to load student plans: " + (err.message || err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPlans();
  }, [statusFilter, includeArchived]);

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
    toast.success(`Plan code ${code} copied to clipboard`);
  };

  const handleSavePlan = async (
    data: CreateSubscriptionPlanInput | UpdateSubscriptionPlanInput
  ) => {
    if (planToEdit) {
      await AdminSubscriptionApiService.updateSubscriptionPlan(planToEdit.id, data as UpdateSubscriptionPlanInput);
    } else {
      await AdminSubscriptionApiService.createSubscriptionPlan(data as CreateSubscriptionPlanInput);
    }
    await loadPlans(true);
  };

  const handleConfirmArchive = async (reason?: string) => {
    if (!planToArchive) return;
    setIsArchiving(true);
    try {
      await AdminSubscriptionApiService.archiveSubscriptionPlan(planToArchive.id, reason);
      toast.success(`Plan '${planToArchive.name}' safely archived.`);
      setPlanToArchive(null);
      await loadPlans(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to archive plan.");
    } finally {
      setIsArchiving(false);
    }
  };

  // Filtered plans
  const filteredPlans = plans.filter((p) => {
    const query = searchQuery.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(query) ||
      p.code.toLowerCase().includes(query) ||
      (p.description && p.description.toLowerCase().includes(query));

    const category = (p.permissions as any)?.category || "";
    const matchesTrack =
      trackFilter === "all" ||
      category === trackFilter ||
      (trackFilter === "foundation" && p.name.toLowerCase().includes("foundation")) ||
      (trackFilter === "madhyamik" && p.name.toLowerCase().includes("madhyamik")) ||
      (trackFilter === "higher_secondary" &&
        (p.name.toLowerCase().includes("higher secondary") || p.name.toLowerCase().includes("hs")));

    return matchesSearch && matchesTrack;
  });

  return (
    <div className="space-y-6">
      {/* SECTION HEADER & ACTIONS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-2.5 py-0.5 rounded-full border border-indigo-500/20">
              Module 4
            </span>
            <span className="text-xs text-muted-foreground font-mono">School & Board Tiers</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-indigo-500" />
            <span>Student Subscription Plans</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
            Configure Foundation (Class 1-4), Madhyamik Prep (Class 5-10), and Higher Secondary (Class 11-12) subscription plans, pricing tenures, and storefront badges.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadPlans(true)}
            disabled={loading || refreshing}
            className="p-2.5 rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground transition-all cursor-pointer hover:bg-muted"
            title="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => {
              setPlanToEdit(null);
              setShowWizard(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-md hover:shadow-indigo-500/25 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Student Plan</span>
          </button>
        </div>
      </div>

      {/* TRACK TABS & FILTER BAR */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Track Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: "all", label: "All Student Plans" },
            { id: "foundation", label: "Foundation (Class 1-4)" },
            { id: "madhyamik", label: "Madhyamik Prep (Class 5-10)" },
            { id: "higher_secondary", label: "Higher Secondary (Class 11-12)" },
          ].map((track) => (
            <button
              key={track.id}
              type="button"
              onClick={() => setTrackFilter(track.id)}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                trackFilter === track.id
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-muted/70 text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {track.label}
            </button>
          ))}
        </div>

        {/* View Toggles & Search */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search plans..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-xl bg-card border border-border text-foreground w-44 sm:w-56 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          <button
            type="button"
            onClick={() => setViewMode(viewMode === "grid" ? "table" : "grid")}
            className="p-2 rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground transition-all cursor-pointer"
            title={viewMode === "grid" ? "Switch to table view" : "Switch to grid view"}
          >
            {viewMode === "grid" ? <TableIcon className="w-4 h-4" /> : <LayoutGrid className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowMatrix(!showMatrix)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
              showMatrix
                ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30"
                : "bg-card border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>Feature Matrix</span>
            {showMatrix ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* FEATURE COMPARISON MATRIX ACCORDION */}
      {showMatrix && (
        <div className="p-5 rounded-2xl border border-purple-500/30 bg-card shadow-lg animate-in fade-in duration-200 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-foreground">Student Feature Comparison Matrix</h3>
              <p className="text-xs text-muted-foreground">
                Public storefront reference matrix comparing duration entitlements (1m, 3m, 6m, 12m).
              </p>
            </div>
            <span className="text-[10px] font-black uppercase tracking-wider bg-purple-500/15 text-purple-600 dark:text-purple-400 px-2 py-0.5 rounded-full">
              Live Storefront Alignment
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-muted/60 border-b border-border text-muted-foreground font-bold">
                  <th className="py-2.5 px-4">Feature / Entitlement</th>
                  <th className="py-2.5 px-3 text-center">1 Month (₹199)</th>
                  <th className="py-2.5 px-3 text-center">3 Months (₹299)</th>
                  <th className="py-2.5 px-3 text-center">6 Months (₹399)</th>
                  <th className="py-2.5 px-3 text-center bg-purple-500/10 text-purple-700 dark:text-purple-300 font-extrabold">
                    12 Months (₹499) ⭐
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[
                  { name: "Unlimited Mock Tests", val: [true, true, true, true] },
                  { name: "Chapter Tests & Practice", val: [true, true, true, true] },
                  { name: "Subject Tests", val: [true, true, true, true] },
                  { name: "Previous Year Questions", val: [false, true, true, true] },
                  { name: "AI Analytics & Rank Prediction", val: [false, false, true, true] },
                  { name: "Performance Dashboard", val: [true, true, true, true] },
                  { name: "Mobile & Desktop Access", val: [true, true, true, true] },
                  { name: "Priority Support & Certificates", val: [false, false, false, true] },
                ].map((row) => (
                  <tr key={row.name} className="hover:bg-muted/30">
                    <td className="py-2.5 px-4 font-semibold text-foreground">{row.name}</td>
                    {row.val.map((v, i) => (
                      <td
                        key={i}
                        className={`py-2.5 px-3 text-center ${
                          i === 3 ? "bg-purple-500/5 font-bold" : ""
                        }`}
                      >
                        {v ? (
                          <span className="inline-block text-emerald-500 font-bold">✓</span>
                        ) : (
                          <span className="text-muted-foreground/40 font-mono">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PLANS DISPLAY */}
      {loading ? (
        <div className="p-12 text-center text-xs text-muted-foreground animate-pulse">
          Loading student plans...
        </div>
      ) : filteredPlans.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-border rounded-2xl space-y-3 bg-card">
          <GraduationCap className="w-10 h-10 text-muted-foreground mx-auto" />
          <h3 className="text-sm font-bold text-foreground">No Student Plans Found</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            No student plans matched your current filters. Click "New Student Plan" to author one with the plan wizard.
          </p>
          <button
            type="button"
            onClick={() => {
              setPlanToEdit(null);
              setShowWizard(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-primary text-white hover:bg-primary/90 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Student Plan</span>
          </button>
        </div>
      ) : viewMode === "grid" ? (
        /* GRID CARD VIEW (Matching Storefront Style) */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPlans.map((plan) => {
            const isRec = plan.isRecommended;
            const badge = (plan.permissions as any)?.badge;
            const rate = (plan.permissions as any)?.rate || `₹${Math.round(plan.price / (plan.durationDays / 30))}/month`;
            const features = (plan.permissions as any)?.features || [];

            return (
              <div
                key={plan.id}
                className={`relative rounded-2xl p-5 border transition-all duration-300 flex flex-col justify-between ${
                  isRec
                    ? "bg-card border-2 border-purple-500/80 shadow-xl shadow-purple-500/10 ring-2 ring-purple-500/10"
                    : "bg-card border-border hover:border-border/80 shadow-xs"
                }`}
              >
                {/* Header */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                      {plan.durationDays} Days ({Math.round(plan.durationDays / 30)}M)
                    </span>
                    {badge && (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-xs">
                        {badge}
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-extrabold text-foreground">{plan.name}</h3>
                  <div className="flex items-center gap-1 mt-1 text-[11px] font-mono text-muted-foreground">
                    <span>{plan.code}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(plan.code)}
                      className="p-1 hover:text-foreground transition-colors cursor-pointer"
                      title="Copy code"
                    >
                      {copiedCode === plan.code ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2 line-clamp-2">
                    {plan.description || "Comprehensive syllabus coverage and evaluations."}
                  </p>
                </div>

                {/* Price Display */}
                <div className="my-4 pt-3 border-t border-border">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-black text-foreground">₹{plan.price}</span>
                    <span className="text-[11px] text-muted-foreground">
                      / {plan.durationDays >= 365 ? "year" : `${plan.durationDays} days`}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                    {rate}
                  </div>
                </div>

                {/* Feature snippets */}
                <div className="space-y-1.5 mb-4 text-xs text-muted-foreground">
                  {features.slice(0, 3).map((f: string, i: number) => (
                    <div key={i} className="flex items-center gap-1.5 truncate">
                      <span className="text-emerald-500 font-bold text-[10px]">✓</span>
                      <span className="truncate">{f}</span>
                    </div>
                  ))}
                  {features.length > 3 && (
                    <div className="text-[10px] text-muted-foreground/80 pl-3">
                      + {features.length - 3} more capabilities
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className="flex items-center gap-2 pt-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => {
                      setPlanToEdit(plan);
                      setShowWizard(true);
                    }}
                    className="flex-1 py-1.5 px-3 rounded-xl border border-border bg-muted/50 hover:bg-muted text-xs font-bold text-foreground transition-all flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Edit Tier</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPlanToArchive(plan)}
                    className="p-1.5 rounded-xl border border-border hover:bg-red-500/10 hover:text-red-600 text-muted-foreground transition-all cursor-pointer"
                    title="Soft-archive plan"
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE VIEW */
        <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-muted/50 border-b border-border text-muted-foreground font-bold">
                  <th className="py-3 px-4">Plan Name & Code</th>
                  <th className="py-3 px-4">Price</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Subscribers</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredPlans.map((plan) => (
                  <tr key={plan.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-foreground">{plan.name}</div>
                      <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                        <span>{plan.code}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(plan.code)}
                          className="hover:text-foreground cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-bold text-foreground">
                      ₹{plan.price} {plan.currency}
                    </td>
                    <td className="py-3 px-4 text-muted-foreground">
                      {plan.durationDays} Days
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-foreground">
                      {plan.activeSubscribersCount ?? 0}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 capitalize">
                        {plan.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPlanToEdit(plan);
                          setShowWizard(true);
                        }}
                        className="p-1.5 rounded-lg border border-border hover:bg-muted text-foreground transition-colors cursor-pointer"
                        title="Edit plan"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlanToArchive(plan)}
                        className="p-1.5 rounded-lg border border-border hover:bg-red-500/10 hover:text-red-500 text-muted-foreground transition-colors cursor-pointer"
                        title="Archive plan"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PLAN WIZARD MODAL */}
      {showWizard && (
        <SubscriptionPlanWizard
          initialAudience="student"
          planToEdit={planToEdit}
          isOpen={showWizard}
          onClose={() => {
            setShowWizard(false);
            setPlanToEdit(null);
          }}
          onSave={handleSavePlan}
        />
      )}

      {/* ARCHIVE CONFIRMATION MODAL */}
      {planToArchive && (
        <ArchivePlanModal
          plan={planToArchive}
          isOpen={Boolean(planToArchive)}
          isArchiving={isArchiving}
          onClose={() => setPlanToArchive(null)}
          onConfirm={handleConfirmArchive}
        />
      )}
    </div>
  );
}

