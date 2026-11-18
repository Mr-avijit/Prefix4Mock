// frontend/components/admin/subscriptions/sections/ExpertPermissionsSection.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  Shield,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Plus,
  RefreshCw,
  Info,
  Lock,
  Edit,
  SlidersHorizontal,
} from "lucide-react";
import toast from "react-hot-toast";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";
import { SubscriptionPlan, ExpertPlanPermissions } from "@/types/admin-subscription";
import PlanFormModal from "../modals/PlanFormModal";

const PERMISSION_DEFINITIONS = [
  {
    key: "can_author_solutions",
    title: "Solution Authoring",
    desc: "Grants access to author comprehensive solutions, step-by-step explanations, and diagrams in the Expert Studio.",
    defaultSafe: "False (Deny by default)",
  },
  {
    key: "can_access_control_room",
    title: "Live Exam Control Room",
    desc: "Permits monitoring in-progress live sessions, live student telemetry, proctoring alerts, and entry keys.",
    defaultSafe: "False (Deny by default)",
  },
  {
    key: "can_export_analytics",
    title: "Analytics Export",
    desc: "Enables downloading bulk session analytics, question discrimination indices, and student score CSVs.",
    defaultSafe: "False (Deny by default)",
  },
];

export default function ExpertPermissionsSection() {
  const [expertPlans, setExpertPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [planToEdit, setPlanToEdit] = useState<SubscriptionPlan | null>(null);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const loadExpertPlans = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    try {
      const data = await AdminSubscriptionApiService.listSubscriptionPlans({
        visibility_type: "expert",
        include_archived: false,
      });
      setExpertPlans(data);
    } catch (err: any) {
      console.error("[ExpertPermissionsSection] Load error:", err);
      toast.error(err?.message || "Failed to load expert subscription plans.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadExpertPlans();
  }, []);

  const handleSavePlan = async (payload: any) => {
    setIsSaving(true);
    try {
      if (planToEdit) {
        await AdminSubscriptionApiService.updateSubscriptionPlan(planToEdit.id, payload);
        toast.success(`Expert plan '${payload.name || planToEdit.name}' updated!`);
      } else {
        await AdminSubscriptionApiService.createSubscriptionPlan(payload);
        toast.success(`Expert plan '${payload.name}' created!`);
      }
      setShowPlanModal(false);
      setPlanToEdit(null);
      await loadExpertPlans(true);
    } catch (err: any) {
      console.error("[ExpertPermissionsSection] Save error:", err);
      toast.error(err?.message || "Failed to save expert plan.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Overview Banner */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Expert Plan Permissions & Principle of Least Privilege
              </h3>
              <p className="text-xs text-muted-foreground">
                Enforcing strict schema validation (`ExpertPlanPermissionsSchema`) across all expert faculty tiers
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setPlanToEdit(null);
              setShowPlanModal(true);
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-all flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Create Expert Plan
          </button>
        </div>

        <div className="p-4 rounded-xl bg-purple-500/5 border border-purple-500/20 text-xs text-muted-foreground leading-relaxed flex gap-3">
          <Lock className="w-4 h-4 shrink-0 text-purple-600 dark:text-purple-400 mt-0.5" />
          <div>
            <strong className="text-foreground">Zero-Trust Permission Architecture:</strong> Unlike Student and Aspirant tiers, Experts do NOT receive free trial access. Privileged capabilities are NEVER granted by default. Missing, empty, or malformed permission payloads fail safely and grant zero elevated permissions.
          </div>
        </div>
      </div>

      {/* Permissions Contract Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PERMISSION_DEFINITIONS.map((perm) => (
          <div
            key={perm.key}
            className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-2 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-sm text-foreground">{perm.title}</span>
                <span className="text-[10px] uppercase font-mono bg-muted text-muted-foreground px-2 py-0.5 rounded">
                  Boolean
                </span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {perm.desc}
              </p>
            </div>
            <div className="pt-3 border-t border-border/60 text-[11px] text-muted-foreground">
              Default Safety: <span className="font-semibold text-foreground">{perm.defaultSafe}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Existing Expert Plans & Active Entitlements */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="p-5 border-b border-border flex items-center justify-between">
          <div>
            <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-primary" />
              Configured Expert Subscription Plans
            </h4>
            <p className="text-xs text-muted-foreground mt-0.5">
              Live expert faculty tiers and active permission assignments
            </p>
          </div>
          <button
            onClick={() => loadExpertPlans(true)}
            disabled={refreshing}
            className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors text-xs flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-16 bg-muted/40 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : expertPlans.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Shield className="w-8 h-8 text-muted-foreground mx-auto" />
            <h5 className="text-sm font-bold text-foreground">No Expert Plans Configured</h5>
            <p className="text-xs text-muted-foreground">
              Create an expert subscription plan to configure usage quotas and feature access.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted/50 border-b border-border font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-3 px-4">Plan Name & Code</th>
                  <th className="py-3 px-4">Price & Duration</th>
                  <th className="py-3 px-4">Mock Limit / Mo</th>
                  <th className="py-3 px-4">Questions / Mock</th>
                  <th className="py-3 px-4">Features</th>
                  <th className="py-3 px-4">Allowed Mock Types</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {expertPlans.map((plan) => {
                  const perms = (plan.permissions || {}) as Partial<ExpertPlanPermissions>;
                  const isUnlimitedMocks = perms.max_mocks_per_month === -1;
                  return (
                    <tr key={plan.id} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <span className="font-bold text-foreground">{plan.name}</span>
                          <span className="font-mono text-[11px] text-muted-foreground">{plan.code}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-foreground">₹{plan.price}</span>
                        <span className="text-muted-foreground block text-[11px] font-mono">
                          {plan.durationDays} days
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        {isUnlimitedMocks ? (
                          <span className="font-bold text-purple-600 dark:text-purple-400 font-mono">
                            Unlimited (-1)
                          </span>
                        ) : perms.max_mocks_per_month !== undefined ? (
                          <span className="font-mono text-foreground font-semibold">
                            {perms.max_mocks_per_month} / mo
                          </span>
                        ) : (
                          <span className="text-muted-foreground/60 italic">Unspecified</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-foreground font-semibold">
                        {perms.max_questions_per_mock ?? "—"}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {perms.can_author_solutions && (
                            <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5 rounded font-medium">
                              Solutions
                            </span>
                          )}
                          {perms.can_access_control_room && (
                            <span className="text-[10px] bg-blue-500/10 text-blue-600 dark:text-blue-400 px-1.5 py-0.5 rounded font-medium">
                              Control Room
                            </span>
                          )}
                          {perms.can_export_analytics && (
                            <span className="text-[10px] bg-purple-500/10 text-purple-600 dark:text-purple-400 px-1.5 py-0.5 rounded font-medium">
                              Analytics
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {Array.isArray(perms.allowed_mock_types) && perms.allowed_mock_types.length > 0 ? (
                            perms.allowed_mock_types.map((t) => (
                              <span
                                key={t}
                                className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded font-mono"
                              >
                                {t}
                              </span>
                            ))
                          ) : (
                            <span className="text-muted-foreground/60 italic text-[11px]">None</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setPlanToEdit(plan);
                            setShowPlanModal(true);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-foreground bg-muted hover:bg-muted/80 rounded-lg transition-colors inline-flex items-center gap-1.5"
                        >
                          <Edit className="w-3.5 h-3.5 text-muted-foreground" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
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
    </div>
  );
}

