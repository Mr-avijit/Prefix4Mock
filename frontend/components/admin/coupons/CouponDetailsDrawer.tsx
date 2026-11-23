"use client";

import React, { useState } from "react";
import {
  X,
  Ticket,
  Copy,
  Check,
  Globe,
  Lock,
  Calendar,
  AlertTriangle,
  Info,
  Clock,
  Layers,
  Users,
  Handshake,
  Percent,
  Tag,
  Edit,
  Trash2,
  PauseCircle,
  PlayCircle,
  AlertCircle,
} from "lucide-react";
import toast from "react-hot-toast";

interface PartnerInfo {
  id: string;
  partner_code: string;
  display_name: string;
}

interface CouponDetail {
  id: string;
  code: string;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  max_discount: number | null;
  minimum_order_value: number | null;
  usage_limit: number | null;
  per_user_limit: number;
  times_redeemed: number;
  starts_at: string;
  ends_at: string;
  status: "active" | "paused" | "expired" | "scheduled" | "draft";
  created_at: string;
  internal_notes: string | null;
  is_public?: boolean;
  campaign_name?: string | null;
  display_title?: string | null;
  display_description?: string | null;
  partner?: PartnerInfo | null;
  is_scheduled?: boolean;
  is_expired?: boolean;
  is_exhausted?: boolean;
  is_effectively_active?: boolean;
  allowed_plans?: string[];
  portal_roles?: string[];
  education_groups?: string[];
  user_categories?: string[];
  excluded_plans?: string[];
  excluded_coupons?: string[];
}

interface PlanMetadata {
  id: string;
  name: string;
}

interface CouponDetailsDrawerProps {
  coupon: CouponDetail | null;
  onClose: () => void;
  onEdit: (coupon: CouponDetail) => void;
  onToggleStatus: (id: string, currentStatus: string) => void;
  onDelete: (id: string) => void;
  plansList?: PlanMetadata[];
}

