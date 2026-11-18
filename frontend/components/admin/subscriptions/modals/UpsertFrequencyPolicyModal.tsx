// frontend/components/admin/subscriptions/modals/UpsertFrequencyPolicyModal.tsx
"use client";

import React, { useState, useEffect } from "react";
import { SlidersHorizontal, X, RefreshCw, Info, AlertTriangle } from "lucide-react";
import {
  RoleType,
  ScopeType,
  CountScopeType,
  FrequencyPolicy,
  UpsertFrequencyPolicyInput,
} from "@/types/admin-subscription";

interface UpsertFrequencyPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: UpsertFrequencyPolicyInput) => Promise<void>;
  isSaving: boolean;
  initialData: FrequencyPolicy | null;
}

export default function UpsertFrequencyPolicyModal({
  isOpen,
  onClose,
  onSave,
  isSaving,
  initialData,
}: UpsertFrequencyPolicyModalProps) {
  const [role, setRole] = useState<RoleType>("student");
  const [appliesTo, setAppliesTo] = useState<ScopeType>("trial");
  const [maxPerHour, setMaxPerHour] = useState<string>("");
  const [maxPerDay, setMaxPerDay] = useState<string>("");
  const [maxPerWeek, setMaxPerWeek] = useState<string>("");
  const [maxPerMonth, setMaxPerMonth] = useState<string>("");
  const [countScope, setCountScope] = useState<CountScopeType>("combined");
  const [isEnabled, setIsEnabled] = useState<boolean>(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (initialData) {
      setRole(initialData.role);
      setAppliesTo(initialData.appliesTo);
      setMaxPerHour(initialData.maxAttemptsPerHour !== null ? String(initialData.maxAttemptsPerHour) : "");
      setMaxPerDay(initialData.maxAttemptsPerDay !== null ? String(initialData.maxAttemptsPerDay) : "");
      setMaxPerWeek(initialData.maxAttemptsPerWeek !== null ? String(initialData.maxAttemptsPerWeek) : "");
      setMaxPerMonth(initialData.maxAttemptsPerMonth !== null ? String(initialData.maxAttemptsPerMonth) : "");
      setCountScope(initialData.countScope);
      setIsEnabled(initialData.isEnabled);
    } else {
      setRole("student");
      setAppliesTo("trial");
      setMaxPerHour("");
      setMaxPerDay("");
      setMaxPerWeek("");
      setMaxPerMonth("");
      setCountScope("combined");
      setIsEnabled(true);
    }
    setFormError(null);
  }, [initialData, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parseNum = (val: string) => {
      const trimmed = val.trim();
      if (!trimmed) return null;
      const num = parseInt(trimmed, 10);
      return isNaN(num) || num < 1 ? null : num;
    };

    const parsedHour = parseNum(maxPerHour);
    const parsedDay = parseNum(maxPerDay);
    const parsedWeek = parseNum(maxPerWeek);
    const parsedMonth = parseNum(maxPerMonth);

    // If enabled, at least one rolling window limit must be configured
    if (isEnabled && !parsedHour && !parsedDay && !parsedWeek && !parsedMonth) {
      setFormError("At least one positive rolling window limit (Hour, Day, Week, or Month) is required to enable a frequency policy.");
      return;
    }

    const payload: UpsertFrequencyPolicyInput = {
      role,
      applies_to: appliesTo,
      max_attempts_per_hour: parsedHour,
      max_attempts_per_day: parsedDay,
      max_attempts_per_week: parsedWeek,
      max_attempts_per_month: parsedMonth,
      count_scope: countScope,
      is_enabled: isEnabled,
    };

    onSave(payload);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground">
                {initialData ? "Edit Frequency Rate Limit Policy" : "Create Frequency Rate Limit Policy"}
              </h3>
              <p className="text-xs text-muted-foreground">
                Configure attempt throttles across rolling temporal windows
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSaving}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {formError && (
            <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Role and Scope Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Target Role
              </label>
              <select
                disabled={!!initialData}
                value={role}
                onChange={(e) => setRole(e.target.value as RoleType)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
              >
                <option value="student">Student</option>
                <option value="aspirant">Aspirant</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Target Audience (Applies To)
              </label>
              <select
                disabled={!!initialData}
                value={appliesTo}
                onChange={(e) => setAppliesTo(e.target.value as ScopeType)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
              >
                <option value="trial">Trial Users Only</option>
                <option value="paid">Paid Users Only</option>
                <option value="all">All Users (Trial + Paid)</option>
              </select>
            </div>
          </div>

          {/* Rolling Window Limits */}
          <div className="space-y-3 pt-2 border-t border-border/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Rolling Window Limits
              </span>
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Info className="w-3.5 h-3.5" />
                Leave blank for unconstrained window
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Hourly (60m)</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={maxPerHour}
                  onChange={(e) => setMaxPerHour(e.target.value)}
                  placeholder="No limit"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 text-center"
                />
              </div>

              <div>
                <label className="block text-xs text-muted-foreground mb-1">Daily (24h)</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={maxPerDay}
                  onChange={(e) => setMaxPerDay(e.target.value)}
                  placeholder="No limit"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 text-center"
                />
              </div>

              <div>
                <label className="block text-xs text-muted-foreground mb-1">Weekly (7d)</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={maxPerWeek}
                  onChange={(e) => setMaxPerWeek(e.target.value)}
                  placeholder="No limit"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 text-center"
                />
              </div>

              <div>
                <label className="block text-xs text-muted-foreground mb-1">Monthly (30d)</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={maxPerMonth}
                  onChange={(e) => setMaxPerMonth(e.target.value)}
                  placeholder="No limit"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 text-center"
                />
              </div>
            </div>
          </div>

          {/* Counting Scope & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border/60">
            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Assessment Counting Scope
              </label>
              <select
                value={countScope}
                onChange={(e) => setCountScope(e.target.value as CountScopeType)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40"
              >
                <option value="combined">Combined (Mocks + Quizzes share limit)</option>
                <option value="separate_by_type">Separate by Assessment Type</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Policy Active Status
              </label>
              <div className="flex items-center gap-3 h-[42px]">
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    onChange={(e) => setIsEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-muted peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                  <span className="ml-3 text-sm font-medium text-foreground">
                    {isEnabled ? "Policy Enabled" : "Policy Disabled"}
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-sm font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Policy"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

