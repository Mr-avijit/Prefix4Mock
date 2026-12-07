"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { 
  FrontendWalletService, 
  UserWallet, 
  WalletTransaction 
} from "@/lib/services/wallet.service";
import { useWalletRealtime } from "@/lib/hooks/useWalletRealtime";
import { WalletStatementTable } from "@/components/shared/wallet/WalletStatementTable";
import { 
  Wallet, 
  CreditCard, 
  RefreshCw, 
  HelpCircle,
  GraduationCap
} from "lucide-react";

export function StudentWalletView() {
  const [wallet, setWallet] = useState<UserWallet | null>(null);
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
      const [walletRes, stmtRes] = await Promise.all([
        FrontendWalletService.getMyWallet(),
        FrontendWalletService.getMyStatement({ page, limit: 20, type }),
      ]);
      if (reqId !== requestSeqRef.current) return;
      setWallet(walletRes);
      setTransactions(stmtRes.transactions);
      setPagination(stmtRes.pagination);
    } catch (err) {
      if (reqId !== requestSeqRef.current) return;
      console.error("Failed to load student wallet data:", err);
    } finally {
      if (!silent && reqId === requestSeqRef.current) setIsLoading(false);
    }
  }, [filterType]);

  useEffect(() => {
    void loadData(1, filterType);
  }, [filterType, loadData]);

  useWalletRealtime({
    role: "student",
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
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-indigo-600" />
            Student Account Wallet
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage your subscription refund credits, promo credits, and platform balance.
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

      {/* Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
            Usable for subscription renewals, mock test access, and library access.
          </p>
        </div>

        {/* Refund Credits */}
        <div className="bg-gradient-to-br from-emerald-50 to-emerald-100/50 p-5 rounded-xl border border-emerald-200 shadow-sm">
          <div className="flex items-center justify-between text-emerald-700 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Subscription Refunds</span>
            <CreditCard className="w-5 h-5" />
          </div>
          <div className="text-2xl font-bold text-emerald-950 font-mono">
            ₹{transactions
              .filter((tx) => tx.transaction_type === "subscription_refund")
              .reduce((sum, tx) => sum + tx.amount_inr, 0)
              .toFixed(2)}
          </div>
          <p className="text-[11px] text-emerald-600/90 mt-1">
            Total refunded from cancelled school / student plans.
          </p>
        </div>

        {/* Wallet Status */}
        <div className="bg-gradient-to-br from-slate-50 to-slate-100/50 p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-700 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Account Status</span>
            <HelpCircle className="w-5 h-5" />
          </div>
          <div className="text-lg font-bold text-slate-900 flex items-center gap-2">
            {wallet?.is_frozen ? (
              <span className="text-rose-600">Frozen</span>
            ) : (
              <span className="text-emerald-600">Active & Verified</span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {wallet?.is_frozen
              ? `Hold reason: ${wallet.freeze_reason || "Admin review"}`
              : "Wallet is in good standing with zero restrictions."}
          </p>
        </div>
      </div>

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
