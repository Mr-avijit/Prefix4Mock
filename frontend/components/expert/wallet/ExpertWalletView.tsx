"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { 
  FrontendWalletService, 
  UserWallet, 
  WalletTransaction, 
  ExpertQuotaProgress 
} from "@/lib/services/wallet.service";
import { useWalletRealtime } from "@/lib/hooks/useWalletRealtime";
import { WalletStatementTable } from "@/components/shared/wallet/WalletStatementTable";
import { 
  Wallet, 
  Clock, 
  Lock, 
  Award, 
  TrendingUp, 
  CheckCircle2, 
  AlertTriangle,
  RefreshCw,
  Info
} from "lucide-react";

export function ExpertWalletView() {
  const [wallet, setWallet] = useState<UserWallet | null>(null);
  const [quota, setQuota] = useState<ExpertQuotaProgress | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [isLoading, setIsLoading] = useState(true);
  const [filterType, setFilterType] = useState<string>("all");

  const pageRef = useRef(1);
  const requestSeqRef = useRef(0);
  useEffect(() => {
    pageRef.current = pagination.page;
  }, [pagination.page]);

  const loadData = useCallback(async (page = 1, type = filterType, silent = false) => {
    const reqId = ++requestSeqRef.current;
    if (!silent) setIsLoading(true);
    try {
      const [walletRes, quotaRes, stmtRes] = await Promise.all([
        FrontendWalletService.getMyWallet(),
        FrontendWalletService.getMyQuotaProgress(),
        FrontendWalletService.getMyStatement({ page, limit: 20, type }),
      ]);
      if (reqId !== requestSeqRef.current) return;
      setWallet(walletRes);
      setQuota(quotaRes);
      setTransactions(stmtRes.transactions);
      setPagination(stmtRes.pagination);
    } catch (err) {
      if (reqId !== requestSeqRef.current) return;
      console.error("Failed to load expert wallet data:", err);
    } finally {
      if (!silent && reqId === requestSeqRef.current) setIsLoading(false);
    }
  }, [filterType]);

  useEffect(() => {
    void loadData(1, filterType);
  }, [filterType, loadData]);

  useWalletRealtime({
    role: "expert",
    onRefresh: () => loadData(pageRef.current, filterType, true),
  });

  const handleFilterChange = (filters: { type?: string }) => {
    if (filters.type) {
      setFilterType(filters.type);
    }
  };

  const handlePageChange = (newPage: number) => {
    loadData(newPage, filterType);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <Wallet className="w-6 h-6 text-indigo-600" />
            Expert Contributor Wallet
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track your educational resource rewards, monthly contribution quotas, and financial statement.
          </p>
        </div>

        <button
          onClick={() => loadData(pagination.page, filterType)}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          Refresh Balance
        </button>
      </div>

      {/* Balance Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Available Balance */}
        <div className="bg-gradient-to-br from-indigo-50 to-indigo-100/50 p-5 rounded-xl border border-indigo-200 shadow-sm">
          <div className="flex items-center justify-between text-indigo-700 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Available Balance</span>
            <Wallet className="w-5 h-5" />
          </div>
          <div className="text-2xl font-bold text-indigo-950 font-mono">
            ₹{wallet ? wallet.available_balance_inr.toFixed(2) : "0.00"}
          </div>
          <p className="text-[11px] text-indigo-600/90 mt-1">
            Cleared rewards available for internal platform utility.
          </p>
        </div>

        {/* Pending Balance */}
        <div className="bg-gradient-to-br from-amber-50 to-amber-100/50 p-5 rounded-xl border border-amber-200 shadow-sm">
          <div className="flex items-center justify-between text-amber-700 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Pending Rewards</span>
            <Clock className="w-5 h-5" />
          </div>
          <div className="text-2xl font-bold text-amber-950 font-mono">
            ₹{wallet ? wallet.pending_balance_inr.toFixed(2) : "0.00"}
          </div>
          <p className="text-[11px] text-amber-700/90 mt-1">
            Under 14-day quality hold period before release.
          </p>
        </div>

        {/* Locked Balance */}
        <div className="bg-gradient-to-br from-slate-50 to-slate-100/50 p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-700 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Locked Balance</span>
            <Lock className="w-5 h-5" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono">
            ₹{wallet ? wallet.locked_balance_inr.toFixed(2) : "0.00"}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Reserved funds subject to administrative review.
          </p>
        </div>

        {/* Monthly Earnings */}
        <div className="bg-gradient-to-br from-emerald-50 to-emerald-100/50 p-5 rounded-xl border border-emerald-200 shadow-sm">
          <div className="flex items-center justify-between text-emerald-700 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Monthly Earnings</span>
            <TrendingUp className="w-5 h-5" />
          </div>
          <div className="text-2xl font-bold text-emerald-950 font-mono">
            ₹{quota ? quota.earningsInr.toFixed(2) : "0.00"}
          </div>
          <p className="text-[11px] text-emerald-600/90 mt-1">
            Capped at ₹{quota ? quota.maxEarningsInr.toFixed(2) : "1,000.00"} per month.
          </p>
        </div>
      </div>

      {/* Monthly Quota & Reward Tracker */}
      {quota && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-semibold text-slate-800 flex items-center gap-2 text-sm">
                <Award className="w-4 h-4 text-amber-500" />
                Monthly Contributor Quota & Reward Eligibility ({quota.month})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Maintain minimum Free resource contributions to unlock premium reward eligibility.
              </p>
            </div>

            {quota.isEligibleForRewards ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Active Reward Eligibility
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800 border border-amber-200">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                Quota Incomplete (Rewards Paused)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
            {/* Free Resource Contribution Quota */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-medium text-slate-700">Free Content Contribution:</span>
                <span className="font-mono font-semibold text-slate-900">
                  {quota.freeResourcesPublished} / {quota.freeQuotaTarget} resources
                </span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div
                  className={`h-2.5 rounded-full transition-all duration-500 ${
                    quota.isFreeQuotaMet ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((quota.freeResourcesPublished / (quota.freeQuotaTarget || 1)) * 100)
                    )}%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-slate-500">
                {quota.isFreeQuotaMet
                  ? "✓ Minimum free contribution met for this month."
                  : `Upload ${quota.freeQuotaTarget - quota.freeResourcesPublished} more free resource(s) to activate premium rewards.`}
              </p>
            </div>

            {/* Premium Resource Contribution Quota */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-medium text-slate-700">Premium Content Contribution:</span>
                <span className="font-mono font-semibold text-slate-900">
                  {quota.premiumResourcesPublished} / {quota.premiumQuotaTarget} resources
                </span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div
                  className={`h-2.5 rounded-full transition-all duration-500 ${
                    quota.isPremiumQuotaMet ? "bg-indigo-600" : "bg-indigo-400"
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (quota.premiumResourcesPublished / (quota.premiumQuotaTarget || 1)) * 100
                      )
                    )}%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Rewarded count: {quota.rewardsEarnedCount} / {quota.rewardCountCap} max premium rewards.
              </p>
            </div>
          </div>

          <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
            <Info className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
            <span>
              <strong>Reward Policy:</strong> Each approved and published premium resource awards ₹50.00 into your pending balance. Following a 14-day quality and copyright holding period, funds transition directly into your available balance.
            </span>
          </div>
        </div>
      )}

      {/* Transaction Statement Table */}
      <WalletStatementTable
        transactions={transactions}
        isLoading={isLoading}
        onFilterChange={handleFilterChange}
        pagination={pagination}
        onPageChange={handlePageChange}
      />
    </div>
  );
}
