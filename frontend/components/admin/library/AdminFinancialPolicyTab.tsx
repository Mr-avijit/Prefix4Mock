"use client";

import React, { useState, useEffect, useMemo } from "react";
import { 
  FrontendWalletService, 
  LibraryFinancialPolicy,
  UserWallet,
  PolicyAuditEntry
} from "@/lib/services/wallet.service";
import { 
  Coins, 
  Settings, 
  Save, 
  ShieldAlert, 
  CheckCircle2, 
  AlertCircle, 
  Lock, 
  Unlock, 
  PlusCircle, 
  MinusCircle, 
  Clock, 
  Users, 
  RefreshCw,
  History,
  FileCheck2,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  HelpCircle,
  Database
} from "lucide-react";

export function AdminFinancialPolicyTab() {
  // Policy State
  const [savedPolicy, setSavedPolicy] = useState<LibraryFinancialPolicy | null>(null);
  const [editablePolicy, setEditablePolicy] = useState<LibraryFinancialPolicy | null>(null);
  const [isLoadingPolicy, setIsLoadingPolicy] = useState(true);
  const [isSavingPolicy, setIsSavingPolicy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Review & Confirmation Modal State
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [changeSummaryNote, setChangeSummaryNote] = useState("");

  // Audit History Drawer State
  const [showAuditHistory, setShowAuditHistory] = useState(false);

  // Wallets & Operations State
  const [wallets, setWallets] = useState<(UserWallet & { users?: { id: string; email: string } })[]>([]);
  const [selectedRole, setSelectedRole] = useState<string>("all");
  const [isLoadingWallets, setIsLoadingWallets] = useState(true);

  // Operational Modals
  const [adjustModal, setAdjustModal] = useState<{
    isOpen: boolean;
    targetUser?: { id: string; email?: string; role: string };
    direction: "credit" | "debit";
    amountInr: number;
    reason: string;
    notes: string;
  }>({
    isOpen: false,
    direction: "credit",
    amountInr: 50,
    reason: "",
    notes: "",
  });

  const [freezeModal, setFreezeModal] = useState<{
    isOpen: boolean;
    targetUser?: { id: string; email?: string };
    isFrozen: boolean;
    reason: string;
  }>({
    isOpen: false,
    isFrozen: false,
    reason: "",
  });

  // Load Policy from Database
  const loadPolicy = async () => {
    setIsLoadingPolicy(true);
    try {
      const data = await FrontendWalletService.getAdminFinancialPolicy();
      setSavedPolicy(data);
      setEditablePolicy(JSON.parse(JSON.stringify(data)));
    } catch (err) {
      console.error("Failed to load financial policy:", err);
      setFeedback({ type: "error", message: "Failed to load database policy configuration." });
    } finally {
      setIsLoadingPolicy(false);
    }
  };

  // Load Wallets from Database
  const loadWallets = async (role = selectedRole) => {
    setIsLoadingWallets(true);
    try {
      const data = await FrontendWalletService.adminListWallets({ role });
      setWallets(data.wallets);
    } catch (err) {
      console.error("Failed to load wallets:", err);
    } finally {
      setIsLoadingWallets(false);
    }
  };

  useEffect(() => {
    loadPolicy();
    loadWallets(selectedRole);
  }, [selectedRole]);

  // Compute Unsaved Changes & Detailed Diff
  const policyDiff = useMemo(() => {
    if (!savedPolicy || !editablePolicy) return [];

    const keys: { key: keyof LibraryFinancialPolicy; label: string; format?: (v: any) => string }[] = [
      { key: "is_reward_system_active", label: "Reward Engine Active", format: (v) => v ? "Active" : "Disabled" },
      { key: "reward_release_enabled", label: "Reward Maturity Release", format: (v) => v ? "Enabled" : "Paused" },
      { key: "require_free_quota_for_rewards", label: "Require Free Quota Prerequisite", format: (v) => v ? "Required" : "Optional" },
      { key: "monthly_free_content_quota", label: "Monthly Free Content Quota", format: (v) => `${v} resources` },
      { key: "monthly_premium_content_quota", label: "Monthly Premium Content Quota", format: (v) => `${v} resources` },
      { key: "fixed_reward_per_premium_inr", label: "Reward Per Premium Resource", format: (v) => `₹${Number(v || 0).toFixed(2)}` },
      { key: "monthly_reward_count_cap", label: "Monthly Reward Count Cap", format: (v) => `${v} resources` },
      { key: "max_monthly_earnings_inr", label: "Max Monthly Earnings Cap", format: (v) => `₹${Number(v || 0).toFixed(2)}` },
      { key: "reward_hold_period_days", label: "Reward Hold Period", format: (v) => `${v} days` },
      { key: "allow_student_refund_to_wallet", label: "Student Refund to Wallet", format: (v) => v ? "Allowed" : "Disabled" },
      { key: "allow_aspirant_refund_to_wallet", label: "Aspirant Refund to Wallet", format: (v) => v ? "Allowed" : "Disabled" },
      { key: "max_single_adjustment_inr", label: "Max Single Manual Adjustment", format: (v) => `₹${Number(v || 0).toFixed(2)}` },
    ];

    const diffs: { field: string; prev: string; next: string }[] = [];

    for (const item of keys) {
      const prev = savedPolicy[item.key];
      const next = editablePolicy[item.key];

      if (prev !== next && next !== undefined) {
        const fmt = item.format || ((v: any) => String(v));
        diffs.push({
          field: item.label,
          prev: fmt(prev),
          next: fmt(next),
        });
      }
    }

    return diffs;
  }, [savedPolicy, editablePolicy]);

  const hasUnsavedChanges = policyDiff.length > 0;

  // Handle Discarding Local Edits
  const handleDiscardChanges = () => {
    if (confirm("Discard all unsaved policy modifications and restore database values?")) {
      setEditablePolicy(JSON.parse(JSON.stringify(savedPolicy)));
    }
  };

  // Handle Confirmed Policy Save
  const handleConfirmSave = async () => {
    if (!editablePolicy) return;

    setIsSavingPolicy(true);
    setFeedback(null);
    try {
      const updated = await FrontendWalletService.updateAdminFinancialPolicy(
        editablePolicy,
        changeSummaryNote.trim() || undefined
      );

      setSavedPolicy(updated);
      setEditablePolicy(JSON.parse(JSON.stringify(updated)));
      setIsConfirmModalOpen(false);
      setChangeSummaryNote("");
      setFeedback({ 
        type: "success", 
        message: `Financial Policy updated to v${updated.version} and persisted in database.` 
      });
    } catch (err: any) {
      setFeedback({ 
        type: "error", 
        message: err.message || "Failed to persist financial policy updates to database." 
      });
    } finally {
      setIsSavingPolicy(false);
    }
  };

  // Execute Adjustment Modal Action
  const handleExecuteAdjustment = async () => {
    if (!adjustModal.targetUser) return;
    if (!adjustModal.reason.trim()) {
      alert("A mandatory audit reason is required for adjustments.");
      return;
    }
    if (adjustModal.amountInr <= 0) {
      alert("Adjustment amount must be positive.");
      return;
    }

    try {
      await FrontendWalletService.adminAdjustWallet({
        targetUserId: adjustModal.targetUser.id,
        amountInr: adjustModal.amountInr,
        direction: adjustModal.direction,
        reason: adjustModal.reason,
        notes: adjustModal.notes,
      });
      setAdjustModal({ ...adjustModal, isOpen: false, reason: "", notes: "" });
      loadWallets(selectedRole);
      setFeedback({ type: "success", message: `Wallet successfully ${adjustModal.direction}ed.` });
    } catch (err: any) {
      alert(`Adjustment failed: ${err.message}`);
    }
  };

  // Execute Freeze/Unfreeze Action
  const handleExecuteFreezeToggle = async () => {
    if (!freezeModal.targetUser) return;
    if (freezeModal.isFrozen && !freezeModal.reason.trim()) {
      alert("A mandatory freeze reason is required.");
      return;
    }

    try {
      await FrontendWalletService.adminToggleFreeze({
        targetUserId: freezeModal.targetUser.id,
        isFrozen: freezeModal.isFrozen,
        freezeReason: freezeModal.reason,
      });
      setFreezeModal({ ...freezeModal, isOpen: false, reason: "" });
      loadWallets(selectedRole);
      setFeedback({
        type: "success",
        message: `Wallet ${freezeModal.isFrozen ? "frozen" : "unfrozen"} successfully.`,
      });
    } catch (err: any) {
      alert(`Status update failed: ${err.message}`);
    }
  };

  // Batch Release Matured Rewards
  const handleReleaseRewards = async () => {
    if (!confirm("Release all mature pending rewards that have passed the hold period?")) {
      return;
    }
    try {
      const res = await FrontendWalletService.adminReleaseMaturedRewards();
      loadWallets(selectedRole);
      setFeedback({
        type: "success",
        message: `Released ${res.releasedCount} matured rewards (Total: ₹${res.totalReleasedInr.toFixed(2)}).`,
      });
    } catch (err: any) {
      alert(`Release failed: ${err.message}`);
    }
  };

  return (
    <div className="space-y-8">
      {/* Feedback Toast */}
      {feedback && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs transition-all ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Floating Unsaved Changes Alert Banner */}
      {hasUnsavedChanges && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 animate-in fade-in">
          <div className="flex items-center gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <span className="font-bold">You have {policyDiff.length} unsaved policy change(s).</span>
              <p className="text-[11px] text-amber-700 mt-0.5">
                Active runtime behavior continues using database policy (v{savedPolicy?.version}) until saved.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={handleDiscardChanges}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition"
            >
              Discard Changes
            </button>
            <button
              type="button"
              onClick={() => setIsConfirmModalOpen(true)}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition"
            >
              Review & Save Policy
            </button>
          </div>
        </div>
      )}

      {/* Main Dynamic Policy Configuration Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
        {/* Top Header & Metadata */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Coins className="w-5 h-5 text-indigo-600" />
                Library Contributor Reward & Financial Policy
              </h3>
              {savedPolicy && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Version {savedPolicy.version}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
              <Database className="w-3.5 h-3.5 text-emerald-600" />
              Database-backed authoritative configuration. Changes take effect across all runtime services instantly without server restarts.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAuditHistory(!showAuditHistory)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
            >
              <History className="w-3.5 h-3.5 text-slate-500" />
              {showAuditHistory ? "Hide History" : "Audit History"}
            </button>
            <button
              type="button"
              onClick={handleReleaseRewards}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition"
            >
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              Release Matured Rewards
            </button>
          </div>
        </div>

        {/* Audit History Panel */}
        {showAuditHistory && (
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <div className="flex justify-between items-center text-xs font-semibold text-slate-700">
              <span className="flex items-center gap-1.5">
                <History className="w-4 h-4 text-indigo-600" />
                Policy Revision History
              </span>
              <span className="text-[11px] text-slate-500">
                {savedPolicy?.audit_history?.length || 0} revision(s) logged
              </span>
            </div>

            {(!savedPolicy?.audit_history || savedPolicy.audit_history.length === 0) ? (
              <p className="text-xs text-slate-400 py-2">No historical revisions recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {savedPolicy.audit_history.map((entry, idx) => (
                  <div key={idx} className="p-3 bg-white rounded-lg border border-slate-200 text-xs space-y-1">
                    <div className="flex justify-between items-center font-medium">
                      <span className="text-indigo-700 font-bold">Version {entry.version}</span>
                      <span className="text-slate-400 text-[10px] font-mono">
                        {new Date(entry.updated_at).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <p className="text-slate-600 text-[11px]">{entry.change_summary || "Policy updated"}</p>
                    {entry.changed_fields?.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {entry.changed_fields.map((f, i) => (
                          <span key={i} className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-mono">
                            {f}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {isLoadingPolicy ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading saved policy configuration...</div>
        ) : editablePolicy ? (
          <div className="space-y-6">
            {/* SECTION 1: Contributor Incentive System Status */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Section 1 — Contributor Program Status
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Master Reward Toggle */}
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3">
                  <div>
                    <span className="font-semibold text-slate-800 text-xs">Reward Engine Status</span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Master switch for expert rewards on approved premium uploads.
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/60">
                    <span className={`text-[11px] font-bold ${editablePolicy.is_reward_system_active ? "text-emerald-600" : "text-slate-400"}`}>
                      {editablePolicy.is_reward_system_active ? "Active" : "Disabled"}
                    </span>
                    <input
                      type="checkbox"
                      checked={editablePolicy.is_reward_system_active}
                      onChange={(e) =>
                        setEditablePolicy({ ...editablePolicy, is_reward_system_active: e.target.checked })
                      }
                      className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Reward Release Toggle */}
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3">
                  <div>
                    <span className="font-semibold text-slate-800 text-xs">Reward Releases</span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Controls whether mature pending funds can transition to available balance.
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/60">
                    <span className={`text-[11px] font-bold ${editablePolicy.reward_release_enabled ? "text-emerald-600" : "text-amber-600"}`}>
                      {editablePolicy.reward_release_enabled ? "Enabled" : "Paused"}
                    </span>
                    <input
                      type="checkbox"
                      checked={editablePolicy.reward_release_enabled}
                      onChange={(e) =>
                        setEditablePolicy({ ...editablePolicy, reward_release_enabled: e.target.checked })
                      }
                      className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Free Quota Prerequisite Toggle */}
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3">
                  <div>
                    <span className="font-semibold text-slate-800 text-xs">Require Free Quota Prerequisite</span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      If enabled, experts must meet monthly Free quota before Premium rewards accrue.
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/60">
                    <span className={`text-[11px] font-bold ${editablePolicy.require_free_quota_for_rewards ? "text-indigo-600" : "text-slate-400"}`}>
                      {editablePolicy.require_free_quota_for_rewards ? "Strictly Enforced" : "Optional"}
                    </span>
                    <input
                      type="checkbox"
                      checked={editablePolicy.require_free_quota_for_rewards}
                      onChange={(e) =>
                        setEditablePolicy({ ...editablePolicy, require_free_quota_for_rewards: e.target.checked })
                      }
                      className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 2: Monthly Contribution Requirements */}
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-indigo-600" />
                Section 2 — Monthly Contribution Requirements
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5 p-4 bg-slate-50/50 rounded-xl border border-slate-200">
                  <label className="block text-xs font-semibold text-slate-700">
                    Monthly Free Content Quota
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editablePolicy.monthly_free_content_quota}
                    onChange={(e) =>
                      setEditablePolicy({
                        ...editablePolicy,
                        monthly_free_content_quota: parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-1 focus:ring-indigo-500 bg-white"
                  />
                  <p className="text-[10px] text-slate-500">
                    Minimum free educational resources an expert must contribute per calendar month.
                  </p>
                </div>

                <div className="space-y-1.5 p-4 bg-slate-50/50 rounded-xl border border-slate-200">
                  <label className="block text-xs font-semibold text-slate-700">
                    Monthly Premium Content Quota
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editablePolicy.monthly_premium_content_quota}
                    onChange={(e) =>
                      setEditablePolicy({
                        ...editablePolicy,
                        monthly_premium_content_quota: parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-1 focus:ring-indigo-500 bg-white"
                  />
                  <p className="text-[10px] text-slate-500">
                    Recommended target of premium resources an expert is expected to contribute per calendar month.
                  </p>
                </div>
              </div>
            </div>

            {/* SECTION 3: Premium Reward Configuration */}
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-600" />
                Section 3 — Premium Reward Configuration
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Reward Per Resource (INR) */}
                <div className="space-y-1.5 p-4 bg-slate-50/50 rounded-xl border border-slate-200">
                  <label className="block text-xs font-semibold text-slate-700">
                    Reward Per Resource (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={editablePolicy.fixed_reward_per_premium_inr ?? 50}
                    onChange={(e) =>
                      setEditablePolicy({
                        ...editablePolicy,
                        fixed_reward_per_premium_inr: parseFloat(e.target.value) || 0,
                        fixed_reward_per_premium_paise: Math.round((parseFloat(e.target.value) || 0) * 100),
                      })
                    }
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-1 focus:ring-indigo-500 font-mono font-medium bg-white"
                  />
                  <p className="text-[10px] text-slate-500">
                    Credited into expert pending balance upon admin approval.
                  </p>
                </div>

                {/* Monthly Reward Count Cap */}
                <div className="space-y-1.5 p-4 bg-slate-50/50 rounded-xl border border-slate-200">
                  <label className="block text-xs font-semibold text-slate-700">
                    Monthly Count Cap
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={editablePolicy.monthly_reward_count_cap}
                    onChange={(e) =>
                      setEditablePolicy({
                        ...editablePolicy,
                        monthly_reward_count_cap: parseInt(e.target.value, 10) || 1,
                      })
                    }
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-1 focus:ring-indigo-500 bg-white"
                  />
                  <p className="text-[10px] text-slate-500">
                    Maximum number of rewarded premium resources allowed per expert per month.
                  </p>
                </div>

                {/* Max Monthly Earnings (INR) */}
                <div className="space-y-1.5 p-4 bg-slate-50/50 rounded-xl border border-slate-200">
                  <label className="block text-xs font-semibold text-slate-700">
                    Max Monthly Earnings (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={editablePolicy.max_monthly_earnings_inr ?? 1000}
                    onChange={(e) =>
                      setEditablePolicy({
                        ...editablePolicy,
                        max_monthly_earnings_inr: parseFloat(e.target.value) || 0,
                        max_monthly_earnings_paise: Math.round((parseFloat(e.target.value) || 0) * 100),
                      })
                    }
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-1 focus:ring-indigo-500 font-mono font-medium bg-white"
                  />
                  <p className="text-[10px] text-slate-500">
                    Maximum total earnings an expert can receive across a calendar month.
                  </p>
                </div>

                {/* Hold Period (Days) */}
                <div className="space-y-1.5 p-4 bg-slate-50/50 rounded-xl border border-slate-200">
                  <label className="block text-xs font-semibold text-slate-700">
                    Hold Period (Days)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editablePolicy.reward_hold_period_days}
                    onChange={(e) =>
                      setEditablePolicy({
                        ...editablePolicy,
                        reward_hold_period_days: parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-1 focus:ring-indigo-500 bg-white"
                  />
                  <p className="text-[10px] text-slate-500">
                    Days rewards remain in pending balance for quality and copyright protection.
                  </p>
                </div>
              </div>
            </div>

            {/* SECTION 4: Refund-to-Wallet Policy */}
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-indigo-600" />
                Section 4 — Subscription Refund-to-Wallet Policy
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex items-center justify-between p-4 bg-slate-50/50 rounded-xl border border-slate-200">
                  <div>
                    <span className="font-semibold text-slate-800 text-xs">
                      Student Refund to Wallet
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Permits approved student subscription refunds to be credited to the student wallet.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={editablePolicy.allow_student_refund_to_wallet}
                    onChange={(e) =>
                      setEditablePolicy({
                        ...editablePolicy,
                        allow_student_refund_to_wallet: e.target.checked,
                      })
                    }
                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between p-4 bg-slate-50/50 rounded-xl border border-slate-200">
                  <div>
                    <span className="font-semibold text-slate-800 text-xs">
                      Aspirant Refund to Wallet
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Permits approved aspirant package refunds to be credited to the aspirant wallet.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={editablePolicy.allow_aspirant_refund_to_wallet}
                    onChange={(e) =>
                      setEditablePolicy({
                        ...editablePolicy,
                        allow_aspirant_refund_to_wallet: e.target.checked,
                      })
                    }
                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer"
                  />
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
                <HelpCircle className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                <span>
                  <strong>Note:</strong> Enabling refund-to-wallet does not automatically make cancellations refundable. Existing refund eligibility checks, grace periods, and administrative approval remain authoritative.
                </span>
              </div>
            </div>

            {/* SECTION 5: Wallet Administrative Safeguards */}
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-slate-600" />
                Section 5 — Administrative Safeguards
              </h4>

              <div className="p-4 bg-slate-50/50 rounded-xl border border-slate-200 max-w-md space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Maximum Single Manual Adjustment Limit (₹)
                </label>
                <input
                  type="number"
                  min="1"
                  step="100"
                  value={editablePolicy.max_single_adjustment_inr ?? 5000}
                  onChange={(e) =>
                    setEditablePolicy({
                      ...editablePolicy,
                      max_single_adjustment_inr: parseFloat(e.target.value) || 1,
                      max_single_adjustment_paise: Math.round((parseFloat(e.target.value) || 1) * 100),
                    })
                  }
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-1 focus:ring-indigo-500 font-mono font-medium bg-white"
                />
                <p className="text-[10px] text-slate-500">
                  Maximum amount an administrator can credit or debit in a single adjustment transaction to prevent typographical errors.
                </p>
              </div>
            </div>

            {/* Bottom Form Actions */}
            <div className="flex justify-between items-center pt-4 border-t border-slate-100">
              <div className="text-[11px] text-slate-500">
                {savedPolicy?.updated_at && (
                  <span>Last saved: {new Date(savedPolicy.updated_at).toLocaleString("en-IN")}</span>
                )}
              </div>

              <div className="flex gap-2">
                {hasUnsavedChanges && (
                  <button
                    type="button"
                    onClick={handleDiscardChanges}
                    className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                  >
                    Discard Changes
                  </button>
                )}
                <button
                  type="button"
                  disabled={!hasUnsavedChanges || isSavingPolicy}
                  onClick={() => setIsConfirmModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  Review & Save Policy
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Review & Save Confirmation Modal with Policy Diff */}
      {isConfirmModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2 text-indigo-700 font-bold text-sm">
              <Save className="w-5 h-5 text-indigo-600" />
              Confirm Database Policy Update
            </div>

            <p className="text-slate-600">
              You are about to persist <strong>{policyDiff.length} policy changes</strong> to the database. These updates will immediately govern runtime calculations across the platform.
            </p>

            {/* Diff Table */}
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="p-2.5 font-semibold">Policy Setting</th>
                    <th className="p-2.5 font-semibold text-slate-500">Current Saved</th>
                    <th className="p-2.5 font-semibold text-indigo-600">New Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {policyDiff.map((d, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50">
                      <td className="p-2.5 font-medium text-slate-800">{d.field}</td>
                      <td className="p-2.5 text-slate-500 font-mono line-through">{d.prev}</td>
                      <td className="p-2.5 text-indigo-700 font-mono font-bold">{d.next}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Change Summary Reason Note */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Audit Log Reason / Change Summary *
              </label>
              <input
                type="text"
                placeholder="e.g. Updated hold period and quotas for Q4 expert campaign"
                value={changeSummaryNote}
                onChange={(e) => setChangeSummaryNote(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-slate-800 text-xs focus:ring-1 focus:ring-indigo-500"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                This note will be recorded permanently in the policy audit log for governance.
              </p>
            </div>

            {/* Confirmation Buttons */}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingPolicy}
                onClick={handleConfirmSave}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold shadow-sm transition disabled:opacity-50"
              >
                {isSavingPolicy ? "Saving to Database..." : "Confirm & Persist to Database"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Part 2: User Wallets & Financial Operations */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden space-y-4 p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600" />
              Platform Wallets & Ledger Operations
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Inspect user balances, enforce administrative freezes, or execute audited manual ledger adjustments.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="all">All Roles</option>
              <option value="expert">Experts</option>
              <option value="student">Students</option>
              <option value="aspirant">Aspirants</option>
            </select>
            <button
              onClick={() => loadWallets(selectedRole)}
              className="p-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"
              title="Refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingWallets ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Wallets Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-medium border-b border-slate-200">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4 text-right">Available</th>
                <th className="py-3 px-4 text-right">Pending</th>
                <th className="py-3 px-4 text-right">Locked</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoadingWallets ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    Loading wallets...
                  </td>
                </tr>
              ) : wallets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    No wallets found for this filter.
                  </td>
                </tr>
              ) : (
                wallets.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4 font-medium text-slate-800">
                      <div>{w.users?.email || w.user_id}</div>
                      <div className="text-[10px] text-slate-400 font-mono">ID: {w.user_id}</div>
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-600 font-medium">
                      {w.role}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900">
                      ₹{w.available_balance_inr.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-amber-700">
                      ₹{w.pending_balance_inr.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-500">
                      ₹{w.locked_balance_inr.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {w.is_frozen ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                          <Lock className="w-2.5 h-2.5" /> Frozen
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Active
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() =>
                            setAdjustModal({
                              isOpen: true,
                              targetUser: { id: w.user_id, email: w.users?.email, role: w.role },
                              direction: "credit",
                              amountInr: 50,
                              reason: "",
                              notes: "",
                            })
                          }
                          className="px-2 py-1 text-[11px] font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200"
                        >
                          Adjust
                        </button>
                        <button
                          onClick={() =>
                            setFreezeModal({
                              isOpen: true,
                              targetUser: { id: w.user_id, email: w.users?.email },
                              isFrozen: !w.is_frozen,
                              reason: "",
                            })
                          }
                          className={`px-2 py-1 text-[11px] font-medium rounded border ${
                            w.is_frozen
                              ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200"
                              : "text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-200"
                          }`}
                        >
                          {w.is_frozen ? "Unfreeze" : "Freeze"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust Modal */}
      {adjustModal.isOpen && adjustModal.targetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 space-y-4 text-xs">
            <h4 className="font-bold text-sm text-slate-800 flex items-center gap-2">
              <Coins className="w-4 h-4 text-indigo-600" />
              Manual Wallet Adjustment
            </h4>
            <p className="text-slate-500">
              User: <span className="font-semibold text-slate-700">{adjustModal.targetUser.email || adjustModal.targetUser.id}</span> ({adjustModal.targetUser.role})
            </p>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Direction</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustModal({ ...adjustModal, direction: "credit" })}
                    className={`flex-1 py-1.5 rounded-lg border font-medium flex items-center justify-center gap-1.5 ${
                      adjustModal.direction === "credit"
                        ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                        : "bg-white border-slate-300 text-slate-600"
                    }`}
                  >
                    <PlusCircle className="w-3.5 h-3.5" /> Credit (+)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustModal({ ...adjustModal, direction: "debit" })}
                    className={`flex-1 py-1.5 rounded-lg border font-medium flex items-center justify-center gap-1.5 ${
                      adjustModal.direction === "debit"
                        ? "bg-rose-50 border-rose-300 text-rose-800"
                        : "bg-white border-slate-300 text-slate-600"
                    }`}
                  >
                    <MinusCircle className="w-3.5 h-3.5" /> Debit (-)
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Amount (₹)
                  {savedPolicy?.max_single_adjustment_inr && (
                    <span className="text-[10px] text-slate-400 font-normal ml-2">
                      (Max allowed: ₹{savedPolicy.max_single_adjustment_inr.toFixed(2)})
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.5"
                  value={adjustModal.amountInr}
                  onChange={(e) =>
                    setAdjustModal({
                      ...adjustModal,
                      amountInr: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full border border-slate-300 rounded-lg p-2 text-slate-800 font-mono text-xs focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mandatory Audit Reason *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Compensation for platform issue / Manual reward correction"
                  value={adjustModal.reason}
                  onChange={(e) =>
                    setAdjustModal({ ...adjustModal, reason: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-lg p-2 text-slate-800 text-xs focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Internal Notes</label>
                <textarea
                  rows={2}
                  placeholder="Optional internal administrative notes"
                  value={adjustModal.notes}
                  onChange={(e) =>
                    setAdjustModal({ ...adjustModal, notes: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-lg p-2 text-slate-800 text-xs focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAdjustModal({ ...adjustModal, isOpen: false })}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteAdjustment}
                className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium"
              >
                Apply Adjustment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Freeze / Unfreeze Modal */}
      {freezeModal.isOpen && freezeModal.targetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-5 space-y-4 text-xs">
            <h4 className="font-bold text-sm text-slate-800 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-500" />
              {freezeModal.isFrozen ? "Freeze Wallet" : "Unfreeze Wallet"}
            </h4>
            <p className="text-slate-500">
              Are you sure you want to {freezeModal.isFrozen ? "freeze" : "unfreeze"} the wallet for{" "}
              <span className="font-semibold text-slate-700">
                {freezeModal.targetUser.email || freezeModal.targetUser.id}
              </span>
              ?
            </p>

            {freezeModal.isFrozen && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Freeze Reason *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Suspected plagiarism or terms violation"
                  value={freezeModal.reason}
                  onChange={(e) =>
                    setFreezeModal({ ...freezeModal, reason: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-lg p-2 text-slate-800 text-xs focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setFreezeModal({ ...freezeModal, isOpen: false })}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteFreezeToggle}
                className={`px-4 py-1.5 text-white rounded-lg font-medium ${
                  freezeModal.isFrozen
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                Confirm {freezeModal.isFrozen ? "Freeze" : "Unfreeze"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
