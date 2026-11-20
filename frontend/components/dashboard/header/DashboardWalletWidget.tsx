"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Wallet, Clock, AlertCircle } from "lucide-react";
import {
  FrontendWalletService,
  UserWallet,
} from "@/lib/services/wallet.service";

interface DashboardWalletWidgetProps {
  role: string;
}

export default function DashboardWalletWidget({ role }: DashboardWalletWidgetProps) {
  const router = useRouter();
  const [wallet, setWallet] = useState<UserWallet | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<boolean>(false);

  const normalizedRole = (role || "").toLowerCase();

  // Resolve target route by role
  const getWalletHref = (): string => {
    switch (normalizedRole) {
      case "admin":
        return "/admin/wallet";
      case "expert":
        return "/expert/wallet";
      case "aspirant":
        return "/aspirant/wallet";
      case "student":
      default:
        return "/student/wallet";
    }
  };

  const fetchWallet = useCallback(async () => {
    try {
      setLoading(true);
      setError(false);
      const data = await FrontendWalletService.getMyWallet();
      setWallet(data);
    } catch (err: any) {
      console.warn("[DashboardWalletWidget] Failed to load wallet balance:", err.message);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  const handleNavigate = () => {
    router.push(getWalletHref());
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleNavigate();
    }
  };

  // Format pending balance display if applicable
  const pendingInr = wallet?.pending_balance_inr || 0;
  const hasPending = pendingInr > 0;

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 animate-pulse">
        <div className="w-4 h-4 rounded-full bg-slate-300 dark:bg-slate-700" />
        <div className="hidden sm:flex flex-col gap-1">
          <div className="w-10 h-2 bg-slate-300 dark:bg-slate-700 rounded" />
          <div className="w-14 h-3 bg-slate-300 dark:bg-slate-700 rounded" />
        </div>
      </div>
    );
  }

  if (error || !wallet) {
    return (
      <button
        type="button"
        onClick={handleNavigate}
        onKeyDown={handleKeyDown}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs transition cursor-pointer"
        title="Open Wallet"
        aria-label="Open Wallet"
      >
        <Wallet className="w-4 h-4 text-slate-400" />
        <span className="hidden sm:inline font-semibold">Wallet</span>
      </button>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleNavigate}
      onKeyDown={handleKeyDown}
      aria-label={`Wallet balance: ${wallet.formatted_available || `₹${wallet.available_balance_inr.toFixed(2)}`}`}
      className="group flex items-center gap-2.5 px-3 py-1 rounded-xl bg-slate-50/90 hover:bg-slate-100 dark:bg-slate-900/80 dark:hover:bg-slate-800/90 border border-slate-200/80 hover:border-indigo-400 dark:border-slate-700/80 dark:hover:border-indigo-500/80 transition-all cursor-pointer shadow-xs active:scale-95 select-none focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
    >
      {/* Wallet Icon */}
      <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-500/20 transition shrink-0">
        <Wallet className="w-4 h-4" />
      </div>

      {/* Balance Text Container */}
      <div className="flex flex-col text-left leading-tight">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300">
            Wallet
          </span>
          {hasPending && (
            <span
              className="hidden lg:inline-flex items-center gap-0.5 text-[9px] font-bold px-1 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400"
              title={`₹${pendingInr.toFixed(2)} in pending quality hold`}
            >
              <Clock className="w-2.5 h-2.5" />
              <span>+₹{pendingInr.toFixed(0)}</span>
            </span>
          )}
        </div>

        <span className="text-xs font-black text-slate-900 dark:text-white tracking-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition">
          {wallet.formatted_available || `₹${wallet.available_balance_inr.toFixed(2)}`}
        </span>
      </div>
    </div>
  );
}
