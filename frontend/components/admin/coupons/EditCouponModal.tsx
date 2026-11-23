"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Ticket,
  Lock,
  Globe,
  Calendar,
  AlertTriangle,
  Info,
  CheckCircle2,
  Loader2,
  Tag,
  Percent,
  Layers,
  Users,
} from "lucide-react";
import toast from "react-hot-toast";

interface PlanMetadata {
  id: string;
  name: string;
  code: string;
  price: number;
  duration_days: number;
}

interface CouponItem {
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
  internal_notes: string | null;
  is_public?: boolean;
  campaign_name?: string | null;
  display_title?: string | null;
  display_description?: string | null;
  allowed_plans?: string[];
  portal_roles?: string[];
  education_groups?: string[];
  user_categories?: string[];
  excluded_plans?: string[];
  excluded_coupons?: string[];
}

interface EditCouponModalProps {
  isOpen: boolean;
  coupon: CouponItem | null;
  onClose: () => void;
  onSuccess: () => void;
  plansList: PlanMetadata[];
}

export default function EditCouponModal({
  isOpen,
  coupon,
  onClose,
  onSuccess,
  plansList,
}: EditCouponModalProps) {
  // Form State
  const [code, setCode] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [campaignName, setCampaignName] = useState("");
  const [displayTitle, setDisplayTitle] = useState("");
  const [displayDescription, setDisplayDescription] = useState("");
  const [internalNotes, setInternalNotes] = useState("");

  const [discountType, setDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [discountValue, setDiscountValue] = useState("");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [minOrderValue, setMinOrderValue] = useState("");

  const [portalRoles, setPortalRoles] = useState<string[]>([]);
  const [userCategories, setUserCategories] = useState<string[]>([]);
  const [educationGroups, setEducationGroups] = useState<string[]>([]);
  const [allowedPlans, setAllowedPlans] = useState<string[]>([]);
  const [excludedPlans, setExcludedPlans] = useState<string[]>([]);

  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [perUserLimit, setPerUserLimit] = useState("1");
  const [status, setStatus] = useState<"active" | "paused" | "draft">("active");

  const [submitting, setSubmitting] = useState(false);

  // Populate from coupon
  useEffect(() => {
    if (!coupon) return;

    setCode(coupon.code || "");
    setIsPublic(Boolean(coupon.is_public));
    setCampaignName(coupon.campaign_name || "");
    setDisplayTitle(coupon.display_title || "");
    setDisplayDescription(coupon.display_description || "");
    setInternalNotes(coupon.internal_notes || "");

    setDiscountType(coupon.discount_type || "percentage");
    setDiscountValue(coupon.discount_value ? coupon.discount_value.toString() : "");
    setMaxDiscount(coupon.max_discount ? coupon.max_discount.toString() : "");
    setMinOrderValue(coupon.minimum_order_value ? coupon.minimum_order_value.toString() : "");

    setPortalRoles(coupon.portal_roles || []);
    setUserCategories(coupon.user_categories || []);
    setEducationGroups(coupon.education_groups || []);
    setAllowedPlans(coupon.allowed_plans || []);
    setExcludedPlans(coupon.excluded_plans || []);

    setStartsAt(coupon.starts_at ? new Date(coupon.starts_at).toISOString().substring(0, 16) : "");
    setEndsAt(coupon.ends_at ? new Date(coupon.ends_at).toISOString().substring(0, 16) : "");
    setUsageLimit(coupon.usage_limit ? coupon.usage_limit.toString() : "");
    setPerUserLimit(coupon.per_user_limit ? coupon.per_user_limit.toString() : "1");
    setStatus(coupon.status === "paused" ? "paused" : "active");
  }, [coupon]);

  if (!isOpen || !coupon) return null;

  const isLocked = (coupon.times_redeemed || 0) > 0;

  const toggleArrayItem = (list: string[], setList: (val: string[]) => void, item: string) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (new Date(startsAt) >= new Date(endsAt)) {
      toast.error("Expiration date must be after the start date.");
      return;
    }

    if (usageLimit) {
      const parsedLimit = parseInt(usageLimit);
      if (isLocked && parsedLimit < coupon.times_redeemed) {
        toast.error(`Usage limit cannot be lower than existing redemption count (${coupon.times_redeemed}).`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload: any = {
        is_public: isPublic,
        campaign_name: campaignName.trim() || null,
        display_title: displayTitle.trim() || null,
        display_description: displayDescription.trim() || null,
        internal_notes: internalNotes.trim() || null,
        status,
        ends_at: new Date(endsAt).toISOString(),
        usage_limit: usageLimit ? parseInt(usageLimit) : null,
        per_user_limit: parseInt(perUserLimit) || 1,
        allowed_plans: allowedPlans,
        excluded_plans: excludedPlans,
        portal_roles: portalRoles,
        education_groups: educationGroups,
        user_categories: userCategories,
      };

      // Only include financial terms if coupon has never been redeemed
      if (!isLocked) {
        payload.code = code.toUpperCase().trim();
        payload.discount_type = discountType;
        payload.discount_value = parseFloat(discountValue);
        payload.max_discount = maxDiscount ? parseFloat(maxDiscount) : null;
        payload.minimum_order_value = minOrderValue ? parseFloat(minOrderValue) : null;
        payload.starts_at = new Date(startsAt).toISOString();
      }

      const res = await fetch(`/api/admin/coupons/${coupon.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (json.status === "success" || json.success) {
        toast.success("Coupon configuration updated successfully!");
        onSuccess();
        onClose();
      } else {
        toast.error(json.message || "Failed to update coupon.");
      }
    } catch (err: any) {
      toast.error("Network error while updating coupon.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200 text-xs flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-950/40">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Ticket className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Edit Coupon</h3>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                  {coupon.code}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">Update promotional rules and operational metadata</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-5 custom-scrollbar text-slate-700 dark:text-slate-300">
          {/* Historical Integrity Alert if locked */}
          {isLocked && (
            <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-600 dark:text-amber-400 flex items-start gap-3">
              <Lock className="w-4 h-4 mt-0.5 shrink-0 text-amber-500" />
              <div>
                <p className="font-bold text-xs">Historical Financial Integrity Guard Active</p>
                <p className="text-[11px] mt-0.5 leading-relaxed text-slate-600 dark:text-slate-300">
                  This coupon has recorded redemptions (<strong>{coupon.times_redeemed} redemptions</strong>). Core financial parameters (Code, Discount Type, Discount Value, and Minimum Order Value) are permanently locked to preserve accounting and billing history. Operational parameters, campaign metadata, and validity periods remain editable.
                </p>
              </div>
            </div>
          )}

          {/* Section 1: Visibility & Discovery */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-450">Visibility Configuration</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`p-3 rounded-xl border cursor-pointer transition flex items-start gap-2.5 ${
                  !isPublic
                    ? "border-blue-500 bg-blue-50/40 dark:bg-blue-950/20 ring-2 ring-blue-500/20"
                    : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <input
                  type="radio"
                  name="editVisibility"
                  checked={!isPublic}
                  onChange={() => setIsPublic(false)}
                  className="mt-0.5 text-blue-600 focus:ring-blue-500"
                />
                <div>
                  <span className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-violet-500" /> Private Offer
                  </span>
                  <p className="text-[10px] text-slate-500 mt-0.5">Hidden from public checkout discovery.</p>
                </div>
              </label>

              <label
                className={`p-3 rounded-xl border cursor-pointer transition flex items-start gap-2.5 ${
                  isPublic
                    ? "border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20 ring-2 ring-emerald-500/20"
                    : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <input
                  type="radio"
                  name="editVisibility"
                  checked={isPublic}
                  onChange={() => setIsPublic(true)}
                  className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                />
                <div>
                  <span className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Globe className="w-3 h-3 text-emerald-500" /> Public Discovery
                  </span>
                  <p className="text-[10px] text-slate-500 mt-0.5">Discoverable in the checkout coupon drawer.</p>
                </div>
              </label>
            </div>
          </div>

          {/* Section 2: Campaign Metadata */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-450">Campaign Information</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Campaign Name</label>
                <input
                  type="text"
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  placeholder="e.g. DIWALI_FESTIVAL_2026"
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Public Display Title</label>
                <input
                  type="text"
                  value={displayTitle}
                  onChange={(e) => setDisplayTitle(e.target.value)}
                  placeholder="e.g. 20% Festival Special Discount"
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Public Description</label>
              <textarea
                rows={2}
                value={displayDescription}
                onChange={(e) => setDisplayDescription(e.target.value)}
                placeholder="User-facing terms description"
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Internal Notes</label>
              <textarea
                rows={2}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Administrative notes"
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Section 3: Financial Terms (Locked if redeemed) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-450">Discount Terms</h4>
              {isLocked && (
                <span className="text-[10px] text-amber-500 font-bold flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Locked by Active Redemptions
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Discount Type</label>
                <select
                  disabled={isLocked}
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as "percentage" | "fixed")}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white disabled:opacity-50 disabled:bg-slate-100 dark:disabled:bg-slate-800/50"
                >
                  <option value="percentage">Percentage Discount (%)</option>
                  <option value="fixed">Flat Fixed Reduction (₹)</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Discount Value ({discountType === "percentage" ? "%" : "₹"})
                </label>
                <input
                  type="number"
                  disabled={isLocked}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white disabled:opacity-50 disabled:bg-slate-100 dark:disabled:bg-slate-800/50"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Maximum Cap (₹)</label>
                <input
                  type="number"
                  disabled={isLocked}
                  value={maxDiscount}
                  onChange={(e) => setMaxDiscount(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white disabled:opacity-50 disabled:bg-slate-100 dark:disabled:bg-slate-800/50"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Minimum Order Value (₹)</label>
                <input
                  type="number"
                  disabled={isLocked}
                  value={minOrderValue}
                  onChange={(e) => setMinOrderValue(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white disabled:opacity-50 disabled:bg-slate-100 dark:disabled:bg-slate-800/50"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Validity & Operational Status */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-450">Validity & Operational Status</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Operational State</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "active" | "paused" | "draft")}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                >
                  <option value="active">Active (Usable)</option>
                  <option value="paused">Paused (Inactive)</option>
                  <option value="draft">Draft</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Expiration Date & Time</label>
                <input
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Global Usage Limit {isLocked && `(Min ${coupon.times_redeemed})`}
                </label>
                <input
                  type="number"
                  min={isLocked ? coupon.times_redeemed : 1}
                  value={usageLimit}
                  onChange={(e) => setUsageLimit(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Footer Controls */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center gap-2 shadow-sm transition disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
