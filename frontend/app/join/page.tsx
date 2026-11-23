"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, AlertCircle, ArrowRight, Sparkles, ShieldCheck, Users, Trophy } from "lucide-react";
import { FrontendReferralService, ReferralValidationResponse } from "@/lib/services/referral.service";

function JoinContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawRef = searchParams.get("ref") || "";

  const [referralCode, setReferralCode] = useState<string>(rawRef);
  const [isValidating, setIsValidating] = useState<boolean>(Boolean(rawRef));
  const [validationResult, setValidationResult] = useState<ReferralValidationResponse | null>(null);
  const [captureStatus, setCaptureStatus] = useState<"idle" | "capturing" | "captured" | "failed">("idle");

  useEffect(() => {
    if (!rawRef) {
      setIsValidating(false);
      return;
    }

    let isMounted = true;
    setIsValidating(true);
    setCaptureStatus("capturing");

    // 1. Capture referral landing visit & store cookie
    FrontendReferralService.captureReferral(rawRef, "/join")
      .then((res) => {
        if (!isMounted) return;
        if (res.success) {
          setCaptureStatus("captured");
        } else {
          setCaptureStatus("failed");
        }
      })
      .catch(() => {
        if (isMounted) setCaptureStatus("failed");
      });

    // 2. Validate referral code for display
    FrontendReferralService.validateReferralCode(rawRef)
      .then((res) => {
        if (!isMounted) return;
        setValidationResult(res);
        setIsValidating(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setValidationResult({
          valid: false,
          code: rawRef,
          status: "revoked",
          referrerType: "partner",
          message: "Unable to validate referral code.",
        });
        setIsValidating(false);
      });

    return () => {
      isMounted = false;
    };
  }, [rawRef]);

  const handleGetStarted = () => {
    // If on same page or redirecting to home, trigger registration modal
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("trigger_auth_modal", {
          detail: { view: "signup", referralCode: rawRef },
        })
      );
    }
    router.push("/?auth=signup");
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl relative overflow-hidden">
        {/* Glow ambient background accent */}
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Brand Header */}
        <div className="text-center mb-8 relative z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-4 border border-primary/20">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Prefix4Mock VIP Invitation</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Welcome to Prefix4Mock
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            India&apos;s leading high-yield NEET UG test series &amp; analytics platform.
          </p>
        </div>

        {/* Referral Status Banner */}
        <div className="mb-8 relative z-10">
          {isValidating ? (
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 animate-pulse flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
              <div className="w-5 h-5 rounded-full bg-slate-300 dark:bg-slate-700 animate-spin" />
              <span>Verifying referral code {rawRef}...</span>
            </div>
          ) : validationResult?.valid ? (
            <div className="p-5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 flex items-start gap-4">
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-emerald-900 dark:text-emerald-300 text-sm">
                    Referred by {validationResult.referrerName || "Authorized Partner"}
                  </span>
                  <span className="inline-block px-2 py-0.5 rounded text-xs font-mono font-medium bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700">
                    {validationResult.code}
                  </span>
                </div>
                <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                  Your referral attribution is active. Complete your signup to connect with your mentor/institution.
                </p>
              </div>
            </div>
          ) : rawRef ? (
            <div className="p-5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 flex items-start gap-4">
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <span className="font-semibold text-amber-900 dark:text-amber-300 text-sm">
                  Referral code not found or inactive
                </span>
                <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                  {validationResult?.message || "You can still create an account and begin your NEET UG preparation journey."}
                </p>
              </div>
            </div>
          ) : (
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
              <Users className="w-5 h-5 text-primary" />
              <span>Join thousands of aspirants preparing with Prefix4Mock mock tests.</span>
            </div>
          )}
        </div>

        {/* Feature Highlights Grid */}
        <div className="grid grid-cols-2 gap-3 mb-8 relative z-10">
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <Trophy className="w-5 h-5 text-amber-500 mb-1.5" />
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-200">AIR Rank Predictor</h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Real-time percentile &amp; state ranking comparison</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <ShieldCheck className="w-5 h-5 text-emerald-500 mb-1.5" />
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-200">NTA Standard Mocks</h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Timed simulation identical to NEET UG examination</p>
          </div>
        </div>

        {/* CTA Actions */}
        <div className="space-y-3 relative z-10">
          <button
            onClick={handleGetStarted}
            className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-primary hover:bg-primary/95 text-white font-medium text-sm transition-all duration-200 shadow-lg shadow-primary/25 active:scale-[0.99]"
          >
            <span>Create Account &amp; Claim Access</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <Link
            href="/"
            className="block text-center text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-300 py-1 transition-colors"
          >
            Explore Platform Features First
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function JoinPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <JoinContent />
    </Suspense>
  );
}
