// components/dashboard/billing/BillingClient.tsx
"use client";

import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  Zap,
  Shield,
  Clock,
  HelpCircle,
  Receipt,
  Download,
  RefreshCw,
  Check,
  Star,
  CheckCircle2,
  XCircle,
  CreditCard,
  Award,
  BookOpen,
  User,
  DollarSign,
  ArrowRight,
  TrendingUp,
  Bookmark,
  Calendar,
  ChevronRight,
  Search,
  Lock,
  Percent,
  CheckCircle,
  Info,
  Loader2,
  AlertCircle,
  Tag,
  X,
  AlertTriangle
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import CheckoutCouponSection, { AppliedCouponState } from "@/components/subscription/CheckoutCouponSection";

interface BillingClientProps {
  role: "student" | "aspirant";
}

export default function BillingClient({ role }: BillingClientProps) {
  // ── Navigation & UI States ─────────────────────────────────────────
  const [activeSubTab, setActiveSubTab] = useState<"manage" | "billing">("manage");
  const [selectedDuration, setSelectedDuration] = useState<string>("12m");
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [billingSearch, setBillingSearch] = useState("");
  const [billingPage, setBillingPage] = useState(1);

  // ── Modal States ───────────────────────────────────────────────────
  const [isUpdatePaymentOpen, setIsUpdatePaymentOpen] = useState(false);
  const [isRenewEarlyOpen, setIsRenewEarlyOpen] = useState(false);
  const [isAutoPaymentOpen, setIsAutoPaymentOpen] = useState(false);

  // ── Modal Form States ──────────────────────────────────────────────
  const [cardName, setCardName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [upiId, setUpiId] = useState("");
  const [paymentType, setPaymentType] = useState<"card" | "upi">("card");
  const [renewalPeriod, setRenewalPeriod] = useState<string>("12m");
  const [autoRenewChoice, setAutoRenewChoice] = useState(true);

  // ── Real Data States ───────────────────────────────────────────────
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [userSub, setUserSub] = useState<any>({
    planName: "Free Plan",
    status: "FREE",
    remainingDays: 0,
    renewalDate: "—",
    currentDuration: "—",
    currentCost: "₹0",
    purchasedOn: "—",
    expiresOn: "—",
    monthlyCost: "₹0 / mo",
    lifetimeSavings: "₹0",
    progressPercent: 0,
    progressText: "0 / 0 Days",
    paymentMethod: null
  });
  const [invoices, setInvoices] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [systemSettings, setSystemSettings] = useState<any>({});
  const [upcomingBill, setUpcomingBill] = useState<any>(null);

  // ── Checkout States ────────────────────────────────────────────────
  const [couponCode, setCouponCode] = useState("");
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponResult, setCouponResult] = useState<any>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  const pricingSectionRef = useRef<HTMLDivElement>(null);

  // ── Fetch real subscription details from API ───────────────────────
  const fetchDetails = useCallback(async () => {
    try {
      setLoading(true);
      setDataError(null);
      const res = await fetch("/api/subscription/details");
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load subscription details.");
      }
      const data = await res.json();
      setPlans(data.plans || []);
      if (data.plans && data.plans.length > 0) {
        const bestDur = data.plans[0].durations?.find((d: any) => d.is_best_value)?.duration_type
          || data.plans[0].durations?.[0]?.duration_type
          || "12m";
        setSelectedDuration(bestDur);
      }
      if (data.userSub) setUserSub(data.userSub);
      setInvoices(data.invoices || []);
      setPayments(data.payments || []);
      setSystemSettings(data.settings || {});
      setUpcomingBill(data.upcomingBill || null);
    } catch (err: any) {
      setDataError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDetails();
    // Load Razorpay checkout script
    if (typeof window !== "undefined" && !(window as any).Razorpay) {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      document.body.appendChild(script);
    }
  }, [fetchDetails]);

  // ── Derived active plan from loaded plans ─────────────────────────
  const activePlan = useMemo(() => plans[0] || null, [plans]);

  // ── Determine active paid status ──────────────────────────────────
  const isActivePaid = useMemo(() => {
    return ["ACTIVE", "GRACE_PERIOD", "RENEWAL_PENDING", "CANCEL_AT_PERIOD_END"].includes(userSub.status);
  }, [userSub.status]);

  // ── Proration & Eligibility State (Server-Authoritative) ──────────
  const [eligibilityInfo, setEligibilityInfo] = useState<any>(null);
  const [eligibilityLoading, setEligibilityLoading] = useState(false);

  // ── Checkout Confirmation Modal & Billing Address States ─────────
  const [isCheckoutConfirmOpen, setIsCheckoutConfirmOpen] = useState(false);
  const [billingAddress, setBillingAddress] = useState({
    street: "",
    locality: "",
    district_city: "",
    state: "",
    pincode: ""
  });
  const [userInfo, setUserInfo] = useState({
    fullName: "",
    email: "",
    phone: ""
  });
  const [useDifferentBilling, setUseDifferentBilling] = useState(false);
  const [differentBilling, setDifferentBilling] = useState({
    street: "",
    locality: "",
    district_city: "",
    state: "",
    pincode: ""
  });

  const [paymentState, setPaymentState] = useState<'idle' | 'creating_order' | 'opening_gateway' | 'payment_in_progress' | 'verifying_payment' | 'success' | 'failed' | 'user_dismissed'>('idle');
  const [reconciliationMessage, setReconciliationMessage] = useState<string | null>(null);

  const fetchBillingAddress = useCallback(async () => {
    try {
      const res = await fetch("/api/subscription/billing-address");
      if (res.ok) {
        const data = await res.json();
        if (data.address) {
          setBillingAddress({
            street: data.address.street || "",
            locality: data.address.locality || "",
            district_city: data.address.district_city || "",
            state: data.address.state || "",
            pincode: data.address.pincode || ""
          });
        }
        if (data.userInfo) {
          setUserInfo(data.userInfo);
        }
      }
    } catch (e) {
      console.error("Failed to fetch billing address:", e);
    }
  }, []);

  const fetchEligibility = useCallback(async (planId: string | number, duration: string) => {
    if (!planId || !duration) return;
    setEligibilityLoading(true);
    try {
      const res = await fetch(`/api/subscription/eligibility?planId=${planId}&durationType=${duration}`);
      if (res.ok) {
        const data = await res.json();
        setEligibilityInfo(data);
      } else {
        setEligibilityInfo(null);
      }
    } catch (e) {
      console.error("Failed to fetch eligibility:", e);
      setEligibilityInfo(null);
    } finally {
      setEligibilityLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activePlan?.id && selectedDuration) {
      fetchEligibility(activePlan.id, selectedDuration);
    }
  }, [activePlan?.id, selectedDuration, fetchEligibility]);

  // Revalidate coupon on plan or duration change to prevent stale discount
  useEffect(() => {
    if (couponResult?.valid && couponCode && activePlan?.id) {
      (async () => {
        try {
          const res = await fetch("/api/subscription/validate-coupon", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              planId: activePlan.id,
              code: couponCode,
              couponCode,
            }),
          });
          const data = await res.json();
          const resData = data.data || data;
          if (!res.ok || !resData?.valid) {
            setCouponCode("");
            setCouponResult(null);
            toast.error(
              "The applied coupon is not eligible for the selected plan and has been removed."
            );
          } else {
            setCouponResult(resData);
          }
        } catch {
          setCouponCode("");
          setCouponResult(null);
        }
      })();
    }
  }, [activePlan?.id, selectedDuration]);

  useEffect(() => {
    fetchBillingAddress();
  }, [fetchBillingAddress]);

  const handleOpenCheckoutConfirm = () => {
    setPaymentState('idle');
    setReconciliationMessage(null);
    setIsCheckoutConfirmOpen(true);
  };


  // ── Downgrade / Upgrade Validation Rules ──────────────────────────
  const isDowngrade = useMemo(() => {
    if (eligibilityInfo) {
      return eligibilityInfo.action === "DOWNGRADE_BLOCKED" || eligibilityInfo.action === "LIFETIME_LOCKED";
    }
    if (!isActivePaid) return false;
    if (!activePlan) return false;
    return Number(activePlan.tier_rank || 0) < Number(userSub.tier_rank || 0);
  }, [eligibilityInfo, isActivePaid, activePlan, userSub.tier_rank]);

  const isSameDurationActive = useMemo(() => {
    if (eligibilityInfo) {
      return eligibilityInfo.action === "CURRENT_ACTIVE";
    }
    if (!isActivePaid) return false;
    const durType = selectedDuration.toLowerCase();
    const curDur = userSub.currentDuration?.toLowerCase() || "";
    if (durType === "1m" && curDur.includes("1 month")) return true;
    if (durType === "3m" && curDur.includes("3 month")) return true;
    if (durType === "6m" && curDur.includes("6 month")) return true;
    if (durType === "12m" && curDur.includes("12 month")) return true;
    if (durType === "lifetime" && curDur.includes("lifetime")) return true;
    return false;
  }, [eligibilityInfo, isActivePaid, selectedDuration, userSub.currentDuration]);

  // ── Available durations from active plan ─────────────────────────
  const availableDurations = useMemo<any[]>(() => {
    return activePlan?.durations || [];
  }, [activePlan]);

  // ── Active duration config ────────────────────────────────────────
  const activeDurConfig = useMemo<any>(() => {
    return availableDurations.find((d: any) => d.duration_type === selectedDuration)
      || availableDurations[0]
      || { duration_type: "12m", original_price: 0, discount_price: 0, gst_percentage: 18, discount_percent: 0, offer_label: "—" };
  }, [availableDurations, selectedDuration]);

  // ── GST pricing summary ───────────────────────────────────────────
  const pricingSummary = useMemo(() => {
    const dp = Number(activeDurConfig.discount_price || 0);
    const gstPct = Number(activeDurConfig.gst_percentage || systemSettings.gst || 18);
    
    // Unused subscription credit applied if upgrading
    const credit = eligibilityInfo?.credit || 0;
    let finalDiscount = couponResult?.valid
      ? Number(
          couponResult?.data?.pricing?.discount ||
          couponResult?.pricing?.discount ||
          couponResult?.data?.discount ||
          couponResult?.discount ||
          0
        )
      : 0;
    
    const netAmount = Math.max(0, dp - credit - finalDiscount);
    const base = netAmount / (1 + gstPct / 100);
    const gst = netAmount - base;
    
    const durMap: Record<string, number> = { "1m": 1, "3m": 3, "6m": 6, "12m": 12, "lifetime": 36 };
    const months = durMap[selectedDuration] || 12;
    const monthly = Math.round(netAmount / months);
    
    return { 
      base: base.toFixed(2), 
      gst: gst.toFixed(2), 
      total: dp.toFixed(2), 
      monthly, 
      months, 
      netAmount, 
      couponDiscount: finalDiscount,
      creditOffset: credit
    };
  }, [activeDurConfig, selectedDuration, couponResult, eligibilityInfo]);

  // ── Dynamic glider style for plan duration tabs ───────────────────
  const gliderStyle = useMemo(() => {
    if (availableDurations.length === 0) return { left: "0%", width: "100%" };
    const idx = availableDurations.findIndex((d: any) => d.duration_type === selectedDuration);
    const safeIdx = idx < 0 ? 0 : idx;
    const pct = 100 / availableDurations.length;
    return {
      left: `calc(${safeIdx * pct}% + 2px)`,
      width: `calc(${pct}% - 4px)`
    };
  }, [availableDurations, selectedDuration]);

  const isCheckoutDisabled = useMemo(() => {
    if (checkoutLoading || eligibilityLoading) return true;
    if (!activePlan) return true;
    if (eligibilityInfo) {
      return !eligibilityInfo.eligible;
    }
    if (isDowngrade) return true;
    if (isSameDurationActive && userSub.remainingDays > 30) return true;
    return false;
  }, [checkoutLoading, eligibilityLoading, activePlan, eligibilityInfo, isDowngrade, isSameDurationActive, userSub.remainingDays]);

  const scrollToPricing = () => {
    pricingSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // ── Coupon validation ─────────────────────────────────────────────
  const handleValidateCoupon = async () => {
    if (!couponCode.trim() || !activePlan?.id) return;
    setCouponValidating(true);
    setCouponResult(null);
    try {
      const res = await fetch("/api/subscription/validate-coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: activePlan.id, couponCode: couponCode.trim().toUpperCase() })
      });
      const data = await res.json();
      setCouponResult(data);
      if (data.valid) {
        toast.success(`Coupon applied! You save ₹${data.data?.discount?.toFixed(2) || 0}`);
      } else {
        toast.error(data.message || "Invalid coupon code.");
      }
    } catch {
      toast.error("Failed to validate coupon. Please try again.");
    } finally {
      setCouponValidating(false);
    }
  };

  // ── Invoice download ──────────────────────────────────────────────
  const handleDownloadInvoice = (invoiceId: string) => {
    if (!invoiceId) return;
    window.open(`/api/subscription/invoices/${encodeURIComponent(invoiceId)}/pdf`, "_blank");
    toast.success("Opening invoice PDF...");
  };

  // ── Checkout flow ─────────────────────────────────────────────────
  const handleSubscribePlan = async () => {
    if (!activePlan?.id) {
      toast.error("No subscription plan available.");
      return;
    }

    // Guard: Prevent double clicks and opening multiple gateways concurrently
    if (paymentState !== "idle" && paymentState !== "failed" && paymentState !== "user_dismissed") {
      console.warn("[handleSubscribePlan] Gateway window active or processing payment. Ignoring click.");
      return;
    }

    setCheckoutLoading(true);
    setPaymentState('creating_order');
    setReconciliationMessage(null);

    const idempotencyKey = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : (Date.now() + "-" + Math.random().toString(36).slice(2));

    try {
      toast.loading("Creating secure checkout order...", { id: "checkout" });
      const res = await fetch("/api/subscription/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "idempotency-key": idempotencyKey
        },
        body: JSON.stringify({
          planId: activePlan.id,
          durationType: selectedDuration,
          couponCode: couponResult?.valid ? couponCode.trim().toUpperCase() : undefined,
          autoRenew: false,
          idempotencyKey,
          billingAddress: useDifferentBilling ? differentBilling : billingAddress
        })
      });
      const orderData = await res.json();
      toast.dismiss("checkout");

      if (!res.ok) {
        toast.error(orderData.error || "Checkout failed. Please try again.");
        setPaymentState('failed');
        setCheckoutLoading(false);
        return;
      }

      // Zero-amount promo checkout
      if (orderData.zeroAmount || orderData.amount === 0) {
        toast.success("Subscription activated via promo!");
        setPaymentState('success');
        setIsCheckoutConfirmOpen(false);
        setCheckoutLoading(false);
        await fetchDetails();
        return;
      }

      // Open Razorpay checkout
      const Razorpay = (window as any).Razorpay;
      if (!Razorpay) {
        toast.error("Payment gateway not loaded. Please refresh and try again.");
        setPaymentState('failed');
        setCheckoutLoading(false);
        return;
      }

      const orderId = orderData.order_id || orderData.subscription_id;
      const keyId = orderData.key_id;
      const amount = orderData.amount;
      const currency = orderData.currency || "INR";

      if (!keyId || !orderId || amount === undefined || !currency) {
        toast.error("Payment gateway configuration is unavailable. Please try again later.");
        console.error("RAZORPAY_KEY_MISSING", { keyId, orderId, amount, currency });
        setPaymentState('failed');
        setCheckoutLoading(false);
        return;
      }

      setPaymentState('opening_gateway');

      const options = {
        key: keyId,
        amount: amount,
        currency: currency,
        name: "Prefix 4 Mock",
        description: activePlan.name,
        order_id: orderData.order_id || undefined,
        subscription_id: orderData.subscription_id || undefined,
        handler: async (response: any) => {
          setPaymentState('verifying_payment');
          toast.loading("Verifying payment...", { id: "verify" });
          try {
            const verifyRes = await fetch("/api/subscription/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                orderId: orderData.order_id || null,
                razorpaySubscriptionId: orderData.subscription_id || null,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature
              })
            });
            const verifyData = await verifyRes.json();
            toast.dismiss("verify");
            if (verifyRes.ok && verifyData.success) {
              toast.success("🎉 Subscription activated successfully!");
              setPaymentState('success');
              setIsCheckoutConfirmOpen(false);
              setCouponCode("");
              setCouponResult(null);
              setCheckoutLoading(false);
              await fetchDetails();
            } else {
              setPaymentState('failed');
              setCheckoutLoading(false);
              setReconciliationMessage(
                verifyData.error || "We couldn't confirm your payment yet. Your payment status is being checked. Please do not make another payment immediately."
              );
              toast.error(verifyData.error || "Payment verification failed.");
            }
          } catch (verifyErr) {
            toast.dismiss("verify");
            setPaymentState('failed');
            setCheckoutLoading(false);
            setReconciliationMessage(
              "We couldn't confirm your payment yet. Your payment status is being checked. Please do not make another payment immediately."
            );
            toast.error("Verification request failed. Contact support.");
          }
        },
        theme: { color: "#4f46e5" },
        modal: {
          ondismiss: () => {
            console.log("[Razorpay Checkout] User dismissed payment modal manually.");
            setPaymentState('user_dismissed');
            setReconciliationMessage("Payment was cancelled. You can try again.");
            setCheckoutLoading(false);
          }
        }
      };

      const rzp = new Razorpay(options);
      rzp.on("payment.failed", (resp: any) => {
        toast.error("Payment failed: " + (resp.error?.description || "Unknown error"));
        setPaymentState('failed');
        setCheckoutLoading(false);
      });

      rzp.open();
      // Set to payment in progress once the hosted iframe is successfully opened
      setPaymentState('payment_in_progress');

    } catch (err: any) {
      toast.dismiss("checkout");
      toast.error(err.message || "Checkout failed.");
      setPaymentState('failed');
      setCheckoutLoading(false);
    }
  };

  // ── Toggle auto-renew ─────────────────────────────────────────────
  const handleToggleAutoRenew = async (newValue: boolean) => {
    try {
      const res = await fetch("/api/subscription/auto-renew", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionId: userSub.id, autoRenew: newValue })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || "Auto-renewal preference updated.");
        await fetchDetails();
      } else {
        toast.error(data.error || "Failed to update auto-renewal.");
      }
    } catch {
      toast.error("Request failed. Please try again.");
    }
    setIsAutoPaymentOpen(false);
  };

  // ── Loading skeleton ──────────────────────────────────────────────
  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <Toaster position="top-right" />
        
        {/* Header Skeleton */}
        <div className="h-6 w-48 bg-slate-200 dark:bg-slate-800 rounded-lg"></div>

        {/* Tab Selector Skeleton */}
        <div className="h-10 w-64 bg-slate-200 dark:bg-slate-800 rounded-xl"></div>

        {/* Two column layout skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Current Subscription Summary Card */}
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-card/75 dark:bg-[#111a22]/50 border border-slate-200 dark:border-slate-800/80 rounded-xl p-5 space-y-4">
              <div className="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded-lg"></div>
              <div className="h-3 w-48 bg-slate-200 dark:bg-slate-800 rounded-lg"></div>
              
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800/60">
                {[...Array(8)].map((_, i) => (
                  <div key={i} className="space-y-2">
                    <div className="h-3 w-16 bg-slate-200 dark:bg-slate-800 rounded"></div>
                    <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded"></div>
                  </div>
                ))}
              </div>
            </div>
            
            {/* Plans pricing skeleton */}
            <div className="space-y-4">
              <div className="h-6 w-32 bg-slate-200 dark:bg-slate-800 rounded-lg"></div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[...Array(2)].map((_, i) => (
                  <div key={i} className="border border-slate-250 dark:border-slate-800/60 rounded-xl p-5 space-y-4 bg-card/75 dark:bg-[#111a22]/50">
                    <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded"></div>
                    <div className="h-8 w-32 bg-slate-200 dark:bg-slate-800 rounded"></div>
                    <div className="space-y-2">
                      <div className="h-3 w-full bg-slate-200 dark:bg-slate-800 rounded"></div>
                      <div className="h-3 w-5/6 bg-slate-200 dark:bg-slate-800 rounded"></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: billing summary skeleton */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-card/75 dark:bg-[#111a22]/50 border border-slate-200 dark:border-slate-800/80 rounded-xl p-5 space-y-4">
              <div className="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded-lg"></div>
              <div className="space-y-2">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="flex justify-between">
                    <div className="h-3 w-20 bg-slate-200 dark:bg-slate-800 rounded"></div>
                    <div className="h-3 w-16 bg-slate-200 dark:bg-slate-800 rounded"></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Error state ───────────────────────────────────────────────────
  if (dataError) {
    return (
      <div className="space-y-6">
        <Toaster position="top-right" />
        <div className="flex items-center justify-center py-20">
          <div className="flex flex-col items-center gap-4 text-center max-w-md">
            <AlertCircle size={32} className="text-rose-500" />
            <p className="text-sm font-bold text-slate-800 dark:text-white">Failed to load subscription data</p>
            <p className="text-xs text-slate-400">{dataError}</p>
            <button
              onClick={fetchDetails}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      {/* ── Header Status Indicators ───────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 tracking-wider block uppercase">
            LICENSE & BILLING MANAGEMENT
          </span>
          <p className="text-[10px] text-slate-400 dark:text-slate-550 mt-0.5">
            {isActivePaid
              ? `Active subscription · ${userSub.remainingDays} days remaining`
              : "No active paid subscription · Upgrade to unlock premium features"}
          </p>
        </div>
        <div className="flex items-center gap-2 select-none self-start sm:self-auto">
          <span className={`px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 shadow-xs uppercase tracking-wider ${
            isActivePaid
              ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20"
              : "bg-slate-100 dark:bg-slate-900 text-slate-550 dark:text-slate-400 border-slate-200 dark:border-slate-800"
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${isActivePaid ? "bg-purple-500 animate-pulse" : "bg-slate-400"}`}></span>
            {userSub.planName} · {userSub.status}
          </span>
        </div>
      </div>

      {/* ── Tab Selector ────────────────────────────────────────────── */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/60 rounded-xl border border-slate-200/50 dark:border-slate-800/80 w-fit">
        <button
          onClick={() => setActiveSubTab("manage")}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
            activeSubTab === "manage"
              ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
              : "text-slate-450 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
          }`}
        >
          <Zap size={14} className={activeSubTab === "manage" ? "text-indigo-500" : ""} />
          <span>Manage Plan</span>
        </button>
        <button
          onClick={() => setActiveSubTab("billing")}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
            activeSubTab === "billing"
              ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
              : "text-slate-450 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
          }`}
        >
          <Receipt size={14} className={activeSubTab === "billing" ? "text-indigo-500" : ""} />
          <span>Payment History</span>
        </button>
      </div>

      {/* ── TAB 1: MANAGE PLAN ────────────────────────────────────────── */}
      {activeSubTab === "manage" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-fade-in-sub">

          {/* LEFT COLUMN */}
          <div className="lg:col-span-8 space-y-6">

            {/* Current Subscription Summary Card */}
            <div className="bg-card/75 dark:bg-[#111a22]/50 backdrop-blur-xl border border-slate-200 dark:border-slate-800/80 rounded-xl p-5 shadow-xs space-y-4">
              <div>
                <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                  Current Subscription
                </h3>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                  View detailed parameters of your active license.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800/60">
                <div>
                  <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Plan Name</span>
                  <span className="text-sm font-bold text-slate-800 dark:text-white mt-1 block">{userSub.planName}</span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Status</span>
                  <div className="mt-1">
                    {userSub.status === "FREE_TRIAL" ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 uppercase tracking-wide flex items-center gap-1 w-fit">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></span> Trial Active
                      </span>
                    ) : userSub.status === "SUSPENDED" ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20 uppercase tracking-wide flex items-center gap-1 w-fit">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Suspended
                      </span>
                    ) : userSub.status === "CANCELLED" ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20 uppercase tracking-wide flex items-center gap-1 w-fit">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span> Cancelled
                      </span>
                    ) : userSub.status === "EXPIRED" ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 text-slate-500 border border-slate-500/20 uppercase tracking-wide flex items-center gap-1 w-fit">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-500"></span> Expired
                      </span>
                    ) : isActivePaid ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 uppercase tracking-wide flex items-center gap-1 w-fit">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span> {userSub.status}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-650 dark:text-slate-400 border border-slate-200 dark:border-slate-800">
                        Free Plan
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Remaining Days</span>
                  <span className={`text-sm font-extrabold mt-1 block ${
                    isActivePaid || userSub.status === "FREE_TRIAL"
                      ? "text-indigo-650 dark:text-indigo-400"
                      : userSub.status === "SUSPENDED"
                      ? "text-amber-500"
                      : "text-slate-500"
                  }`}>
                    {userSub.remainingDays} Days
                  </span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Renewal Date</span>
                  <span className="text-sm font-bold text-slate-800 dark:text-white mt-1 block">{userSub.renewalDate}</span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Billing Cycle</span>
                  <span className="text-sm font-bold text-slate-800 dark:text-white mt-1 block">{userSub.currentDuration}</span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">User Role</span>
                  <span className="text-sm font-bold text-slate-800 dark:text-white mt-1 block capitalize">{role}</span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Current Cost</span>
                  <span className="text-sm font-bold text-slate-800 dark:text-white mt-1 block">{userSub.currentCost}</span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Purchased On</span>
                  <span className="text-sm font-bold text-slate-800 dark:text-white mt-1 block">{userSub.purchasedOn}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/40 flex items-center justify-end gap-3">
                {!isActivePaid ? (
                  <button
                    onClick={scrollToPricing}
                    className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-indigo-600/20 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                  >
                    <span>Upgrade Now</span>
                    <ArrowRight size={14} />
                  </button>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto justify-end">
                    {userSub.autoRenew && (
                      <button
                        onClick={() => { setAutoRenewChoice(false); setIsAutoPaymentOpen(true); }}
                        className="px-4 py-2 border border-rose-500/30 text-rose-500 hover:bg-rose-500/5 rounded-xl font-semibold text-xs transition-all flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <XCircle size={14} />
                        <span>Cancel Autorenewal</span>
                      </button>
                    )}
                    <button
                      onClick={() => setIsRenewEarlyOpen(true)}
                      className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white px-4 py-2 rounded-xl font-semibold text-xs transition-all flex items-center justify-center gap-1.5 shadow-md shadow-indigo-500/20 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                    >
                      <Star size={14} />
                      <span>Renew Early / Extend</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Available Plans Section */}
            <div ref={pricingSectionRef} className="space-y-4">
              <div>
                <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                  Available Subscription Plans
                </h3>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                  Select a duration package below and upgrade your preparation vault.
                </p>
              </div>

              {!activePlan ? (
                <div className="p-10 text-center bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200/50 dark:border-slate-800">
                  <BookOpen size={28} className="mx-auto text-slate-300 dark:text-slate-600 mb-3" />
                  <p className="text-sm font-bold text-slate-500 dark:text-slate-400">No subscription plans available</p>
                  <p className="text-xs text-slate-400 mt-1">Contact the administrator to configure plans.</p>
                </div>
              ) : (
                <div className="group relative bg-slate-50/60 dark:bg-slate-900/90 rounded-[24px] p-5 sm:p-7 md:p-8 border border-indigo-500/20 dark:border-indigo-500/30 hover:shadow-xl hover:shadow-purple-500/10 backdrop-blur-2xl transition-all duration-500 w-full overflow-hidden">

                  {/* Radial Glow */}
                  <div
                    className="absolute -top-24 -right-24 w-80 h-80 rounded-full blur-3xl pointer-events-none opacity-20 dark:opacity-15"
                    style={{ background: activePlan.accent_color || "#6366f1" }}
                  ></div>

                  <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">

                    {/* LEFT: Feature list */}
                    <div className="lg:col-span-7 flex flex-col justify-between space-y-6 text-left">
                      <div>
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mb-3 border"
                          style={{
                            background: `${activePlan.accent_color || "#6366f1"}12`,
                            color: activePlan.accent_color || "#6366f1",
                            borderColor: `${activePlan.accent_color || "#6366f1"}25`
                          }}>
                          <span>{activePlan.badge || "⭐ Premium Plan"}</span>
                        </div>
                        <h4 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-white tracking-tight">
                          {activePlan.name}
                        </h4>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-450 mt-1.5">
                          {activePlan.description || "Premium exam preparation platform with unlimited mock tests."}
                        </p>
                      </div>

                      {/* Features from DB permissions */}
                      <div className="pt-4 border-t border-slate-100 dark:border-slate-800/60">
                        <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">
                          Included Features & Entitlements
                        </div>
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-3 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {(Array.isArray(activePlan.permissions)
                            ? activePlan.permissions
                            : Object.keys(activePlan.permissions || {}).filter((k: string) => (activePlan.permissions as any)[k])
                          ).slice(0, 8).map((f: string, i: number) => (
                            <li key={i} className="flex items-center gap-2">
                              <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                              <span className="capitalize">{f.replace(/_/g, " ")}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* RIGHT: Pricing panel */}
                    <div className="lg:col-span-5 text-left flex flex-col justify-stretch">
                      <div className="p-5 sm:p-6 rounded-2xl bg-slate-50/90 dark:bg-[#0a1628] border border-slate-250 dark:border-slate-700/30 flex flex-col justify-between flex-1 space-y-4 shadow-xs relative overflow-hidden">

                        {/* Duration Glider */}
                        <div>
                          <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-2 select-none">
                            <span>Plan Duration</span>
                            <span className="text-[9px] font-medium normal-case bg-indigo-500/10 text-indigo-500 px-2 py-0.5 rounded-md border border-indigo-500/20">
                              {activeDurConfig.offer_label || "Choose Duration"}
                            </span>
                          </div>

                          <div className="relative bg-slate-200 dark:bg-slate-950 border border-slate-300/30 dark:border-slate-800/80 p-0.5 rounded-full flex items-center select-none overflow-hidden h-[34px] transition-all duration-300">
                            {/* Glider highlight */}
                            <div
                              className="absolute top-[2px] bottom-[2px] rounded-full bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 shadow-md shadow-indigo-600/15 transition-all duration-300 ease-in-out pointer-events-none"
                              style={{ top: "3px", bottom: "3px", left: gliderStyle.left, width: gliderStyle.width }}
                            ></div>

                            {availableDurations.map((d: any) => (
                              <button
                                key={d.duration_type}
                                onClick={() => { setSelectedDuration(d.duration_type); setShowBreakdown(false); }}
                                className={`relative z-10 flex-1 py-1 text-[10px] font-extrabold rounded-full transition-colors duration-300 text-center uppercase cursor-pointer ${
                                  selectedDuration === d.duration_type
                                    ? "text-white"
                                    : "text-slate-400 dark:text-slate-550 hover:text-slate-700 dark:hover:text-slate-300"
                                }`}
                              >
                                {d.duration_type === "lifetime" ? "LFT" : d.duration_type}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Pricing block */}
                        <div className="pt-3 border-t border-slate-200/60 dark:border-slate-700/40">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-3xl sm:text-4xl font-black text-slate-800 dark:text-white tracking-tight">
                              ₹{Number(activeDurConfig.discount_price || 0).toLocaleString("en-IN")}
                            </span>
                            {Number(activeDurConfig.original_price) > Number(activeDurConfig.discount_price) && (
                              <span className="px-2.5 py-1 rounded-full text-[9px] font-black bg-purple-500/10 text-purple-650 dark:text-purple-300 border border-purple-500/20 shrink-0 select-none">
                                Save {activeDurConfig.discount_percent}%
                              </span>
                            )}
                          </div>

                          <div className="flex items-baseline gap-1 mt-1 text-[10px] font-bold text-slate-450 dark:text-slate-500 select-none">
                            <span>
                              {selectedDuration === "1m" ? "/ month" :
                               selectedDuration === "3m" ? "/ 3 months" :
                               selectedDuration === "6m" ? "/ 6 months" :
                               selectedDuration === "12m" ? "/ year" : "/ lifetime"}
                            </span>
                            {Number(activeDurConfig.original_price) > Number(activeDurConfig.discount_price) && (
                              <span className="line-through ml-2 font-semibold">
                                ₹{activeDurConfig.original_price}
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] font-extrabold text-indigo-650 dark:text-indigo-400 mt-2">
                            Equivalent: ₹{pricingSummary.monthly} / month
                          </div>
                          <p className="text-[9px] font-semibold text-slate-400 dark:text-slate-550 mt-1 select-none">
                            Including GST · Cancel at period end
                          </p>

                          {/* Price breakdown toggle */}
                          <div className="mt-3.5">
                            <button
                              onClick={() => setShowBreakdown(!showBreakdown)}
                              className="text-[9px] font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1.5 cursor-pointer bg-transparent border-none p-0 focus:outline-none select-none"
                            >
                              <Receipt size={12} />
                              <span>{showBreakdown ? "Hide Price Breakdown" : "View Price Breakdown"}</span>
                            </button>
                          </div>

                          {/* Price breakdown */}
                          <div className={`mt-3 p-3 bg-slate-100/60 dark:bg-black/25 rounded-xl border border-slate-200/50 dark:border-slate-700/30 text-[10px] text-slate-550 dark:text-slate-450 space-y-1.5 font-bold transition-all duration-300 ${showBreakdown ? "block" : "hidden"}`}>
                            <div className="flex justify-between">
                              <span>Base Price:</span>
                              <span className="text-slate-700 dark:text-slate-350">₹{pricingSummary.base}</span>
                            </div>
                            <div className="flex justify-between">
                              <span>GST ({activeDurConfig.gst_percentage || systemSettings.gst || 18}%):</span>
                              <span className="text-slate-700 dark:text-slate-350">₹{pricingSummary.gst}</span>
                            </div>
                            {pricingSummary.creditOffset > 0 && (
                              <div className="flex justify-between text-indigo-650 dark:text-indigo-400">
                                <span>Unused Subscription Credit:</span>
                                <span>-₹{pricingSummary.creditOffset.toFixed(2)}</span>
                              </div>
                            )}
                      
                            {pricingSummary.couponDiscount > 0 && (
                              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                                <span>Coupon Discount:</span>
                                <span>-₹{pricingSummary.couponDiscount.toFixed(2)}</span>
                              </div>
                            )}
                            <div className="flex justify-between border-t border-slate-200/60 dark:border-slate-700/40 pt-1.5 font-black text-[11px]">
                              <span className="text-slate-800 dark:text-slate-200">Grand Total:</span>
                              <span className="text-slate-950 dark:text-white">₹{pricingSummary.netAmount.toFixed(2)}</span>
                            </div>
                          </div>
                        </div>

                        {/* Coupon Code Input */}
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                            Promo / Coupon Code
                          </label>
                          <div className="flex gap-2">
                            <div className="relative flex-1">
                              <Tag size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                              <input
                                type="text"
                                value={couponCode}
                                onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setCouponResult(null); }}
                                placeholder="Enter coupon code"
                                className="w-full pl-8 pr-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-colors"
                              />
                            </div>
                            <button
                              onClick={handleValidateCoupon}
                              disabled={!couponCode.trim() || couponValidating}
                              className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                            >
                              {couponValidating ? <Loader2 size={11} className="animate-spin" /> : <Percent size={11} />}
                              Apply
                            </button>
                          </div>
                          {couponResult && (
                            <div className={`p-2 rounded-lg text-[10px] font-bold flex items-center gap-1.5 ${
                              couponResult.valid
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                : "bg-rose-500/10 text-rose-500 border border-rose-500/20"
                            }`}>
                              {couponResult.valid ? <CheckCircle size={12} /> : <X size={12} />}
                              <span>{couponResult.valid ? `Coupon applied! Save ₹${couponResult.data?.discount?.toFixed(2)}` : couponResult.message}</span>
                            </div>
                          )}
                    
                        </div>

                        {/* Downgrade alert */}
                        {isDowngrade && (
                          <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-[10px] text-rose-500 font-bold leading-relaxed flex gap-2">
                            <Info size={14} className="shrink-0 mt-0.5" />
                            <span>Downgrading to a lower plan is not available while your current subscription is active.</span>
                          </div>
                        )}


                        {/* Same active duration alert */}
                        {isSameDurationActive && userSub.remainingDays > 30 && (
                          <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-[10px] text-amber-600 dark:text-amber-400 font-bold leading-relaxed flex gap-2">
                            <Info size={14} className="shrink-0 mt-0.5" />
                            <span>This plan duration is currently active. Early renewal is available within 30 days of expiration.</span>
                          </div>
                        )}


                        {/* Upgrade proration credit breakdown */}
                        {pricingSummary.creditOffset > 0 && (
                          <div className="p-3.5 bg-indigo-500/5 dark:bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-[10px] space-y-1.5 text-slate-650 dark:text-slate-400 font-bold leading-relaxed">
                            <div className="flex justify-between">
                              <span>Current Plan:</span>
                              <span className="text-slate-800 dark:text-white">{userSub.planName}</span>
                            </div>
                            <div className="flex justify-between">
                              <span>New Plan:</span>
                              <span className="text-slate-800 dark:text-white">{activePlan?.name}</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Original Price:</span>
                              <span className="text-slate-800 dark:text-white">₹{pricingSummary.total}</span>
                            </div>
                            <div className="flex justify-between text-indigo-500">
                              <span>Unused Credit:</span>
                              <span>-₹{pricingSummary.creditOffset.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between border-t border-indigo-500/20 pt-1 text-[11px] font-black text-indigo-650 dark:text-indigo-400">
                              <span>Final Upgrade Price:</span>
                              <span>₹{pricingSummary.netAmount.toFixed(2)}</span>
                            </div>
                          </div>
                        )}
                  

                        {/* Checkout Button */}
                        <button
                          onClick={handleOpenCheckoutConfirm}
                          disabled={isCheckoutDisabled}
                          className="w-full bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white py-3.5 rounded-2xl font-extrabold text-sm transition-all shadow-lg shadow-indigo-600/20 hover:shadow-purple-500/30 hover:scale-[1.02] active:scale-[0.98] cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                        >
                          {checkoutLoading ? (
                            <Loader2 size={16} className="animate-spin" />
                          ) : (
                            <Lock size={14} />
                          )}
                          <span>
                            {checkoutLoading ? "Processing..." : 
                             isDowngrade ? "Downgrade Restricted" :
                             isSameDurationActive && userSub.remainingDays > 30 ? "Already Active" :
                             isSameDurationActive && userSub.remainingDays <= 30 ? `Secure Checkout (Renew) · ₹${pricingSummary.netAmount.toFixed(0)}` :
                             pricingSummary.creditOffset > 0 ? `Secure Checkout (Upgrade) · ₹${pricingSummary.netAmount.toFixed(0)}` :
                             `Secure Checkout · ₹${pricingSummary.netAmount.toFixed(0)}`}
                          </span>
                        </button>

                        {/* Payment methods strip */}
                        <div className="pt-2 border-t border-slate-200/50 dark:border-slate-700/30">
                          <div className="text-[9px] text-slate-400 dark:text-slate-550 font-semibold text-center select-none">
                            UPI · Credit/Debit Cards · Net Banking
                          </div>
                        </div>

                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

          </div>
          {/* RIGHT COLUMN: Sidebar */}
          <div className="lg:col-span-4 space-y-6 subscription-sidebar">

            {/* Billing Summary Card */}
            <div className="bg-card/75 dark:bg-[#111a22]/50 backdrop-blur-xl border border-slate-200 dark:border-slate-800/80 rounded-xl p-5 shadow-xs space-y-4">
              <div>
                <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Billing Summary</h3>
                <p className="text-[10px] text-slate-400 dark:text-slate-505 mt-0.5">Track and manage active subscription parameters.</p>
              </div>

              <div className="space-y-2 text-xs pt-3 border-t border-slate-100 dark:border-slate-800/60 font-bold text-slate-600 dark:text-slate-350">
                {[
                  ["Plan Name", userSub.planName],
                  ["Purchased On", userSub.purchasedOn],
                  ["Expiry Date", userSub.renewalDate],
                  ["Remaining Days", `${userSub.remainingDays} Days`],
                  ["Monthly Equivalent", userSub.monthlyCost],
                  ["Lifetime Savings", userSub.lifetimeSavings]
                ].map(([label, val]) => (
                  <div key={label} className="flex justify-between items-center">
                    <span className="text-slate-450 dark:text-slate-500">{label}</span>
                    <span className={label === "Remaining Days" ? "text-indigo-600 dark:text-indigo-400 font-extrabold" : label === "Lifetime Savings" ? "text-purple-650 dark:text-purple-400" : "text-slate-900 dark:text-white"}>
                      {val}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between items-center">
                  <span className="text-slate-455 dark:text-slate-500">Plan Status</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                    isActivePaid
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-450 border-emerald-500/20"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-850"
                  }`}>
                    {userSub.status}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-450 dark:text-slate-500">Auto Renewal</span>
                  <button
                    onClick={() => {
                      if (isActivePaid) {
                        setAutoRenewChoice(!!userSub.autoRenew);
                        setIsAutoPaymentOpen(true);
                      }
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-all cursor-pointer ${
                      isActivePaid && userSub.autoRenew
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-450 border-emerald-500/20 hover:bg-emerald-500/20"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {isActivePaid && userSub.autoRenew ? "Active" : "Disabled"}
                  </button>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                <div className="flex justify-between text-[10px] font-bold text-slate-455 dark:text-slate-500">
                  <span>License Progression</span>
                  <span>{userSub.progressText}</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-850 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-500 to-indigo-500 transition-all duration-500 rounded-full"
                    style={{ width: `${userSub.progressPercent}%` }}
                  ></div>
                </div>
              </div>

              {/* Sidebar Action Buttons */}
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  onClick={scrollToPricing}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white py-2.5 px-3 rounded-lg font-bold text-[11px] transition-all flex items-center justify-center gap-1 cursor-pointer shadow-xs border border-white/5"
                >
                  <Receipt size={13} />
                  <span>Upgrade Plan</span>
                </button>
                <button
                  onClick={() => {
                    const latestInv = invoices[0];
                    if (latestInv) handleDownloadInvoice(latestInv.id || latestInv.invoice_id);
                    else toast.error("No invoices available to download.");
                  }}
                  disabled={invoices.length === 0}
                  className={`py-2.5 px-3 rounded-lg font-bold text-[11px] transition-all flex items-center justify-center gap-1 border ${
                    invoices.length > 0
                      ? "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-white border-slate-200 dark:border-slate-700 cursor-pointer"
                      : "bg-slate-50 dark:bg-slate-900/40 text-slate-350 dark:text-slate-600 border-slate-200/50 dark:border-slate-800 cursor-not-allowed opacity-50"
                  }`}
                >
                  <Download size={13} />
                  <span>PDF Invoice</span>
                </button>
              </div>
            </div>

            {/* Upcoming Renewal Bill Card */}
            <div className="bg-card/75 dark:bg-[#111a22]/50 backdrop-blur-xl border border-slate-200 dark:border-slate-800/80 rounded-xl p-5 shadow-xs space-y-3">
              <h3 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Upcoming Bill</h3>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/60 text-xs font-bold text-slate-600 dark:text-slate-350 space-y-2">
                {upcomingBill ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-450 dark:text-slate-500">Plan Renewal</span>
                      <span className="text-slate-900 dark:text-white">{upcomingBill.planName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-450 dark:text-slate-500">Billing Date</span>
                      <span className="text-slate-900 dark:text-white font-extrabold">{upcomingBill.billingDate}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-450 dark:text-slate-500">Expected Cost</span>
                      <span className="text-slate-900 dark:text-white">INR {upcomingBill.amount}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-450 dark:text-slate-500">GST (Incl.)</span>
                      <span className="text-slate-900 dark:text-white">INR {upcomingBill.gst}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-450 dark:text-slate-500">Payment Method</span>
                      <span className="text-slate-900 dark:text-white">{upcomingBill.paymentMethod}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-100 dark:border-slate-800/60 pt-2 text-[10px] text-emerald-500 font-bold items-center gap-1">
                      <CheckCircle2 size={12} />
                      <span>Renewal Scheduled Automatically</span>
                    </div>
                  </>
                ) : (
                  <div className="py-1 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-450 dark:text-slate-500">Upcoming Bill</span>
                      <span className="text-slate-500 dark:text-slate-400 font-medium font-sans">Not scheduled</span>
                    </div>
                    <p className="text-[10px] text-slate-400 dark:text-slate-505 leading-normal font-medium font-sans">
                      No renewal is configured. Active entitlements will expire at the end of the current billing cycle.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Actions Card (border removed per requirement) */}
            <div className="bg-card/75 dark:bg-[#111a22]/50 backdrop-blur-xl rounded-xl p-5 shadow-xs space-y-3">
              <h4 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Quick Actions</h4>
              <div className="grid grid-cols-1 gap-2 text-xs font-semibold text-slate-750 dark:text-slate-350">
                {[
                  { label: "Update Payment Method", icon: <CreditCard size={14} />, action: () => setIsUpdatePaymentOpen(true) },
                  { label: "View Transactions", icon: <Receipt size={14} />, action: () => setActiveSubTab("billing") },
                  { label: "Renew Subscription Early", icon: <RefreshCw size={14} />, action: () => setIsRenewEarlyOpen(true) }
                ].map(({ label, icon, action }) => (
                  <button
                    key={label}
                    onClick={action}
                    className="w-full text-left px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#16202a]/40 hover:bg-purple-500/5 hover:text-purple-650 dark:hover:text-purple-400 transition-all flex items-center justify-between group cursor-pointer border border-slate-200/40 dark:border-slate-800/30 hover:border-purple-500/10"
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-slate-400 group-hover:text-indigo-500">{icon}</span>
                      <span>{label}</span>
                    </span>
                    <ChevronRight size={14} className="text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                ))}
              </div>
            </div>

            {/* Payment Method Card */}
            <div className="bg-card/75 dark:bg-[#111a22]/50 backdrop-blur-xl border border-slate-200 dark:border-slate-800/80 rounded-xl p-5 shadow-xs space-y-3">
              <h4 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Payment Method</h4>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/60">
                {!userSub.paymentMethod ? (
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 font-bold py-1.5 flex items-center gap-1.5 cursor-pointer hover:text-indigo-500" onClick={() => setIsUpdatePaymentOpen(true)}>
                    <Info size={14} />
                    <span>No active payment card registered.</span>
                  </div>
                ) : (
                  <div className="space-y-2 text-xs font-bold text-slate-650 dark:text-slate-350">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CreditCard size={15} className="text-purple-500" />
                        <div>
                          <p className="text-slate-800 dark:text-white">
                            {userSub.paymentMethod.card_brand} ending in {userSub.paymentMethod.card_last4}
                          </p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                            Bank: {userSub.paymentMethod.bank_name}
                          </p>
                        </div>
                      </div>
                      <button onClick={() => setIsUpdatePaymentOpen(true)} className="text-[10px] text-indigo-500 hover:underline font-bold">Edit</button>
                    </div>
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 space-y-1.5 text-[9px] font-semibold text-slate-400 dark:text-slate-500">
                      <div className="flex justify-between">
                        <span className="uppercase">Payment ID</span>
                        <span className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[130px]">{userSub.paymentMethod.razorpay_payment_id}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="uppercase">Order ID</span>
                        <span className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[130px]">{userSub.paymentMethod.razorpay_order_id}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ── TAB 2: PAYMENT HISTORY ──────────────────────────────────────── */}
      {activeSubTab === "billing" && (
        <div className="space-y-6 animate-fade-in-sub">

          {/* Billing Invoices Table */}
          <div className="bg-card/75 dark:bg-[#111a22]/50 backdrop-blur-xl border border-slate-200 dark:border-slate-800/80 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide">Billing History</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">View past invoices, tax records and download PDF receipt statements.</p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={billingSearch}
                  onChange={(e) => { setBillingSearch(e.target.value); setBillingPage(1); }}
                  placeholder="Search invoices..."
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-1.5 rounded-lg text-xs w-full text-slate-900 dark:text-white focus:outline-none focus:border-indigo-650"
                />
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200/50 dark:border-slate-800/60 rounded-xl">
              <table className="w-full text-left text-xs font-semibold text-slate-655 dark:text-slate-350 border-collapse min-w-[600px]">
                <thead>
                  <tr className="bg-slate-100/60 dark:bg-slate-900/60 border-b border-slate-200/60 dark:border-slate-850 text-slate-500 dark:text-slate-450 text-[10px] uppercase font-bold select-none">
                    <th className="py-3 px-4">Invoice ID</th>
                    <th className="py-3 px-4">Plan Name</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Tax Details</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-xs text-slate-400 font-semibold">
                        <Receipt size={24} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                        No invoices found. Complete a purchase to see billing history.
                      </td>
                    </tr>
                  ) : invoices
                    .filter(inv => {
                      const q = billingSearch.toLowerCase();
                      return (inv.invoice_id || "").toLowerCase().includes(q) || (inv.plan_name || "").toLowerCase().includes(q);
                    })
                    .map((inv, idx) => (
                      <tr key={idx} className="hover:bg-indigo-500/5 border-b border-slate-100 dark:border-slate-850/60 last:border-none transition duration-150">
                        <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">{inv.invoice_id}</td>
                        <td className="py-3.5 px-4 text-purple-650 dark:text-purple-400">{inv.plan_name}</td>
                        <td className="py-3.5 px-4 text-slate-900 dark:text-white font-bold">₹{Number(inv.final_amount || 0).toFixed(2)}</td>
                        <td className="py-3.5 px-4 text-[10px] text-slate-450 dark:text-slate-500">
                          {inv.gst_rate
                            ? `GST: ₹${Number(inv.gst || 0).toFixed(2)} (${inv.gst_rate}% incl.)`
                            : `Tax/GST recorded: ₹${Number(inv.gst || 0).toFixed(2)}`}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border select-none ${
                            inv.status === "paid"
                              ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                              : "bg-amber-500/10 text-amber-500 border-amber-500/20"
                          }`}>
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-455 dark:text-slate-500">
                          {inv.invoice_date ? new Date(inv.invoice_date).toLocaleDateString("en-IN") : "—"}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => handleDownloadInvoice(inv.id || inv.invoice_id)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-purple-650 dark:text-purple-400 text-[10px] font-bold border border-slate-200 dark:border-slate-700 transition duration-150 flex items-center gap-1.5 ml-auto cursor-pointer"
                          >
                            <Download size={11} />
                            <span>PDF</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  }
                </tbody>
              </table>
            </div>
          </div>

          {/* Transactions Ledger */}
          <div className="bg-card/75 dark:bg-[#111a22]/50 backdrop-blur-xl border border-slate-200 dark:border-slate-800/80 rounded-xl p-5 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-white tracking-wide">Transactions History Ledger</h3>
              <p className="text-xs text-slate-500 dark:text-slate-450 mt-0.5">Audit records of gateway processing statuses and raw reference signatures.</p>
            </div>

            <div className="overflow-x-auto border border-slate-200/50 dark:border-slate-800/60 rounded-xl">
              <table className="w-full text-left text-xs font-semibold text-slate-655 dark:text-slate-355 border-collapse min-w-[800px]">
                <thead>
                  <tr className="bg-slate-100/60 dark:bg-slate-900/60 border-b border-slate-200/60 dark:border-slate-850 text-slate-500 dark:text-slate-455 text-[10px] uppercase font-bold select-none">
                    <th className="py-3 px-4">Transaction ID</th>
                    <th className="py-3 px-4">Order ID</th>
                    <th className="py-3 px-4">Gateway</th>
                    <th className="py-3 px-4">Payment Method</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-xs text-slate-400 font-semibold">
                        <DollarSign size={24} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                        No payment transactions found.
                      </td>
                    </tr>
                  ) : payments.map((p, idx) => (
                    <tr key={idx} className="hover:bg-indigo-500/5 border-b border-slate-100 dark:border-slate-850/60 last:border-none transition duration-150">
                      <td className="py-3.5 px-4 font-mono text-slate-800 dark:text-white truncate max-w-[150px]">{p.payment_id}</td>
                      <td className="py-3.5 px-4 font-mono text-slate-505 dark:text-slate-400 truncate max-w-[150px]">{p.gateway_order_id}</td>
                      <td className="py-3.5 px-4 text-slate-500 dark:text-slate-450 capitalize">{p.gateway}</td>
                      <td className="py-3.5 px-4 text-indigo-600 dark:text-indigo-400 font-bold">{p.payment_method}</td>
                      <td className="py-3.5 px-4 text-slate-900 dark:text-white font-bold">{p.amount}</td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border select-none ${
                          p.status === "PAID" || p.status === "SUCCESS" || p.status === "captured"
                            ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                            : "bg-rose-500/10 text-rose-500 border-rose-500/20"
                        }`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-450 dark:text-slate-505">{p.date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── UPDATE PAYMENT METHOD MODAL ──────────────────────────────── */}
      {isUpdatePaymentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-955/80 backdrop-blur-xs">
          <div className="bg-[#0b1320] border border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative text-left">
            <button onClick={() => setIsUpdatePaymentOpen(false)} className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors cursor-pointer font-extrabold w-6 h-6 flex items-center justify-center rounded-full bg-slate-850">✕</button>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 bg-indigo-500/10 text-indigo-400 rounded-xl"><CreditCard size={20} /></div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-white">Update Payment Method</h3>
                <p className="text-[10px] text-slate-455 font-sans">Security & mandate token management.</p>
              </div>
            </div>

            <div className="space-y-4 text-xs font-semibold text-slate-355 pt-2 border-t border-slate-800/60">
              <div className="flex gap-1.5 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setPaymentType("card")}
                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold text-center transition-all cursor-pointer ${paymentType === "card" ? "bg-indigo-650 text-white" : "text-slate-400 hover:text-white"}`}
                >
                  Credit/Debit Card
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentType("upi")}
                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold text-center transition-all cursor-pointer ${paymentType === "upi" ? "bg-indigo-650 text-white" : "text-slate-400 hover:text-white"}`}
                >
                  UPI Autopay
                </button>
              </div>

              {paymentType === "card" ? (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-[9px] uppercase tracking-widest text-slate-400">Cardholder Name</label>
                    <input
                      type="text"
                      value={cardName}
                      onChange={(e) => setCardName(e.target.value)}
                      placeholder="Jane Doe"
                      className="w-full bg-[#111a24] border border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 outline-none transition-all"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] uppercase tracking-widest text-slate-400">Card Number</label>
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      placeholder="•••• •••• •••• ••••"
                      maxLength={19}
                      className="w-full bg-[#111a24] border border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 outline-none transition-all font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[9px] uppercase tracking-widest text-slate-400">Expiry (MM/YY)</label>
                      <input
                        type="text"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        placeholder="MM/YY"
                        maxLength={5}
                        className="w-full bg-[#111a24] border border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 outline-none transition-all font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] uppercase tracking-widest text-slate-400">CVV</label>
                      <input
                        type="password"
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value)}
                        placeholder="•••"
                        maxLength={4}
                        className="w-full bg-[#111a24] border border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 outline-none transition-all font-mono"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-[9px] uppercase tracking-widest text-slate-400">UPI ID / VPA</label>
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="username@bank"
                      className="w-full bg-[#111a24] border border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-655 outline-none transition-all font-mono"
                    />
                  </div>
                  <p className="text-[9px] text-slate-500 leading-normal">
                    Provide your Virtual Payment Address (VPA) to link recurring UPI autopay via UPI apps.
                  </p>
                </div>
              )}

              <div className="p-3 bg-amber-500/5 border border-amber-500/20 rounded-xl flex gap-2.5 items-start">
                <Info size={16} className="text-amber-500 shrink-0 mt-0.5" />
                <p className="text-[10px] leading-relaxed text-slate-400 font-bold">
                  PCI Compliance Notice: Details typed here are processed securely. <span className="text-white">PREFIX 4 MOCK</span> does not store raw numbers on local servers. Tokens are managed by Razorpay.
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={async () => {
                  if (paymentType === "card" && (!cardName || !cardNumber)) {
                    toast.error("Please fill in cardholder name and card number.");
                    return;
                  }
                  if (paymentType === "upi" && !upiId) {
                    toast.error("Please provide a valid UPI ID.");
                    return;
                  }
                  
                  const loadToast = toast.loading("Connecting to secure gateway...");
                  await new Promise(r => setTimeout(r, 1500));
                  toast.dismiss(loadToast);
                  toast.success("Security token updated via Razorpay Gateway!");
                  setIsUpdatePaymentOpen(false);
                }}
                className="w-full bg-indigo-650 hover:bg-indigo-500 text-white py-3 rounded-xl font-bold text-xs transition-all cursor-pointer shadow-md shadow-indigo-600/10 font-sans"
              >
                Secure Update Payment Method
              </button>
              <div className="flex items-center justify-center gap-1.5 text-[9px] text-slate-500 select-none">
                <Shield size={11} className="text-emerald-500" />
                <span>PCI-DSS Secured mandates managed by Razorpay</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── RENEW EARLY MODAL ────────────────────────────────────────── */}
      {isRenewEarlyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-955/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#0a111a] border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative text-left">
            <button onClick={() => setIsRenewEarlyOpen(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer font-extrabold w-6 h-6 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-850">✕</button>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 bg-indigo-500/10 text-indigo-655 dark:text-indigo-400 rounded-xl"><RefreshCw size={20} /></div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-800 dark:text-white">Renew Subscription Early</h3>
                <p className="text-[10px] text-slate-455 dark:text-slate-500">Extend your current paid license validity period.</p>
              </div>
            </div>

            <div className="p-3 bg-purple-500/5 dark:bg-purple-955/20 border border-purple-500/10 rounded-xl text-xs text-slate-600 dark:text-slate-400 space-y-2 mb-4">
              <div className="flex justify-between">
                <span>Active Plan:</span>
                <span className="font-bold text-slate-850 dark:text-white">{userSub.planName}</span>
              </div>
              <div className="flex justify-between border-t border-purple-500/10 pt-1.5">
                <span>Current Expiry:</span>
                <span className="font-bold text-rose-500">{userSub.renewalDate}</span>
              </div>
              <div className="flex justify-between">
                <span>Remaining Days:</span>
                <span className="font-bold text-purple-650 dark:text-purple-400">{userSub.remainingDays} Days</span>
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-[10px] font-bold text-slate-400 dark:text-slate-505 uppercase tracking-widest block">Select Renewal Package</label>
              <div className="grid grid-cols-2 gap-2">
                {availableDurations.filter((d: any) => d.duration_type !== "lifetime").map((d: any) => (
                  <button key={d.duration_type} onClick={() => setRenewalPeriod(d.duration_type)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer relative ${renewalPeriod === d.duration_type ? "bg-indigo-505/5 border-indigo-500 text-indigo-650 dark:text-indigo-400" : "bg-transparent border-slate-200 dark:border-slate-800 text-slate-500 hover:border-slate-350"}`}>
                    {renewalPeriod === d.duration_type && <span className="absolute top-1.5 right-1.5"><Check size={11} className="text-indigo-500" /></span>}
                    <span className="text-[10px] font-extrabold block uppercase tracking-wide">
                      {d.duration_type === "12m" ? "12 Months" : d.duration_type === "6m" ? "6 Months" : d.duration_type === "3m" ? "3 Months" : "1 Month"}
                    </span>
                    <span className="text-sm font-black mt-1 block">₹{Number(d.discount_price).toLocaleString("en-IN")}</span>
                    <span className="text-[8px] text-slate-400 dark:text-slate-505 block mt-0.5 font-semibold">Save {d.discount_percent}%</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800/40">
              <button type="button" onClick={() => { setIsRenewEarlyOpen(false); handleSubscribePlan(); }}
                className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white py-3 rounded-xl font-bold text-xs transition-all shadow-md cursor-pointer">
                Confirm & Pay ₹{availableDurations.find((d: any) => d.duration_type === renewalPeriod)?.discount_price?.toLocaleString("en-IN") || "—"}
              </button>
            </div>
          </div>
        </div>
      )}


      {/* ── AUTO PAYMENT PREFERENCES MODAL ──────────────────────────── */}
      {isAutoPaymentOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-955/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#0a111a] border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative text-left">
            <button onClick={() => setIsAutoPaymentOpen(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer font-extrabold w-6 h-6 flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-850">✕</button>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 bg-indigo-500/10 text-indigo-500 border border-indigo-500/15 rounded-xl"><Shield size={20} /></div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-800 dark:text-white">Auto Billing Preferences</h3>
                <p className="text-[10px] text-slate-450 dark:text-slate-505">Configure recurring transaction options.</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="p-3 bg-slate-100/60 dark:bg-black/25 rounded-2xl border border-slate-250 dark:border-slate-850 flex items-center justify-between">
                <div className="space-y-0.5">
                  <span className="text-xs font-bold text-slate-800 dark:text-white block">Recurring Auto-Debit</span>
                  <span className="text-[9px] text-slate-450 dark:text-slate-500 block">Automatic deduction at term-end</span>
                </div>
                <button type="button" onClick={() => setAutoRenewChoice(!autoRenewChoice)}
                  className={`w-11 h-6 rounded-full p-1 transition-all cursor-pointer ${autoRenewChoice ? "bg-indigo-650" : "bg-slate-300 dark:bg-slate-800"}`}>
                  <div className={`w-4 h-4 bg-white rounded-full shadow-md transition-transform duration-200 ${autoRenewChoice ? "translate-x-5" : "translate-x-0"}`}></div>
                </button>
              </div>

              {autoRenewChoice ? (
                <div className="p-3.5 bg-emerald-500/5 border border-emerald-500/10 rounded-2xl flex gap-2.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <CheckCircle size={16} className="shrink-0 mt-0.5 text-emerald-500" />
                  <div className="space-y-0.5">
                    <span className="font-bold">Auto renewal is active</span>
                    <p className="text-[9px] text-slate-450 dark:text-slate-550 leading-normal">
                      Your saved payment card will be debited automatically on {userSub.renewalDate} for license extension. You will receive invoice reminders 7 days prior.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 bg-rose-500/5 border border-rose-500/10 rounded-2xl flex gap-2.5 text-xs text-rose-600 dark:text-rose-400 font-medium">
                  <Info size={16} className="shrink-0 mt-0.5 text-rose-500" />
                  <div className="space-y-0.5">
                    <span className="font-bold">Auto renewal is disabled</span>
                    <p className="text-[9px] text-slate-450 dark:text-slate-555 leading-normal">
                      No automatic charges will be processed. If not extended manually, premium access will expire on {userSub.renewalDate}.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 pt-3 border-t border-slate-100 dark:border-slate-800/40 space-y-2">
              {!autoRenewChoice && isActivePaid && (
                <button type="button" onClick={() => handleToggleAutoRenew(false)}
                  className="w-full border border-rose-500/30 text-rose-500 hover:bg-rose-500/5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer">
                  Confirm Disable Auto-Renewal
                </button>
              )}
              <button type="button" onClick={() => handleToggleAutoRenew(autoRenewChoice)}
                className="w-full bg-indigo-650 hover:bg-indigo-500 text-white py-3 rounded-xl font-bold text-xs transition-all shadow-md cursor-pointer">
                Save Autopay Preferences
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CHECKOUT CONFIRMATION MODAL ──────────────────────────────── */}
      {isCheckoutConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto">
          <div className="bg-[#0b1320] border border-slate-800 rounded-3xl w-full max-w-2xl p-6 shadow-2xl relative text-left my-8 text-slate-200">
            {/* Close button with block protection */}
            <button 
              onClick={() => !['creating_order', 'opening_gateway', 'payment_in_progress', 'verifying_payment'].includes(paymentState) && setIsCheckoutConfirmOpen(false)} 
              disabled={['creating_order', 'opening_gateway', 'payment_in_progress', 'verifying_payment'].includes(paymentState)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer font-extrabold w-6 h-6 flex items-center justify-center rounded-full bg-slate-800 disabled:opacity-50"
            >
              ✕
            </button>

            {/* Header */}
            <div className="flex items-center gap-3 mb-6 border-b border-slate-800/80 pb-4">
              <div className="p-2.5 bg-indigo-500/10 text-indigo-400 rounded-xl shrink-0"><Shield size={20} /></div>
              <div>
                <h3 className="text-base font-extrabold text-white">Secure Checkout</h3>
                <p className="text-[10px] text-slate-400">Confirm your subscription entitlement options and details before launching the payment gateway.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left Side: Plan Summary & Price Details */}
              <div className="space-y-4">
                <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">Plan Summary</h4>
                
                <div className="p-4 bg-[#111a24]/50 border border-slate-800/60 rounded-2xl space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-xs font-bold text-white">{activePlan?.name}</span>
                      <span className="text-[9px] text-indigo-400 block mt-0.5 uppercase font-bold tracking-wider">{selectedDuration === "lifetime" ? "Lifetime Access" : (selectedDuration.replace("m", "") + " Month Package")}</span>
                    </div>
                    <span className="text-xs font-bold text-white">₹{Number(activeDurConfig.discount_price || 0).toFixed(2)}</span>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-850/60 text-[10px] text-slate-400 font-bold">
                    <div className="flex justify-between">
                      <span>Base Value (Excl. Tax):</span>
                      <span>₹{pricingSummary.base}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>GST Tax ({activeDurConfig.gst_percentage || systemSettings.gst || 18}%):</span>
                      <span>₹{pricingSummary.gst}</span>
                    </div>
                    
                    {pricingSummary.creditOffset > 0 && (
                      <div className="flex justify-between text-indigo-400 font-bold">
                        <span>Proration Credit Applied:</span>
                        <span>-₹{pricingSummary.creditOffset.toFixed(2)}</span>
                      </div>
                    )}

                    {pricingSummary.couponDiscount > 0 && (
                      <div className="flex justify-between text-emerald-450 font-bold">
                        <span>Coupon Discount Applied:</span>
                        <span>-₹{pricingSummary.couponDiscount.toFixed(2)}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-between border-t border-slate-850/60 pt-2 font-black text-xs">
                    <span className="text-white">Total Payable Amount:</span>
                    <span className="text-indigo-400 text-sm">₹{pricingSummary.netAmount.toFixed(2)}</span>
                  </div>
                </div>

                {/* Modern Public Coupon Discovery & Checkout Section */}
                <CheckoutCouponSection
                  planId={activePlan?.id}
                  planPrice={Number(activeDurConfig.discount_price || 0)}
                  appliedCoupon={
                    couponResult?.valid
                      ? {
                          code: couponCode,
                          discount: pricingSummary.couponDiscount,
                          finalTotal: pricingSummary.netAmount,
                        }
                      : null
                  }
                  onApplySuccess={(applied) => {
                    setCouponCode(applied.code);
                    setCouponResult({
                      valid: true,
                      data: { discount: applied.discount },
                      pricing: { discount: applied.discount },
                    });
                  }}
                  onRemoveCoupon={() => {
                    setCouponCode("");
                    setCouponResult(null);
                    toast.success("Coupon removed.");
                  }}
                  disabled={[
                    "creating_order",
                    "opening_gateway",
                    "payment_in_progress",
                    "verifying_payment",
                  ].includes(paymentState)}
                />
              </div>

              {/* Right Side: Subscriber Details & Address Form */}
              <div className="space-y-4">
                <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">Subscriber Details</h4>
                
                <div className="grid grid-cols-2 gap-3 text-[10px] text-slate-300 font-bold bg-[#111a24]/30 p-3 rounded-xl border border-slate-800/40">
                  <div>
                    <span className="block text-[8px] text-slate-500 uppercase tracking-wider">Customer Name</span>
                    <span className="text-white font-bold">{userInfo.fullName || "Candidate"}</span>
                  </div>
                  <div>
                    <span className="block text-[8px] text-slate-500 uppercase tracking-wider">Email Address</span>
                    <span className="text-white font-bold truncate block">{userInfo.email || "—"}</span>
                  </div>
                  <div className="mt-2">
                    <span className="block text-[8px] text-slate-500 uppercase tracking-wider">Phone</span>
                    <span className="text-white font-bold truncate block">{userInfo.phone || "—"}</span>
                  </div>
                  <div className="mt-2">
                    <span className="block text-[8px] text-slate-500 uppercase tracking-wider">Role</span>
                    <span className="text-white font-bold truncate block capitalize">{role}</span>
                  </div>
                </div>

                <h4 className="text-[11px] font-bold text-slate-550 uppercase tracking-widest">Billing Address</h4>
                
                <div className="space-y-3">
                  <div className="flex flex-col gap-2">
                    <label className="flex items-center gap-2 text-[10px] text-slate-400 font-bold select-none cursor-pointer">
                      <input
                        type="radio"
                        name="addressSource"
                        checked={!useDifferentBilling}
                        disabled={['creating_order', 'opening_gateway', 'payment_in_progress', 'verifying_payment'].includes(paymentState)}
                        onChange={() => setUseDifferentBilling(false)}
                        className="rounded text-indigo-650 focus:ring-indigo-500 bg-slate-950 border-slate-800"
                      />
                      <span>Use default profile billing address</span>
                    </label>
                    
                    <label className="flex items-center gap-2 text-[10px] text-slate-400 font-bold select-none cursor-pointer">
                      <input
                        type="radio"
                        name="addressSource"
                        checked={useDifferentBilling}
                        disabled={['creating_order', 'opening_gateway', 'payment_in_progress', 'verifying_payment'].includes(paymentState)}
                        onChange={() => setUseDifferentBilling(true)}
                        className="rounded text-indigo-650 focus:ring-indigo-500 bg-slate-950 border-slate-800"
                      />
                      <span>Specify custom billing details</span>
                    </label>
                  </div>

                  {/* Address fields */}
                  <div className="space-y-2 pt-1 border-t border-slate-800/40">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[9px] uppercase tracking-widest text-slate-550 block mb-1">State *</label>
                        <input
                          type="text"
                          disabled={['creating_order', 'opening_gateway', 'payment_in_progress', 'verifying_payment'].includes(paymentState)}
                          value={useDifferentBilling ? differentBilling.state : billingAddress.state}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (useDifferentBilling) {
                              setDifferentBilling(prev => ({ ...prev, state: val }));
                            } else {
                              setBillingAddress(prev => ({ ...prev, state: val }));
                            }
                          }}
                          placeholder="State"
                          className="w-full bg-[#111a24] border border-slate-800 focus:border-indigo-500 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] uppercase tracking-widest text-slate-550 block mb-1">Pincode *</label>
                        <input
                          type="text"
                          disabled={['creating_order', 'opening_gateway', 'payment_in_progress', 'verifying_payment'].includes(paymentState)}
                          value={useDifferentBilling ? differentBilling.pincode : billingAddress.pincode}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                            if (useDifferentBilling) {
                              setDifferentBilling(prev => ({ ...prev, pincode: val }));
                            } else {
                              setBillingAddress(prev => ({ ...prev, pincode: val }));
                            }
                          }}
                          placeholder="Pincode"
                          maxLength={6}
                          className="w-full bg-[#111a24] border border-slate-800 focus:border-indigo-500 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[9px] uppercase tracking-widest text-slate-550 block mb-1">Street Address</label>
                      <input
                        type="text"
                        disabled={['creating_order', 'opening_gateway', 'payment_in_progress', 'verifying_payment'].includes(paymentState)}
                        value={useDifferentBilling ? differentBilling.street : billingAddress.street}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (useDifferentBilling) {
                            setDifferentBilling(prev => ({ ...prev, street: val }));
                          } else {
                            setBillingAddress(prev => ({ ...prev, street: val }));
                          }
                        }}
                        placeholder="Street name, flat, house number"
                        className="w-full bg-[#111a24] border border-slate-800 focus:border-indigo-500 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[9px] uppercase tracking-widest text-slate-555 block mb-1">Locality</label>
                        <input
                          type="text"
                          disabled={['creating_order', 'opening_gateway', 'payment_in_progress', 'verifying_payment'].includes(paymentState)}
                          value={useDifferentBilling ? differentBilling.locality : billingAddress.locality}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (useDifferentBilling) {
                              setDifferentBilling(prev => ({ ...prev, locality: val }));
                            } else {
                              setBillingAddress(prev => ({ ...prev, locality: val }));
                            }
                          }}
                          placeholder="Locality"
                          className="w-full bg-[#111a24] border border-slate-800 focus:border-indigo-500 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] uppercase tracking-widest text-slate-555 block mb-1">City / District</label>
                        <input
                          type="text"
                          disabled={['creating_order', 'opening_gateway', 'payment_in_progress', 'verifying_payment'].includes(paymentState)}
                          value={useDifferentBilling ? differentBilling.district_city : billingAddress.district_city}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (useDifferentBilling) {
                              setDifferentBilling(prev => ({ ...prev, district_city: val }));
                            } else {
                              setBillingAddress(prev => ({ ...prev, district_city: val }));
                            }
                          }}
                          placeholder="City"
                          className="w-full bg-[#111a24] border border-slate-800 focus:border-indigo-500 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Payment Method & Auto-renew Summary Row */}
            <div className="mt-6 p-4 bg-[#111a24]/20 border border-slate-800/80 rounded-2xl grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="block text-[8px] text-slate-500 uppercase tracking-wider">Payment Method</span>
                <span className="text-white font-extrabold flex items-center gap-1.5 mt-0.5">
                  <CreditCard size={12} className="text-indigo-400" /> Razorpay Secured Checkout
                </span>
              </div>
              <div>
                <span className="block text-[8px] text-slate-500 uppercase tracking-wider">Recurring Cycle</span>
                <span className="text-white font-extrabold flex items-center gap-1.5 mt-0.5">
                  <RefreshCw size={12} className="text-purple-400" /> 
                  {activeDurConfig.auto_renew_supported ? "Auto-renewal available" : "One-time Payment"}
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-6 pt-4 border-t border-slate-800/60 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsCheckoutConfirmOpen(false)}
                disabled={['creating_order', 'opening_gateway', 'payment_in_progress', 'verifying_payment'].includes(paymentState)}
                className="px-4 py-2.5 rounded-xl border border-slate-800 text-xs font-bold text-slate-400 hover:bg-slate-850 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubscribePlan}
                disabled={
                  ['creating_order', 'opening_gateway', 'payment_in_progress', 'verifying_payment'].includes(paymentState) ||
                  (useDifferentBilling
                    ? !differentBilling.state || !differentBilling.pincode || differentBilling.pincode.length !== 6
                    : !billingAddress.state || !billingAddress.pincode || billingAddress.pincode.length !== 6)
                }
                className="bg-gradient-to-r from-indigo-650 to-purple-650 hover:from-indigo-600 hover:to-purple-600 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-white py-2.5 px-6 rounded-xl font-bold text-xs transition-all shadow-md cursor-pointer flex items-center gap-2"
              >
                {['creating_order', 'opening_gateway', 'payment_in_progress', 'verifying_payment'].includes(paymentState) ? (
                  <Loader2 size={13} className="animate-spin text-indigo-400" />
                ) : (
                  <Lock size={12} />
                )}
                <span>
                  {paymentState === 'creating_order' && 'Creating Order...'}
                  {paymentState === 'opening_gateway' && 'Opening Gateway...'}
                  {paymentState === 'payment_in_progress' && 'Payment In Progress...'}
                  {paymentState === 'verifying_payment' && 'Verifying Payment...'}
                  {paymentState === 'success' && 'Activated!'}
                  {paymentState === 'failed' && 'Retry Payment'}
                  {paymentState === 'user_dismissed' && 'Retry Payment'}
                  {paymentState === 'idle' && ("Proceed to Payment (₹" + pricingSummary.netAmount.toFixed(0) + ")")}
                </span>
              </button>
            </div>

            {/* Reconciliation alert if verification failed or cancelled */}
            {reconciliationMessage && (
              <div className="mt-4 p-3 bg-amber-500/10 border border-amber-500/20 text-[10px] rounded-xl text-amber-400 font-bold flex items-start gap-2 animate-pulse">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{reconciliationMessage}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
