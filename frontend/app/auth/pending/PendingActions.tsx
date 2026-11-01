"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, LogOut } from "lucide-react";
import { signOut } from "@/lib/auth/actions";
import toast from "react-hot-toast";

export function PendingActions() {
  const router = useRouter();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = () => {
    setIsRefreshing(true);
    toast.loading("Checking approval status...", { id: "refresh-status" });
    router.refresh();
    setTimeout(() => {
      setIsRefreshing(false);
      toast.success("Status checked.", { id: "refresh-status" });
    }, 800);
  };

  const handleSignOut = async () => {
    await signOut();
    toast.success("Signed out safely.");
    router.push("/");
  };

  return (
    <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
      <button
        onClick={handleRefresh}
        disabled={isRefreshing}
        className="w-full sm:w-auto px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 transition-colors flex items-center justify-center gap-2"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-amber-400" : ""}`} />
        Check Status
      </button>

      <button
        onClick={handleSignOut}
        className="w-full sm:w-auto px-5 py-2.5 bg-slate-900 hover:bg-slate-850 text-slate-400 hover:text-slate-200 text-xs font-semibold rounded-xl border border-slate-800 transition-colors flex items-center justify-center gap-2"
      >
        <LogOut className="w-3.5 h-3.5" />
        Sign Out Safely
      </button>
    </div>
  );
}