export default function CouponDetailsDrawer({
  coupon,
  onClose,
  onEdit,
  onToggleStatus,
  onDelete,
  plansList = [],
}: CouponDetailsDrawerProps) {
  const [copied, setCopied] = useState(false);

  if (!coupon) return null;

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    toast.success(`Coupon code ${code} copied!`);
    setTimeout(() => setCopied(false), 2000);
  };

  const now = new Date();
  const startsAt = new Date(coupon.starts_at);
  const endsAt = new Date(coupon.ends_at);

  const isScheduled = coupon.is_scheduled ?? (now < startsAt && coupon.status !== "expired");
  const isExpired = coupon.is_expired ?? (now > endsAt || coupon.status === "expired");
  const isExhausted = coupon.is_exhausted ?? (coupon.usage_limit !== null && coupon.times_redeemed >= coupon.usage_limit);

  let effectiveStatusLabel = "Active";
  let effectiveStatusColor = "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";

  if (coupon.status === "paused") {
    effectiveStatusLabel = "Paused";
    effectiveStatusColor = "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
  } else if (isExpired) {
    effectiveStatusLabel = "Expired";
    effectiveStatusColor = "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
  } else if (isExhausted) {
    effectiveStatusLabel = "Exhausted";
    effectiveStatusColor = "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20";
  } else if (isScheduled) {
    effectiveStatusLabel = "Scheduled";
    effectiveStatusColor = "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20";
  } else if (coupon.status === "draft") {
    effectiveStatusLabel = "Draft";
    effectiveStatusColor = "bg-slate-500/10 text-slate-500 border-slate-500/20";
  }

  const remainingQuota =
    coupon.usage_limit !== null ? Math.max(0, coupon.usage_limit - coupon.times_redeemed) : null;

  const planMap = new Map(plansList.map((p) => [p.id, p.name]));

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end animate-in fade-in duration-150">
      <div className="w-full max-w-lg bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800/80 h-full p-6 shadow-2xl flex flex-col text-xs text-slate-600 dark:text-slate-350 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-850 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <Ticket className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Coupon Details</h3>
              <p className="text-[11px] text-slate-400">Complete promotional configuration audit</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto space-y-5 py-5 custom-scrollbar pr-1">
          {/* Hero Card */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                  coupon.is_public
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-450 border-emerald-500/20"
                    : "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20"
                }`}
              >
                {coupon.is_public ? (
                  <>
                    <Globe className="w-3 h-3" /> Public Offer
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3" /> Private Coupon
                  </>
                )}
              </span>

              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${effectiveStatusColor}`}>
                {effectiveStatusLabel}
              </span>
            </div>

            <div className="flex items-baseline justify-between pt-1">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Coupon Code</span>
                <span className="font-mono text-2xl font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  {coupon.code}
                </span>
              </div>
              <button
                type="button"
                onClick={() => copyCode(coupon.code)}
                className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-blue-600 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>

            <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                {coupon.discount_type === "percentage" ? `${coupon.discount_value}% Discount` : `₹${coupon.discount_value} Flat Off`}
              </span>
              {coupon.max_discount && (
                <span className="text-[11px] text-slate-400">Max Discount: ₹{coupon.max_discount}</span>
              )}
            </div>
          </div>

          {/* Visibility Explanation Callout */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/50 space-y-1">
            <span className="font-bold text-[11px] text-slate-900 dark:text-white flex items-center gap-1.5">
              {coupon.is_public ? (
                <>
                  <Globe className="w-3.5 h-3.5 text-emerald-500" /> Public Discovery Active
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-violet-500" /> Private Distribution Mode
                </>
              )}
            </span>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {coupon.is_public
                ? "This coupon will be discoverable in checkout promotional drawers for eligible users. Users can view and apply with one click."
                : "This coupon is hidden from public discovery at checkout. It can only be redeemed when the code is entered directly by the customer or distributed via assigned partners."}
            </p>
          </div>

          {/* Campaign Information */}
          {(coupon.campaign_name || coupon.display_title || coupon.display_description) && (
            <div className="space-y-2">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Campaign Details</h4>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 space-y-2">
                {coupon.campaign_name && (
                  <div>
                    <span className="text-[10px] font-bold text-slate-450 uppercase block">Campaign Tag</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{coupon.campaign_name}</span>
                  </div>
                )}
                {coupon.display_title && (
                  <div>
                    <span className="text-[10px] font-bold text-slate-450 uppercase block">Customer Display Title</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{coupon.display_title}</span>
                  </div>
                )}
                {coupon.display_description && (
                  <div>
                    <span className="text-[10px] font-bold text-slate-450 uppercase block">Customer Display Description</span>
                    <p className="text-[11px] text-slate-500 leading-relaxed">{coupon.display_description}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Partner Allocation */}
          <div className="space-y-2">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Partner Allocation</h4>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800">
              {coupon.partner ? (
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Handshake className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white text-xs">{coupon.partner.display_name}</span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold">
                        {coupon.partner.partner_code}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Partner-attributed coupon. Purchases using this voucher attribute sales to this partner's tracking workspace.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-slate-500 text-[11px]">
                  <Tag className="w-3.5 h-3.5 text-slate-400" />
                  <span>Direct Platform Allocation (Unassigned to any Partner)</span>
                </div>
              )}
            </div>
          </div>

          {/* Usage & Quota Tracker */}
          <div className="space-y-2">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-450">Redemption & Quota Metrics</h4>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-slate-450 uppercase block">Total Redemptions</span>
                  <span className="font-bold text-base text-slate-900 dark:text-white">{coupon.times_redeemed} uses</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold text-slate-450 uppercase block">Global Usage Limit</span>
                  <span className="font-bold text-base text-slate-900 dark:text-white">
                    {coupon.usage_limit ? `${coupon.usage_limit} cap` : "Unlimited"}
                  </span>
                </div>
              </div>

              {coupon.usage_limit && (
                <div className="space-y-1">
                  <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${isExhausted ? "bg-rose-500" : "bg-blue-600"}`}
                      style={{
                        width: `${Math.min(100, (coupon.times_redeemed / coupon.usage_limit) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>{remainingQuota} redemptions remaining</span>
                    <span>{((coupon.times_redeemed / coupon.usage_limit) * 100).toFixed(0)}% utilized</span>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px]">
                <span className="text-slate-500">Per-User Redemption Limit:</span>
                <span className="font-bold text-slate-900 dark:text-white">{coupon.per_user_limit} redemption per user</span>
              </div>
            </div>
          </div>

          {/* Validity & Timeframe */}
          <div className="space-y-2">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-450">Validity Window</h4>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-slate-450 uppercase block">Starts At</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{startsAt.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-450 uppercase block">Expires At</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{endsAt.toLocaleString()}</span>
                </div>
              </div>

              {isScheduled && (
                <div className="p-2 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center gap-2 text-[11px] font-medium">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>Starts in the future on {startsAt.toLocaleDateString()}.</span>
                </div>
              )}

              {isExpired && (
                <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center gap-2 text-[11px] font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Offer has expired.</span>
                </div>
              )}
            </div>
          </div>

          {/* Targeting & Restrictions */}
          <div className="space-y-2">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-450">Targeting & Inclusions</h4>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 space-y-3">
              <div>
                <span className="text-[10px] font-bold text-slate-450 uppercase block mb-1">Eligible Portal Roles</span>
                <div className="flex flex-wrap gap-1.5">
                  {coupon.portal_roles && coupon.portal_roles.length > 0 ? (
                    coupon.portal_roles.map((r) => (
                      <span key={r} className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-[10px]">
                        {r}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400 text-[11px]">Universal (All Roles)</span>
                  )}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-bold text-slate-450 uppercase block mb-1">Applicable Plans</span>
                <div className="flex flex-wrap gap-1.5">
                  {coupon.allowed_plans && coupon.allowed_plans.length > 0 ? (
                    coupon.allowed_plans.map((pId) => (
                      <span key={pId} className="px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold text-[10px]">
                        {planMap.get(pId) || pId}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400 text-[11px]">Universal (Applicable to all plans)</span>
                  )}
                </div>
              </div>

              {coupon.excluded_plans && coupon.excluded_plans.length > 0 && (
                <div>
                  <span className="text-[10px] font-bold text-slate-450 uppercase block mb-1 text-rose-500">Excluded Plans</span>
                  <div className="flex flex-wrap gap-1.5">
                    {coupon.excluded_plans.map((pId) => (
                      <span key={pId} className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-500 font-semibold text-[10px]">
                        {planMap.get(pId) || pId}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Internal Notes */}
          {coupon.internal_notes && (
            <div className="space-y-1 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold text-slate-450 uppercase flex items-center gap-1">
                <Info className="w-3 h-3" /> Administration Notes
              </span>
              <p className="text-slate-600 dark:text-slate-300 italic text-[11px] leading-relaxed">
                {coupon.internal_notes}
              </p>
            </div>
          )}

          {/* System ID */}
          <div className="text-[10px] text-slate-400 font-mono">
            ID: {coupon.id} | Created: {new Date(coupon.created_at).toLocaleString()}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-850 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onEdit(coupon)}
            className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 transition shadow-sm"
          >
            <Edit className="w-3.5 h-3.5" /> Edit Configuration
          </button>

          <button
            type="button"
            onClick={() => onToggleStatus(coupon.id, coupon.status)}
            className={`px-3 py-2 rounded-xl font-bold border transition flex items-center gap-1.5 ${
              coupon.status === "active"
                ? "border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                : "border-emerald-500/30 text-emerald-600 dark:text-emerald-450 hover:bg-emerald-500/10"
            }`}
          >
            {coupon.status === "active" ? (
              <>
                <PauseCircle className="w-3.5 h-3.5" /> Pause
              </>
            ) : (
              <>
                <PlayCircle className="w-3.5 h-3.5" /> Resume
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onDelete(coupon.id)}
            className="p-2 text-rose-500 hover:bg-rose-500/10 border border-rose-500/20 rounded-xl transition"
            title="Delete Coupon"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
