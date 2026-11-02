"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  GraduationCap,
  Target,
  Award,
  CheckCircle,
  Loader2,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  LogOut,
  UserCheck,
} from "lucide-react";
import { getOnboardingState, completeOnboarding, OnboardingState } from "@/lib/auth/onboardingActions";
import { StudentStepForm } from "./StudentStepForm";
import { AspirantStepForm } from "./AspirantStepForm";
import { ExpertStepForm } from "./ExpertStepForm";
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
      if (res.token) {
        try {
          sessionStorage.setItem("app_session_token", res.token);
        } catch (_) {}
      }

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
      <div className="min-h-[75vh] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="relative">
          <div className="w-14 h-14 rounded-full border-2 border-blue-500/30 border-t-blue-500 animate-spin" />
          <UserCheck className="w-6 h-6 text-blue-400 absolute inset-0 m-auto" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-white">Verifying Account Status</h3>
          <p className="text-sm text-slate-400">Validating approval permissions and profile state...</p>
        </div>
      </div>
    );
  }

  const role = state?.role || "student";

  const getRoleTheme = () => {
    switch (role) {
      case "expert":
        return {
          badgeBg: "bg-amber-500/10 border-amber-500/30 text-amber-300",
          icon: Award,
          color: "text-amber-400",
          btnGradient: "from-amber-600 to-orange-600",
          title: "Expert & Content Author Portal",
        };
      case "aspirant":
        return {
          badgeBg: "bg-indigo-500/10 border-indigo-500/30 text-indigo-300",
          icon: Target,
          color: "text-indigo-400",
          btnGradient: "from-indigo-600 to-blue-600",
          title: "Aspirant Competitive Portal",
        };
      default:
        return {
          badgeBg: "bg-blue-500/10 border-blue-500/30 text-blue-300",
          icon: GraduationCap,
          color: "text-blue-400",
          btnGradient: "from-blue-600 to-indigo-600",
          title: "Student Academic Portal",
        };
    }
  };

  const theme = getRoleTheme();
  const RoleIcon = theme.icon;

  return (
    <div className="w-full max-w-2xl mx-auto py-8 px-4 sm:px-6">
      {/* Top Header Card */}
      <div className="relative overflow-hidden rounded-3xl bg-slate-900/80 border border-slate-800/80 backdrop-blur-xl p-6 sm:p-8 shadow-2xl mb-6">
        <div className="absolute top-0 right-0 -mt-8 -mr-8 w-40 h-40 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 -mb-8 -ml-8 w-40 h-40 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-800/60">
          <div className="flex items-center gap-3">
            <div className={`p-3 rounded-2xl border ${theme.badgeBg}`}>
              <RoleIcon className={`w-6 h-6 ${theme.color}`} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-white tracking-tight">{theme.title}</h1>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  Step {step} of 3
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                First-Login Profile Setup • {state?.displayName} ({state?.email})
              </p>
            </div>
          </div>

          <button
            onClick={handleSignOut}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors bg-slate-800/50 hover:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700/50 self-end sm:self-center"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>

        {/* Progress Bar */}
        <div className="grid grid-cols-3 gap-2 mt-6">
          <div
            className={`h-1.5 rounded-full transition-all duration-500 ${
              step >= 1 ? "bg-gradient-to-r from-blue-500 to-indigo-500" : "bg-slate-800"
            }`}
          />
          <div
            className={`h-1.5 rounded-full transition-all duration-500 ${
              step >= 2 ? "bg-gradient-to-r from-indigo-500 to-blue-500" : "bg-slate-800"
            }`}
          />
          <div
            className={`h-1.5 rounded-full transition-all duration-500 ${
              step >= 3 ? "bg-emerald-500" : "bg-slate-800"
            }`}
          />
        </div>

        <div className="flex justify-between text-[11px] font-medium text-slate-400 mt-2 px-0.5">
          <span className={step >= 1 ? "text-blue-400 font-semibold" : ""}>1. Confirm Identity</span>
          <span className={step >= 2 ? "text-indigo-400 font-semibold" : ""}>2. Profile Details</span>
          <span className={step >= 3 ? "text-emerald-400 font-semibold" : ""}>3. Launch Dashboard</span>
        </div>
      </div>

      {/* Main Step Content Card */}
      <div className="relative overflow-hidden rounded-3xl bg-slate-900/90 border border-slate-800 backdrop-blur-xl p-6 sm:p-8 shadow-2xl">
        {step === 1 && (
          <div className="space-y-6 text-left">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-emerald-400" />
                Account Approved & Verified
              </h2>
              <p className="text-sm text-slate-400">
                Your account is approved. Confirm your registered identity below to proceed with first-login setup.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Full Display Name
                </span>
                <span className="text-sm font-bold text-white">{state?.displayName}</span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-800/60">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Verified Contact
                </span>
                <span className="text-sm font-medium text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4" />
                  {state?.email || "Verified Contact"}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-800/60">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Account Status
                </span>
                <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                  {state?.accountStatus?.toUpperCase() || "APPROVED"}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-800/60">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Assigned Role
                </span>
                <span className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg border ${theme.badgeBg}`}>
                  {role}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-200/90 leading-relaxed flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
              <div>
                Next up, customize your dashboard preferences and academic/authoring details for <span className="font-semibold text-white uppercase">{role}</span> mode.
              </div>
            </div>

            <button
              onClick={() => setStep(2)}
              className="w-full py-3.5 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-medium text-sm rounded-xl transition-all shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2 group"
            >
              Continue to Step 2
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        )}

        {step === 2 && (
          <div>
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
          <div className="py-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto shadow-xl shadow-emerald-500/10">
              <CheckCircle className="w-8 h-8 stroke-[2.5]" />
            </div>
            <div className="space-y-1">
              <h2 className="text-2xl font-bold text-white">Onboarding Complete!</h2>
              <p className="text-sm text-slate-400">
                Your profile has been saved. Launching your personalized {role} dashboard...
              </p>
            </div>
            <div className="pt-4 flex items-center justify-center gap-2 text-xs text-blue-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Redirecting to /{role}/dashboard...</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
