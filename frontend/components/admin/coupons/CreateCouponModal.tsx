"use client";

import React, { useState } from "react";
import {
  X,
  Ticket,
  Sparkles,
  Copy,
  Check,
  Globe,
  Lock,
  Calendar,
  AlertCircle,
  HelpCircle,
  ChevronRight,
  ChevronLeft,
  Loader2,
  Tag,
  Percent,
  Layers,
  Users,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import toast from "react-hot-toast";

interface PlanMetadata {
  id: string;
  name: string;
  code: string;
  price: number;
  duration_days: number;
}

interface AvailableCoupon {
  id: string;
  code: string;
}

interface CreateCouponModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (createdCode: string) => void;
  plansList: PlanMetadata[];
  availableCoupons: AvailableCoupon[];
}

export default function CreateCouponModal({
  isOpen,
  onClose,
  onSuccess,
  plansList,
  availableCoupons,
}: CreateCouponModalProps) {
  // Wizard step (1: Identity & Code, 2: Visibility & Campaign, 3: Discount & Value, 4: Restrictions & Targeting, 5: Validity & Limits, 6: Review)
  const [step, setStep] = useState(1);

  // Code Generation State
  const [codeMode, setCodeMode] = useState<"manual" | "auto">("manual");
  const [codePrefix, setCodePrefix] = useState("PROMO-");
  const [codeLength, setCodeLength] = useState(8);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedGenerated, setCopiedGenerated] = useState(false);

  // Form Fields
  const [code, setCode] = useState("");
  const [isPublic, setIsPublic] = useState(false); // Default: Private
  const [campaignName, setCampaignName] = useState("");
  const [displayTitle, setDisplayTitle] = useState("");
  const [displayDescription, setDisplayDescription] = useState("");
  const [internalNotes, setInternalNotes] = useState("");

  const [discountType, setDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [discountValue, setDiscountValue] = useState("");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [minOrderValue, setMinOrderValue] = useState("");

  const [portalRoles, setPortalRoles] = useState<string[]>(["STUDENT", "ASPIRANT"]);
  const [userCategories, setUserCategories] = useState<string[]>(["new_user", "existing_user"]);
  const [educationGroups, setEducationGroups] = useState<string[]>([
    "primary",
    "madhyamik",
    "higher_secondary",
    "competitive",
  ]);
  const [allowedPlans, setAllowedPlans] = useState<string[]>([]);
  const [excludedPlans, setExcludedPlans] = useState<string[]>([]);
  const [excludedCoupons, setExcludedCoupons] = useState<string[]>([]);

  // Default validity window: starts now, ends in 30 days
  const [startsAt, setStartsAt] = useState(() => {
    const d = new Date();
    return d.toISOString().substring(0, 16);
  });
  const [endsAt, setEndsAt] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().substring(0, 16);
  });
  const [usageLimit, setUsageLimit] = useState("1000");
  const [perUserLimit, setPerUserLimit] = useState("1");
  const [status, setStatus] = useState<"active" | "paused" | "draft">("active");

  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  // Toggle helpers for arrays
  const toggleArrayItem = (list: string[], setList: (val: string[]) => void, item: string) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  // Generate Unique Code via Backend API
  const handleGenerateCode = async () => {
    setIsGenerating(true);
    try {
      const res = await fetch("/api/admin/coupons/generate-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prefix: codePrefix.trim().toUpperCase(),
          length: codeLength,
        }),
      });
      const json = await res.json();
      if (json.success || json.status === "success") {
        const generatedCode = json.data?.code || json.code;
        setCode(generatedCode);
        toast.success(`Generated secure code: ${generatedCode}`);
      } else {
        toast.error(json.message || "Failed to generate code");
      }
    } catch (err: any) {
      toast.error("Network error while generating code.");
    } finally {
      setIsGenerating(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedGenerated(true);
    toast.success("Code copied to clipboard!");
    setTimeout(() => setCopiedGenerated(false), 2000);
  };

  // Step Validation
  const validateCurrentStep = (): boolean => {
    if (step === 1) {
      if (!code.trim()) {
        toast.error("Please enter or generate a coupon code.");
        return false;
      }
      if (code.trim().length < 3) {
        toast.error("Coupon code must be at least 3 characters.");
        return false;
      }
      if (/\s/.test(code)) {
        toast.error("Coupon code cannot contain spaces.");
        return false;
      }
    }

    if (step === 2) {
      if (isPublic && !campaignName.trim()) {
        toast.error("Public coupons require a Campaign Name for catalog identification.");
        return false;
      }
    }

    if (step === 3) {
      const val = parseFloat(discountValue);
      if (isNaN(val) || val <= 0) {
        toast.error("Discount value must be greater than zero.");
        return false;
      }
      if (discountType === "percentage" && val > 100) {
        toast.error("Percentage discount cannot exceed 100%.");
        return false;
      }
    }

    if (step === 4) {
      if (portalRoles.length === 0 && userCategories.length === 0 && educationGroups.length === 0) {
        toast.error("Please select at least one portal role, user category, or education group.");
        return false;
      }
    }

    if (step === 5) {
      if (!startsAt || !endsAt) {
        toast.error("Start date and expiration date are required.");
        return false;
      }
      if (new Date(startsAt) >= new Date(endsAt)) {
        toast.error("Expiration date must be strictly after the start date.");
        return false;
      }
      const limitVal = parseInt(usageLimit);
      if (usageLimit && (isNaN(limitVal) || limitVal < 1)) {
        toast.error("Global usage limit must be at least 1.");
        return false;
      }
      const perUserVal = parseInt(perUserLimit);
      if (isNaN(perUserVal) || perUserVal < 1) {
        toast.error("Per-user limit must be at least 1.");
        return false;
      }
    }

    return true;
  };

  const handleNext = () => {
    if (validateCurrentStep()) {
      setStep((prev) => Math.min(prev + 1, 6));
    }
  };

  const handleBack = () => {
    setStep((prev) => Math.max(prev - 1, 1));
  };

  // Submit Handler
  const handleSubmit = async () => {
    if (!validateCurrentStep()) return;

    setSubmitting(true);
    try {
      const payload = {
        code: code.toUpperCase().trim(),
        is_public: isPublic,
        campaign_name: campaignName.trim() || null,
        display_title: displayTitle.trim() || null,
        display_description: displayDescription.trim() || null,
        internal_notes: internalNotes.trim() || null,
        discount_type: discountType,
        discount_value: parseFloat(discountValue),
        max_discount: maxDiscount ? parseFloat(maxDiscount) : null,
        minimum_order_value: minOrderValue ? parseFloat(minOrderValue) : null,
        allowed_plans: allowedPlans,
        excluded_plans: excludedPlans,
        portal_roles: portalRoles,
        education_groups: educationGroups,
        user_categories: userCategories,
        excluded_coupons: excludedCoupons,
        starts_at: new Date(startsAt).toISOString(),
        ends_at: new Date(endsAt).toISOString(),
        usage_limit: usageLimit ? parseInt(usageLimit) : null,
        per_user_limit: parseInt(perUserLimit) || 1,
        status,
      };

      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (json.status === "success" || json.success) {
        toast.success(`Coupon ${payload.code} created successfully!`);
        onSuccess(payload.code);
        onClose();
      } else {
        toast.error(json.message || "Failed to create coupon.");
      }
    } catch (err: any) {
      toast.error("Failed to connect to the server.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200 text-xs flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-950/40">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Create Promotional Coupon</h3>
              <p className="text-[11px] text-slate-500">Configure public or private discount campaign vouchers</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Indicator Bar */}
        <div className="bg-slate-50/80 dark:bg-slate-950/60 p-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between overflow-x-auto">
          {[
            { num: 1, label: "Identity" },
            { num: 2, label: "Visibility & Campaign" },
            { num: 3, label: "Discount" },
            { num: 4, label: "Targeting" },
            { num: 5, label: "Validity" },
            { num: 6, label: "Review" },
          ].map((s, idx) => {
            const isActive = step === s.num;
            const isDone = step > s.num;
            return (
              <div key={s.num} className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (s.num < step) setStep(s.num);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    isActive
                      ? "bg-blue-600 text-white shadow-sm"
                      : isDone
                      ? "text-emerald-600 dark:text-emerald-450 hover:bg-emerald-500/10"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] ${
                      isDone ? "bg-emerald-500 text-white" : isActive ? "bg-white text-blue-600" : "bg-slate-200 dark:bg-slate-800"
                    }`}
                  >
                    {isDone ? <Check className="w-2.5 h-2.5" /> : s.num}
                  </span>
                  <span>{s.label}</span>
                </button>
                {idx < 5 && <div className="w-3 h-px bg-slate-200 dark:bg-slate-800" />}
              </div>
            );
          })}
        </div>

        {/* Step Content Container */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5 custom-scrollbar text-slate-700 dark:text-slate-300">
          {/* STEP 1: COUPON IDENTITY & CODE GENERATION */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-900 dark:text-white mb-1">
                  Code Generation Strategy
                </label>
                <div className="grid grid-cols-2 gap-3 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setCodeMode("manual")}
                    className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                      codeMode === "manual"
                        ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 ring-2 ring-blue-500/20"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <Tag className="w-4 h-4 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-bold text-xs">Manual Custom Code</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">Specify a memorable code (e.g. DIWALI2026)</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCodeMode("auto")}
                    className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                      codeMode === "auto"
                        ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 ring-2 ring-blue-500/20"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <Sparkles className="w-4 h-4 mt-0.5 shrink-0 text-amber-500" />
                    <div>
                      <p className="font-bold text-xs">Cryptographic Auto-Generation</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">Unambiguous random code with optional prefix</p>
                    </div>
                  </button>
                </div>
              </div>

              {codeMode === "auto" && (
                <div className="p-4 bg-slate-50 dark:bg-slate-950/50 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Optional Prefix
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. SUMMER-"
                        value={codePrefix}
                        onChange={(e) => setCodePrefix(e.target.value.toUpperCase())}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl font-mono uppercase focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Random Characters ({codeLength} chars)
                      </label>
                      <input
                        type="range"
                        min="4"
                        max="20"
                        value={codeLength}
                        onChange={(e) => setCodeLength(parseInt(e.target.value))}
                        className="w-full mt-2 accent-blue-600"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleGenerateCode}
                      disabled={isGenerating}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center gap-2 shadow-sm transition disabled:opacity-50"
                    >
                      {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      Generate Code Now
                    </button>
                    {code && (
                      <span className="text-[11px] text-emerald-600 dark:text-emerald-450 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Generated & Ready
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Code Display / Input */}
              <div>
                <label className="block text-xs font-bold text-slate-900 dark:text-white mb-1">
                  Coupon Code <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="e.g. PREFIX20"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ""))}
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl font-mono text-base font-bold uppercase tracking-wider text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none pr-12"
                  />
                  {code && (
                    <button
                      type="button"
                      onClick={() => copyToClipboard(code)}
                      className="absolute right-2.5 top-2.5 p-1.5 text-slate-400 hover:text-blue-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                      title="Copy code"
                    >
                      {copiedGenerated ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Uppercase alphanumeric. Spacing removed automatically. Min 3, max 50 characters.
                </p>
              </div>
            </div>
          )}

          {/* STEP 2: VISIBILITY & CAMPAIGN DETAILS */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-900 dark:text-white mb-1">
                  Coupon Visibility <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1.5">
                  <label
                    className={`p-3.5 rounded-xl border cursor-pointer transition flex items-start gap-3 ${
                      !isPublic
                        ? "border-blue-500 bg-blue-50/40 dark:bg-blue-950/20 ring-2 ring-blue-500/20"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="visibility"
                      checked={!isPublic}
                      onChange={() => setIsPublic(false)}
                      className="mt-1 text-blue-600 focus:ring-blue-500"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-violet-500" />
                        <span className="font-bold text-xs text-slate-900 dark:text-white">Private Offer (Default)</span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1 leading-relaxed">
                        Hidden from public checkout discovery. Distributed directly, via email, or allocated to specific Partners.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`p-3.5 rounded-xl border cursor-pointer transition flex items-start gap-3 ${
                      isPublic
                        ? "border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20 ring-2 ring-emerald-500/20"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="visibility"
                      checked={isPublic}
                      onChange={() => setIsPublic(true)}
                      className="mt-1 text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-emerald-500" />
                        <span className="font-bold text-xs text-slate-900 dark:text-white">Public Discovery Offer</span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1 leading-relaxed">
                        Eligible users can discover and apply this coupon from the upcoming public checkout coupon drawer.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Campaign Name {isPublic && <span className="text-rose-500">*</span>}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. DIWALI_FESTIVAL_2026"
                    value={campaignName}
                    onChange={(e) => setCampaignName(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Marketing campaign tag for filtering and reports.</p>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Public Display Title
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 25% Festival Special Discount"
                    value={displayTitle}
                    onChange={(e) => setDisplayTitle(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Banner title displayed to users.</p>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Public Display Description
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Get 25% off up to ₹500 on all annual preparatory mock packages."
                  value={displayDescription}
                  onChange={(e) => setDisplayDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Internal Administrative Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Authorized by Marketing lead for university launch promo."
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          {/* STEP 3: BENEFIT & DISCOUNT */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Discount Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as "percentage" | "fixed")}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                  >
                    <option value="percentage">Percentage Discount (%)</option>
                    <option value="fixed">Flat Fixed Reduction (₹)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Discount Value ({discountType === "percentage" ? "%" : "₹"}) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder={discountType === "percentage" ? "e.g. 20" : "e.g. 300"}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Maximum Discount Cap (₹)
                  </label>
                  <input
                    type="number"
                    placeholder="Optional max cap for % discounts"
                    value={maxDiscount}
                    onChange={(e) => setMaxDiscount(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Leaves unlimited if blank.</p>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Minimum Order / Cart Value (₹)
                  </label>
                  <input
                    type="number"
                    placeholder="Optional minimum threshold"
                    value={minOrderValue}
                    onChange={(e) => setMinOrderValue(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Order must meet or exceed this amount.</p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: TARGETING & RESTRICTIONS */}
          {step === 4 && (
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1.5">
                  Allowed Portal Roles
                </label>
                <div className="grid grid-cols-3 gap-2 bg-slate-50 dark:bg-slate-950/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  {["STUDENT", "ASPIRANT", "EXPERT"].map((r) => (
                    <label key={r} className="flex items-center gap-2 cursor-pointer text-xs font-semibold">
                      <input
                        type="checkbox"
                        checked={portalRoles.includes(r)}
                        onChange={() => toggleArrayItem(portalRoles, setPortalRoles, r)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>{r}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1.5">
                  User Account Categories
                </label>
                <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-950/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  {[
                    { key: "new_user", label: "New Users (First-time)" },
                    { key: "existing_user", label: "Existing Users" },
                    { key: "trial_user", label: "Trial Tier Accounts" },
                    { key: "premium_user", label: "Active Subscribed Accounts" },
                  ].map((cat) => (
                    <label key={cat.key} className="flex items-center gap-2 cursor-pointer text-xs font-semibold">
                      <input
                        type="checkbox"
                        checked={userCategories.includes(cat.key)}
                        onChange={() => toggleArrayItem(userCategories, setUserCategories, cat.key)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>{cat.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1.5">
                  Plan Inclusions (Universal if none selected)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-950/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800 max-h-32 overflow-y-auto custom-scrollbar">
                  {plansList.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={allowedPlans.includes(p.id)}
                        onChange={() => toggleArrayItem(allowedPlans, setAllowedPlans, p.id)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="truncate">{p.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1.5">
                  Plan Exclusions (Barred Plans)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-950/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800 max-h-32 overflow-y-auto custom-scrollbar">
                  {plansList.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={excludedPlans.includes(p.id)}
                        onChange={() => toggleArrayItem(excludedPlans, setExcludedPlans, p.id)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="truncate">{p.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: VALIDITY PERIOD & LIMITS */}
          {step === 5 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Start Date & Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Expiration Date & Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Global Usage Limit
                  </label>
                  <input
                    type="number"
                    placeholder="Total redemptions"
                    value={usageLimit}
                    onChange={(e) => setUsageLimit(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Leaves unlimited if blank.</p>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Limit Per User <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={perUserLimit}
                    onChange={(e) => setPerUserLimit(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Initial Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as "active" | "paused" | "draft")}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-white"
                  >
                    <option value="active">Active (Live / Scheduled)</option>
                    <option value="paused">Paused (Inactive)</option>
                    <option value="draft">Draft (Unpublished)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: COMPILED REVIEW */}
          {step === 6 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 space-y-3">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Ticket className="w-4 h-4 text-amber-500" />
                    <span className="font-mono text-base font-black uppercase text-slate-900 dark:text-white">
                      {code}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                      isPublic
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-450 border-emerald-500/20"
                        : "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20"
                    }`}
                  >
                    {isPublic ? "Public Discovery" : "Private Coupon"}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-slate-450 uppercase block">Discount</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {discountType === "percentage" ? `${discountValue}% Off` : `₹${discountValue} Flat`}
                      {discountType === "percentage" && maxDiscount && ` (Max ₹${maxDiscount})`}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-450 uppercase block">Min Purchase</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {minOrderValue ? `₹${minOrderValue}` : "None"}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-450 uppercase block">Quota Limit</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {usageLimit ? `${usageLimit} uses` : "Unlimited"} (Max {perUserLimit}/user)
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-450 uppercase block">Status</span>
                    <span className="font-bold text-slate-900 dark:text-white capitalize">{status}</span>
                  </div>
                </div>

                {campaignName && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80">
                    <span className="text-[10px] font-bold text-slate-450 uppercase block">Campaign</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{campaignName}</span>
                    {displayTitle && <p className="text-[11px] text-slate-500 mt-0.5">{displayTitle}</p>}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Starts: {new Date(startsAt).toLocaleString()}</span>
                  <span>Expires: {new Date(endsAt).toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex items-center justify-between">
          <button
            type="button"
            onClick={handleBack}
            disabled={step === 1 || submitting}
            className="px-4 py-2 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold rounded-xl transition disabled:opacity-40"
          >
            Back
          </button>

          {step < 6 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center gap-1.5 transition"
            >
              Continue <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center gap-2 shadow-sm transition disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Publish Coupon
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
