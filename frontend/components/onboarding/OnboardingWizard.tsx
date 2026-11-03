"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  GraduationCap,
  Target,
  Award,
  CheckCircle,
  Check,
  Loader2,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  UserCheck,
} from "lucide-react";
import { getOnboardingState, completeOnboarding, OnboardingState } from "@/lib/auth/onboardingActions";
import { StudentStepForm } from "./StudentStepForm";
import { AspirantStepForm } from "./AspirantStepForm";
import { ExpertStepForm } from "./ExpertStepForm";
import { OnboardingHeader } from "./OnboardingHeader";
import { OnboardingSidebar } from "./OnboardingSidebar";
import { OnboardingFooterPills } from "./OnboardingFooterPills";
import { signOut } from "@/lib/auth/actions";
import { useAuth } from "@/hooks/useAuth";
import toast from "react-hot-toast";

export function OnboardingWizard() {
  const router = useRouter();
  const { refreshSession } = useAuth();

  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<OnboardingState | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  useEffect(() => {
    let mounted = true;
    async function loadState() {
      const res = await getOnboardingState();
      if (!mounted) return;

      if (!res.success || !res.state) {
        toast.error("Authentication session missing. Please sign in.");
        router.push("/?auth=signin");
        return;
      }

      const accountStatus = res.state.accountStatus || "pending";

      // Redirect non-approved account statuses
      if (accountStatus === "pending") {
        router.push("/?auth=pending");
        return;
      }
      if (accountStatus === "rejected") {
        router.push("/?auth=rejected");
        return;
      }
      if (accountStatus === "suspended" || accountStatus === "blocked") {
        router.push("/?auth=suspended");
        return;
      }

      setState(res.state);

      // If onboarding already completed, redirect directly to role dashboard
      if (res.state.onboardingCompleted) {
        const destRole = res.state.role || "student";
        router.push(`/${destRole}/dashboard`);
        return;
      }

      // Resume step based on onboardingStep
      if (
        res.state.onboardingStep === "academic_info" ||
        res.state.onboardingStep === "profile_details"
      ) {
        setStep(2);
      } else {
        setStep(1);
      }

      setLoading(false);
    }

    loadState();
    return () => {
      mounted = false;
    };
  }, [router]);

  const handleFinishOnboarding = async () => {
    const toastId = toast.loading("Finalizing your account setup...");

    const res = await completeOnboarding();

    if (res.success) {
      // Synchronize client AuthProvider context immediately
      try {
        await refreshSession();
      } catch (e) {
        console.warn("[OnboardingWizard] Session refresh notice:", e);
      }

      toast.success("Welcome! Onboarding completed.", { id: toastId });
      setStep(3);

      const targetRole = state?.role || "student";
      const targetDashboard = res.dashboardUrl || `/${targetRole}/dashboard`;

      setTimeout(() => {
        router.push(targetDashboard);
      }, 1200);
    } else {
      toast.error(res.error || "Failed to complete onboarding.", { id: toastId });
    }
  };

  const handleSignOut = async () => {
    await signOut();
    toast.success("Signed out successfully.");
    router.push("/");
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="relative">
          <div className="w-14 h-14 rounded-full border-3 border-[#DDD6FE] dark:border-indigo-950 border-t-[#6547F5] animate-spin" />
          <UserCheck className="w-6 h-6 text-[#6547F5] dark:text-indigo-400 absolute inset-0 m-auto" />
        </div>
        <div>
          <h3 className="text-base font-bold text-[#151B36] dark:text-white">Verifying Account Status</h3>
          <p className="text-xs text-[#68718B] dark:text-slate-400 mt-1">Validating database permissions and profile state...</p>
        </div>
      </div>
    );
  }

  const role = state?.role || "student";

  const getRoleTheme = () => {
    switch (role) {
      case "expert":
        return {
          icon: Award,
          title: "Expert & Content Author Portal",
          sidebarTitle: "Set Up Your Expert Profile",
        };
      case "aspirant":
        return {
          icon: Target,
          title: "Aspirant Competitive Portal",
          sidebarTitle: "Set Up Your Competitive Profile",
        };
      default:
        return {
          icon: GraduationCap,
          title: "Student Academic Portal",
          sidebarTitle: "Set Up Your Academic Profile",
        };
    }
  };

  const theme = getRoleTheme();
  const RoleIcon = theme.icon;

  return (
    <div className="w-full flex flex-col justify-between min-h-screen">
      {/* Top Application Header */}
      <OnboardingHeader onSignOut={handleSignOut} portalTitle="Account Setup Portal" />

      {/* Main Two-Column Layout (Desktop) / Stacked Layout (Mobile/Tablet) */}
      <div className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1 flex flex-col lg:flex-row items-start gap-6 lg:gap-8">
        {/* Left Sidebar */}
        <OnboardingSidebar
          step={step}
          roleTitle={theme.sidebarTitle}
          role={role}
        />

        {/* Right Main Content Column */}
        <div className="flex-1 w-full space-y-5">
          {/* Top Context & Stepper Card */}
          <div className="bg-white dark:bg-[#0B0F19] rounded-3xl border border-[#E7E9F2] dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5 text-left transition-colors">
            {/* Top row: Role Icon, Portal Title, User email, Step badge */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#F0EEFF] dark:bg-indigo-950/60 border border-[#DDD6FE] dark:border-indigo-800/80 flex items-center justify-center shrink-0">
                  <RoleIcon className="w-5 h-5 text-[#6547F5] dark:text-indigo-400" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-[#151B36] dark:text-white tracking-tight">
                    {theme.title}
                  </h2>
                  <p className="text-xs text-[#68718B] dark:text-slate-400 mt-0.5">
                    First-Login Profile Setup • {state?.displayName || "User"} ({state?.email || "Verified Contact"})
                  </p>
                </div>
              </div>
              <div className="self-start sm:self-center">
                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-[#DCFCE7] dark:bg-emerald-950/40 text-[#16A34A] dark:text-emerald-400 border border-[#BBF7D0] dark:border-emerald-800/60">
                  Step {step} of 3
                </span>
              </div>
            </div>

            {/* Horizontal Stepper */}
            <div className="pt-2 max-w-lg mx-auto w-full">
              <div className="flex items-center justify-between relative">
                {/* Step 1 Node */}
                <div className="flex flex-col items-center gap-1.5 relative z-10">
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-xs ${
                      step > 1
                        ? "bg-[#6547F5] text-white"
                        : step === 1
                        ? "bg-[#6547F5] text-white ring-4 ring-[#F0EEFF] dark:ring-indigo-950/80"
                        : "bg-white dark:bg-slate-900 border border-[#E7E9F2] dark:border-slate-800 text-[#8E95A9] dark:text-slate-500"
                    }`}
                  >
                    {step > 1 ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : "1"}
                  </div>
                  <span
                    className={`text-[11px] sm:text-xs font-semibold ${
                      step >= 1 ? "text-[#151B36] dark:text-slate-100" : "text-[#8E95A9] dark:text-slate-500"
                    }`}
                  >
                    Confirm Identity
                  </span>
                </div>

                {/* Connecting line 1 -> 2 */}
                <div
                  className={`flex-1 h-0.5 -mt-5 mx-2 transition-colors ${
                    step >= 2 ? "bg-[#6547F5]" : "bg-[#E7E9F2] dark:bg-slate-800"
                  }`}
                />

                {/* Step 2 Node */}
                <div className="flex flex-col items-center gap-1.5 relative z-10">
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-xs ${
                      step > 2
                        ? "bg-[#6547F5] text-white"
                        : step === 2
                        ? "bg-[#6547F5] text-white ring-4 ring-[#F0EEFF] dark:ring-indigo-950/80"
                        : "bg-white dark:bg-slate-900 border border-[#E7E9F2] dark:border-slate-800 text-[#8E95A9] dark:text-slate-500"
                    }`}
                  >
                    {step > 2 ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : "2"}
                  </div>
                  <span
                    className={`text-[11px] sm:text-xs font-semibold ${
                      step >= 2 ? "text-[#151B36] dark:text-slate-100" : "text-[#8E95A9] dark:text-slate-500"
                    }`}
                  >
                    Profile Details
                  </span>
                </div>

                {/* Connecting line 2 -> 3 */}
                <div
                  className={`flex-1 h-0.5 -mt-5 mx-2 transition-colors ${
                    step >= 3 ? "bg-[#6547F5]" : "bg-[#E7E9F2] dark:bg-slate-800"
                  }`}
                />

                {/* Step 3 Node */}
                <div className="flex flex-col items-center gap-1.5 relative z-10">
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-xs ${
                      step === 3
                        ? "bg-[#6547F5] text-white ring-4 ring-[#F0EEFF] dark:ring-indigo-950/80"
                        : "bg-white dark:bg-slate-900 border border-[#E7E9F2] dark:border-slate-800 text-[#8E95A9] dark:text-slate-500"
                    }`}
                  >
                    {step === 3 ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : "3"}
                  </div>
                  <span
                    className={`text-[11px] sm:text-xs font-semibold ${
                      step >= 3 ? "text-[#151B36] dark:text-slate-100" : "text-[#8E95A9] dark:text-slate-500"
                    }`}
                  >
                    Launch Dashboard
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Dynamic Step Content */}
          {step === 1 && (
            <div className="bg-white dark:bg-[#0B0F19] rounded-3xl border border-[#E7E9F2] dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-6 text-left transition-colors">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800/60 text-[#16A36A] dark:text-emerald-400 text-xs font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Account Approved & Verified</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-[#151B36] dark:text-white tracking-tight">
                  Confirm Your Registered Identity
                </h3>
                <p className="text-xs sm:text-sm text-[#68718B] dark:text-slate-400">
                  Your account is active and approved. Confirm your personal details before setting up your academic preferences.
                </p>
              </div>

              {/* Profile summary card */}
              <div className="p-5 rounded-2xl bg-[#F8F9FE] dark:bg-slate-900/60 border border-[#E7E9F2] dark:border-slate-800 space-y-3.5 transition-colors">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#68718B] dark:text-slate-400 uppercase tracking-wider">
                    Full Display Name
                  </span>
                  <span className="text-sm font-bold text-[#151B36] dark:text-slate-100">{state?.displayName || "—"}</span>
                </div>
                <div className="flex items-center justify-between pt-2.5 border-t border-[#E7E9F2] dark:border-slate-800">
                  <span className="text-xs font-bold text-[#68718B] dark:text-slate-400 uppercase tracking-wider">
                    Verified Contact
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-[#16A36A] dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4" />
                    {state?.email || "Verified Contact"}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2.5 border-t border-[#E7E9F2] dark:border-slate-800">
                  <span className="text-xs font-bold text-[#68718B] dark:text-slate-400 uppercase tracking-wider">
                    Account Status
                  </span>
                  <span className="text-xs font-black uppercase tracking-wider px-2.5 py-1 rounded-lg bg-[#ECFDF5] dark:bg-emerald-950/40 text-[#16A36A] dark:text-emerald-400 border border-[#A7F3D0] dark:border-emerald-800/60">
                    {state?.accountStatus?.toUpperCase() || "APPROVED"}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2.5 border-t border-[#E7E9F2] dark:border-slate-800">
                  <span className="text-xs font-bold text-[#68718B] dark:text-slate-400 uppercase tracking-wider">
                    Assigned Platform Role
                  </span>
                  <span className="text-xs font-black uppercase tracking-wider px-2.5 py-1 rounded-lg bg-[#F0EEFF] dark:bg-indigo-950/60 text-[#6547F5] dark:text-indigo-400 border border-[#DDD6FE] dark:border-indigo-800/80">
                    {role}
                  </span>
                </div>
              </div>

              {/* Information Alert */}
              <div className="p-4 rounded-2xl bg-[#F0EEFF] dark:bg-indigo-950/40 border border-[#DDD6FE] dark:border-indigo-800/80 text-xs text-[#5B21B6] dark:text-indigo-300 leading-relaxed flex items-start gap-3 transition-colors">
                <Sparkles className="w-4 h-4 text-[#6547F5] dark:text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  Next up, customize your academic details from our verified school and exam database for <span className="font-bold text-[#151B36] dark:text-white uppercase">{role}</span> mode.
                </div>
              </div>

              {/* Continue to Step 2 Button */}
              <button
                type="button"
                onClick={() => setStep(2)}
                className="w-full py-3.5 px-6 bg-[#6547F5] hover:bg-[#5538EE] text-white font-bold text-sm rounded-xl transition-all shadow-md shadow-[#6547F5]/25 hover:shadow-lg hover:shadow-[#6547F5]/35 flex items-center justify-center gap-2 group cursor-pointer"
              >
                <span>Continue to Step 2</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="bg-white dark:bg-[#0B0F19] rounded-3xl border border-[#E7E9F2] dark:border-slate-800 p-6 sm:p-8 shadow-xs transition-colors">
              {role === "student" && (
                <StudentStepForm onComplete={handleFinishOnboarding} />
              )}
              {role === "aspirant" && (
                <AspirantStepForm onComplete={handleFinishOnboarding} />
              )}
              {role === "expert" && (
                <ExpertStepForm onComplete={handleFinishOnboarding} />
              )}
            </div>
          )}

          {step === 3 && (
            <div className="bg-white dark:bg-[#0B0F19] rounded-3xl border border-[#E7E9F2] dark:border-slate-800 p-8 sm:p-12 shadow-xs text-center space-y-6 transition-colors">
              <div className="w-16 h-16 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800/60 text-[#16A36A] dark:text-emerald-400 flex items-center justify-center mx-auto shadow-md shadow-emerald-500/10">
                <CheckCircle className="w-8 h-8 stroke-[2.5]" />
              </div>

              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800/60 text-[#16A36A] dark:text-emerald-400 text-xs font-bold">
                  Setup Complete
                </div>
                <h3 className="text-2xl sm:text-3xl font-black text-[#151B36] dark:text-white tracking-tight">
                  Welcome to Prefix4Mock!
                </h3>
                <p className="text-xs sm:text-sm text-[#68718B] dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  Your profile has been saved and your learning dashboard is calibrated. Redirecting you to your workspace...
                </p>
              </div>

              <div className="pt-2 flex items-center justify-center gap-2.5 text-xs font-semibold text-[#6547F5] dark:text-indigo-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Redirecting to /{role}/dashboard...</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Feature Pills Strip */}
      <OnboardingFooterPills />
    </div>
  );
}
