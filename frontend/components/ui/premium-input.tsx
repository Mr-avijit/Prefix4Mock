"use client";

import React, { forwardRef } from "react";
import { LucideIcon, Lock, CheckCircle2, AlertCircle } from "lucide-react";

// ─── TYPES ───────────────────────────────────────────────────────────────────

export interface PremiumInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  required?: boolean;
  icon?: LucideIcon;
  error?: string;
  success?: boolean;
  helperText?: string;
  containerClassName?: string;
}

export interface VerifiedInputProps {
  label?: string;
  value: string;
  provider?: "google" | "email" | "phone" | "none";
  avatarUrl?: string | null;
  fullName?: string;
  badgeText?: string;
  icon?: LucideIcon;
  containerClassName?: string;
}

export interface PremiumSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  required?: boolean;
  icon?: LucideIcon;
  error?: string;
  helperText?: string;
  containerClassName?: string;
  options: Array<{ value: string; label: string }>;
}

// ─── PREMIUM INPUT COMPONENT ──────────────────────────────────────────────────

export const PremiumInput = forwardRef<HTMLInputElement, PremiumInputProps>(
  (
    {
      label,
      required,
      icon: Icon,
      error,
      success,
      helperText,
      containerClassName = "",
      className = "",
      disabled,
      placeholder,
      value,
      ...props
    },
    ref
  ) => {
    return (
      <div className={`space-y-1.5 w-full text-left ${containerClassName}`}>
        {label && (
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-wider transition-colors group-focus-within:text-slate-800 dark:group-focus-within:text-slate-100">
            {label}
            {required && <span className="text-rose-400 font-bold ml-1">*</span>}
          </label>
        )}

        <div className="relative flex items-center group">
          {Icon && (
            <div className="absolute left-3.5 pointer-events-none text-slate-400 group-focus-within:text-blue-400 transition-colors duration-200 shrink-0">
              <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </div>
          )}

          <input
            ref={ref}
            disabled={disabled}
            value={value}
            placeholder={placeholder}
            className={`w-full h-[48px] sm:h-[52px] ${
              Icon ? "pl-11" : "pl-4"
            } ${
              success || error ? "pr-10" : "pr-4"
            } bg-background/60 dark:bg-slate-950/70 border ${
              error
                ? "border-rose-500/80 bg-rose-500/5 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
                : "border-border/90 hover:border-border/100 dark:border-slate-800/90 dark:hover:border-slate-700/90 focus:border-blue-500/80 focus:ring-2 focus:ring-blue-500/20"
            } rounded-xl text-xs sm:text-sm font-medium text-foreground dark:text-slate-100 placeholder:text-muted-foreground placeholder:font-normal focus:outline-none transition-all duration-200 ease-out disabled:opacity-50 disabled:cursor-not-allowed shadow-inner ${className}`}
            {...props}
          />

          {error && (
            <div className="absolute right-3.5 text-rose-400 pointer-events-none shrink-0">
              <AlertCircle className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </div>
          )}

          {!error && success && (
            <div className="absolute right-3.5 text-emerald-400 pointer-events-none shrink-0">
              <CheckCircle2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </div>
          )}
        </div>

        {error ? (
          <p className="text-[11px] font-medium text-rose-400 flex items-center gap-1 animate-in fade-in duration-150">
            {error}
          </p>
        ) : helperText ? (
          <p className="text-[11px] text-muted-foreground leading-normal">{helperText}</p>
        ) : null}
      </div>
    );
  }
);
PremiumInput.displayName = "PremiumInput";

// ─── VERIFIED READ-ONLY INPUT COMPONENT ──────────────────────────────────────

