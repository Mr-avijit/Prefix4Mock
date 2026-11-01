import React from "react";
import { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { ShieldAlert, Mail } from "lucide-react";
import { SuspendedActions } from "./SuspendedActions";

export const metadata: Metadata = {
  title: "Account Suspended | Prefix 4 Mock",
  description: "Your account access is currently restricted.",
};

export default async function SuspendedPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminSupabase = createAdminClient() as any;
  const { data: userRow } = await adminSupabase
    .from("users")
    .select("account_status, email, phone")
    .eq("id", user.id)
    .maybeSingle();

  const accountStatus = userRow?.account_status || user.user_metadata?.account_status || "suspended";

  if (accountStatus === "approved" || accountStatus === "active") {
    redirect("/onboarding");
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between relative overflow-hidden selection:bg-amber-500 selection:text-white">
      {/* Background ambient lighting gradients */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[500px] bg-gradient-to-b from-orange-600/10 via-amber-600/5 to-transparent blur-3xl pointer-events-none" />

      {/* Header Bar */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-6 py-5 flex items-center justify-between border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-600 to-orange-500 flex items-center justify-center font-black text-white text-base shadow-lg shadow-amber-500/20">
            P
          </div>
          <span className="font-bold text-lg text-white tracking-tight">
            Prefix <span className="text-amber-400">4</span> Mock
          </span>
        </div>
        <div className="text-xs font-semibold text-amber-300 bg-amber-500/10 px-3 py-1.5 rounded-full border border-amber-500/20">
          Account Access Restricted
        </div>
      </header>

      {/* Main Content Card */}
      <div className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl mx-auto rounded-3xl bg-slate-900/90 border border-slate-800 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-6 text-center">
          <div className="w-16 h-16 rounded-3xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto shadow-xl shadow-amber-500/10">
            <ShieldAlert className="w-8 h-8 stroke-[2.2]" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Account Access Suspended
            </h1>
            <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
              Your account access has been temporarily suspended by system policy or administrative decision.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 text-left space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Account Contact
              </span>
              <span className="text-sm font-medium text-white flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-blue-400" />
                {user.email || userRow?.email || "User"}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-800/60">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Access Status
              </span>
              <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/30">
                {accountStatus.toUpperCase()}
              </span>
            </div>
          </div>

          <SuspendedActions />
        </div>
      </div>

      <footer className="relative z-10 w-full max-w-7xl mx-auto px-6 py-4 text-center text-xs text-slate-500 border-t border-slate-800/40">
        © {new Date().getFullYear()} Prefix 4 Mock. Academic & Enterprise Mock Test Platform.
      </footer>
    </main>
  );
}
