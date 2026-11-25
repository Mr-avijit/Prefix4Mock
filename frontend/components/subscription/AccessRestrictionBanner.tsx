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
  // Determine if restricted or in warning state
  const isGracePeriod =
    status === "paid_grace_period" ||
    status === "grace_period" ||
    reasonCode === "GRACE_PERIOD_ACTIVE";
  const isGraceExpired =
    status === "payment_failed" ||
    reasonCode === "GRACE_PERIOD_EXPIRED";
  const isQuotaLocked =
    status === "trial_exhausted" || reasonCode === "TRIAL_QUOTA_LOCKED";
  const isTimeExpired =
    status === "trial_expired" ||
    status === "paid_expired" ||
    reasonCode === "TRIAL_TIME_EXPIRED";
  const isExpertRequired =
    status === "expert_subscription_required" ||
    reasonCode === "EXPERT_SUBSCRIPTION_REQUIRED";
  const isGuardianRequired = reasonCode === "GUARDIAN_CONSENT_REQUIRED";
  const isGuardianPending = reasonCode === "GUARDIAN_CONSENT_PENDING";
  const isGuardianDeclined = reasonCode === "GUARDIAN_CONSENT_DECLINED";
  const isGuardianRevoked = reasonCode === "GUARDIAN_CONSENT_REVOKED";
  const isDobRequired = reasonCode === "DOB_REQUIRED";

  const isRestricted =
    isQuotaLocked ||
    isTimeExpired ||
    isExpertRequired ||
    isGracePeriod ||
    isGraceExpired ||
    isGuardianRequired ||
    isGuardianPending ||
    isGuardianDeclined ||
    isGuardianRevoked ||
    isDobRequired;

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
  let buttonText = "Explore Plans";

  if (isGracePeriod) {
    title = "Payment Failed — Your Access Is Temporarily Active";
    description =
      message ||
      "Your payment could not be completed. Your access will remain active until the 24-hour grace period expires. Please complete your payment before the deadline to avoid losing access.";
    Icon = AlertTriangle;
    bgClass = "bg-amber-500/10 border-amber-500/20";
    textClass = "text-amber-600 dark:text-amber-400";
    badgeText = "Grace Period Active (24h Window)";
    buttonText = "Complete Payment / Retry";
  } else if (isGraceExpired) {
    title = "Subscription Payment Required";
    description =
      message ||
      "Your 24-hour billing grace period has ended. Renew or complete your payment to restore access to protected Prefix4Mock features.";
    Icon = Lock;
    bgClass = "bg-rose-500/10 border-rose-500/20";
    textClass = "text-rose-600 dark:text-rose-400";
    badgeText = "Payment Required";
    buttonText = "Renew Subscription";
  } else if (isQuotaLocked) {
    title = "Trial Quota Exhausted (Dual-Lock Active)";
    description =
      message ||
      "You have consumed either your Mock or Quiz trial quota. Under Prefix4Mock policy, completing all attempts of either assessment type locks the trial for all new starts. Upgrade to a paid plan for unlimited access.";
    Icon = ShieldAlert;
    bgClass = "bg-rose-500/10 border-rose-500/20";
    textClass = "text-rose-600 dark:text-rose-400";
    badgeText = "Quota Exhausted";
    buttonText = "Explore Plans";
  } else if (isTimeExpired) {
    title = "Trial Validity Window Elapsed";
    description =
      message ||
      "Your free trial duration has ended. All your past scores, attempt analytics, and study notes remain permanently preserved in your vault. Upgrade to resume full practice access.";
    Icon = Clock;
    bgClass = "bg-amber-500/10 border-amber-500/20";
    textClass = "text-amber-600 dark:text-amber-400";
    badgeText = "Period Expired";
    buttonText = "Explore Plans";
  } else if (isExpertRequired) {
    title = "Expert Faculty Plan Required";
    description =
      message ||
      "Expert accounts require an active paid subscription to author question banks, schedule mocks, and invigilate control rooms. Free trials are not available for faculty roles.";
    Icon = Lock;
    bgClass = "bg-purple-500/10 border-purple-500/20";
    textClass = "text-purple-600 dark:text-purple-400";
    badgeText = "Subscription Required";
    buttonText = "Explore Plans";
  } else if (isGuardianRequired) {
    title = "Guardian Consent Required for Minors";
    description =
      message ||
      "Under platform policy, students under 18 years of age require verified guardian consent before purchasing a subscription. Please configure and verify your guardian in your profile.";
    Icon = ShieldAlert;
    bgClass = "bg-amber-500/10 border-amber-500/20";
    textClass = "text-amber-600 dark:text-amber-400";
    badgeText = "Guardian Verification Required";
    buttonText = "Verify Guardian";
  } else if (isGuardianPending) {
    title = "Awaiting Guardian Authorization";
    description =
      message ||
      "Your guardian's contact channel has been verified, but affirmative consent is pending. An authorization link was dispatched to your guardian. Once they review and grant consent, subscription checkout will be unlocked.";
    Icon = Clock;
    bgClass = "bg-blue-500/10 border-blue-500/20";
    textClass = "text-blue-600 dark:text-blue-400";
    badgeText = "Awaiting Guardian Approval";
    buttonText = "View Guardian Status";
  } else if (isGuardianDeclined) {
    title = "Guardian Consent Declined";
    description =
      message ||
      "Your guardian reviewed the authorization request and explicitly declined consent. Subscription checkout cannot proceed without affirmative guardian consent.";
    Icon = AlertTriangle;
    bgClass = "bg-rose-500/10 border-rose-500/20";
    textClass = "text-rose-600 dark:text-rose-400";
    badgeText = "Consent Declined";
    buttonText = "Update Guardian Info";
  } else if (isGuardianRevoked) {
    title = "Guardian Consent Revoked";
    description =
      message ||
      "Previously granted guardian consent was revoked. Future subscription purchases require a new guardian verification and authorization request.";
    Icon = Lock;
    bgClass = "bg-rose-500/10 border-rose-500/20";
    textClass = "text-rose-600 dark:text-rose-400";
    badgeText = "Consent Revoked";
    buttonText = "Request Re-authorization";
  } else if (isDobRequired) {
    title = "Date of Birth Required";
    description =
      message ||
      "Your Date of Birth is required to verify your subscription and assessment eligibility. Please complete your Date of Birth in your Profile to continue.";
    Icon = AlertTriangle;
    bgClass = "bg-amber-500/10 border-amber-500/20";
    textClass = "text-amber-600 dark:text-amber-400";
    badgeText = "Profile Incomplete";
    buttonText = "Complete Profile";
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
            <span>{buttonText}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

