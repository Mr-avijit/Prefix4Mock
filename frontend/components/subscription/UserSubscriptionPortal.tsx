// frontend/components/subscription/UserSubscriptionPortal.tsx
"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  CreditCard,
  Zap,
  Shield,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Sparkles,
  ArrowRight,
  BookOpen,
  HelpCircle,
  Layers,
  Lock,
  Unlock,
  Check,
  Calendar,
  User,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Trophy,
  Briefcase,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  Info,
  X,
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import {
  UserCategory,
  UserSubscriptionDetailsResponse,
  CatalogPlanItem,
  PlanComparisonRow,
  UsageHistoryItem,
} from "@/types/user-subscription";
import { SubscriptionService } from "@/lib/services/subscription.service";
import AccessRestrictionBanner from "./AccessRestrictionBanner";
import CheckoutCouponSection, { AppliedCouponState } from "./CheckoutCouponSection";

interface UserSubscriptionPortalProps {
  role?: UserCategory;
  onPlanSelected?: (plan: CatalogPlanItem) => void;
}

export default function UserSubscriptionPortal({
  role = "student",
  onPlanSelected,
}: UserSubscriptionPortalProps) {
  // Navigation Sub-Tabs
  const [activeTab, setActiveTab] = useState<
    "overview" | "plans" | "history" | "invoices"
  >("overview");

  // Loading & Data States
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<UserSubscriptionDetailsResponse | null>(null);

  // Plan Catalog State
  const [catalogPlans, setCatalogPlans] = useState<CatalogPlanItem[]>([]);
  const [comparisonMatrix, setComparisonMatrix] = useState<PlanComparisonRow[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(false);

  // Checkout & Payment State
  const [isCheckoutLoading, setIsCheckoutLoading] = useState<boolean>(false);
  const [checkoutPlanId, setCheckoutPlanId] = useState<string | null>(null);
  const [selectedDurations, setSelectedDurations] = useState<Record<string, string>>({});
  const [checkoutModalPlan, setCheckoutModalPlan] = useState<CatalogPlanItem | null>(null);
  const [checkoutCoupon, setCheckoutCoupon] = useState<AppliedCouponState | null>(null);

  // Dynamically load Razorpay checkout script
  useEffect(() => {
    if (typeof window !== "undefined" && !(window as any).Razorpay) {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  // Usage History State
  const [usageItems, setUsageItems] = useState<UsageHistoryItem[]>([]);
  const [totalUsage, setTotalUsage] = useState<number>(0);
  const [usagePage, setUsagePage] = useState<number>(1);
  const [usageLimit] = useState<number>(10);
  const [usageTypeFilter, setUsageTypeFilter] = useState<string>("all");
  const [isLoadingUsage, setIsLoadingUsage] = useState<boolean>(false);

  // Cancellation Modal State
  const [showCancelModal, setShowCancelModal] = useState<boolean>(false);
  const [isCancelling, setIsCancelling] = useState<boolean>(false);

  // Refund Modal State
  const [showRefundModal, setShowRefundModal] = useState<boolean>(false);
  const [refundTargetInvoice, setRefundTargetInvoice] = useState<any | null>(null);
  const [refundReason, setRefundReason] = useState<string>("");
  const [isSubmittingRefund, setIsSubmittingRefund] = useState<boolean>(false);

  // Fetch Full Details
  const fetchSubscriptionData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await SubscriptionService.getSubscriptionEntitlement();
      setDetails(data);
    } catch (err: any) {
      setError(err?.message || "Failed to load subscription details.");
      toast.error("Could not sync subscription details from backend.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Cancellation Handler
  const handleCancelAutoRenew = async () => {
    const subId = details?.currentSubscription?.id;
    if (!subId) {
      toast.error("Active subscription ID not found.");
      return;
    }

    setIsCancelling(true);
    try {
      const res = await SubscriptionService.cancelAutoRenew(subId);
      if (res.success) {
        toast.success(res.message || "Auto-renewal successfully cancelled.");
        setShowCancelModal(false);
        await fetchSubscriptionData();
      } else {
        toast.error(res.message || "Failed to cancel auto-renewal.");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to cancel auto-renewal.");
    } finally {
      setIsCancelling(false);
    }
  };

  // Open Refund Modal
  const handleOpenRefundModal = (invoice: any) => {
    setRefundTargetInvoice(invoice);
    setRefundReason("");
    setShowRefundModal(true);
  };

  // Submit Refund Request
  const handleSubmitRefund = async () => {
    if (!refundTargetInvoice) return;
    const paymentId = refundTargetInvoice.payment_id;
    if (!paymentId) {
      toast.error("Payment ID is missing on this invoice.");
      return;
    }
    if (!refundReason || refundReason.trim().length < 5) {
      toast.error("Please provide a reason with at least 5 characters.");
      return;
    }

    setIsSubmittingRefund(true);
    try {
      const res = await SubscriptionService.requestRefund(paymentId, refundReason);
      if (res.success) {
        toast.success(res.message || "Refund request submitted successfully.");
        setShowRefundModal(false);
        await fetchSubscriptionData();
      } else {
        toast.error(res.message || "Failed to submit refund request.");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to submit refund request.");
    } finally {
      setIsSubmittingRefund(false);
    }
  };

  // Fetch Dynamic Plan Catalog
  const fetchCatalog = useCallback(async (userRole: string) => {
    setIsLoadingCatalog(true);
    try {
      const res = await SubscriptionService.getPlanCatalog(userRole);
      setCatalogPlans(res.plans || []);
      setComparisonMatrix(res.comparisonMatrix || []);

      const defaults: Record<string, string> = {};
      for (const p of res.plans || []) {
        if (Array.isArray(p.durations) && p.durations.length > 0) {
          const pref =
            p.durations.find((d: any) => d.is_best_value || d.is_popular) ||
            p.durations[p.durations.length - 1];
          defaults[p.id] = pref.duration_type;
        }
      }
      setSelectedDurations(defaults);
    } catch (err: any) {
      console.error("[UserSubscriptionPortal] Catalog load error:", err);
    } finally {
      setIsLoadingCatalog(false);
    }
  }, []);

  // Open Checkout Modal
  const handleOpenCheckoutModal = (plan: CatalogPlanItem) => {
    if (onPlanSelected) {
      onPlanSelected(plan);
      return;
    }
    setCheckoutModalPlan(plan);
    setCheckoutCoupon(null);
  };

  // Revalidate coupon on duration change in checkout modal
  const handleDurationChangeInCheckout = async (plan: CatalogPlanItem, newDuration: string) => {
    setSelectedDurations((prev) => ({ ...prev, [plan.id]: newDuration }));

    if (checkoutCoupon) {
      const durObj = plan.durations?.find((d: any) => d.duration_type === newDuration);
      const newPrice = durObj ? Number(durObj.discount_price) : Number(plan.price);
      try {
        const res = await fetch("/api/subscription/validate-coupon", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            planId: plan.id,
            code: checkoutCoupon.code,
            couponCode: checkoutCoupon.code,
          }),
        });
        const json = await res.json();
        const resData = json.data || json;
        if (!res.ok || !resData?.valid) {
          setCheckoutCoupon(null);
          toast.error("The applied coupon is not valid for this billing duration and has been removed.");
        } else {
          const newDiscount = Number(resData.pricing?.discount || resData.discount || 0);
          setCheckoutCoupon({
            code: checkoutCoupon.code,
            discount: newDiscount,
            originalPrice: newPrice,
            finalTotal: Math.max(0, newPrice - newDiscount),
          });
        }
      } catch {
        setCheckoutCoupon(null);
      }
    }
  };

  // Server-Authoritative Razorpay Checkout Execution Handler
  const handleExecuteCheckout = async (plan: CatalogPlanItem, couponCode?: string) => {
    const duration =
      selectedDurations[plan.id] ||
      (Array.isArray(plan.durations) && plan.durations.length > 0
        ? plan.durations[0].duration_type
        : "1m");

    setIsCheckoutLoading(true);
    setCheckoutPlanId(plan.id);

    try {
      const res = await SubscriptionService.createCheckoutOrder({
        planId: plan.id,
        durationType: duration,
        couponCode: couponCode || undefined,
      });

      if (!res.success) {
        toast.error(res.message || "Failed to create payment order.");
        setIsCheckoutLoading(false);
        setCheckoutPlanId(null);
        return;
      }

      // 1. Zero amount promotion / bypass flow
      if (res.zeroAmount) {
        toast.success(res.message || "Subscription activated successfully!");
        await fetchSubscriptionData();
        setActiveTab("overview");
        setCheckoutModalPlan(null);
        setCheckoutCoupon(null);
        setIsCheckoutLoading(false);
        setCheckoutPlanId(null);
        return;
      }

      // 2. Razorpay Hosted/Modal Checkout
      const Razorpay = (window as any).Razorpay;
      if (!Razorpay) {
        toast.error("Payment gateway script is loading. Please try again in a moment.");
        setIsCheckoutLoading(false);
        setCheckoutPlanId(null);
        return;
      }

      const payload = res.checkoutPayload;
      if (!payload || !payload.key_id) {
        toast.error("Invalid payment configuration received from server.");
        setIsCheckoutLoading(false);
        setCheckoutPlanId(null);
        return;
      }

      const options = {
        key: payload.key_id,
        amount: payload.amount,
        currency: "INR",
        name: "Prefix4Mock",
        description: payload.plan_name || plan.name,
        order_id: payload.order_id || undefined,
        subscription_id: payload.subscription_id || undefined,
        theme: { color: plan.accentColor || "#6366f1" },
        handler: async (response: any) => {
          toast.loading("Verifying payment...", { id: "verify-tx" });
          try {
            const verifyRes = await SubscriptionService.verifyPayment({
              orderId: response.razorpay_order_id || payload.order_id,
              razorpaySubscriptionId: response.razorpay_subscription_id || payload.subscription_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });

            toast.dismiss("verify-tx");
            if (verifyRes.success) {
              toast.success("🎉 Payment verified! Subscription successfully activated.");
              await fetchSubscriptionData();
              setActiveTab("overview");
              setCheckoutModalPlan(null);
              setCheckoutCoupon(null);
            } else {
              toast.error(verifyRes.message || "Payment verification failed.");
            }
          } catch (verifyErr: any) {
            toast.dismiss("verify-tx");
            toast.error(verifyErr.message || "Payment verification failed. Please contact support.");
          } finally {
            setIsCheckoutLoading(false);
            setCheckoutPlanId(null);
          }
        },
        modal: {
          ondismiss: () => {
            toast("Payment was cancelled.");
            setIsCheckoutLoading(false);
            setCheckoutPlanId(null);
          },
        },
      };

      const rzpInstance = new Razorpay(options);
      rzpInstance.on("payment.failed", (failResp: any) => {
        toast.error("Payment failed: " + (failResp.error?.description || "Transaction declined."));
        setIsCheckoutLoading(false);
        setCheckoutPlanId(null);
      });

      rzpInstance.open();
    } catch (err: any) {
      toast.error(err.message || "Checkout could not be started.");
      setIsCheckoutLoading(false);
      setCheckoutPlanId(null);
    }
  };

  // Fetch Usage History
  const fetchUsageHistory = useCallback(async (page: number, type: string) => {
    setIsLoadingUsage(true);
    try {
      const res = await SubscriptionService.getUsageHistory({
        page,
        limit: usageLimit,
        type: type !== "all" ? type : undefined,
      });
      setUsageItems(res.items || []);
      setTotalUsage(res.total || 0);
    } catch (err: any) {
      console.error("[UserSubscriptionPortal] Usage history load error:", err);
    } finally {
      setIsLoadingUsage(false);
    }
  }, [usageLimit]);

  useEffect(() => {
    fetchSubscriptionData();
  }, [fetchSubscriptionData]);

  useEffect(() => {
    const activeRole = details?.userRole || role;
    fetchCatalog(activeRole);
  }, [details?.userRole, role, fetchCatalog]);

  useEffect(() => {
    if (activeTab === "history") {
      fetchUsageHistory(usagePage, usageTypeFilter);
    }
  }, [activeTab, usagePage, usageTypeFilter, fetchUsageHistory]);

  const userRole = details?.userRole || role;
  const trial = details?.trial;
  const expert = details?.expert;
  const entitlement = details?.entitlement;
  const lifecycleStatus = details?.lifecycleStatus || "trial_not_started";

  const totalUsagePages = Math.ceil(totalUsage / usageLimit) || 1;

  // Status Badge Component
  const renderStatusBadge = () => {
    switch (lifecycleStatus) {
      case "paid_active":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Paid Active
          </span>
        );
      case "paid_grace_period":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            Grace Period
          </span>
        );
      case "trial_active":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
            Trial Active
          </span>
        );
      case "trial_exhausted":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            Trial Exhausted
          </span>
        );
      case "trial_expired":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            Trial Expired
          </span>
        );
      case "trial_not_started":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-secondary text-muted-foreground border border-border uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />
            Trial Not Started
          </span>
        );
      case "expert_subscription_required":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
            Plan Required
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-secondary text-muted-foreground border border-border uppercase tracking-wider">
            No Subscription
          </span>
        );
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse p-4">
        <div className="h-28 bg-muted/50 rounded-2xl border border-border" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-44 bg-muted/40 rounded-2xl border border-border" />
          <div className="h-44 bg-muted/40 rounded-2xl border border-border" />
        </div>
      </div>
    );
  }

  if (error && !details) {
    return (
      <div className="p-8 text-center bg-card border border-border rounded-2xl space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-base font-bold text-foreground">
            Failed to Load Subscription Details
          </h3>
          <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
            {error}
          </p>
        </div>
        <button
          onClick={fetchSubscriptionData}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary/90 transition-all cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Connection</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      <Toaster position="top-right" />

      {/* Top Banner & Refresh Action */}
      <div className="p-6 rounded-2xl bg-card border border-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1.5">
            <span className="text-[10px] uppercase font-black tracking-widest bg-primary/10 text-primary px-2.5 py-0.5 rounded-full flex items-center gap-1">
              {userRole === "student" && <GraduationCap className="w-3.5 h-3.5" />}
              {userRole === "aspirant" && <Trophy className="w-3.5 h-3.5" />}
              {userRole === "expert" && <Briefcase className="w-3.5 h-3.5" />}
              {userRole} Portal
            </span>
            {renderStatusBadge()}
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight">
            {details?.userSub?.planName || "Subscription & Entitlements"}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
            {userRole === "expert"
              ? "Manage your faculty authoring license, monthly mock allowances, and control room privileges."
              : "Review your active trial balance, assessment attempt quotas, validity duration, and tier entitlements."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchSubscriptionData}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary rounded-xl transition-all border border-border cursor-pointer shadow-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Status</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("plans")}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Upgrade / Extend</span>
          </button>
        </div>
      </div>

      {/* Access Restriction Banner (If locked, expired, or expert unpaid) */}
      <AccessRestrictionBanner
        status={lifecycleStatus}
        reasonCode={entitlement?.rejectionReasonCode}
        message={entitlement?.rejectionMessage}
        onUpgradeClick={() => setActiveTab("plans")}
      />

      {/* Navigation Sub-Tabs */}
      <div className="border-b border-border">
        <nav className="flex space-x-2">
          <button
            onClick={() => setActiveTab("overview")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-xl transition-all cursor-pointer border-b-2 ${
              activeTab === "overview"
                ? "border-primary text-primary bg-primary/5"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Zap className="w-4 h-4" />
            <span>Overview & Quotas</span>
          </button>
          <button
            onClick={() => setActiveTab("plans")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-xl transition-all cursor-pointer border-b-2 ${
              activeTab === "plans"
                ? "border-primary text-primary bg-primary/5"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Subscription Plans ({catalogPlans.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("history")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-xl transition-all cursor-pointer border-b-2 ${
              activeTab === "history"
                ? "border-primary text-primary bg-primary/5"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Usage History</span>
          </button>
          {details?.invoices && details.invoices.length > 0 && (
            <button
              onClick={() => setActiveTab("invoices")}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-xl transition-all cursor-pointer border-b-2 ${
                activeTab === "invoices"
                  ? "border-primary text-primary bg-primary/5"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Invoices ({details.invoices.length})</span>
            </button>
          )}
        </nav>
      </div>

      {/* ── TAB 1: OVERVIEW & QUOTAS ─────────────────────────────────── */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* ACTIVE PAID SUBSCRIPTION DETAILS & AUTO-RENEWAL MANAGEMENT */}
          {details?.isPaidActive && details?.userSub && (
            <div className="p-6 rounded-2xl bg-card border border-border shadow-xs space-y-4">
              {details.grace?.isActive && (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 shrink-0 text-amber-500 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <p className="font-bold">Billing Grace Period Active ({details.grace.remainingHours}h remaining)</p>
                    <p className="text-muted-foreground">{details.grace.warningMessage}</p>
                  </div>
                </div>
              )}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-black">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-foreground">
                        {details.userSub.planName}
                      </h3>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-secondary text-foreground uppercase">
                        Tier {details.userSub.tier_rank || 1}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Purchased on {details.userSub.purchasedOn} • Plan cost: {details.userSub.currentCost} ({details.userSub.currentDuration})
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {details.userSub.autoRenew ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Auto-Renewal Active
                    </span>
                  ) : details.currentSubscription?.status === "cancel_at_period_end" ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      Scheduled to End
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-secondary text-muted-foreground border border-border">
                      Fixed Term Access
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-3.5 rounded-xl bg-secondary/30 border border-border">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase">
                    Access Validity
                  </span>
                  <p className="text-sm font-bold text-foreground mt-1">
                    {details.userSub.remainingDays > 0
                      ? `${details.userSub.remainingDays} Days Remaining`
                      : "Expiring Today"}
                  </p>
                  <span className="text-[10px] text-muted-foreground">
                    Valid until {details.userSub.expiresOn}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-secondary/30 border border-border">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase">
                    Next Billing Cycle
                  </span>
                  <p className="text-sm font-bold text-foreground mt-1">
                    {details.userSub.autoRenew ? details.userSub.renewalDate : "No upcoming charge"}
                  </p>
                  <span className="text-[10px] text-muted-foreground">
                    {details.userSub.autoRenew ? "Automated debit via Razorpay" : "Recurring billing disabled"}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-secondary/30 border border-border flex flex-col justify-between">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase">
                    Lifecycle Action
                  </span>
                  <div className="mt-1">
                    {details.userSub.autoRenew ? (
                      <button
                        type="button"
                        onClick={() => setShowCancelModal(true)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-rose-600 hover:text-white hover:bg-rose-600 bg-rose-500/10 transition-all border border-rose-500/20 cursor-pointer w-full text-center"
                      >
                        Cancel Auto-Renewal
                      </button>
                    ) : details.currentSubscription?.status === "cancel_at_period_end" ? (
                      <span className="text-[11px] text-muted-foreground italic">
                        Access paid-through until {details.userSub.expiresOn}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveTab("plans")}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-primary hover:bg-primary/10 transition-all border border-primary/20 cursor-pointer w-full text-center"
                      >
                        Extend Duration
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STUDENT & ASPIRANT TRIAL QUOTAS */}
          {userRole !== "expert" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Mock Quota Card */}
              <div className="p-5 rounded-2xl bg-card border border-border shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-primary" />
                    Mock Exam Quota
                  </span>
                  <span className="text-xs font-bold text-foreground font-mono">
                    {trial ? `${trial.mockQuotaRemaining} Attempts Remaining` : "Unlimited with Plan"}
                  </span>
                </div>

                <div className="flex items-baseline justify-between pt-1">
                  <p className="text-2xl font-black text-foreground font-mono">
                    {trial ? trial.mockQuotaUsed : 0}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      / {trial ? trial.mockQuotaTotal : "∞"} used
                    </span>
                  </p>
                  {trial && trial.mockQuotaRemaining <= 0 && (
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-500 px-2 py-0.5 rounded-full">
                      Exhausted
                    </span>
                  )}
                </div>

                {/* Progress bar */}
                <div className="w-full bg-secondary rounded-full h-2 overflow-hidden border border-border">
                  <div
                    className={`h-full transition-all duration-300 ${
                      trial && trial.mockQuotaRemaining <= 0
                        ? "bg-rose-500"
                        : "bg-primary"
                    }`}
                    style={{
                      width: `${
                        trial && trial.mockQuotaTotal > 0
                          ? Math.min(
                              100,
                              (trial.mockQuotaUsed / trial.mockQuotaTotal) * 100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>

                <p className="text-[11px] text-muted-foreground leading-relaxed pt-1">
                  Full-length timed simulated exams with instant percentile and AI question analysis.
                </p>
              </div>

              {/* Quiz Quota Card */}
              <div className="p-5 rounded-2xl bg-card border border-border shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 text-emerald-500" />
                    Practice Quiz Quota
                  </span>
                  <span className="text-xs font-bold text-foreground font-mono">
                    {trial ? `${trial.quizQuotaRemaining} Attempts Remaining` : "Unlimited with Plan"}
                  </span>
                </div>

                <div className="flex items-baseline justify-between pt-1">
                  <p className="text-2xl font-black text-foreground font-mono">
                    {trial ? trial.quizQuotaUsed : 0}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      / {trial ? trial.quizQuotaTotal : "∞"} used
                    </span>
                  </p>
                  {trial && trial.quizQuotaRemaining <= 0 && (
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-500 px-2 py-0.5 rounded-full">
                      Exhausted
                    </span>
                  )}
                </div>

                {/* Progress bar */}
                <div className="w-full bg-secondary rounded-full h-2 overflow-hidden border border-border">
                  <div
                    className={`h-full transition-all duration-300 ${
                      trial && trial.quizQuotaRemaining <= 0
                        ? "bg-rose-500"
                        : "bg-emerald-500"
                    }`}
                    style={{
                      width: `${
                        trial && trial.quizQuotaTotal > 0
                          ? Math.min(
                              100,
                              (trial.quizQuotaUsed / trial.quizQuotaTotal) * 100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>

                <p className="text-[11px] text-muted-foreground leading-relaxed pt-1">
                  Subject-specific chapter quizzes, topic drill-downs, and speed test sessions.
                </p>
              </div>
            </div>
          )}

          {/* EXPERT FACULTY ALLOWANCES & PERMISSIONS */}
          {userRole === "expert" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-card border border-border">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase">
                    Monthly Mocks Allowance
                  </span>
                  <p className="text-xl font-black text-foreground mt-1 font-mono">
                    {expert?.monthlyMocksAllowed === -1
                      ? "Unlimited"
                      : `${expert?.monthlyMocksUsed ?? 0} / ${expert?.monthlyMocksAllowed ?? 0}`}
                  </p>
                  <span className="text-[10px] text-muted-foreground">
                    Resets automatically on 1st of each month
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-card border border-border">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase">
                    Max Questions per Mock
                  </span>
                  <p className="text-xl font-black text-foreground mt-1 font-mono">
                    {expert?.maxQuestionsPerMock ? `${expert.maxQuestionsPerMock} Qs` : "Plan Required"}
                  </p>
                  <span className="text-[10px] text-muted-foreground">
                    Per full-length scheduled assessment
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-card border border-border">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase">
                    Allowed Mock Types
                  </span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {expert?.allowedMockTypes && expert.allowedMockTypes.length > 0 ? (
                      expert.allowedMockTypes.map((t, i) => (
                        <span key={i} className="text-[10px] font-mono bg-secondary px-2 py-0.5 rounded text-foreground uppercase">
                          {t}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">None configured</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Faculty Capabilities Grid */}
              <div className="p-5 rounded-2xl bg-card border border-border space-y-3">
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
                  Faculty Platform Permissions
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="flex items-center gap-2.5 p-3 rounded-xl bg-secondary/40 border border-border">
                    {expert?.canAuthorSolutions ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <XCircle className="w-4 h-4 text-muted-foreground" />
                    )}
                    <span className={expert?.canAuthorSolutions ? "font-semibold text-foreground" : "text-muted-foreground"}>
                      Solution Key Authoring
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 p-3 rounded-xl bg-secondary/40 border border-border">
                    {expert?.canAccessControlRoom ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <XCircle className="w-4 h-4 text-muted-foreground" />
                    )}
                    <span className={expert?.canAccessControlRoom ? "font-semibold text-foreground" : "text-muted-foreground"}>
                      Live Control Room Invigilation
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 p-3 rounded-xl bg-secondary/40 border border-border">
                    {expert?.canExportAnalytics ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <XCircle className="w-4 h-4 text-muted-foreground" />
                    )}
                    <span className={expert?.canExportAnalytics ? "font-semibold text-foreground" : "text-muted-foreground"}>
                      Gradebook & Analytics Export
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* INVARIANTS & POLICY CALLOUTS */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* Activation Rule */}
            <div className="p-4 rounded-xl bg-secondary/30 border border-border flex items-start gap-3">
              <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <strong className="text-foreground block">
                  First-Attempt Activation Rule
                </strong>
                <p className="text-muted-foreground mt-0.5 leading-relaxed">
                  Your trial duration begins only upon submitting your first test attempt. Merely registering or visiting dashboards does not trigger the countdown clock.
                </p>
              </div>
            </div>

            {/* Mid-Exam Guard */}
            <div className="p-4 rounded-xl bg-secondary/30 border border-border flex items-start gap-3">
              <Shield className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <strong className="text-foreground block">
                  Mid-Exam Protection Guard
                </strong>
                <p className="text-muted-foreground mt-0.5 leading-relaxed">
                  Once an assessment is underway, quota exhaustion never halts your exam. Only server-side time expiration safely auto-submits ongoing tests.
                </p>
              </div>
            </div>
          </div>

          {/* ENABLED VS RESTRICTED FEATURES CHECKLIST */}
          <div className="p-5 rounded-2xl bg-card border border-border space-y-4">
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
              Entitlement Summary & Access Scope
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Enabled */}
              <div>
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block mb-2">
                  ✓ Available Capabilities
                </span>
                <ul className="space-y-2 text-xs">
                  {entitlement?.enabledFeatures?.map((f, i) => (
                    <li key={i} className="flex items-center gap-2 text-foreground font-medium">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Restricted */}
              <div>
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block mb-2">
                  🔒 Restricted Features (Plan Required)
                </span>
                <ul className="space-y-2 text-xs">
                  {entitlement?.restrictedFeatures?.map((f, i) => (
                    <li key={i} className="flex items-center gap-2 text-muted-foreground">
                      <Lock className="w-3.5 h-3.5 text-muted-foreground/60 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: PLANS & UPGRADE ──────────────────────────────────── */}
      {activeTab === "plans" && (
        <div className="space-y-8 animate-in fade-in duration-200">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Official Subscription Plans for {userRole.toUpperCase()}
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Select an authorized preparation pass to unlock unlimited mocks, in-depth AI diagnostics, and faculty features.
            </p>
          </div>

          {isLoadingCatalog ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2">
              <RefreshCw className="w-6 h-6 text-primary animate-spin" />
              <span className="text-xs text-muted-foreground">
                Querying verified subscription catalog...
              </span>
            </div>
          ) : catalogPlans.length === 0 ? (
            <div className="p-8 text-center bg-secondary/30 rounded-2xl border border-border text-xs text-muted-foreground">
              No subscription plans currently published for this category.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {catalogPlans.map((plan) => {
                const isPopular = plan.isPopular;
                const isRecommended = plan.isRecommended;

                const hasDurations = Array.isArray(plan.durations) && plan.durations.length > 0;
                const currentDurationKey =
                  selectedDurations[plan.id] || (hasDurations ? plan.durations[0].duration_type : null);
                const selectedDurationObj = hasDurations
                  ? plan.durations.find((d: any) => d.duration_type === currentDurationKey) || plan.durations[0]
                  : null;

                const displayPrice = selectedDurationObj
                  ? Number(selectedDurationObj.discount_price)
                  : Number(plan.price);
                const originalPrice = selectedDurationObj
                  ? Number(selectedDurationObj.original_price)
                  : null;
                const durationLabel = selectedDurationObj
                  ? selectedDurationObj.duration_type.toUpperCase()
                  : `${plan.durationDays} days`;

                return (
                  <div
                    key={plan.id}
                    className={`relative rounded-2xl border bg-card p-6 flex flex-col justify-between transition-all duration-300 hover:shadow-lg ${
                      isRecommended
                        ? "border-primary ring-2 ring-primary/20 shadow-md"
                        : "border-border hover:border-muted-foreground/30"
                    }`}
                  >
                    {isRecommended && (
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-white text-[10px] uppercase font-black tracking-widest px-3 py-0.5 rounded-full shadow-xs">
                        Recommended
                      </div>
                    )}
                    {isPopular && !isRecommended && (
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-amber-500 text-white text-[10px] uppercase font-black tracking-widest px-3 py-0.5 rounded-full shadow-xs">
                        Most Popular
                      </div>
                    )}

                    <div className="space-y-4">
                      <div>
                        <h4 className="text-lg font-black text-foreground">
                          {plan.name}
                        </h4>
                        <p className="text-xs text-muted-foreground mt-1 min-h-[36px]">
                          {plan.description || "Comprehensive full-program access."}
                        </p>
                      </div>

                      {/* Duration Selector if multiple durations exist */}
                      {hasDurations && plan.durations.length > 1 && (
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                            Billing Cycle:
                          </span>
                          <div className="grid grid-cols-4 gap-1 p-1 bg-secondary rounded-xl border border-border">
                            {plan.durations.map((dur: any) => {
                              const isSelected =
                                (selectedDurationObj?.duration_type || currentDurationKey) === dur.duration_type;
                              return (
                                <button
                                  key={dur.duration_type}
                                  type="button"
                                  onClick={() =>
                                    setSelectedDurations((prev) => ({
                                      ...prev,
                                      [plan.id]: dur.duration_type,
                                    }))
                                  }
                                  className={`py-1 text-[10px] font-bold rounded-lg transition-all text-center cursor-pointer ${
                                    isSelected
                                      ? "bg-primary text-white shadow-xs"
                                      : "text-muted-foreground hover:text-foreground"
                                  }`}
                                >
                                  {dur.duration_type.toUpperCase()}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="py-3 border-y border-border/60">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-3xl font-black text-foreground font-mono">
                            ₹{displayPrice}
                          </span>
                          {originalPrice && originalPrice > displayPrice && (
                            <span className="text-sm text-muted-foreground line-through font-mono">
                              ₹{originalPrice}
                            </span>
                          )}
                          <span className="text-xs text-muted-foreground font-mono">
                            / {durationLabel}
                          </span>
                        </div>
                      </div>

                      {/* Included Features */}
                      <div className="space-y-2">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                          Included Entitlements:
                        </span>
                        <ul className="space-y-2 text-xs">
                          {Array.isArray(plan.permissions) ? (
                            plan.permissions.map((perm, idx) => (
                              <li key={idx} className="flex items-center gap-2 text-foreground">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                <span className="capitalize">{String(perm).replace(/_/g, " ")}</span>
                              </li>
                            ))
                          ) : (
                            Object.entries(plan.permissions || {}).map(([key, val], idx) => {
                              if (!val) return null;
                              return (
                                <li key={idx} className="flex items-center gap-2 text-foreground">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                  <span className="capitalize">{key.replace(/_/g, " ")}</span>
                                </li>
                              );
                            })
                          )}
                        </ul>
                      </div>
                    </div>

                    <div className="pt-6 mt-4 border-t border-border/50">
                      <button
                        type="button"
                        disabled={isCheckoutLoading && checkoutPlanId === plan.id}
                        onClick={() => handleOpenCheckoutModal(plan)}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          isRecommended
                            ? "bg-primary hover:bg-primary/90 text-white"
                            : "bg-secondary hover:bg-secondary/80 text-foreground border border-border"
                        }`}
                      >
                        {isCheckoutLoading && checkoutPlanId === plan.id ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Processing Checkout...</span>
                          </>
                        ) : (
                          <>
                            <span>Choose {plan.name}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* FEATURE COMPARISON MATRIX */}
          {comparisonMatrix.length > 0 && (
            <div className="p-6 rounded-2xl bg-card border border-border space-y-4">
              <div>
                <h4 className="text-sm font-bold text-foreground">
                  Cross-Tier Feature Comparison Matrix
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Real capabilities and resource limits across student, aspirant, and faculty roles.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-secondary/60 text-muted-foreground font-semibold border-b border-border">
                    <tr>
                      <th className="py-3 px-4">Feature / Capability</th>
                      <th className="py-3 px-4">Student Plans</th>
                      <th className="py-3 px-4">Aspirant Plans</th>
                      <th className="py-3 px-4">Expert Faculty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {comparisonMatrix.map((row, i) => (
                      <tr key={i} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-4 font-bold text-foreground">
                          {row.feature}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground">{row.student}</td>
                        <td className="py-3 px-4 text-muted-foreground">{row.aspirant}</td>
                        <td className="py-3 px-4 font-mono font-medium text-primary">
                          {row.expert}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: USAGE HISTORY ────────────────────────────────────── */}
      {activeTab === "history" && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="p-4 rounded-xl bg-card border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold text-foreground">
                Your Assessment Attempt & Quota Consumption Ledger
              </h4>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Every qualifying mock or quiz attempt deducting quota is permanently tracked here.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={usageTypeFilter}
                onChange={(e) => {
                  setUsageTypeFilter(e.target.value);
                  setUsagePage(1);
                }}
                className="px-3 py-1.5 text-xs bg-secondary border border-border rounded-xl text-foreground focus:outline-hidden"
              >
                <option value="all">All Assessments</option>
                <option value="mock">Mocks Only</option>
                <option value="quiz">Quizzes Only</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card overflow-hidden">
            {isLoadingUsage ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2">
                <RefreshCw className="w-6 h-6 text-primary animate-spin" />
                <span className="text-xs text-muted-foreground">
                  Loading usage records...
                </span>
              </div>
            ) : usageItems.length === 0 ? (
              <div className="py-16 text-center text-xs text-muted-foreground">
                No assessment quota deductions recorded yet. Take your first test to initialize usage.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-secondary/60 text-muted-foreground font-semibold border-b border-border">
                    <tr>
                      <th className="py-3 px-4">Attempt Timestamp</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Deduction</th>
                      <th className="py-3 px-4">Quota Source</th>
                      <th className="py-3 px-4">Remaining Balance</th>
                      <th className="py-3 px-4">Event Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {usageItems.map((item) => (
                      <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-4 text-muted-foreground font-mono">
                          {new Date(item.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-bold uppercase text-foreground">
                          {item.assessmentType}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-primary">
                          -{item.quotaConsumed}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground">
                          {item.entitlementSource}
                        </td>
                        <td className="py-3 px-4 font-mono text-foreground">
                          {item.assessmentType === "mock"
                            ? `${item.remainingMockQuota} Mocks left`
                            : `${item.remainingQuizQuota} Quizzes left`}
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-full">
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            <div className="p-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Showing {usageItems.length > 0 ? (usagePage - 1) * usageLimit + 1 : 0} to{" "}
                {Math.min(usagePage * usageLimit, totalUsage)} of {totalUsage} events
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={usagePage <= 1}
                  onClick={() => setUsagePage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono">
                  {usagePage} / {totalUsagePages}
                </span>
                <button
                  type="button"
                  disabled={usagePage >= totalUsagePages}
                  onClick={() => setUsagePage((p) => p + 1)}
                  className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 4: INVOICES ─────────────────────────────────────────── */}
      {activeTab === "invoices" && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="p-4 rounded-xl bg-card border border-border">
            <h4 className="text-xs font-bold text-foreground">
              Tax Invoices & Billing Receipts
            </h4>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Download GST-compliant tax invoices for your paid subscription purchases.
            </p>
          </div>

          <div className="border border-border rounded-xl bg-card overflow-hidden">
            {!details?.invoices || details.invoices.length === 0 ? (
              <div className="py-12 text-center text-xs text-muted-foreground">
                No billing invoices found. Invoices are generated automatically for paid subscription transactions.
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-secondary/60 text-muted-foreground font-semibold border-b border-border">
                  <tr>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Billing Date</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {details.invoices.map((inv: any) => {
                    const statusStr = (inv.status || "paid").toLowerCase();
                    const isPaid = statusStr === "paid";
                    const isRefunded = statusStr === "refunded";
                    const isPartiallyRefunded = statusStr === "partially_refunded";
                    const isRefundRequested = statusStr === "requested";

                    return (
                      <tr key={inv.id} className="hover:bg-muted/30">
                        <td className="py-3 px-4 font-mono font-bold text-foreground">
                          {inv.invoice_id || inv.invoice_number || inv.id.slice(0, 8)}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground">
                          {new Date(inv.created_at || inv.invoice_date).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-foreground">
                          ₹{inv.total_amount || inv.final_amount || 0}
                        </td>
                        <td className="py-3 px-4">
                          {isRefunded ? (
                            <span className="text-[10px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-500 border border-rose-500/20 px-2 py-0.5 rounded-full">
                              Refunded
                            </span>
                          ) : isPartiallyRefunded ? (
                            <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-500/10 text-blue-500 border border-blue-500/20 px-2 py-0.5 rounded-full">
                              Partially Refunded
                            </span>
                          ) : isRefundRequested ? (
                            <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-500 border border-amber-500/20 px-2 py-0.5 rounded-full">
                              Refund Requested
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                              Paid
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-3">
                            {isPaid && (
                              <button
                                type="button"
                                onClick={() => handleOpenRefundModal(inv)}
                                className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                              >
                                Request Refund
                              </button>
                            )}
                            <a
                              href={`/api/subscription/invoices/${encodeURIComponent(inv.id)}/pdf`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                            >
                              <span>PDF</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ── CANCELLATION CONFIRMATION MODAL ── */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-card rounded-2xl border border-border shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Cancel Auto-Renewal?
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Plan: <span className="font-semibold text-foreground">{details?.userSub?.planName}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-secondary/50 border border-border space-y-2.5 text-xs">
              <p className="font-semibold text-foreground">
                Here is what happens when you cancel auto-renewal:
              </p>
              <ul className="space-y-2 text-muted-foreground">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>
                    <strong>Paid-Through Access:</strong> You retain complete uninterrupted access to all mocks, tests, and study materials through{" "}
                    <strong className="text-foreground">{details?.userSub?.expiresOn || "the end of your current cycle"}</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>
                    <strong>No Recurring Charge:</strong> Razorpay mandate auto-debit will be cancelled immediately at the gateway. You will not be billed again.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span>
                    <strong>No Data Loss:</strong> Your test attempts, analytics scores, and profile history are safely saved.
                  </span>
                </li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                disabled={isCancelling}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary hover:bg-secondary/80 transition-all cursor-pointer"
              >
                Keep Auto-Renew
              </button>
              <button
                type="button"
                onClick={handleCancelAutoRenew}
                disabled={isCancelling}
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-all cursor-pointer shadow-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                {isCancelling ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Confirming with Gateway...</span>
                  </>
                ) : (
                  <span>Confirm Cancellation</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── REFUND REQUEST MODAL ── */}
      {showRefundModal && refundTargetInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-card rounded-2xl border border-border shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Request Invoice Refund
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Invoice: <span className="font-mono font-bold text-foreground">{refundTargetInvoice.invoice_id || refundTargetInvoice.invoice_number || refundTargetInvoice.id.slice(0, 8)}</span> • Amount: ₹{refundTargetInvoice.total_amount || refundTargetInvoice.final_amount || 0}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRefundModal(false)}
                className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-900 dark:text-indigo-200">
              <strong className="block mb-1">Prefix4Mock 7-Day Guarantee:</strong>
              Refund requests submitted within 7 days of payment are reviewed according to our service terms. Once approved by billing, refunds are dispatched directly to your original payment source via Razorpay.
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-foreground block">
                Reason for Refund Request <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Please tell us why you are requesting a refund (minimum 5 characters)..."
                className="w-full p-3 rounded-xl bg-background border border-border text-xs focus:ring-2 focus:ring-primary focus:outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowRefundModal(false)}
                disabled={isSubmittingRefund}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary hover:bg-secondary/80 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitRefund}
                disabled={isSubmittingRefund || refundReason.trim().length < 5}
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-all cursor-pointer shadow-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSubmittingRefund ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Submitting Request...</span>
                  </>
                ) : (
                  <span>Submit Refund Request</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CHECKOUT CONFIRMATION & PUBLIC COUPON DISCOVERY MODAL ─────── */}
      {checkoutModalPlan && (() => {
        const hasDurations = Array.isArray(checkoutModalPlan.durations) && checkoutModalPlan.durations.length > 0;
        const currentDuration =
          selectedDurations[checkoutModalPlan.id] ||
          (hasDurations ? checkoutModalPlan.durations[0].duration_type : "1m");
        const durationObj = hasDurations
          ? checkoutModalPlan.durations.find((d: any) => d.duration_type === currentDuration) || checkoutModalPlan.durations[0]
          : null;
        const basePrice = durationObj
          ? Number(durationObj.discount_price)
          : Number(checkoutModalPlan.price);
        const originalPrice = durationObj
          ? Number(durationObj.original_price)
          : null;
        const couponDiscount = checkoutCoupon ? Number(checkoutCoupon.discount) : 0;
        const payableAmount = Math.max(0, basePrice - couponDiscount);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkout-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto"
          >
            <div className="bg-[#0b1320] border border-slate-800 rounded-3xl w-full max-w-2xl p-6 shadow-2xl relative text-left my-8 text-slate-200">
              {/* Close Button */}
              <button
                type="button"
                onClick={() => !isCheckoutLoading && setCheckoutModalPlan(null)}
                disabled={isCheckoutLoading}
                aria-label="Close checkout"
                className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer font-extrabold w-7 h-7 flex items-center justify-center rounded-full bg-slate-800 disabled:opacity-50"
              >
                ✕
              </button>

              {/* Header */}
              <div className="flex items-center gap-3 mb-6 border-b border-slate-800/80 pb-4">
                <div className="p-2.5 bg-indigo-500/10 text-indigo-400 rounded-xl shrink-0">
                  <CreditCard size={20} />
                </div>
                <div>
                  <h3 id="checkout-modal-title" className="text-base font-extrabold text-white">
                    Subscription Checkout
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Review your subscription details, apply discounts, and complete payment.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Left Side: Plan & Duration & Coupon */}
                <div className="space-y-4">
                  <div className="p-4 bg-[#111a24]/50 border border-slate-800/60 rounded-2xl space-y-3">
                    <div>
                      <h4 className="text-sm font-black text-white">{checkoutModalPlan.name}</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                        {checkoutModalPlan.description || "Full program access & assessment privileges."}
                      </p>
                    </div>

                    {/* Duration selector if multiple exist */}
                    {hasDurations && checkoutModalPlan.durations.length > 1 && (
                      <div className="space-y-1.5 pt-2 border-t border-slate-800/60">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                          Billing Duration:
                        </span>
                        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800">
                          {checkoutModalPlan.durations.map((dur: any) => {
                            const isSelected = currentDuration === dur.duration_type;
                            return (
                              <button
                                key={dur.duration_type}
                                type="button"
                                disabled={isCheckoutLoading}
                                onClick={() => handleDurationChangeInCheckout(checkoutModalPlan, dur.duration_type)}
                                className={`py-1 text-[10px] font-bold rounded-lg transition-all text-center cursor-pointer ${
                                  isSelected
                                    ? "bg-indigo-650 text-white shadow-xs"
                                    : "text-slate-400 hover:text-white"
                                }`}
                              >
                                {dur.duration_type.toUpperCase()}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Coupon Section */}
                  <CheckoutCouponSection
                    planId={checkoutModalPlan.id}
                    planPrice={basePrice}
                    appliedCoupon={checkoutCoupon}
                    onApplySuccess={(applied) => setCheckoutCoupon(applied)}
                    onRemoveCoupon={() => {
                      setCheckoutCoupon(null);
                      toast.success("Coupon removed.");
                    }}
                    disabled={isCheckoutLoading}
                  />
                </div>

                {/* Right Side: Price Summary & Pay CTA */}
                <div className="space-y-4 flex flex-col justify-between">
                  <div className="p-4 bg-[#111a24]/50 border border-slate-800/60 rounded-2xl space-y-3">
                    <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                      Price Breakdown
                    </h4>

                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between text-slate-300">
                        <span>Plan Price:</span>
                        <span className="font-mono font-bold text-white">₹{basePrice.toFixed(2)}</span>
                      </div>

                      {originalPrice && originalPrice > basePrice && (
                        <div className="flex justify-between text-slate-400 text-[11px]">
                          <span>Original Retail Value:</span>
                          <span className="font-mono line-through">₹{originalPrice.toFixed(2)}</span>
                        </div>
                      )}

                      {couponDiscount > 0 && (
                        <div className="flex justify-between text-emerald-450 font-bold">
                          <span>Coupon Discount Applied:</span>
                          <span className="font-mono">−₹{couponDiscount.toFixed(2)}</span>
                        </div>
                      )}

                      <div className="border-t border-slate-800/80 pt-2 flex justify-between items-baseline font-black">
                        <span className="text-white text-xs">Total Payable:</span>
                        <span className="text-lg font-mono text-indigo-400">
                          ₹{payableAmount.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-indigo-500/5 border border-indigo-500/10 text-[10px] text-slate-400 flex items-center gap-2">
                      <ShieldCheck size={14} className="text-emerald-450 shrink-0" />
                      <span>Encrypted 256-bit secure checkout processed via Razorpay.</span>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      disabled={isCheckoutLoading}
                      onClick={() => handleExecuteCheckout(checkoutModalPlan, checkoutCoupon?.code)}
                      className="w-full py-3 px-4 bg-indigo-650 hover:bg-indigo-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer flex items-center justify-center gap-2"
                    >
                      {isCheckoutLoading ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Initiating Gateway...</span>
                        </>
                      ) : payableAmount === 0 ? (
                        <span>Activate Subscription (₹0 Free)</span>
                      ) : (
                        <span>Proceed to Payment (₹{payableAmount.toFixed(2)})</span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => !isCheckoutLoading && setCheckoutModalPlan(null)}
                      disabled={isCheckoutLoading}
                      className="w-full py-2 text-center text-xs font-bold text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                      Cancel & Return to Plans
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

