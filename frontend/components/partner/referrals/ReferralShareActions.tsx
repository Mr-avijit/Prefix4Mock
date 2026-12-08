"use client";

import React from "react";
import { Send, ExternalLink } from "lucide-react";

interface ReferralShareActionsProps {
  referralLink: string | null;
  disabled?: boolean;
}

export default function ReferralShareActions({
  referralLink,
  disabled = false,
}: ReferralShareActionsProps) {
  const isDisabled = disabled || !referralLink;

  const handleShareWhatsApp = () => {
    if (!referralLink) return;
    const text = `🎓 Prepare for NEET UG with Prefix4Mock! Join using my partner invitation link: ${referralLink}`;
    window.open(
      `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handleShareTelegram = () => {
    if (!referralLink) return;
    const text = `🎓 Prepare for NEET UG with Prefix4Mock! Join using my partner invitation link:`;
    window.open(
      `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0 w-full sm:w-auto">
      <button
        type="button"
        onClick={handleShareWhatsApp}
        disabled={isDisabled}
        aria-label="Share referral link on WhatsApp"
        className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[34px] px-3.5 py-1.5 text-xs font-semibold rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-[rgba(16,201,151,0.28)] dark:bg-[rgba(16,201,151,0.12)] dark:text-[#10C997] dark:hover:bg-[rgba(16,201,151,0.2)] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
      >
        <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>WhatsApp</span>
      </button>

      <button
        type="button"
        onClick={handleShareTelegram}
        disabled={isDisabled}
        aria-label="Share referral link on Telegram"
        className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[34px] px-3.5 py-1.5 text-xs font-semibold rounded-xl border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-[rgba(56,189,248,0.28)] dark:bg-[rgba(56,189,248,0.12)] dark:text-[#38BDF8] dark:hover:bg-[rgba(56,189,248,0.2)] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
      >
        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Telegram</span>
      </button>
    </div>
  );
}
