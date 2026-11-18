// frontend/components/admin/subscriptions/sections/ExpertPlansSection.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  Briefcase,
  Plus,
  Search,
  RefreshCw,
  Archive,
  Edit,
  Shield,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  AlertTriangle,
  FileSpreadsheet,
  Monitor,
  PenTool,
  Lock,
  LayoutGrid,
  Table as TableIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";
import {
  SubscriptionPlan,
  CreateSubscriptionPlanInput,
  UpdateSubscriptionPlanInput,
  ExpertPlanPermissions,
} from "@/types/admin-subscription";
import SubscriptionPlanWizard from "../wizard/SubscriptionPlanWizard";
import ArchivePlanModal from "../modals/ArchivePlanModal";

export default function ExpertPlansSection() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");

  // Modals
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
        visibility_type: "expert",
        status: statusFilter !== "all" ? statusFilter : undefined,
        include_archived: includeArchived,
      });
      setPlans(data);
    } catch (err: any) {
      toast.error("Failed to load expert plans: " + (err.message || err));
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
      await AdminSubscriptionApiService.updateSubscriptionPlan(
        planToEdit.id,
        data as UpdateSubscriptionPlanInput
      );
    } else {
      await AdminSubscriptionApiService.createSubscriptionPlan(
        data as CreateSubscriptionPlanInput
      );
    }
    await loadPlans(true);
  };

  const handleConfirmArchive = async (reason?: string) => {
    if (!planToArchive) return;
    setIsArchiving(true);
    try {
      await AdminSubscriptionApiService.archiveSubscriptionPlan(
        planToArchive.id,
        reason
      );
      toast.success(`Expert plan '${planToArchive.name}' safely archived.`);
      setPlanToArchive(null);
      await loadPlans(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to archive plan.");
    } finally {
      setIsArchiving(false);
    }
  };

  const filteredPlans = plans.filter((p) => {
    const query = searchQuery.toLowerCase();
    return (
      p.name.toLowerCase().includes(query) ||
      p.code.toLowerCase().includes(query) ||
      (p.description && p.description.toLowerCase().includes(query))
    );
  });

  return (
    <div className="space-y-6">
      {/* SECTION HEADER & GOVERNANCE BANNER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
              Module 6
            </span>
            <span className="text-xs text-muted-foreground font-mono">Faculty & Creator Subscriptions</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight flex items-center gap-2">
            <Briefcase className="w-6 h-6 text-emerald-500" />
            <span>Expert Subscription Management</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
            Orchestrate paid faculty tiers, mock quotas, question limits, solution authoring rights, live control room access, and gradebook export entitlements.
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
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-md hover:shadow-emerald-500/25 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Expert Plan</span>
          </button>
        </div>
      </div>

      {/* POLICY STATS & RULES BANNER */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border border-border bg-card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Paid-Only Enforcement
            </div>
            <div className="text-xs font-semibold text-foreground">
              Zero Free Trial • Strictly Paid
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Permissions Schema
            </div>
            <div className="text-xs font-semibold text-foreground">
              Zod Validated (-1 = Unlimited)
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
              Total Active Faculty Tiers
            </div>
            <div className="text-xs font-semibold text-foreground">
              {plans.filter((p) => p.status === "active").length} Active Plans Configured
            </div>
          </div>
        </div>
      </div>

      {/* SEARCH & CONTROLS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search expert plans..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-xl bg-card border border-border text-foreground w-48 sm:w-64 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl bg-card border border-border text-foreground cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
            <option value="archived">Archived Only</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === "table" ? "grid" : "table")}
            className="p-2 rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground transition-all cursor-pointer"
            title={viewMode === "table" ? "Switch to grid view" : "Switch to table view"}
          >
            {viewMode === "table" ? <LayoutGrid className="w-4 h-4" /> : <TableIcon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* PLANS LISTING */}
      {loading ? (
        <div className="p-12 text-center text-xs text-muted-foreground animate-pulse">
          Loading expert plans...
        </div>
      ) : filteredPlans.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-border rounded-2xl space-y-3 bg-card">
          <Briefcase className="w-10 h-10 text-muted-foreground mx-auto" />
          <h3 className="text-sm font-bold text-foreground">No Expert Plans Found</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            No expert subscription plans found. Click "New Expert Plan" to author a paid faculty plan.
          </p>
          <button
            type="button"
            onClick={() => {
              setPlanToEdit(null);
              setShowWizard(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Expert Plan</span>
          </button>
        </div>
      ) : viewMode === "table" ? (
        /* TABLE VIEW WITH PERMISSIONS COLUMNS */
        <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-muted/50 border-b border-border text-muted-foreground font-bold">
                  <th className="py-3 px-4">Plan Name & Code</th>
                  <th className="py-3 px-3">Price / Term</th>
                  <th className="py-3 px-3">Monthly Mocks</th>
                  <th className="py-3 px-3">Max Q/Mock</th>
                  <th className="py-3 px-3">Solution Auth</th>
                  <th className="py-3 px-3">Control Room</th>
                  <th className="py-3 px-3">Analytics</th>
                  <th className="py-3 px-3">Exam Types</th>
                  <th className="py-3 px-3">Subscribers</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredPlans.map((plan) => {
                  const perm = (plan.permissions || {}) as ExpertPlanPermissions;
                  const mockQuota = perm.max_mocks_per_month;
                  const isUnlimited = mockQuota === -1;
                  const types = perm.allowed_mock_types || [];

                  return (
                    <tr key={plan.id} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-foreground flex items-center gap-1.5">
                          <span>{plan.name}</span>
                          {plan.isRecommended && (
                            <span className="text-[9px] bg-amber-500/10 text-amber-600 dark:text-amber-400 px-1.5 py-0.5 rounded-full font-bold">
                              Rec
                            </span>
                          )}
                        </div>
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

                      <td className="py-3 px-3 font-semibold text-foreground">
                        <div>₹{plan.price}</div>
                        <div className="text-[10px] text-muted-foreground">{plan.durationDays}D</div>
                      </td>

                      <td className="py-3 px-3">
                        {isUnlimited ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            Unlimited ∞
                          </span>
                        ) : (
                          <span className="font-mono font-bold text-foreground">
                            {mockQuota ?? "—"} / mo
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 font-mono font-semibold text-foreground">
                        {perm.max_questions_per_mock ?? 100}
                      </td>

                      <td className="py-3 px-3">
                        {perm.can_author_solutions ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                            <Check className="w-3.5 h-3.5" /> Yes
                          </span>
                        ) : (
                          <span className="text-muted-foreground font-mono">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        {perm.can_access_control_room ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                            <Check className="w-3.5 h-3.5" /> Yes
                          </span>
                        ) : (
                          <span className="text-muted-foreground font-mono">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        {perm.can_export_analytics ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                            <Check className="w-3.5 h-3.5" /> Yes
                          </span>
                        ) : (
                          <span className="text-muted-foreground font-mono">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1 max-w-[120px]">
                          {types.slice(0, 2).map((t: string) => (
                            <span
                              key={t}
                              className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-muted text-muted-foreground uppercase"
                            >
                              {t}
                            </span>
                          ))}
                          {types.length > 2 && (
                            <span className="text-[9px] text-muted-foreground font-mono">
                              +{types.length - 2}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono font-bold text-foreground">
                        {plan.activeSubscribersCount ?? 0}
                      </td>

                      <td className="py-3 px-4 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPlanToEdit(plan);
                            setShowWizard(true);
                          }}
                          className="p-1.5 rounded-lg border border-border hover:bg-muted text-foreground transition-colors cursor-pointer"
                          title="Edit expert plan"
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* GRID VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPlans.map((plan) => {
            const perm = (plan.permissions || {}) as ExpertPlanPermissions;
            const isUnlimited = perm.max_mocks_per_month === -1;

            return (
              <div
                key={plan.id}
                className="relative rounded-2xl p-5 border border-border bg-card shadow-xs flex flex-col justify-between hover:border-border/80 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      Expert Suite • {plan.durationDays}D
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-muted text-muted-foreground capitalize">
                      {plan.status}
                    </span>
                  </div>

                  <h3 className="text-base font-extrabold text-foreground">{plan.name}</h3>
                  <div className="text-[11px] font-mono text-muted-foreground mt-0.5 flex items-center gap-1">
                    <span>{plan.code}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(plan.code)}
                      className="hover:text-foreground cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="my-3 pt-2.5 border-t border-border flex items-baseline gap-1">
                    <span className="text-2xl font-black text-foreground">₹{plan.price}</span>
                    <span className="text-xs text-muted-foreground">/ {plan.durationDays} days</span>
                  </div>

                  {/* Permissions Checklist */}
                  <div className="space-y-1.5 text-xs text-muted-foreground py-2 border-t border-border">
                    <div className="flex items-center justify-between">
                      <span>Mock Tests Quota:</span>
                      <strong className="text-foreground">
                        {isUnlimited ? "Unlimited (-1)" : `${perm.max_mocks_per_month}/mo`}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Max Questions / Mock:</span>
                      <strong className="text-foreground">{perm.max_questions_per_mock ?? 100}</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Control Room Access:</span>
                      <strong className="text-foreground">
                        {perm.can_access_control_room ? "Granted" : "Denied"}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Analytics Export:</span>
                      <strong className="text-foreground">
                        {perm.can_export_analytics ? "Granted" : "Denied"}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-border mt-3">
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
      )}

      {/* WIZARD MODAL */}
      {showWizard && (
        <SubscriptionPlanWizard
          initialAudience="expert"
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