export function VerifiedInput({
  label = "Verified Identity",
  value,
  provider = "none",
  avatarUrl,
  fullName,
  badgeText = "Verified",
  icon: Icon = Lock,
  containerClassName = "",
}: VerifiedInputProps) {
  const [avatarError, setAvatarError] = React.useState(false);

  return (
    <div className={`space-y-1.5 w-full text-left ${containerClassName}`}>
      {label && (
        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-wider">
          {label}
        </label>
      )}

      <div className="h-[50px] sm:h-[54px] px-3.5 bg-background dark:bg-slate-950 border border-border/90 dark:border-slate-800/90 rounded-xl flex items-center justify-between shadow-inner">
        <div className="flex items-center gap-2.5 min-w-0 pr-2">
          {/* Google Official G SVG Indicator if Google provider */}
          {provider === "google" && (
            <div className="p-1 rounded-lg bg-card dark:bg-slate-900 border border-border dark:border-slate-800 shrink-0">
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
            </div>
          )}

          {avatarUrl && !avatarError ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={avatarUrl}
              alt={fullName || value}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover border border-border/80 dark:border-slate-700/60 shadow-sm shrink-0"
              onError={() => setAvatarError(true)}
            />
          ) : (
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-sm shrink-0 border border-blue-400/30">
              {(fullName || value || "U").charAt(0).toUpperCase()}
            </div>
          )}

          <div className="flex flex-col min-w-0">
            <span className="font-semibold text-foreground dark:text-white text-xs sm:text-sm truncate leading-tight">
              {value}
            </span>
            <span className="text-[10px] text-muted-foreground truncate flex items-center gap-1">
              <Icon className="w-3 h-3 text-muted-foreground shrink-0" />
              Verified Identity ({provider})
            </span>
          </div>
        </div>

        <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20 flex items-center gap-1 shrink-0">
          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
          {badgeText}
        </span>
      </div>
    </div>
  );
}

// ─── PREMIUM SELECT COMPONENT ────────────────────────────────────────────────

export const PremiumSelect = forwardRef<HTMLSelectElement, PremiumSelectProps>(
  (
    {
      label,
      required,
      icon: Icon,
      error,
      helperText,
      containerClassName = "",
      className = "",
      options,
      value,
      ...props
    },
    ref
  ) => {
    return (
      <div className={`space-y-1.5 w-full text-left ${containerClassName}`}>
        {label && (
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-wider transition-colors group-focus-within:text-slate-800 dark:group-focus-within:text-slate-100">
            {label}
            {required && <span className="text-rose-400 font-bold ml-1">*</span>}
          </label>
        )}

        <div className="relative flex items-center group">
          {Icon && (
            <div className="absolute left-3.5 pointer-events-none text-slate-400 group-focus-within:text-blue-400 transition-colors duration-200 shrink-0">
              <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </div>
          )}

          <select
            ref={ref}
            value={value}
            className={`w-full h-[48px] sm:h-[52px] ${
              Icon ? "pl-11" : "pl-4"
            } pr-10 bg-background/60 dark:bg-slate-950/70 border ${
              error
                ? "border-rose-500/80 bg-rose-500/5 focus:border-rose-500"
                : "border-border/90 hover:border-border/100 dark:border-slate-800/90 dark:hover:border-slate-700/90 focus:border-blue-500/80 focus:ring-2 focus:ring-blue-500/20"
            } rounded-xl text-xs sm:text-sm font-medium text-foreground dark:text-slate-100 focus:outline-none transition-all duration-200 ease-out cursor-pointer appearance-none shadow-inner ${className}`}
            {...props}
          >
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-card text-foreground dark:bg-slate-900 dark:text-slate-100 py-2">
                {opt.label}
              </option>
            ))}
          </select>

          <div className="absolute right-3.5 pointer-events-none text-muted-foreground group-focus-within:text-blue-400 transition-colors duration-200 shrink-0">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>

        {error ? (
          <p className="text-[11px] font-medium text-rose-400">{error}</p>
        ) : helperText ? (
          <p className="text-[11px] text-muted-foreground leading-normal">{helperText}</p>
        ) : null}
      </div>
    );
  }
);
PremiumSelect.displayName = "PremiumSelect";
