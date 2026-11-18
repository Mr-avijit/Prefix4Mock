// frontend/components/subscription/AccessRestrictionBanner.tsx
"use client";

import React from "react";
import {
  Lock,
  Clock,
  AlertTriangle,
  ShieldAlert,
  ArrowRight,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import { LifecycleStatus } from "@/types/user-subscription";

interface AccessRestrictionBannerProps {
  status: LifecycleStatus | string;
  reasonCode?: string | null;
  message?: string | null;
  onUpgradeClick?: () => void;
  className?: string;
}

export default function AccessRestrictionBanner({
  status,
  reasonCode,
  message,
  onUpgradeClick,
  className = "",
}: AccessRestrictionBannerProps) {
  // Determine if restricted
  const isQuotaLocked =
    status === "trial_exhausted" || reasonCode === "TRIAL_QUOTA_LOCKED";
  const isTimeExpired =
    status === "trial_expired" ||
    status === "paid_expired" ||
    reasonCode === "TRIAL_TIME_EXPIRED";
  const isExpertRequired =
    status === "expert_subscription_required" ||
    reasonCode === "EXPERT_SUBSCRIPTION_REQUIRED";

  const isRestricted = isQuotaLocked || isTimeExpired || isExpertRequired;

  if (!isRestricted) {
    return null;
  }

  let title = "Assessment Access Restricted";
  let description =
    message ||
    "An active entitlement or valid trial balance is required to proceed.";
  let Icon = Lock;
  let bgClass = "bg-amber-500/10 border-amber-500/20";
  let textClass = "text-amber-600 dark:text-amber-400";
  let badgeText = "Access Locked";

  if (isQuotaLocked) {
    title = "Trial Quota Exhausted (Dual-Lock Active)";
    description =
      message ||
      "You have consumed either your Mock or Quiz trial quota. Under Prefix4Mock policy, completing all attempts of either assessment type locks the trial for all new starts. Upgrade to a paid plan for unlimited access.";
    Icon = ShieldAlert;
    bgClass = "bg-rose-500/10 border-rose-500/20";
    textClass = "text-rose-600 dark:text-rose-400";
    badgeText = "Quota Exhausted";
  } else if (isTimeExpired) {
    title = "Trial Validity Window Elapsed";
    description =
      message ||
      "Your free trial duration has ended. All your past scores, attempt analytics, and study notes remain permanently preserved in your vault. Upgrade to resume full practice access.";
    Icon = Clock;
    bgClass = "bg-amber-500/10 border-amber-500/20";
    textClass = "text-amber-600 dark:text-amber-400";
    badgeText = "Period Expired";
  } else if (isExpertRequired) {
    title = "Expert Faculty Plan Required";
    description =
      message ||
      "Expert accounts require an active paid subscription to author question banks, schedule mocks, and invigilate control rooms. Free trials are not available for faculty roles.";
    Icon = Lock;
    bgClass = "bg-purple-500/10 border-purple-500/20";
    textClass = "text-purple-600 dark:text-purple-400";
    badgeText = "Subscription Required";
  }

  return (
    <div
      className={`p-5 rounded-2xl border transition-all shadow-xs ${bgClass} ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className={`p-2.5 rounded-xl bg-card border shrink-0 ${textClass}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold text-foreground">{title}</h4>
              <span
                className={`text-[10px] uppercase font-black tracking-wider px-2 py-0.5 rounded-full ${bgClass} ${textClass}`}
              >
                {badgeText}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed max-w-2xl">
              {description}
            </p>

            <div className="mt-3 flex items-center gap-4 text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-1.5 text-foreground">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                Past analytics preserved
              </span>
              <span className="flex items-center gap-1.5 text-foreground">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                Instant activation on plan purchase
              </span>
            </div>
          </div>
        </div>

        {onUpgradeClick && (
          <button
            type="button"
            onClick={onUpgradeClick}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-all shadow-xs cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Explore Plans</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

