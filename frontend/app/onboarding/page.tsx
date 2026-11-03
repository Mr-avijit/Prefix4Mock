import React from "react";
import { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";

export const metadata: Metadata = {
  title: "First-Login Onboarding | Prefix 4 Mock",
  description:
    "Complete your profile setup, select your target exams or school details, and customize your mock test environment.",
};

export default async function OnboardingPage() {
  const user = await getAuthenticatedUser();

  if (!user) {
    redirect("/");
  }

  // Redirect Admin immediately to admin dashboard
  if (user.role === "admin") {
    redirect("/admin/dashboard");
  }

  const accountStatus = user.accountStatus;
  if (accountStatus === "pending") {
    redirect("/?auth=pending");
  } else if (accountStatus === "rejected") {
    redirect("/?auth=rejected");
  } else if (accountStatus === "suspended" || accountStatus === "blocked") {
    redirect("/?auth=suspended");
  } else if (accountStatus === "deleted") {
    redirect("/?auth=signup");
  }

  // If onboarding is already completed, redirect to the role dashboard
  if (user.onboardingCompleted) {
    if (user.role === "expert") {
      redirect("/expert/dashboard");
    } else if (user.role === "aspirant") {
      redirect("/aspirant/dashboard");
    } else if (user.role === "student") {
      redirect("/student/dashboard");
    } else {
      redirect("/");
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F8FC] dark:bg-[#060814] text-[#151B36] dark:text-[#F1F5F9] font-sans antialiased selection:bg-[#6547F5] selection:text-white relative overflow-x-hidden transition-colors duration-200">
      {/* Decorative ambient background gradients and polka-dot grid matching design */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-gradient-to-bl from-[#DDD6FE]/40 via-[#EDE9FE]/20 to-transparent dark:from-indigo-950/40 dark:via-purple-950/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-10 right-12 hidden lg:grid grid-cols-6 gap-2.5 opacity-35 dark:opacity-20 pointer-events-none">
        {Array.from({ length: 24 }).map((_, i) => (
          <div key={i} className="w-1.5 h-1.5 rounded-full bg-[#8B5CF6] dark:bg-[#6366F1]" />
        ))}
      </div>
      <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-gradient-to-tr from-[#E0E7FF]/40 to-transparent dark:from-indigo-950/30 rounded-full blur-3xl pointer-events-none" />

      {/* Main Interactive Wizard */}
      <div className="relative z-10 w-full min-h-screen flex flex-col justify-between">
        <OnboardingWizard />
      </div>
    </main>
  );
}
