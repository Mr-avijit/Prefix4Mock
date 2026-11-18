// frontend/components/admin/subscriptions/sections/SubscriptionPlansSection.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  CreditCard,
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
  Users,
  Shield,
  Star,
  Sparkles,
} from "lucide-react";
import toast from "react-hot-toast";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";
import {
  SubscriptionPlan,
  CreateSubscriptionPlanInput,
  UpdateSubscriptionPlanInput,
  VisibilityType,
  PlanStatus,
} from "@/types/admin-subscription";
import PlanFormModal from "../modals/PlanFormModal";
import ArchivePlanModal from "../modals/ArchivePlanModal";

export default function SubscriptionPlansSection() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [includeArchived, setIncludeArchived] = useState(false);

  // Modal State
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [planToEdit, setPlanToEdit] = useState<SubscriptionPlan | null>(null);
  const [planToArchive, setPlanToArchive] = useState<SubscriptionPlan | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadPlans = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    try {
      const data = await AdminSubscriptionApiService.listSubscriptionPlans({
        visibility_type: roleFilter !== "all" ? roleFilter : undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
        include_archived: includeArchived,
      });
      setPlans(data);
    } catch (err: any) {
      console.error("[SubscriptionPlansSection] Load error:", err);
      toast.error(err?.message || "Failed to load subscription plans.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPlans();
  }, [roleFilter, statusFilter, includeArchived]);

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1500);
  };

  const handleSavePlan = async (payload: any) => {
    setIsSaving(true);
    try {
      if (planToEdit) {
        await AdminSubscriptionApiService.updateSubscriptionPlan(planToEdit.id, payload);
        toast.success(`Plan '${payload.name || planToEdit.name}' updated successfully!`);
      } else {
        await AdminSubscriptionApiService.createSubscriptionPlan(payload);
        toast.success(`Plan '${payload.name}' created successfully!`);
      }
      setShowPlanModal(false);
      setPlanToEdit(null);
      await loadPlans(true);
    } catch (err: any) {
      console.error("[SubscriptionPlansSection] Save error:", err);
      toast.error(err?.message || "Failed to save subscription plan.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (plan: SubscriptionPlan) => {
    const nextStatus: PlanStatus = plan.status === "active" ? "inactive" : "active";
    try {
      await AdminSubscriptionApiService.toggleSubscriptionPlanStatus(plan.id, nextStatus);
      toast.success(`Plan '${plan.name}' is now ${nextStatus}`);
      await loadPlans(true);
    } catch (err: any) {
      console.error("[SubscriptionPlansSection] Toggle status error:", err);
      toast.error(err?.message || "Failed to update plan status.");
    }
  };

  const handleConfirmArchive = async () => {
    if (!planToArchive) return;
    setIsArchiving(true);
    try {
      await AdminSubscriptionApiService.toggleSubscriptionPlanStatus(planToArchive.id, "archived");
      toast.success(`Plan '${planToArchive.name}' archived without deleting subscriber history.`);
      setPlanToArchive(null);
      await loadPlans(true);
    } catch (err: any) {
      console.error("[SubscriptionPlansSection] Archive error:", err);
      toast.error(err?.message || "Failed to archive subscription plan.");
    } finally {
      setIsArchiving(false);
    }
  };

  const filteredPlans = plans.filter((p) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Filter and Actions Bar */}
      <div className="bg-card border border-border rounded-2xl p-4 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        {/* Search & Selectors */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search plan name or code..."
              className="w-full pl-9 pr-3.5 py-1.5 text-xs rounded-xl border border-border bg-background text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary/40"
            />
          </div>

          {/* Role Filter */}
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-border bg-background text-foreground text-xs focus:outline-hidden focus:ring-2 focus:ring-primary/40"
          >
            <option value="all">All Roles</option>
            <option value="student">Student</option>
            <option value="aspirant">Aspirant</option>
            <option value="both">Both (Student & Aspirant)</option>
            <option value="expert">Expert Faculty</option>
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-border bg-background text-foreground text-xs focus:outline-hidden focus:ring-2 focus:ring-primary/40"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </select>

          {/* Include Archived Checkbox */}
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="rounded border-border w-3.5 h-3.5 text-primary focus:ring-primary"
            />
            <span>Include Archived</span>
          </label>
        </div>

        {/* Buttons */}
        <div className="flex items-center gap-2 self-end md:self-auto">
          <button
            onClick={() => loadPlans(true)}
            disabled={refreshing}
            className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors text-xs flex items-center gap-1.5"
            title="Refresh plans"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={() => {
              setPlanToEdit(null);
              setShowPlanModal(true);
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-all flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Create Subscription Plan
          </button>
        </div>
      </div>

      {/* Plans Table */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 bg-muted/40 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredPlans.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <CreditCard className="w-8 h-8 text-muted-foreground mx-auto" />
            <h4 className="text-sm font-bold text-foreground">No Subscription Plans Found</h4>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              No subscription plans match your current filters. Click "Create Subscription Plan" to add a new tier.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted/50 border-b border-border font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-3 px-4">Plan Name & Code</th>
                  <th className="py-3 px-4">Target Role</th>
                  <th className="py-3 px-4">Price & Duration</th>
                  <th className="py-3 px-4">Visibility</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Subscribers</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredPlans.map((plan) => (
                  <tr
                    key={plan.id}
                    className={`hover:bg-muted/30 transition-colors ${
                      plan.status === "archived" ? "opacity-60 bg-muted/10" : ""
                    }`}
                  >
                    {/* Name & Code */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: plan.accentColor || "#8b5cf6" }}
                          />
                          <span className="font-bold text-foreground text-sm">
                            {plan.name}
                          </span>
                          {plan.isPopular && (
                            <span className="text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold px-1.5 py-0.2 rounded flex items-center gap-0.5">
                              <Star className="w-2.5 h-2.5 fill-current" />
                              Popular
                            </span>
                          )}
                          {plan.isRecommended && (
                            <span className="text-[10px] bg-purple-500/10 text-purple-600 dark:text-purple-400 font-bold px-1.5 py-0.2 rounded flex items-center gap-0.5">
                              <Sparkles className="w-2.5 h-2.5" />
                              Recommended
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 font-mono text-muted-foreground text-[11px]">
                          <span>{plan.code}</span>
                          <button
                            type="button"
                            onClick={() => copyCode(plan.code)}
                            title="Copy plan code"
                            className="hover:text-foreground"
                          >
                            {copiedCode === plan.code ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td className="py-3.5 px-4">
                      <span
                        className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full capitalize ${
                          plan.visibilityType === "student"
                            ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                            : plan.visibilityType === "aspirant"
                            ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            : plan.visibilityType === "expert"
                            ? "bg-purple-500/10 text-purple-600 dark:text-purple-400"
                            : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {plan.visibilityType}
                      </span>
                    </td>

                    {/* Price & Duration */}
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col">
                        <span className="font-bold text-foreground">
                          ₹{plan.price}
                        </span>
                        <span className="text-[11px] text-muted-foreground font-mono">
                          {plan.durationDays} days
                        </span>
                      </div>
                    </td>

                    {/* Visibility */}
                    <td className="py-3.5 px-4">
                      <span className="text-[11px] font-mono capitalize text-muted-foreground">
                        {plan.visibility}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      <span
                        className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                          plan.status === "active"
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : plan.status === "inactive"
                            ? "bg-muted text-muted-foreground"
                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {plan.status}
                      </span>
                    </td>

                    {/* Subscribers */}
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 font-mono text-muted-foreground">
                        <Users className="w-3.5 h-3.5" />
                        {plan.activeSubscribersCount ?? 0}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Toggle Active/Inactive */}
                        {plan.status !== "archived" && (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(plan)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-foreground bg-muted hover:bg-muted/80 rounded-lg transition-colors"
                          >
                            {plan.status === "active" ? "Deactivate" : "Activate"}
                          </button>
                        )}

                        {/* Edit */}
                        <button
                          type="button"
                          onClick={() => {
                            setPlanToEdit(plan);
                            setShowPlanModal(true);
                          }}
                          className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                          title="Edit Plan"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>

                        {/* Archive */}
                        {plan.status !== "archived" && (
                          <button
                            type="button"
                            onClick={() => setPlanToArchive(plan)}
                            className="p-1.5 text-muted-foreground hover:text-amber-600 hover:bg-amber-500/10 rounded-lg transition-colors"
                            title="Soft Archive Plan"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Plan Form Modal */}
      <PlanFormModal
        isOpen={showPlanModal}
        onClose={() => {
          setShowPlanModal(false);
          setPlanToEdit(null);
        }}
        onSave={handleSavePlan}
        isSaving={isSaving}
        planToEdit={planToEdit}
      />

      {/* Archive Confirmation Modal */}
      <ArchivePlanModal
        isOpen={!!planToArchive}
        onClose={() => setPlanToArchive(null)}
        onConfirm={handleConfirmArchive}
        isArchiving={isArchiving}
        plan={planToArchive}
      />
    </div>
  );
}

