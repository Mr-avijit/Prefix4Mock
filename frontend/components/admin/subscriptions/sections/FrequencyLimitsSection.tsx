// frontend/components/admin/subscriptions/sections/FrequencyLimitsSection.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  SlidersHorizontal,
  Plus,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Filter,
  Info,
  Edit,
  ShieldAlert,
} from "lucide-react";
import toast from "react-hot-toast";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";
import {
  FrequencyPolicy,
  RoleType,
  ScopeType,
  UpsertFrequencyPolicyInput,
} from "@/types/admin-subscription";
import UpsertFrequencyPolicyModal from "../modals/UpsertFrequencyPolicyModal";

export default function FrequencyLimitsSection() {
  const [policies, setPolicies] = useState<FrequencyPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [roleFilter, setRoleFilter] = useState<"all" | RoleType>("all");
  const [scopeFilter, setScopeFilter] = useState<"all" | ScopeType>("all");

  // Modal State
  const [showUpsertModal, setShowUpsertModal] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<FrequencyPolicy | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadPolicies = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    try {
      const data = await AdminSubscriptionApiService.listFrequencyPolicies();
      setPolicies(data);
    } catch (err: any) {
      console.error("[FrequencyLimitsSection] Load error:", err);
      toast.error(err?.message || "Failed to load frequency rate limit policies.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPolicies();
  }, []);

  const handleToggleStatus = async (policy: FrequencyPolicy) => {
    setTogglingId(policy.id);
    const targetStatus = !policy.isEnabled;
    try {
      await AdminSubscriptionApiService.toggleFrequencyPolicyStatus(
        policy.role,
        policy.appliesTo,
        targetStatus
      );
      toast.success(
        `${policy.role.toUpperCase()} (${policy.appliesTo}) frequency limits ${
          targetStatus ? "enabled" : "disabled"
        }`
      );
      await loadPolicies(true);
    } catch (err: any) {
      console.error("[FrequencyLimitsSection] Toggle status error:", err);
      toast.error(err?.message || "Failed to update frequency policy status.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleSavePolicy = async (payload: UpsertFrequencyPolicyInput) => {
    setIsSaving(true);
    try {
      await AdminSubscriptionApiService.upsertFrequencyPolicy(payload);
      toast.success(
        `Frequency policy for ${payload.role.toUpperCase()} (${payload.applies_to}) saved!`
      );
      setShowUpsertModal(false);
      setEditingPolicy(null);
      await loadPolicies(true);
    } catch (err: any) {
      console.error("[FrequencyLimitsSection] Save error:", err);
      toast.error(err?.message || "Failed to save frequency policy.");
    } finally {
      setIsSaving(false);
    }
  };

  const filteredPolicies = policies.filter((p) => {
    if (roleFilter !== "all" && p.role !== roleFilter) return false;
    if (scopeFilter !== "all" && p.appliesTo !== scopeFilter) return false;
    return true;
  });

  const formatLimitCell = (val: number | null) => {
    if (val === null || val === undefined) {
      return (
        <span className="text-muted-foreground/60 italic font-normal text-xs">
          No limit configured
        </span>
      );
    }
    return (
      <span className="font-semibold text-foreground font-mono">
        {val} attempts
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Filter and Actions Bar */}
      <div className="bg-card border border-border rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Filters:
            </span>
          </div>

          {/* Role Filter */}
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as any)}
            className="px-3 py-1.5 rounded-xl border border-border bg-background text-foreground text-xs focus:outline-hidden focus:ring-2 focus:ring-primary/40"
          >
            <option value="all">All Roles</option>
            <option value="student">Student</option>
            <option value="aspirant">Aspirant</option>
          </select>

          {/* Scope Filter */}
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as any)}
            className="px-3 py-1.5 rounded-xl border border-border bg-background text-foreground text-xs focus:outline-hidden focus:ring-2 focus:ring-primary/40"
          >
            <option value="all">All Audiences</option>
            <option value="trial">Trial Users Only</option>
            <option value="paid">Paid Users Only</option>
            <option value="all">Combined (Trial + Paid)</option>
          </select>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <button
            onClick={() => loadPolicies(true)}
            disabled={refreshing}
            className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors text-xs flex items-center gap-1.5"
            title="Refresh policies"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={() => {
              setEditingPolicy(null);
              setShowUpsertModal(true);
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-all flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Configure Frequency Limit
          </button>
        </div>
      </div>

      {/* Invariants Banner */}
      <div className="p-4 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-800 dark:text-purple-200 text-xs leading-relaxed flex gap-3">
        <Info className="w-4 h-4 shrink-0 text-purple-600 dark:text-purple-400 mt-0.5" />
        <div>
          <span className="font-semibold">Rolling-Window Throttling Invariant:</span> Frequency throttles govern how rapidly a user can start new sessions. Reaching an hourly or daily attempt ceiling prevents launching new attempts until the window slides forward; ongoing active sessions are NEVER terminated.
        </div>
      </div>

      {/* Policies Table */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 bg-muted/40 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredPolicies.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <SlidersHorizontal className="w-8 h-8 text-muted-foreground mx-auto" />
            <h4 className="text-sm font-bold text-foreground">No Frequency Policies Configured</h4>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              No matching assessment rate limit policies were found. Click "Configure Frequency Limit" to create one.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted/50 border-b border-border font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-3 px-4">Role & Audience</th>
                  <th className="py-3 px-4">Hourly (60m)</th>
                  <th className="py-3 px-4">Daily (24h)</th>
                  <th className="py-3 px-4">Weekly (7d)</th>
                  <th className="py-3 px-4">Monthly (30d)</th>
                  <th className="py-3 px-4">Counting Scope</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredPolicies.map((p) => {
                  const isToggling = togglingId === p.id;
                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-muted/30 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <span className="font-bold text-foreground uppercase tracking-wider">
                            {p.role}
                          </span>
                          <span className="text-[11px] text-muted-foreground capitalize">
                            Applies to: <span className="font-medium text-foreground">{p.appliesTo}</span>
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">{formatLimitCell(p.maxAttemptsPerHour)}</td>
                      <td className="py-3.5 px-4">{formatLimitCell(p.maxAttemptsPerDay)}</td>
                      <td className="py-3.5 px-4">{formatLimitCell(p.maxAttemptsPerWeek)}</td>
                      <td className="py-3.5 px-4">{formatLimitCell(p.maxAttemptsPerMonth)}</td>

                      <td className="py-3.5 px-4">
                        <span className="inline-block px-2 py-0.5 rounded bg-muted text-muted-foreground text-[10px] font-mono capitalize">
                          {p.countScope === "combined" ? "Combined Types" : "Separate Types"}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(p)}
                          disabled={isToggling}
                          className={`text-[10px] uppercase font-bold px-2.5 py-1 rounded-full transition-all inline-flex items-center gap-1.5 ${
                            p.isEnabled
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                              : "bg-muted text-muted-foreground hover:bg-muted/80"
                          }`}
                        >
                          {isToggling ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : p.isEnabled ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <XCircle className="w-3 h-3" />
                          )}
                          {p.isEnabled ? "Enabled" : "Disabled"}
                        </button>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPolicy(p);
                            setShowUpsertModal(true);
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

      {/* Upsert Modal */}
      <UpsertFrequencyPolicyModal
        isOpen={showUpsertModal}
        onClose={() => {
          setShowUpsertModal(false);
          setEditingPolicy(null);
        }}
        onSave={handleSavePolicy}
        isSaving={isSaving}
        initialData={editingPolicy}
      />
    </div>
  );
}

