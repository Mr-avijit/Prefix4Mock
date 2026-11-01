import React from "react";
import { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { Clock, Mail, CheckCircle2 } from "lucide-react";
import { PendingActions } from "./PendingActions";

export const metadata: Metadata = {
  title: "Account Under Review | Prefix 4 Mock",
  description: "Your registration is submitted and pending administrator approval.",
};

export default async function PendingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  // Fetch current account status from authoritative source (public.users)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminSupabase = createAdminClient() as any;
  const { data: userRow } = await adminSupabase
    .from("users")
    .select("account_status, email, phone")
    .eq("id", user.id)
    .maybeSingle();

  const accountStatus = userRow?.account_status || user.user_metadata?.account_status || "pending";

  // If account is approved or active, redirect away from pending page
  if (accountStatus === "approved" || accountStatus === "active") {
    const { data: profile } = await adminSupabase
      .from("user_profiles")
      .select("onboarding_completed")
      .eq("user_id", user.id)
      .maybeSingle();

    const onboardingCompleted =
      user.user_metadata?.onboarding_completed === true ||
      profile?.onboarding_completed === true;

    if (!onboardingCompleted) {
      redirect("/onboarding");
    } else {
      const role = user.user_metadata?.role || "student";
      redirect(`/${role}/dashboard`);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between relative overflow-hidden selection:bg-blue-500 selection:text-white">
      {/* Background ambient lighting gradients */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[500px] bg-gradient-to-b from-amber-600/10 via-indigo-600/5 to-transparent blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-amber-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header Bar */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-6 py-5 flex items-center justify-between border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-indigo-600 flex items-center justify-center font-black text-white text-base shadow-lg shadow-amber-500/20">
            P
          </div>
          <span className="font-bold text-lg text-white tracking-tight">
            Prefix <span className="text-amber-400">4</span> Mock
          </span>
        </div>
        <div className="text-xs font-semibold text-amber-300 bg-amber-500/10 px-3 py-1.5 rounded-full border border-amber-500/20 flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
          Pending Admin Approval
        </div>
      </header>

      {/* Main Content Card */}
      <div className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl mx-auto rounded-3xl bg-slate-900/90 border border-slate-800 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-6 text-center">
          {/* Status Badge Icon */}
          <div className="w-16 h-16 rounded-3xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto shadow-xl shadow-amber-500/10">
            <Clock className="w-8 h-8 stroke-[2.2]" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Account Registration Under Review
            </h1>
            <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
              Your identity has been verified. To maintain enterprise quality and security, new registrations are reviewed by the platform administrator before dashboard access is unlocked.
            </p>
          </div>

          {/* Account Identity Card */}
          <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 text-left space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Registered Contact
              </span>
              <span className="text-sm font-medium text-white flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-blue-400" />
                {user.email || userRow?.email || userRow?.phone || "Verified User"}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-800/60">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Current Status
              </span>
              <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/30">
                PENDING APPROVAL
              </span>
            </div>
          </div>

          {/* What happens next box */}
          <div className="p-4 rounded-2xl bg-slate-950/40 border border-slate-800/80 text-left space-y-2">
            <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              What happens next?
            </div>
            <ul className="text-xs text-slate-400 space-y-1.5 pl-5 list-disc">
              <li>An administrator will review your account details.</li>
              <li>Once approved, signing in will immediately take you to First-Login Onboarding.</li>
              <li>Approval usually takes 1 to 24 hours.</li>
            </ul>
          </div>

          <PendingActions />
        </div>
      </div>

      {/* Footer */}
      <footer className="relative z-10 w-full max-w-7xl mx-auto px-6 py-4 text-center text-xs text-slate-500 border-t border-slate-800/40">
        © {new Date().getFullYear()} Prefix 4 Mock. Academic & Enterprise Mock Test Platform.
      </footer>
    </main>
  );
}
