// frontend/components/admin/subscriptions/sections/AspirantPlansSection.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  Trophy,
  Plus,
  Search,
  RefreshCw,
  Archive,
  Edit,
  Copy,
  Check,
  Sparkles,
  LayoutGrid,
  Table as TableIcon,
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

export default function AspirantPlansSection() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters & Views
  const [searchQuery, setSearchQuery] = useState("");
  const [examCategory, setExamCategory] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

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
        visibility_type: "aspirant",
        status: statusFilter !== "all" ? statusFilter : undefined,
        include_archived: includeArchived,
      });
      const bothPlans = await AdminSubscriptionApiService.listSubscriptionPlans({
        visibility_type: "both",
        status: statusFilter !== "all" ? statusFilter : undefined,
        include_archived: includeArchived,
      });
      const combined = [...data, ...bothPlans];
      const unique = Array.from(new Map(combined.map((p) => [p.id, p])).values());
      setPlans(unique);
    } catch (err: any) {
      toast.error("Failed to load aspirant plans: " + (err.message || err));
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
    const matchesCategory =
      examCategory === "all" ||
      category === examCategory ||
      (examCategory === "all_in_one" && (p.name.toLowerCase().includes("pass") || p.name.toLowerCase().includes("all-in-one"))) ||
      (examCategory === "wbcs" && p.name.toLowerCase().includes("wbcs")) ||
      (examCategory === "police" && p.name.toLowerCase().includes("police")) ||
      (examCategory === "railway" && p.name.toLowerCase().includes("railway")) ||
      (examCategory === "ssc" && p.name.toLowerCase().includes("ssc")) ||
      (examCategory === "banking" && p.name.toLowerCase().includes("bank"));

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-6">
      {/* SECTION HEADER & ACTIONS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-black uppercase tracking-wider bg-purple-500/10 text-purple-600 dark:text-purple-400 px-2.5 py-0.5 rounded-full border border-purple-500/20">
              Module 5
            </span>
            <span className="text-xs text-muted-foreground font-mono">Government & Competitive</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight flex items-center gap-2">
            <Trophy className="w-6 h-6 text-purple-500" />
            <span>Aspirant Subscription Plans</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
            Orchestrate All-in-One passes and competitive exam tiers (WBCS, WB Police, Railway RRB, SSC, Banking, TET, and Food SI) with custom tenures and storefront badges.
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
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white transition-all shadow-md hover:shadow-purple-500/25 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Aspirant Plan</span>
          </button>
        </div>
      </div>

      {/* SUPPORTED EXAMS PILL BANNER */}
      <div className="p-4 rounded-2xl border border-border bg-muted/20 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-bold text-muted-foreground uppercase text-[10px] tracking-wider mr-1">
          Catalog Coverage:
        </span>
        {[
          { label: "WBCS", emoji: "🏛" },
          { label: "WB Police", emoji: "👮" },
          { label: "Railway", emoji: "🚂" },
          { label: "SSC", emoji: "📚" },
          { label: "Banking", emoji: "🏦" },
          { label: "PSC", emoji: "📝" },
          { label: "Primary TET", emoji: "🎓" },
          { label: "Food SI", emoji: "🥣" },
          { label: "Clerkship", emoji: "📄" },
        ].map((item) => (
          <span
            key={item.label}
            className="px-2.5 py-1 rounded-full text-xs font-semibold bg-card border border-border text-foreground shadow-xs inline-flex items-center gap-1"
          >
            {item.emoji} {item.label}
          </span>
        ))}
      </div>

      {/* FILTER BAR & VIEW TOGGLE */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Categories */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: "all", label: "All Aspirant Plans" },
            { id: "all_in_one", label: "All-in-One Pass" },
            { id: "wbcs", label: "WBCS / Civil" },
            { id: "police", label: "Police & SI" },
            { id: "railway", label: "Railway RRB" },
            { id: "ssc", label: "SSC CGL" },
            { id: "banking", label: "Banking" },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setExamCategory(cat.id)}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                examCategory === cat.id
                  ? "bg-purple-600 text-white shadow-xs"
                  : "bg-muted/70 text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Search & Mode */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search plans..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-xl bg-card border border-border text-foreground w-44 sm:w-56 focus:outline-none focus:ring-2 focus:ring-purple-500/40"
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
        </div>
      </div>

      {/* PLANS DISPLAY */}
      {loading ? (
        <div className="p-12 text-center text-xs text-muted-foreground animate-pulse">
          Loading aspirant plans...
        </div>
      ) : filteredPlans.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-border rounded-2xl space-y-3 bg-card">
          <Trophy className="w-10 h-10 text-muted-foreground mx-auto" />
          <h3 className="text-sm font-bold text-foreground">No Aspirant Plans Found</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            No competitive exam plans matched your search. Click "New Aspirant Plan" to create one.
          </p>
          <button
            type="button"
            onClick={() => {
              setPlanToEdit(null);
              setShowWizard(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-purple-600 text-white hover:bg-purple-700 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Aspirant Plan</span>
          </button>
        </div>
      ) : viewMode === "grid" ? (
        /* GRID CARD VIEW (Matching Aspirant Card Style from Pricing.tsx) */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPlans.map((plan) => {
            const isRec = plan.isRecommended;
            const badge = (plan.permissions as any)?.badge || "Limited Time Offer";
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
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                      {plan.durationDays} Days ({Math.round(plan.durationDays / 30)}M)
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-xs">
                      {badge}
                    </span>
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
                    {plan.description || "Unlimited access to all competitive exam mocks and full AI analytics."}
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
                  <div className="text-xs font-bold text-purple-600 dark:text-purple-400 mt-0.5">
                    {rate}
                  </div>
                </div>

                {/* Features */}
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

                {/* Actions */}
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
          initialAudience="aspirant"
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

