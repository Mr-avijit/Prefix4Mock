"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Lock, Clock, Sparkles, X, ArrowRight, ShieldCheck } from "lucide-react";

export interface TrialExpiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  role?: "student" | "aspirant" | "expert" | "admin" | string;
  isQuotaLocked?: boolean;
  customMessage?: string;
}

export default function TrialExpiryModal({
  isOpen,
  onClose,
  role = "student",
  isQuotaLocked = false,
  customMessage,
}: TrialExpiryModalProps) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Keyboard accessibility: Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        handleDismiss();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const handleDismiss = () => {
    try {
      if (typeof window !== "undefined") {
        sessionStorage.setItem("prefix4mock_trial_expiry_dismissed", "true");
      }
    } catch (_) {}
    onClose();
  };

  const handleSubscribeNow = () => {
    handleDismiss();
    const targetRole = role === "aspirant" ? "aspirant" : "student";
    router.push(`/${targetRole}/billing`);
  };

  if (!mounted || !isOpen) return null;

  const title = isQuotaLocked
    ? "Trial Quota Exhausted"
    : "Your Free Trial Has Ended";

  const defaultMessage = isQuotaLocked
    ? "You have used all trial assessments under your plan policy. Subscribe now to unlock unlimited assessments and full features of Prefix4Mock."
    : "Your trial period is over. Subscribe now to continue using all features of Prefix4Mock.";

  const message = customMessage || defaultMessage;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/80 dark:bg-slate-950/90 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="trial-expiry-title"
      >
        {/* Backdrop click dismisses */}
        <div
          className="absolute inset-0 cursor-default"
          onClick={handleDismiss}
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 16 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden p-6 text-slate-900 dark:text-slate-100 z-10"
        >
          {/* Top subtle highlight gradient */}
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500 via-indigo-500 to-sky-500" />

          {/* Close button */}
          <button
            type="button"
            onClick={handleDismiss}
            className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <X size={18} />
          </button>

          {/* Icon Badge */}
          <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 mb-5 mx-auto">
            {isQuotaLocked ? <Lock size={28} /> : <Clock size={28} />}
          </div>

          {/* Header */}
          <div className="text-center mb-4">
            <h3
              id="trial-expiry-title"
              className="text-xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              {title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              {message}
            </p>
          </div>

          {/* Preserved Data Assurance Box */}
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 text-xs text-slate-600 dark:text-slate-300 mb-6">
            <ShieldCheck size={18} className="text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Your past attempt data is safe.
              </span>{" "}
              All test scores, performance analytics, and history remain securely stored in your account.
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleSubscribeNow}
              className="flex-1 flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-lg shadow-indigo-600/25 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <Sparkles size={16} />
              <span>Subscribe Now</span>
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-sm transition-colors text-center"
            >
              Dismiss
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

