"use client";

import React, { useState, useEffect } from "react";
import {
  Share2,
  Copy,
  Check,
  Tag,
  Ticket,
  Sparkles,
  MessageSquare,
  Mail,
  Info,
  ShieldCheck,
  Send,
  Link as LinkIcon,
  ExternalLink,
  Users,
  MousePointerClick,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import toast from "react-hot-toast";
import { PartnerProfileData, PartnerCouponData } from "./types";
import {
  FrontendReferralService,
  ReferralIdentityResponse,
  ReferralPartnerMetricsResponse,
} from "@/lib/services/referral.service";

interface PartnerReferralsTabProps {
  partner: PartnerProfileData | null;
  coupons: PartnerCouponData[];
  onCopyCode: (code: string) => void;
  onCopyMessage: (coupon: PartnerCouponData) => void;
  onNativeShare: (coupon: PartnerCouponData) => void;
  copiedCode: string | null;
  referralIdentity?: ReferralIdentityResponse | null;
  partnerReferrals?: ReferralPartnerMetricsResponse | null;
  referralsLoading?: boolean;
  referralsError?: string | null;
  onReferralPageChange?: (page: number) => void;
  onRetryReferrals?: () => void;
}

export default function PartnerReferralsTab({
  partner,
  coupons,
  onCopyCode: _onCopyCode,
  onCopyMessage,
  onNativeShare,
  copiedCode: _copiedCode,
  referralIdentity: propReferralIdentity,
  partnerReferrals = null,
  referralsLoading = false,
  referralsError = null,
  onReferralPageChange,
  onRetryReferrals,
}: PartnerReferralsTabProps) {
  const [selectedCouponId, setSelectedCouponId] = useState<string>(
    coupons[0]?.coupon_id || coupons[0]?.id || ""
  );

  const [fallbackReferralIdentity, setFallbackReferralIdentity] =
    useState<ReferralIdentityResponse | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedTemplate, setCopiedTemplate] = useState<string | null>(null);

  const referralIdentity =
    propReferralIdentity !== undefined ? propReferralIdentity : fallbackReferralIdentity;

  // Fallback referral code and link derived from partner profile
  const partnerCodeCanonical = partner?.partnerCode
    ? `REF-${partner.partnerCode.toUpperCase().replace(/[^A-Z0-9]/g, "")}`
    : "REF-PARTNER";

  const origin = typeof window !== "undefined" ? window.location.origin : "https://prefix4mock.com";
  const defaultReferralLink = `${origin}/join?ref=${partnerCodeCanonical}`;

  const activeReferralCode = referralIdentity?.referralCode?.code || partnerCodeCanonical;
  const activeReferralLink = referralIdentity?.referralLink || defaultReferralLink;

  useEffect(() => {
    if (propReferralIdentity !== undefined) return;
    let active = true;
    FrontendReferralService.getMyReferralIdentity()
      .then((data) => {
        if (active && data) setFallbackReferralIdentity(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [propReferralIdentity]);

  const handleCopyReferralLink = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(activeReferralLink);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = activeReferralLink;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand("copy");
        textArea.remove();
      }
      setCopiedLink(true);
      toast.success("Referral link copied to clipboard!");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Failed to copy referral link.");
    }
  };

  const handleShareWhatsApp = () => {
    const text = `🎓 Prepare for NEET UG with Prefix4Mock! Join using my partner invitation link: ${activeReferralLink}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, "_blank");
  };

  const handleShareTelegram = () => {
    const text = `🎓 Prepare for NEET UG with Prefix4Mock! Join using my partner invitation link:`;
    window.open(`https://t.me/share/url?url=${encodeURIComponent(activeReferralLink)}&text=${encodeURIComponent(text)}`, "_blank");
  };

  const selectedCoupon =
    coupons.find((c) => (c.coupon_id || c.id) === selectedCouponId) || coupons[0] || null;

  const code = selectedCoupon ? selectedCoupon.coupon_code || selectedCoupon.coupon_id : "DISCOUNT10";
  const discountLabel = selectedCoupon
    ? selectedCoupon.discount_type === "percentage"
      ? `${selectedCoupon.discount_value}% discount`
      : selectedCoupon.discount_value
      ? `₹${(selectedCoupon.discount_value / 100).toFixed(2)} instant discount`
      : "exclusive student discount"
    : "special discount";

  // Pre-formatted messages
  const shortMessage = `🎓 Prepare smarter with Prefix4Mock! Use my partner coupon code *${code}* during checkout to get ${discountLabel} on mock test packages.`;
  const detailedMessage = `Hi there!\n\nI'm partnering with Prefix4Mock to help you prepare effectively for your competitive exams.\n\nUse promotional code **${code}** at checkout to unlock ${discountLabel} across all eligible test series and practice modules.\n\nHappy practicing and best of luck!`;

  const handleCopyText = async (text: string, templateKey: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand("copy");
        textArea.remove();
      }
      setCopiedTemplate(templateKey);
      toast.success("Promotional text copied!");
      setTimeout(() => setCopiedTemplate(null), 2000);
    } catch {
      toast.error("Failed to copy message.");
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Dedicated Partner Referral Link Card (Phase 11) */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-purple-900/10 via-indigo-900/5 to-transparent border border-purple-500/25 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30">
              <LinkIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <span>Partner Referral Invitation Link</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Tracking Active</span>
                </span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Students who sign up through your referral link are automatically attributed to your partner profile.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-xl transition-colors border border-emerald-500/20"
            >
              <Send className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={handleShareTelegram}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 rounded-xl transition-colors border border-sky-500/20"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Telegram</span>
            </button>
          </div>
        </div>

        {/* Copyable Link Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2 rounded-xl bg-background border border-border">
          <div className="flex-1 px-3 py-1 text-xs font-mono text-muted-foreground truncate select-all">
            {activeReferralLink}
          </div>
          <button
            type="button"
            onClick={handleCopyReferralLink}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-lg transition-all shadow-sm cursor-pointer shrink-0"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-300" />
                <span>Link Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </>
            )}
          </button>
        </div>

        {/* Attribution Decoupling Explainer */}
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-purple-500/5 border border-purple-500/15 text-xs text-muted-foreground">
          <Info className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-foreground">Independent Tracking:</strong> Referral links track student registration regardless of coupon usage. A candidate who joins via your link remains attributed to your profile even if they purchase a subscription later without entering a coupon code.
          </p>
        </div>
      </div>

      {/* 2. Coupon Promotional Sharing Toolkit */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-purple-500/10 via-indigo-500/5 to-transparent border border-purple-500/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30">
            <Share2 className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">
              Coupon Promotional Sharing Toolkit
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
              Equip your prospective students with verified promotional messages. Candidates redeem these codes directly during checkout.
            </p>
          </div>
        </div>

        {selectedCoupon && (
          <div className="flex items-center gap-2 self-stretch sm:self-auto justify-between sm:justify-end">
            <button
              type="button"
              onClick={() => onNativeShare(selectedCoupon)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition-all shadow-md cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Share Selected Code</span>
            </button>
          </div>
        )}
      </div>

      {coupons.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-border rounded-2xl bg-card space-y-3">
          <Ticket className="w-10 h-10 text-muted-foreground/40 mx-auto" />
          <h3 className="text-sm font-bold text-foreground">No coupons available for sharing</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            Once platform administration assigns promotional discount coupons to your partner profile, your ready-to-share message templates will appear here.
          </p>
        </div>
      ) : (
        <>
          {/* Coupon Selector Dropdown if multiple coupons */}
          {coupons.length > 1 && (
            <div className="p-4 rounded-xl border border-border bg-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
              <span className="text-xs font-bold text-foreground">
                Select Active Coupon Asset:
              </span>
              <select
                value={selectedCouponId}
                onChange={(e) => setSelectedCouponId(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono font-bold rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 text-purple-600 dark:text-purple-400 cursor-pointer"
              >
                {coupons.map((c) => (
                  <option key={c.id || c.coupon_id} value={c.coupon_id || c.id}>
                    {c.coupon_code || c.coupon_id} &bull;{" "}
                    {c.discount_type === "percentage"
                      ? `${c.discount_value}% off`
                      : `₹${(Number(c.discount_value || 0) / 100).toFixed(2)} off`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Share Message Templates Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Template 1: Short Social Message */}
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                      Quick Share (Chat / Social)
                    </h3>
                  </div>
                  <span className="text-[10px] font-semibold text-muted-foreground">
                    WhatsApp &bull; Telegram &bull; SMS
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-muted/40 border border-border text-xs text-foreground font-mono leading-relaxed select-all">
                  {shortMessage}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => handleCopyText(shortMessage, "short")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-foreground bg-secondary hover:bg-muted rounded-xl transition-all border border-border cursor-pointer shadow-xs"
                >
                  {copiedTemplate === "short" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-purple-600" />
                  )}
                  <span>{copiedTemplate === "short" ? "Copied" : "Copy Template"}</span>
                </button>
              </div>
            </div>

            {/* Template 2: Detailed Email / Forum Message */}
            <div className="p-5 rounded-2xl border border-border bg-card shadow-xs space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                      Detailed Message (Email / Forum)
                    </h3>
                  </div>
                  <span className="text-[10px] font-semibold text-muted-foreground">
                    Email &bull; Forum &bull; Blog
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-muted/40 border border-border text-xs text-foreground font-mono leading-relaxed select-all whitespace-pre-line max-h-36 overflow-y-auto">
                  {detailedMessage}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => handleCopyText(detailedMessage, "detailed")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-foreground bg-secondary hover:bg-muted rounded-xl transition-all border border-border cursor-pointer shadow-xs"
                >
                  {copiedTemplate === "detailed" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-purple-600" />
                  )}
                  <span>{copiedTemplate === "detailed" ? "Copied" : "Copy Template"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Transparent Attribution Notice */}
          <div className="p-4 rounded-xl bg-purple-500/5 border border-purple-500/20 flex items-start gap-3">
            <Info className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Referral &amp; Revenue Attribution Policy:</strong> Referral capture and signup tracking are operational. Financial revenue calculations, partner commission ledger credits, and withdrawal disbursements remain disabled until the ledger service is enabled.
            </div>
          </div>
        </>
      )}

      {/* 3. Live Referral Metrics & Attributed Students Table */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Users className="w-4 h-4 text-purple-600" />
              <span>Referral Conversion &amp; Attribution Activity</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Verified click counts and privacy-masked student signups attributed to{" "}
              <span className="font-mono font-semibold text-foreground">{activeReferralCode}</span>.
            </p>
          </div>
          {onRetryReferrals && (
            <button
              type="button"
              onClick={onRetryReferrals}
              disabled={referralsLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-secondary hover:bg-muted text-foreground transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${referralsLoading ? "animate-spin" : ""}`} />
              <span>Refresh Activity</span>
            </button>
          )}
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border border-b border-border bg-muted/20">
          <div className="p-4 flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600 border border-sky-500/20">
              <MousePointerClick className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] font-medium text-muted-foreground block">
                Total Link Clicks
              </span>
              <span className="text-lg font-black text-foreground">
                {partnerReferrals?.summary?.totalClicks ??
                  referralIdentity?.referralCode?.click_count ??
                  0}
              </span>
            </div>
          </div>
          <div className="p-4 flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 border border-purple-500/20">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] font-medium text-muted-foreground block">
                Attributed Signups
              </span>
              <span className="text-lg font-black text-foreground">
                {partnerReferrals?.summary?.totalSignups ??
                  referralIdentity?.referralCode?.signup_count ??
                  0}
              </span>
            </div>
          </div>
          <div className="p-4 flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[11px] font-medium text-muted-foreground block">
                Signup Conversion Rate
              </span>
              <span className="text-lg font-black text-foreground">
                {partnerReferrals?.summary
                  ? `${partnerReferrals.summary.conversionRatePercent}%`
                  : "0%"}
              </span>
            </div>
          </div>
        </div>

        {/* Table / Error / Empty States */}
        {referralsError ? (
          <div className="p-6 text-center space-y-2">
            <AlertCircle className="w-6 h-6 text-destructive mx-auto" />
            <p className="text-xs font-semibold text-destructive">{referralsError}</p>
            {onRetryReferrals && (
              <button
                type="button"
                onClick={onRetryReferrals}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-secondary hover:bg-muted cursor-pointer"
              >
                Retry Loading Attributions
              </button>
            )}
          </div>
        ) : referralsLoading ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            Loading referral attributions...
          </div>
        ) : !partnerReferrals || partnerReferrals.attributions.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="w-8 h-8 text-muted-foreground/40 mx-auto" />
            <p className="text-xs font-semibold text-foreground">No attributed signups recorded yet</p>
            <p className="text-[11px] text-muted-foreground max-w-md mx-auto">
              Share your partner referral link above. Candidates who register through it will appear here with privacy-masked identities.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Student (Masked)</th>
                    <th className="px-4 py-3">Referral Code</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Captured</th>
                    <th className="px-4 py-3">Attributed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {partnerReferrals.attributions.map((attr) => (
                    <tr key={attr.id} className="hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3 font-medium text-foreground">
                        {attr.maskedUser || "Verified User"}
                      </td>
                      <td className="px-4 py-3 font-mono text-purple-600 dark:text-purple-400 font-semibold">
                        {attr.referralCode}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                          {attr.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {attr.capturedAt ? new Date(attr.capturedAt).toLocaleDateString() : "—"}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {attr.attributedAt ? new Date(attr.attributedAt).toLocaleDateString() : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {partnerReferrals.total > partnerReferrals.limit && onReferralPageChange && (
              <div className="px-4 py-3 border-t border-border bg-muted/20 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  Showing page {partnerReferrals.page} of{" "}
                  {Math.max(1, Math.ceil(partnerReferrals.total / partnerReferrals.limit))} (
                  {partnerReferrals.total} total)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={partnerReferrals.page <= 1}
                    onClick={() => onReferralPageChange(partnerReferrals.page - 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={
                      partnerReferrals.page >=
                      Math.ceil(partnerReferrals.total / partnerReferrals.limit)
                    }
                    onClick={() => onReferralPageChange(partnerReferrals.page + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-background hover:bg-muted disabled:opacity-40 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
