"use client";

import React, { useState } from "react";
import { Rocket, Link2, Ticket, BarChart3 } from "lucide-react";
import toast from "react-hot-toast";
import GetStartedAction from "./GetStartedAction";
import { PartnerTab } from "../dashboard/types";

interface GetStartedCardProps {
  referralLink?: string | null;
  onCopyReferralLink: (link: string) => Promise<void>;
  onNavigateTab: (tab: PartnerTab) => void;
}

export default function GetStartedCard({
  referralLink,
  onCopyReferralLink,
  onNavigateTab,
}: GetStartedCardProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const canCopyLink = Boolean(referralLink && referralLink.trim().length > 0);

  const handleCopyAction = async () => {
    if (!referralLink) return;
    try {
      await onCopyReferralLink(referralLink);
      setCopiedLink(true);
      toast.success("Partner referral link copied!");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Failed to copy referral link.");
    }
  };

  return (
    <section
      aria-label="Get Started"
      className="rounded-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.13)] hover:border-purple-400/60 dark:hover:border-[rgba(139,53,245,0.28)] bg-white dark:bg-[#101626] p-4 sm:p-6 flex flex-col justify-between min-h-[320px] space-y-4 shadow-xs dark:shadow-none transition-colors duration-200 motion-reduce:transition-none"
    >
      <div className="flex items-start gap-2.5">
        <div
          aria-hidden="true"
          className="w-8 h-8 rounded-lg bg-purple-50 border border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF] flex items-center justify-center shrink-0 mt-0.5"
        >
          <Rocket className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#F4F5FA] leading-snug">
            Get Started
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#9AA6BF] mt-0.5">
            Take these quick actions to make the most of your partner account.
          </p>
        </div>
      </div>

      <div className="space-y-3 flex-1 flex flex-col justify-center">
        <GetStartedAction
          title="Share your referral link"
          description="Invite users and grow registrations."
          actionLabel={copiedLink ? "Copied Link" : "Copy Link"}
          icon={Link2}
          disabled={!canCopyLink}
          onClick={handleCopyAction}
          iconAccentClass="bg-purple-50 border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF]"
        />

        <GetStartedAction
          title="Explore assigned coupons"
          description="View and share your available coupons."
          actionLabel="View Coupons"
          icon={Ticket}
          onClick={() => onNavigateTab("coupons")}
          iconAccentClass="bg-purple-50 border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF]"
        />

        <GetStartedAction
          title="Review your performance"
          description="Check clicks, signups and conversions."
          actionLabel="View Analytics"
          icon={BarChart3}
          onClick={() => onNavigateTab("performance")}
          iconAccentClass="bg-purple-50 border-purple-200 text-purple-600 dark:bg-[rgba(139,53,245,0.14)] dark:border-[rgba(139,53,245,0.28)] dark:text-[#B66BFF]"
        />
      </div>
    </section>
  );
}
