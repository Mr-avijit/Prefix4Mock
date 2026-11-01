"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { signOut } from "@/lib/auth/actions";
import toast from "react-hot-toast";

export function SuspendedActions() {
  const router = useRouter();

  const handleSignOut = async () => {
    await signOut();
    toast.success("Signed out safely.");
    router.push("/");
  };

  return (
    <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
      <button
        onClick={handleSignOut}
        className="w-full sm:w-auto px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 transition-colors flex items-center justify-center gap-2"
      >
        <LogOut className="w-3.5 h-3.5" />
        Sign Out Safely
      </button>
    </div>
  );
}
