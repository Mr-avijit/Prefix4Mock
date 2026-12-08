"use client";

import React, { useState } from "react";
import { Handshake, Copy, Check } from "lucide-react";
import toast from "react-hot-toast";
import { PartnerProfileData } from "../dashboard/types";
import type { ReferralIdentityResponse } from "@/lib/services/referral.service";

interface PartnerIdentityCardProps {
  partner: PartnerProfileData | null;
  referralIdentity: ReferralIdentityResponse | null;
  onCopyText: (value: string) => Promise<void>;
}

export default function PartnerIdentityCard({
  partner,
  referralIdentity,
  onCopyText,
}: PartnerIdentityCardProps) {
  const [copiedField, setCopiedField] = useState<"code" | "link" | null>(null);

  const partnerCode = partner?.partnerCode || "";
  const referralLink = referralIdentity?.referralLink || "";

  const handleCopy = async (kind: "code" | "link") => {
    const targetValue = kind === "code" ? partnerCode : referralLink;
    if (!targetValue) return;
    try {
      await onCopyText(targetValue);
      setCopiedField(kind);
      toast.success(
        kind === "code"
          ? "Partner code copied to clipboard!"
          : "Partner referral link copied!"
      );
      setTimeout(() => {
        setCopiedField((prev) => (prev === kind ? null : prev));
      }, 2000);
    } catch {
      toast.error(
        kind === "code"
          ? "Failed to copy partner code."
          : "Failed to copy referral link."
      );
    }
  };

  return (
    <section
      aria-label="Your partner profile"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] hover:border-purple-400/60 dark:hover:border-[rgba(139,53,245,0.3)] bg-white dark:bg-[#101626] p-4 sm:p-6 space-y-5 shadow-xs dark:shadow-none transition-colors duration-200 motion-reduce:transition-none"
    >
      {/* Top Identity Row */}
      <div className="flex items-center gap-3.5 sm:gap-4">
        <div
          aria-hidden="true"
          className="w-11 h-11 rounded-xl bg-purple-50 border border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF] flex items-center justify-center shrink-0"
        >
          <Handshake className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA] leading-snug">
            Your partner profile
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
            Share your unique link to grow your referrals.
          </p>
        </div>
      </div>

      {/* Partner Code & Official Referral Link Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Partner Code */}
        <div className="lg:col-span-5 space-y-1.5 min-w-0">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#68758F]">
            Partner Code
          </span>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="flex-1 min-w-0 rounded-xl bg-slate-50 border border-slate-200 dark:bg-[#090D19] dark:border-[rgba(148,163,184,0.13)] px-3.5 py-2.5 flex items-center">
              <span className="font-mono text-xs sm:text-[13px] font-semibold text-purple-700 dark:text-[#B66BFF] break-all select-all">
                {partnerCode || "Unavailable"}
              </span>
            </div>
            <button
              type="button"
              disabled={!partnerCode}
              onClick={() => handleCopy("code")}
              aria-label="Copy Partner Code"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl bg-[#8B35F5] hover:bg-[#7A28E2] active:bg-[#6E22CF] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors duration-150 motion-reduce:transition-none cursor-pointer shrink-0 whitespace-nowrap"
            >
              {copiedField === "code" ? (
                <Check className="w-3.5 h-3.5 text-emerald-300 dark:text-[#10C997]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedField === "code" ? "Copied" : "Copy"}</span>
            </button>
          </div>
        </div>

        {/* Referral Link */}
        <div className="lg:col-span-7 space-y-1.5 min-w-0">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#68758F]">
            Referral Link
          </span>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="flex-1 min-w-0 rounded-xl bg-slate-50 border border-slate-200 dark:bg-[#090D19] dark:border-[rgba(148,163,184,0.13)] px-3.5 py-2.5 flex items-center">
              <span className="font-mono text-xs sm:text-[13px] text-slate-800 dark:text-[#F4F5FA] break-all sm:truncate select-all">
                {referralLink || "Referral link unavailable"}
              </span>
            </div>
            <button
              type="button"
              disabled={!referralLink}
              onClick={() => handleCopy("link")}
              aria-label="Copy Referral Link"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl bg-[#8B35F5] hover:bg-[#7A28E2] active:bg-[#6E22CF] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors duration-150 motion-reduce:transition-none cursor-pointer shrink-0 whitespace-nowrap"
            >
              {copiedField === "link" ? (
                <Check className="w-3.5 h-3.5 text-emerald-300 dark:text-[#10C997]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedField === "link" ? "Copied" : "Copy Link"}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
