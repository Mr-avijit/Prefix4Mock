"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Wallet,
  CreditCard,
  RefreshCw,
  Search,
  Filter,
  Shield,
  ShieldAlert,
  ArrowUpRight,
  ArrowDownLeft,
  Lock,
  Unlock,
  AlertTriangle,
  CheckCircle,
  Clock,
  Sparkles,
  Users,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
  Loader2,
  DollarSign,
  FileText,
} from "lucide-react";
import {
  FrontendWalletService,
  UserWallet,
  WalletTransaction,
  LibraryFinancialPolicy,
} from "@/lib/services/wallet.service";
import { WalletStatementTable } from "@/components/shared/wallet/WalletStatementTable";

interface AdminWalletViewProps {
  onBack?: () => void;
}

export default function AdminWalletView({ onBack }: AdminWalletViewProps) {
  // Active Tab: "directory" | "statement" | "policy"
  const [activeTab, setActiveTab] = useState<"directory" | "statement" | "policy">("directory");

  // Admin's own wallet overview
  const [myWallet, setMyWallet] = useState<UserWallet | null>(null);
  const [myTransactions, setMyTransactions] = useState<WalletTransaction[]>([]);
  const [myPagination, setMyPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [loadingMyWallet, setLoadingMyWallet] = useState<boolean>(true);

  // Master Wallets Directory
  const [wallets, setWallets] = useState<any[]>([]);
  const [directoryPagination, setDirectoryPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [frozenFilter, setFrozenFilter] = useState<string>("all");
  const [loadingDirectory, setLoadingDirectory] = useState<boolean>(true);

  // Financial Policy
  const [policy, setPolicy] = useState<LibraryFinancialPolicy | null>(null);
  const [loadingPolicy, setLoadingPolicy] = useState<boolean>(false);

  // Notification banners
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Manual Adjust Modal
  const [adjustTargetWallet, setAdjustTargetWallet] = useState<any | null>(null);
  const [adjustAmountInr, setAdjustAmountInr] = useState<string>("");
  const [adjustDirection, setAdjustDirection] = useState<"credit" | "debit">("credit");
  const [adjustTargetBalance, setAdjustTargetBalance] = useState<"available" | "locked">("available");
  const [adjustReason, setAdjustReason] = useState<string>("");
  const [adjustNotes, setAdjustNotes] = useState<string>("");
  const [adjusting, setAdjusting] = useState<boolean>(false);

  // Freeze Modal / Confirmation
  const [freezeTargetWallet, setFreezeTargetWallet] = useState<any | null>(null);
  const [freezeReason, setFreezeReason] = useState<string>("");
  const [freezing, setFreezing] = useState<boolean>(false);

  // Releasing Matured Rewards
  const [releasingRewards, setReleasingRewards] = useState<boolean>(false);

  // 1. Fetch Admin's Own Wallet & Statement
  const fetchMyWalletData = useCallback(async (page = 1) => {
    try {
      setLoadingMyWallet(true);
      const [walletRes, stmtRes] = await Promise.all([
        FrontendWalletService.getMyWallet(),
        FrontendWalletService.getMyStatement({ page, limit: 15 }),
      ]);
      setMyWallet(walletRes);
      setMyTransactions(stmtRes.transactions || []);
      setMyPagination(stmtRes.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 });
    } catch (err: any) {
      console.warn("Could not load admin personal wallet:", err.message);
    } finally {
      setLoadingMyWallet(false);
    }
  }, []);

  // 2. Fetch Master Wallets Directory
  const fetchDirectory = useCallback(async (page = 1) => {
    try {
      setLoadingDirectory(true);
      const params: any = { page, limit: 15 };
      if (roleFilter !== "all") params.role = roleFilter;
      if (frozenFilter !== "all") params.isFrozen = frozenFilter === "frozen";

      const res = await FrontendWalletService.adminListWallets(params);
      setWallets(res.wallets || []);
      setDirectoryPagination(res.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 });
    } catch (err: any) {
      console.warn("Could not load master wallets directory:", err.message);
    } finally {
      setLoadingDirectory(false);
    }
  }, [roleFilter, frozenFilter]);

  // 3. Fetch Financial Policy
  const fetchPolicy = useCallback(async () => {
    try {
      setLoadingPolicy(true);
      const res = await FrontendWalletService.getAdminFinancialPolicy();
      setPolicy(res);
    } catch (err: any) {
      console.warn("Could not load financial policy:", err.message);
    } finally {
      setLoadingPolicy(false);
    }
  }, []);

  useEffect(() => {
    fetchMyWalletData(1);
    fetchDirectory(1);
    fetchPolicy();
  }, [fetchMyWalletData, fetchDirectory, fetchPolicy]);

  // Handle Manual Balance Adjustment
  const handleExecuteAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTargetWallet) return;
    const amount = parseFloat(adjustAmountInr);
    if (isNaN(amount) || amount <= 0) {
      alert("Please enter a valid positive amount in ₹ INR.");
      return;
    }
    if (!adjustReason.trim()) {
      alert("An audit explanation reason is required for manual balance adjustments.");
      return;
    }

    try {
      setAdjusting(true);
      await FrontendWalletService.adminAdjustWallet({
        targetUserId: adjustTargetWallet.user_id,
        amountInr: amount,
        direction: adjustDirection,
        targetBalance: adjustTargetBalance,
        reason: adjustReason.trim(),
        notes: adjustNotes.trim() || undefined,
      });

      setActionSuccess(`Successfully ${adjustDirection === "credit" ? "credited" : "debited"} ₹${amount.toFixed(2)} for ${adjustTargetWallet.users?.email || adjustTargetWallet.user_id}.`);
      setAdjustTargetWallet(null);
      setAdjustAmountInr("");
      setAdjustReason("");
      setAdjustNotes("");
      fetchDirectory(directoryPagination.page);
      fetchMyWalletData();
    } catch (err: any) {
      setActionError(err.message || "Failed to execute balance adjustment.");
    } finally {
      setAdjusting(false);
    }
  };

  // Handle Freeze / Unfreeze
  const handleToggleFreeze = async () => {
    if (!freezeTargetWallet) return;
    const shouldFreeze = !freezeTargetWallet.is_frozen;

    try {
      setFreezing(true);
      await FrontendWalletService.adminToggleFreeze({
        targetUserId: freezeTargetWallet.user_id,
        isFrozen: shouldFreeze,
        freezeReason: shouldFreeze ? (freezeReason.trim() || "Administrative security lock") : undefined,
      });

      setActionSuccess(`Wallet for ${freezeTargetWallet.users?.email || freezeTargetWallet.user_id} has been ${shouldFreeze ? "frozen" : "unfrozen"} successfully.`);
      setFreezeTargetWallet(null);
      setFreezeReason("");
      fetchDirectory(directoryPagination.page);
    } catch (err: any) {
      setActionError(err.message || "Failed to toggle wallet freeze state.");
    } finally {
      setFreezing(false);
    }
  };

  // Handle Batch Release Matured Rewards
  const handleReleaseRewards = async () => {
    if (!confirm("Run batch release for all mature pending contributor rewards across all experts?")) return;
    try {
      setReleasingRewards(true);
      const res = await FrontendWalletService.adminReleaseMaturedRewards();
      setActionSuccess(`Batch Release Completed: Released ${res.releasedCount} rewards totaling ${res.formattedTotalReleased} into Available Balances.`);
      fetchDirectory(directoryPagination.page);
    } catch (err: any) {
      setActionError(err.message || "Failed to execute rewards release.");
    } finally {
      setReleasingRewards(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-xs uppercase tracking-wider mb-1">
            <Shield className="w-4 h-4" />
            <span>Financial & Ledger Administration</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Unified Wallet & Treasury Management
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
            Monitor real-time system ledger balances, administer student/expert wallets, execute audit adjustments, and govern contributor financial policies.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={releasingRewards}
            onClick={handleReleaseRewards}
            className="flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition active:scale-95 border border-slate-200/80 dark:border-slate-700/80 disabled:opacity-50"
          >
            {releasingRewards ? <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> : <Clock className="w-4 h-4 text-purple-600" />}
            <span>Release Matured Rewards</span>
          </button>

          <button
            type="button"
            onClick={() => {
              fetchMyWalletData();
              fetchDirectory();
              fetchPolicy();
            }}
            className="p-2.5 text-slate-500 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 rounded-xl transition"
            title="Refresh All Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Notification Banners */}
      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600" />
            <span>{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200 text-xs font-semibold flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            <span>{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="text-red-600 hover:text-red-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3. Admin Operational Balance Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Available Balance */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wider">Admin Available Balance</span>
            <Wallet className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white pt-1">
            {loadingMyWallet ? "..." : myWallet?.formatted_available || "₹0.00"}
          </p>
          <p className="text-[11px] text-slate-400">Authoritative balance for institutional disbursements & refunds</p>
        </div>

        {/* Pending / Quality Hold Balance */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wider">Pending Quality Hold</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-amber-600 dark:text-amber-400 pt-1">
            {loadingMyWallet ? "..." : myWallet?.formatted_pending || "₹0.00"}
          </p>
          <p className="text-[11px] text-slate-400">Held pending audit completion or release maturity</p>
        </div>

        {/* Locked / Escrow Balance */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase tracking-wider">Locked / Escrow</span>
            <Lock className="w-4 h-4 text-purple-500" />
          </div>
          <p className="text-2xl font-black text-purple-600 dark:text-purple-400 pt-1">
            {loadingMyWallet ? "..." : myWallet?.formatted_locked || "₹0.00"}
          </p>
          <p className="text-[11px] text-slate-400">Strictly locked against pending transactional operations</p>
        </div>
      </div>

      {/* 4. Tab Navigation Bar */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-2">
        {[
          { id: "directory", label: "Master Wallets Directory", icon: Users, count: directoryPagination.total },
          { id: "statement", label: "My Admin Ledger Statement", icon: FileText, count: myPagination.total },
          { id: "policy", label: "Financial Policies & Safeguards", icon: Settings },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`pb-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-2 ${
                activeTab === tab.id
                  ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
                  : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] ${
                    activeTab === tab.id
                      ? "bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 5. Tab Content: Directory */}
      {activeTab === "directory" && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400" />
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Filter Wallets:</span>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  fetchDirectory(1);
                }}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="all">All Roles</option>
                <option value="student">Students</option>
                <option value="aspirant">Aspirants</option>
                <option value="expert">Experts</option>
                <option value="admin">Administrators</option>
              </select>

              <select
                value={frozenFilter}
                onChange={(e) => {
                  setFrozenFilter(e.target.value);
                  fetchDirectory(1);
                }}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="all">All States</option>
                <option value="active">Active Only</option>
                <option value="frozen">Frozen Only</option>
              </select>
            </div>
          </div>

          {/* Wallets Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            {loadingDirectory ? (
              <div className="p-12 text-center space-y-3">
                <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
                <p className="text-xs text-slate-500">Loading master wallets directory...</p>
              </div>
            ) : wallets.length === 0 ? (
              <div className="p-12 text-center text-slate-500 text-xs">
                No user wallets found matching the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-3.5 px-4">Account User</th>
                      <th className="py-3.5 px-4">Role</th>
                      <th className="py-3.5 px-4">Available (₹)</th>
                      <th className="py-3.5 px-4">Pending (₹)</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Administrative Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {wallets.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition">
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {w.users?.email || w.user_id}
                          </p>
                          <p className="text-[10px] font-mono text-slate-400 mt-0.5">{w.id}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="capitalize px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-medium text-slate-700 dark:text-slate-300">
                            {w.role}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">
                          {w.formatted_available || `₹${(Number(w.available_balance_paise) / 100).toFixed(2)}`}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-amber-600 dark:text-amber-400">
                          {w.formatted_pending || `₹${(Number(w.pending_balance_paise) / 100).toFixed(2)}`}
                        </td>
                        <td className="py-3.5 px-4">
                          {w.is_frozen ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300">
                              <Lock className="w-3 h-3" />
                              <span>Frozen</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                              <CheckCircle className="w-3 h-3" />
                              <span>Active</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustTargetWallet(w);
                                setAdjustAmountInr("");
                                setAdjustReason("");
                              }}
                              className="px-2.5 py-1 text-xs font-bold text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 rounded-lg transition"
                            >
                              Adjust
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFreezeTargetWallet(w);
                                setFreezeReason("");
                              }}
                              className={`p-1.5 rounded-lg text-xs transition ${
                                w.is_frozen
                                  ? "text-emerald-600 bg-emerald-50 hover:bg-emerald-100"
                                  : "text-red-600 bg-red-50 hover:bg-red-100"
                              }`}
                              title={w.is_frozen ? "Unfreeze Wallet" : "Freeze Wallet"}
                            >
                              {w.is_frozen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Directory Pagination */}
            {directoryPagination.totalPages > 1 && (
              <div className="flex items-center justify-between p-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                <span>Page {directoryPagination.page} of {directoryPagination.totalPages} ({directoryPagination.total} total wallets)</span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={directoryPagination.page <= 1}
                    onClick={() => fetchDirectory(directoryPagination.page - 1)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-semibold">{directoryPagination.page}</span>
                  <button
                    disabled={directoryPagination.page >= directoryPagination.totalPages}
                    onClick={() => fetchDirectory(directoryPagination.page + 1)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. Tab Content: Admin Statement */}
      {activeTab === "statement" && (
        <div className="space-y-4">
          <WalletStatementTable
            transactions={myTransactions}
            isLoading={loadingMyWallet}
            pagination={myPagination}
            onPageChange={(p) => fetchMyWalletData(p)}
          />
        </div>
      )}

      {/* 5. Tab Content: Financial Policy */}
      {activeTab === "policy" && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Platform Financial Safeguards & Policy Config
              </h3>
              <p className="text-xs text-slate-500">
                Current active database configuration backed by system_settings
              </p>
            </div>
            {policy?.version && (
              <span className="px-2.5 py-1 text-xs font-mono font-bold bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300 rounded-lg">
                Policy Version {policy.version}
              </span>
            )}
          </div>

          {loadingPolicy ? (
            <div className="p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-indigo-600" /></div>
          ) : policy ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-2">
                <p className="font-bold text-slate-900 dark:text-white">Contributor Incentives</p>
                <div className="space-y-1.5 text-slate-600 dark:text-slate-300">
                  <p>• Fixed Reward / Premium Resource: <strong>₹{(policy.fixed_reward_per_premium_paise / 100).toFixed(0)}</strong></p>
                  <p>• Monthly Free Content Quota: <strong>{policy.monthly_free_content_quota} items</strong></p>
                  <p>• Monthly Reward Count Cap: <strong>{policy.monthly_reward_count_cap} rewards</strong></p>
                  <p>• Monthly Earnings Cap: <strong>₹{(policy.max_monthly_earnings_paise / 100).toFixed(0)}</strong></p>
                  <p>• Quality Hold Period: <strong>{policy.reward_hold_period_days} days</strong></p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-2">
                <p className="font-bold text-slate-900 dark:text-white">Refunds & Safeguards</p>
                <div className="space-y-1.5 text-slate-600 dark:text-slate-300">
                  <p>• Student Refund to Wallet: <strong>{policy.allow_student_refund_to_wallet ? "Enabled ✓" : "Disabled ✕"}</strong></p>
                  <p>• Aspirant Refund to Wallet: <strong>{policy.allow_aspirant_refund_to_wallet ? "Enabled ✓" : "Disabled ✕"}</strong></p>
                  <p>• Max Single Admin Adjustment: <strong>₹{(policy.max_single_adjustment_paise / 100).toFixed(0)}</strong></p>
                  <p>• Contributor Reward Pipeline Active: <strong>{policy.is_reward_system_active ? "Active ✓" : "Inactive ✕"}</strong></p>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Adjust Modal */}
      {adjustTargetWallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Manual Balance Adjustment
              </h3>
              <button onClick={() => setAdjustTargetWallet(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>

            <form onSubmit={handleExecuteAdjustment} className="space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <p className="text-slate-500">Target User:</p>
                <p className="font-bold text-slate-900 dark:text-white">{adjustTargetWallet.users?.email || adjustTargetWallet.user_id}</p>
                <p className="text-[11px] text-slate-400 capitalize">Role: {adjustTargetWallet.role}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Direction</label>
                  <select
                    value={adjustDirection}
                    onChange={(e) => setAdjustDirection(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="credit">Credit (+)</option>
                    <option value="debit">Debit (-)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1">Amount (₹ INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    value={adjustAmountInr}
                    onChange={(e) => setAdjustAmountInr(e.target.value)}
                    placeholder="e.g. 100.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Audit Reason (Mandatory)</label>
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g. Compensation for service interruption"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  required
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Internal Reference Notes</label>
                <textarea
                  rows={2}
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  placeholder="Optional internal reference..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAdjustTargetWallet(null)}
                  className="px-3 py-1.5 rounded-xl border text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjusting}
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 disabled:opacity-50"
                >
                  {adjusting ? "Processing..." : "Confirm Adjustment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Freeze Confirmation Modal */}
      {freezeTargetWallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${freezeTargetWallet.is_frozen ? "bg-emerald-100 text-emerald-600" : "bg-red-100 text-red-600"}`}>
                {freezeTargetWallet.is_frozen ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  {freezeTargetWallet.is_frozen ? "Unfreeze Wallet" : "Freeze Wallet"}
                </h3>
                <p className="text-[11px] text-slate-500">{freezeTargetWallet.users?.email || freezeTargetWallet.user_id}</p>
              </div>
            </div>

            {!freezeTargetWallet.is_frozen && (
              <div>
                <label className="block text-xs font-bold mb-1">Reason for Freezing</label>
                <input
                  type="text"
                  value={freezeReason}
                  onChange={(e) => setFreezeReason(e.target.value)}
                  placeholder="e.g. Account security dispute"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setFreezeTargetWallet(null)}
                className="px-3 py-1.5 rounded-xl border text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={freezing}
                onClick={handleToggleFreeze}
                className={`px-4 py-1.5 rounded-xl text-white font-bold disabled:opacity-50 ${
                  freezeTargetWallet.is_frozen ? "bg-emerald-600 hover:bg-emerald-700" : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {freezing ? "Updating..." : freezeTargetWallet.is_frozen ? "Confirm Unfreeze" : "Confirm Freeze"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
