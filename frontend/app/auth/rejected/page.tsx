import React from "react";
import { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { XCircle, Mail } from "lucide-react";
import { RejectedActions } from "./RejectedActions";

export const metadata: Metadata = {
  title: "Account Not Approved | Prefix 4 Mock",
  description: "Your registration application was not approved.",
};

export default async function RejectedPage() {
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

  const accountStatus = userRow?.account_status || user.user_metadata?.account_status || "rejected";

  if (accountStatus === "approved" || accountStatus === "active") {
    redirect("/onboarding");
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between relative overflow-hidden selection:bg-rose-500 selection:text-white">
      {/* Background ambient lighting gradients */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[500px] bg-gradient-to-b from-rose-600/10 via-red-600/5 to-transparent blur-3xl pointer-events-none" />

      {/* Header Bar */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-6 py-5 flex items-center justify-between border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-rose-600 to-red-500 flex items-center justify-center font-black text-white text-base shadow-lg shadow-rose-500/20">
            P
          </div>
          <span className="font-bold text-lg text-white tracking-tight">
            Prefix <span className="text-rose-400">4</span> Mock
          </span>
        </div>
        <div className="text-xs font-semibold text-rose-300 bg-rose-500/10 px-3 py-1.5 rounded-full border border-rose-500/20">
          Account Status: Rejected
        </div>
      </header>

      {/* Main Content Card */}
      <div className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl mx-auto rounded-3xl bg-slate-900/90 border border-slate-800 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-6 text-center">
          <div className="w-16 h-16 rounded-3xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto shadow-xl shadow-rose-500/10">
            <XCircle className="w-8 h-8 stroke-[2.2]" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Registration Application Not Approved
            </h1>
            <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
              We regret to inform you that your registration application was not approved by the administrator at this time.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 text-left space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Account Email / Contact
              </span>
              <span className="text-sm font-medium text-white flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-blue-400" />
                {user.email || userRow?.email || "User"}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-800/60">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Decision Status
              </span>
              <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-300 border border-rose-500/30">
                REJECTED
              </span>
            </div>
          </div>

          <RejectedActions />
        </div>
      </div>

      <footer className="relative z-10 w-full max-w-7xl mx-auto px-6 py-4 text-center text-xs text-slate-500 border-t border-slate-800/40">
        © {new Date().getFullYear()} Prefix 4 Mock. Academic & Enterprise Mock Test Platform.
      </footer>
    </main>
  );
}
