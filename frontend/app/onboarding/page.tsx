import React from "react";
import { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";

export const metadata: Metadata = {
  title: "First-Login Onboarding | Prefix 4 Mock",
  description:
    "Complete your profile setup, select your target exams or subject qualifications, and customize your mock test environment.",
};

export default async function OnboardingPage() {
  const user = await getAuthenticatedUser();
  const supabase = await createClient();

  if (!user) {
    redirect("/");
  }

  // Fetch user role first to redirect Admin immediately
  const { data: roleData } = await supabase
    .from("user_roles")
    .select("roles(code)")
    .eq("user_id", user.id)
    .maybeSingle();

  const joinedRole = Array.isArray(roleData?.roles) ? roleData.roles[0] : roleData?.roles;
  const roleCode = joinedRole && typeof joinedRole === "object" && "code" in joinedRole
    ? (joinedRole as { code: string }).code
    : null;

  if (roleCode === "admin") {
    redirect("/admin/dashboard");
  }

  // Fetch registration status and onboarding completion status
  const { data: userData } = await supabase
    .from("users")
    .select("account_status")
    .eq("id", user.id)
    .maybeSingle();

  const { data: profileData } = await supabase
    .from("user_profiles")
    .select("onboarding_completed")
    .eq("user_id", user.id)
    .maybeSingle();

  // If they don't have a record in public.users, they are unregistered
  if (!userData) {
    redirect("/?auth=signup");
  }

  const accountStatus = userData.account_status;
  if (accountStatus === "pending") {
    redirect("/?auth=pending");
  } else if (accountStatus === "rejected") {
    redirect("/?auth=rejected");
  } else if (accountStatus === "suspended" || accountStatus === "blocked") {
    redirect("/?auth=suspended");
  } else if (accountStatus === "deleted") {
    redirect("/?auth=signup");
  }

  // If onboarding is already completed, redirect to the dashboard
  if (profileData?.onboarding_completed) {
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const joinedRole = Array.isArray(roleData?.roles) ? roleData.roles[0] : roleData?.roles;
    const roleCode = joinedRole && typeof joinedRole === "object" && "code" in joinedRole
      ? (joinedRole as { code: string }).code
      : null;

    if (roleCode === "admin") {
      redirect("/admin/dashboard");
    } else if (roleCode === "expert") {
      redirect("/expert/dashboard");
    } else if (roleCode === "aspirant") {
      redirect("/aspirant/dashboard");
    } else if (roleCode === "student") {
      redirect("/student/dashboard");
    } else {
      redirect("/");
    }
  }


  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between relative overflow-hidden selection:bg-blue-500 selection:text-white">
      {/* Background ambient lighting gradients */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[500px] bg-gradient-to-b from-blue-600/10 via-indigo-600/5 to-transparent blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header Bar */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-6 py-5 flex items-center justify-between border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center font-black text-white text-base shadow-lg shadow-blue-500/20">
            P
          </div>
          <span className="font-bold text-lg text-white tracking-tight">
            Prefix <span className="text-blue-400">4</span> Mock
          </span>
        </div>
        <div className="text-xs font-semibold text-slate-400 bg-slate-900/80 px-3 py-1.5 rounded-full border border-slate-800">
          Account Setup Portal
        </div>
      </header>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 flex items-center justify-center">
        <OnboardingWizard />
      </div>

      {/* Footer */}
      <footer className="relative z-10 w-full max-w-7xl mx-auto px-6 py-4 text-center text-xs text-slate-500 border-t border-slate-800/40">
        © {new Date().getFullYear()} Prefix 4 Mock. Academic & Enterprise Mock Test Platform. All rights reserved.
      </footer>
    </main>
  );
}
