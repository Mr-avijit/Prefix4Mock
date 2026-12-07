"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Wallet, Clock } from "lucide-react";
import {
  FrontendWalletService,
  UserWallet,
} from "@/lib/services/wallet.service";
import { getWalletBalanceAction } from "@/lib/actions/wallet";
import { useWalletRealtime } from "@/lib/hooks/useWalletRealtime";

interface DashboardWalletWidgetProps {
  role: string;
  initialWallet?: UserWallet | null;
}

const ELIGIBLE_WIDGET_ROLES = new Set(["student", "aspirant", "expert"]);

/**
 * Format balance in Indian Rupees (INR) using authoritative locale formatting.
 */
function formatINR(amount?: number, formatted?: string): string {
  if (formatted && formatted.trim().length > 0) {
    return formatted;
  }
  if (typeof amount === "number") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  }
  return "₹0.00";
}

export default function DashboardWalletWidget({
  role,
  initialWallet = null,
}: DashboardWalletWidgetProps) {
  const router = useRouter();
  const [wallet, setWallet] = useState<UserWallet | null>(initialWallet);
  const [loading, setLoading] = useState<boolean>(!initialWallet);
  const [error, setError] = useState<boolean>(false);
  const requestSeqRef = useRef(0);

  const normalizedRole = (role || "").toLowerCase();
  const isEligibleBeneficiary = ELIGIBLE_WIDGET_ROLES.has(normalizedRole);

  // Resolve target route by role
  const getWalletHref = (): string => {
    switch (normalizedRole) {
      case "expert":
        return "/expert/wallet";
      case "aspirant":
        return "/aspirant/wallet";
      case "student":
      default:
        return "/student/wallet";
    }
  };

  const refreshWallet = useCallback(async (isSilent = false) => {
    if (!isEligibleBeneficiary) {
      return;
    }
    const reqId = ++requestSeqRef.current;
    try {
      // Primary: Authoritative Server Action directly connecting to Express backend pg.Pool
      const serverResult = await getWalletBalanceAction().catch(() => null);
      if (reqId !== requestSeqRef.current) return;
      if (serverResult?.success && serverResult.wallet) {
        setWallet(serverResult.wallet);
        setError(false);
        return;
      }

      // Secondary: Standard Client Service routed through Next.js proxy
      const data = await FrontendWalletService.getMyWallet().catch(() => null);
      if (reqId !== requestSeqRef.current) return;
      if (data && typeof data === "object") {
        setWallet(data);
        setError(false);
        return;
      }

      setError(true);
    } catch (err: unknown) {
      if (reqId !== requestSeqRef.current) return;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn("[DashboardWalletWidget] Failed to load wallet balance:", msg);
      setError(true);
    } finally {
      if (!isSilent && reqId === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [isEligibleBeneficiary]);

  useEffect(() => {
    if (!isEligibleBeneficiary) {
      setLoading(false);
      return;
    }
    let ignore = false;
    const run = async () => {
      if (!ignore) {
        await refreshWallet(false);
      }
    };
    void run();
    return () => {
      ignore = true;
    };
  }, [isEligibleBeneficiary, refreshWallet]);

  // Multi-layer real-time synchronization (SSE + Supabase Realtime + BroadcastChannel + reconnect)
  useWalletRealtime({
    role: normalizedRole,
    enabled: isEligibleBeneficiary,
    onRefresh: () => refreshWallet(true),
  });

  if (!isEligibleBeneficiary) {
    return null;
  }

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

  // 1. Loading State (Shimmer skeleton matching pill geometry)
  if (loading && !wallet) {
    return (
      <div
        className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 animate-pulse select-none"
        aria-label="Loading wallet balance..."
      >
        <div className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-700 shrink-0" />
        <div className="hidden sm:flex flex-col gap-1 text-left">
          <div className="w-10 h-2 bg-slate-200 dark:bg-slate-700 rounded" />
          <div className="w-16 h-3 bg-slate-200 dark:bg-slate-700 rounded" />
        </div>
      </div>
    );
  }

  // 2. Error / Unavailable Fallback State (Truthful, non-fabricating, preserved layout)
  if (error && !wallet) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={handleNavigate}
        onKeyDown={handleKeyDown}
        title="Wallet balance temporarily unavailable. Click to open wallet."
        aria-label="Wallet balance unavailable. Click to open wallet."
        className="group flex items-center gap-2.5 px-3 py-1 rounded-xl bg-slate-50/90 hover:bg-slate-100 dark:bg-slate-900/80 dark:hover:bg-slate-800/90 border border-slate-200/80 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700 transition-all cursor-pointer shadow-xs active:scale-95 select-none focus:outline-none focus:ring-2 focus:ring-slate-500/40"
      >
        <div className="p-1.5 rounded-lg bg-slate-500/10 text-slate-400 dark:text-slate-500 group-hover:bg-slate-500/20 transition shrink-0">
          <Wallet className="w-4 h-4" />
        </div>

        <div className="flex flex-col text-left leading-tight">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 group-hover:text-slate-500 dark:group-hover:text-slate-400">
            Wallet
          </span>
          <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 tracking-tight">
            Unavailable
          </span>
        </div>
      </div>
    );
  }

  // 3. Active Authoritative Balance Display
  const availableDisplay = formatINR(
    wallet?.available_balance_inr,
    wallet?.formatted_available
  );

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleNavigate}
      onKeyDown={handleKeyDown}
      aria-label={`Wallet balance: ${availableDisplay}`}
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
          {availableDisplay}
        </span>
      </div>
    </div>
  );
}
