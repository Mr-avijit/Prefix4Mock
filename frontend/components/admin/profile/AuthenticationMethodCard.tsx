"use client";

import React from "react";
import { KeyRound, ShieldCheck, Mail, Info } from "lucide-react";

interface AuthenticationMethodCardProps {
  authProvider: string;
  authProviderLabel: string;
  email: string;
}

export default function AuthenticationMethodCard({
  authProvider,
  authProviderLabel,
  email,
}: AuthenticationMethodCardProps) {
  const isGoogle = authProvider === "google";

  return (
    <div className="rounded-2xl bg-white/70 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 shadow-md backdrop-blur-xl p-6 sm:p-7 lg:p-8 transition-all h-fit">
      <div className="flex items-center justify-between pb-5 border-b border-slate-200/60 dark:border-slate-800/60">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <KeyRound size={17} className="text-indigo-500" />
            <span>Authentication Method</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Configured sign-in mechanism for your administrator account.
          </p>
        </div>
      </div>

      <div className="pt-5 space-y-4">
        {/* Sleek Enterprise Provider Card */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/50 dark:border-slate-800/50">
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-indigo-500/10 dark:bg-indigo-400/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/20">
              {isGoogle ? (
                <svg className="w-5.5 h-5.5" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.26v3.15C3.25 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.26C.46 8.17 0 9.99 0 12s.46 3.83 1.26 5.42l4.02-3.15z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.7 1.26 6.58l4.02 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                  />
                </svg>
              ) : (
                <Mail size={20} />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {authProviderLabel}
                </h4>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400 border border-emerald-500/20">
                  <ShieldCheck size={11} />
                  Connected
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-all">
                {isGoogle
                  ? `Google OAuth sign-in connected to ${email}`
                  : `Passwordless OTP verification sent to ${email}`}
              </p>
            </div>
          </div>
        </div>

        {/* Compact Passwordless Architecture Banner */}
        <div className="flex items-start gap-3 p-4 rounded-xl bg-slate-50/60 dark:bg-slate-800/30 border border-slate-200/50 dark:border-slate-800/50">
          <Info size={16} className="text-indigo-500 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Passwordless System Architecture:
            </span>{" "}
            Prefix4Mock-New uses passwordless identity verification. Authentication method changes are managed through your account provider.
          </div>
        </div>
      </div>
    </div>
  );
}
