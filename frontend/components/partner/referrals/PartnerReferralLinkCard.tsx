"use client";

import React, { useState } from "react";
import { Link2, CheckCircle2, Copy, Check, AlertCircle, RefreshCw } from "lucide-react";
import ReferralShareActions from "./ReferralShareActions";
import IndependentTrackingBanner from "./IndependentTrackingBanner";

interface PartnerReferralLinkCardProps {
  referralLink: string | null;
  trackingConfirmedActive: boolean;
  error?: string | null;
  onRetry?: () => void;
  onCopyLink: (url: string) => Promise<void>;
}

export default function PartnerReferralLinkCard({
  referralLink,
  trackingConfirmedActive,
  error = null,
  onRetry,
  onCopyLink,
}: PartnerReferralLinkCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!referralLink) return;
    await onCopyLink(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section
      aria-label="Your Partner Referral Link"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] hover:border-purple-400/60 dark:hover:border-[rgba(139,53,245,0.3)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-4 shadow-xs dark:shadow-none transition-colors duration-200 motion-reduce:transition-none"
    >
      {/* Top Row: Title + Badge + Social Share Buttons */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            aria-hidden="true"
            className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF] flex items-center justify-center shrink-0"
          >
            <Link2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA] leading-snug">
                Your Partner Referral Link
              </h2>
              {trackingConfirmedActive && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-[rgba(16,201,151,0.28)] dark:bg-[rgba(16,201,151,0.12)] dark:text-[#10C997] text-[10px] font-semibold">
                  <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Tracking Active</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
              Students who sign up through your referral link are automatically attributed to your
              partner profile.
            </p>
          </div>
        </div>

        <ReferralShareActions referralLink={referralLink} disabled={Boolean(error)} />
      </div>

      {/* URL Copy Bar or Error Fallback */}
      {error || !referralLink ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-300/80 bg-amber-50 dark:border-[rgba(231,169,39,0.3)] dark:bg-[rgba(231,169,39,0.08)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="w-4 h-4 text-amber-600 dark:text-[#E7A927] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="text-amber-900 dark:text-[#F4F5FA]">
              {error || "Official referral link is unavailable for your partner profile."}
            </span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 bg-white text-amber-900 hover:bg-amber-100 dark:border-[rgba(231,169,39,0.35)] dark:bg-[#12182A] dark:text-[#F4F5FA] dark:hover:bg-[#182038] transition-colors cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="flex-1 min-w-0 rounded-xl bg-slate-50 border border-slate-200 dark:bg-[#090D19] dark:border-[rgba(148,163,184,0.13)] px-3.5 py-2.5 flex items-center">
            <span className="font-mono text-xs sm:text-[13px] text-slate-800 dark:text-[#F4F5FA] break-all select-all">
              {referralLink}
            </span>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy Referral Link"
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[#8B35F5] hover:bg-[#7A28E2] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-200 shrink-0" aria-hidden="true" />
                <span>Link Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Link</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Independent Tracking Info Panel */}
      <IndependentTrackingBanner />
    </section>
  );
}
