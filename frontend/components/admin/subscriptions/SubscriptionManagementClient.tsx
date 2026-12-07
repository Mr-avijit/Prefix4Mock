// components/admin/subscriptions/SubscriptionManagementClient.tsx
"use client";

import React, { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  LayoutDashboard,
  SlidersHorizontal,
  Users,
  Receipt,
  CreditCard,
  Settings,
  Plus,
  Search,
  UserPlus,
  CheckCircle2,
  Clock,
  Ban,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Download,
  X,
  GraduationCap,
  BookOpen,
  UserCheck,
  ArrowRight,
  Pencil,
  Copy,
  Trash2,
  ShieldCheck,
  Layers,
  Check,
  RefreshCw,
  AlertTriangle,
  Info,
  Grid,
  List,
  Pause,
  Play,
  AlertCircle
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

// ==========================================
//               INTERFACES
// ==========================================
interface Feature {
  id: string;
  name: string;
  category: "core" | "analytics" | "premium" | "access";
  desc: string;
}

interface DurationConfig {
  duration_type: "1m" | "3m" | "6m" | "12m" | "lifetime";
  original_price: number;
  discount_price: number;
  offer_label: string;
  is_best_value: boolean;
  is_popular: boolean;
  gst_included: boolean;
  gst_percentage: number;
  auto_renew_supported: boolean;
  razorpay_plan_id?: string;
}

interface Plan {
  id: string | number;
  name: string;
  badge: string;
  description: string;
  status: "active" | "draft" | "disabled";
  display_order: number;
  accent_color: string;
  is_popular: boolean;
  is_recommended: boolean;
  visibility_type: "both" | "student" | "aspirant";
  education_type?: string;
  school_class?: string;
  college_semester?: string;
  university_department?: string;
  university_semester?: string;
  exam_categories?: string[];
  permissions: Record<string, boolean>;
  durations: DurationConfig[];
  allowed_coupons: string[];
  active_subscribers: number;
  updated_at: string;
}

interface Subscriber {
  id: string | number;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  user_role: string;
  class_or_exam: string | null;
  plan_name: string;
  plan_id: string | number;
  duration_type: string;
  remaining_days: number;
  starts_at: string | null;
  ends_at: string | null;
  status: string;
  payment_status: string;
  auto_renew: boolean;
  created_at: string;
}

interface Invoice {
  id: string | number;
  invoice_id: string;
  full_name: string;
  email: string;
  plan_name: string;
  amount: number;
  final_amount?: number;
  gst: number;
  discount: number;
  status: "paid" | "unpaid" | "refunded" | "cancelled" | "pending";
  invoice_date: string;
}

interface Payment {
  id: string | number;
  transaction_id: string;
  invoice_record_id?: string | null;
  invoice_id: string;
  full_name: string;
  email: string;
  plan_name: string;
  duration_type: "1m" | "3m" | "6m" | "12m" | "lifetime";
  coupon_used: string;
  discount_amount: number;
  gst: number;
  amount: number;
  payment_method: string;
  gateway: string;
  status: "success" | "failed" | "refunded" | "pending";
  created_date: string;
}

interface CandidateUser {
  id: string | number;
  full_name: string;
  email: string;
  unique_id: string;
  phone: string;
  role: "student" | "aspirant";
  active_plan_name?: string;
  class?: string;
  target_examination?: string;
}

// ==========================================
//               GLOBAL METADATA
// ==========================================
const DEFAULT_FEATURES: Feature[] = [
  { id: "perm-unlimited_mock", name: "Unlimited Mock Tests", category: "core", desc: "Allows taking unlimited mock exams" },
  { id: "perm-daily_mock_limit", name: "Daily Mock Limit", category: "core", desc: "Sets a ceiling on daily mock attempts" },
  { id: "perm-solution_unlock", name: "Solution Unlock", category: "core", desc: "Instantly view test keys and logic explanations" },
  { id: "perm-pdf_export", name: "PDF Export", category: "core", desc: "Export report cards and solutions to PDF" },
  { id: "perm-certificates", name: "Certificates", category: "core", desc: "Earn verified completion credentials" },
  { id: "perm-discussion_forum", name: "Discussion Forum", category: "core", desc: "Interact with peers and teachers" },
  { id: "perm-ai_analysis", name: "AI Analysis", category: "analytics", desc: "Personalized study paths via artificial intelligence" },
  { id: "perm-weak_area", name: "Weak Area Analysis", category: "analytics", desc: "Auto-identify chapters needing review" },
  { id: "perm-performance_db", name: "Performance Dashboard", category: "analytics", desc: "Interactive history graphs and scorecard analytics" },
  { id: "perm-advanced_analytics", name: "Advanced Analytics", category: "analytics", desc: "Percentile tracking and peer comparisons" },
  { id: "perm-profile_badge", name: "Profile Badge", category: "premium", desc: "Special visual icon next to username" },
  { id: "perm-profile_border", name: "Animated Profile Border", category: "premium", desc: "Glow effect around avatar card" },
  { id: "perm-premium_theme", name: "Premium Dashboard Theme", category: "premium", desc: "Access exclusive high-fidelity styling layout presets" },
  { id: "perm-custom_username", name: "Custom Username", category: "premium", desc: "Change username color and display name" },
  { id: "perm-bookmarks", name: "Bookmarks", category: "access", desc: "Save challenging questions to personal vault" },
  { id: "perm-leaderboard", name: "Leaderboard", category: "access", desc: "Compete for rankings on regional boards" },
  { id: "perm-priority_support", name: "Priority Support", category: "access", desc: "24/7 dedicated support desk channel" },
  { id: "perm-future_features", name: "Future Features Access", category: "access", desc: "Automatic access to upcoming tools" }
];

// ==========================================
//          OVERVIEW DATA TYPES
// ==========================================
interface OverviewActivity {
  id: string | number;
  full_name: string;
  email: string;
  plan_name: string;
  amount: number;
  action: string;
  details: string;
  timestamp: string;
}
interface OverviewRenewal {
  id: string | number;
  full_name: string;
  plan_name: string;
  amount: number;
  date: string;
}
interface OverviewExpired {
  id: string | number;
  full_name: string;
  plan_name: string;
  expired_at: string;
}
interface OverviewFailure {
  id: string | number;
  full_name: string;
  amount: number;
  transaction_id: string;
  failed_at: string;
}
interface OverviewStatusPoint {
  status: string;
  count: number;
}
interface OverviewRevPoint {
  month: string;
  label: string;
  revenue: number;
}
interface OverviewPlanPerf {
  plan_name: string;
  subscribers: number;
  revenue: number;
}
interface OverviewData {
  kpis: {
    activePlans: number;
    totalSubscribers: number;
    activeSubscriptions: number;
    expiredSubscriptions: number;
    monthlyRevenue: number;
    pendingRenewals: number;
  };
  recentActivities: OverviewActivity[];
  recentRenewals: OverviewRenewal[];
  recentExpired: OverviewExpired[];
  recentPaymentFailures: OverviewFailure[];
  subscriptionStatusChart: OverviewStatusPoint[];
  revenueTrend: OverviewRevPoint[];
  planPerformance: OverviewPlanPerf[];
}

// Viewport-level React Portal projection helper to bypass local CSS containing context (transforms/filters)
function ActionModalPortal({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  if (!mounted) return null;
  return createPortal(children, document.body);
}

export default function SubscriptionManagementClient() {
  // Navigation tabs state
  const [activeTab, setActiveTab] = useState<"overview" | "manage-plans" | "subscribers" | "billing" | "payment-history" | "subscription-settings">("overview");
  const [plansViewMode, setPlansViewMode] = useState<"grid" | "table">("grid");

  const [loading, setLoading] = useState(true);
  const [systemUsers, setSystemUsers] = useState<CandidateUser[]>([]);

  // ==========================================
  //      OVERVIEW STATE — real DB data only
  // ==========================================
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overviewData, setOverviewData] = useState<OverviewData | null>(null);
  const [operationalHealth, setOperationalHealth] = useState<{
    overallStatus: string;
    stuckPendingCount: number;
    missingWebhookCount: number;
    uncertainPaymentsCount: number;
    failedPaymentsCount: number;
    openAlertsCount: number;
  } | null>(null);

  const fetchOverview = async () => {
    try {
      setOverviewLoading(true);
      setOverviewError(null);
      const res = await fetch('/api/admin/subscription/overview');
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Overview API returned ${res.status}`);
      }
      const data = await res.json();
      const overviewPayload = data?.data && !data.kpis ? data.data : data;
      setOverviewData(overviewPayload);
    } catch (err: any) {
      setOverviewError(err.message || 'Failed to load overview data');
    } finally {
      setOverviewLoading(false);
    }
  };

  const fetchAllData = async () => {
    try {
      setLoading(true);
      // Fetch plans
      const plansRes = await fetch('/api/admin/subscription/plans');
      if (plansRes.ok) {
        const plansData = await plansRes.json();
        const normalizedPlans = Array.isArray(plansData)
          ? plansData
          : (plansData?.plans || plansData?.data?.plans || []);
        setPlans(Array.isArray(normalizedPlans) ? normalizedPlans : []);
      } else {
        setPlans([]);
      }

      // Fetch subscribers
      const subsRes = await fetch('/api/admin/subscription/subscribers');
      if (subsRes.ok) {
        const subsData = await subsRes.json();
        const subsPayload = subsData?.data && !subsData.subscribers ? subsData.data : subsData;
        setSubscribers(Array.isArray(subsPayload?.subscribers) ? subsPayload.subscribers : []);
        setSystemUsers(Array.isArray(subsPayload?.systemUsers) ? subsPayload.systemUsers : []);
      } else {
        setSubscribers([]);
      }

      // Fetch invoices (billing)
      const billingRes = await fetch('/api/admin/subscription/billing');
      if (billingRes.ok) {
        const billingData = await billingRes.json();
        const normalizedInvoices = Array.isArray(billingData)
          ? billingData
          : (Array.isArray(billingData?.data) ? billingData.data : []);
        setBillingInvoices(normalizedInvoices);
      } else {
        setBillingInvoices([]);
      }

      // Fetch payments (history)
      const payRes = await fetch('/api/admin/subscription/payments');
      if (payRes.ok) {
        const payData = await payRes.json();
        const normalizedPayments = Array.isArray(payData)
          ? payData
          : (Array.isArray(payData?.data) ? payData.data : []);
        setPayments(normalizedPayments);
      } else {
        setPayments([]);
      }

      // Fetch settings
      const settingsRes = await fetch('/api/admin/subscription/settings');
      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        const settingsPayload = settingsData?.data && typeof settingsData.data === "object" ? settingsData.data : settingsData;
        setSettings(prev => ({ ...prev, ...settingsPayload }));
      }

      // Fetch coupons
      const couponsRes = await fetch('/api/admin/coupons?limit=1000');
      if (couponsRes.ok) {
        const couponsData = await couponsRes.json();
        if (couponsData.status === 'success' && couponsData.data?.coupons) {
          setDbCoupons(couponsData.data.coupons.map((c: any) => c.code));
        } else {
          setDbCoupons([]);
        }
      } else {
        setDbCoupons([]);
      }

      // Fetch read-only payment & subscription operational health summary (P10)
      try {
        const healthRes = await fetch('/api/admin/subscriptions/operational-health?limit=5', {
          cache: 'no-store',
          credentials: 'include',
        });
        if (healthRes.ok) {
          const hJson = await healthRes.json();
          const summary = hJson?.data?.summary;
          if (summary) {
            setOperationalHealth({
              overallStatus: String(summary.overallStatus || 'NOT_VERIFIED'),
              stuckPendingCount: Number(summary.stuckPendingCount || 0),
              missingWebhookCount: Number(summary.missingWebhookCount || 0),
              uncertainPaymentsCount: Number(summary.uncertainPaymentsCount || 0),
              failedPaymentsCount: Number(summary.failedPaymentsCount || 0),
              openAlertsCount: Number(summary.openAlertsCount || 0),
            });
          }
        }
      } catch {
        // Leave null cleanly (UI renders unavailable/NOT_VERIFIED)
      }
    } catch (err) {
      console.error("Failed to load subscription data", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
    fetchAllData();
  }, []);

  // ==========================================
  //   DATA STATES — start empty, filled by API
  // ==========================================
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [billingInvoices, setBillingInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [dbCoupons, setDbCoupons] = useState<string[]>([]);

  const [settings, setSettings] = useState({
    enable_subscription_system: true,
    allow_trial_plans: false,
    auto_renewal: false,
    grace_period: 3,
    gst: 18,
    currency: "INR",
    invoice_prefix: "PRFX",
    trial_days: 7,
    free_trial_daily_mock_limit: 3,
    renewal_reminder: 3,
    upgrade_policy: "prorated",
    cancellation_policy: "refund_prorated",
    razorpay_enabled: false,
    razorpay_mode: "test",
    razorpay_key_id: "",
    razorpay_key_secret: "",
    razorpay_webhook_secret: ""
  });

  const candidateUsers: CandidateUser[] = systemUsers;

  // ==========================================
  //          MANAGE PLANS TAB STATES
  // ==========================================
  const [plansSearch, setPlansSearch] = useState("");
  const filteredPlans = useMemo(() => {
    return plans.filter(p => p.name.toLowerCase().includes(plansSearch.toLowerCase()));
  }, [plans, plansSearch]);

  // Plan Details Drawer State
  const [selectedDrawerPlan, setSelectedDrawerPlan] = useState<Plan | null>(null);

  // ==========================================
  //            SUBSCRIBERS TAB STATES
  // ==========================================
  const [subsSearch, setSubsSearch] = useState("");
  const [subsFilterRole, setSubsFilterRole] = useState("");
  const [subsFilterStatus, setSubsFilterStatus] = useState("");
  const [subsPage, setSubsPage] = useState(1);
  const [subsLimit, setSubsLimit] = useState(5);
  const [subsSortBy, setSubsSortBy] = useState<string>("full_name");
  const [subsSortOrder, setSubsSortOrder] = useState<"ASC" | "DESC">("ASC");
  const [selectedSubIds, setSelectedSubIds] = useState<(string | number)[]>([]);

  const sortedAndFilteredSubs = useMemo(() => {
    let result = [...subscribers];

    // Filters
    if (subsSearch) {
      const q = subsSearch.toLowerCase();
      result = result.filter(s => {
        const name = (s.full_name || '').toLowerCase();
        const email = (s.email || '').toLowerCase();
        const plan = (s.plan_name || '').toLowerCase();
        return name.includes(q) || email.includes(q) || plan.includes(q);
      });
    }
    if (subsFilterRole) {
      result = result.filter(s => s.user_role === subsFilterRole);
    }
    if (subsFilterStatus) {
      result = result.filter(s => s.status === subsFilterStatus);
    }

    // Sort
    result.sort((a: any, b: any) => {
      let valA = a[subsSortBy];
      let valB = b[subsSortBy];

      if (typeof valA === "string") valA = valA.toLowerCase();
      if (typeof valB === "string") valB = valB.toLowerCase();

      if (valA < valB) return subsSortOrder === "ASC" ? -1 : 1;
      if (valA > valB) return subsSortOrder === "ASC" ? 1 : -1;
      return 0;
    });

    return result;
  }, [subscribers, subsSearch, subsFilterRole, subsFilterStatus, subsSortBy, subsSortOrder]);

  const paginatedSubs = useMemo(() => {
    const start = (subsPage - 1) * subsLimit;
    return sortedAndFilteredSubs.slice(start, start + subsLimit);
  }, [sortedAndFilteredSubs, subsPage, subsLimit]);

  const subsTotalPages = Math.max(1, Math.ceil(sortedAndFilteredSubs.length / subsLimit));

  // ==========================================
  //             BILLING TAB STATES
  // ==========================================
  const [billSearch, setBillSearch] = useState("");
  const [billInvoiceId, setBillInvoiceId] = useState("");
  const [billStartDate, setBillStartDate] = useState("");
  const [billEndDate, setBillEndDate] = useState("");
  const [billFilterStatus, setBillFilterStatus] = useState("");
  const [billMinAmt, setBillMinAmt] = useState("");
  const [billMaxAmt, setBillMaxAmt] = useState("");
  const [billPage, setBillPage] = useState(1);
  const [billLimit, setBillLimit] = useState(5);
  const [billSortBy, setBillSortBy] = useState("invoice_date");
  const [billSortOrder, setBillSortOrder] = useState<"ASC" | "DESC">("DESC");
  const [billFiltersDrawerOpen, setBillFiltersDrawerOpen] = useState(false);

  const sortedAndFilteredInvoices = useMemo(() => {
    let result = [...billingInvoices];

    if (billSearch) {
      const q = billSearch.toLowerCase();
      result = result.filter(i => i.full_name.toLowerCase().includes(q) || i.email.toLowerCase().includes(q));
    }
    if (billInvoiceId) {
      result = result.filter(i => i.invoice_id.toLowerCase().includes(billInvoiceId.toLowerCase()));
    }
    if (billStartDate) {
      result = result.filter(i => i.invoice_date >= billStartDate);
    }
    if (billEndDate) {
      result = result.filter(i => i.invoice_date <= billEndDate);
    }
    if (billFilterStatus) {
      result = result.filter(i => i.status === billFilterStatus);
    }
    if (billMinAmt) {
      result = result.filter(i => i.amount >= parseFloat(billMinAmt));
    }
    if (billMaxAmt) {
      result = result.filter(i => i.amount <= parseFloat(billMaxAmt));
    }

    result.sort((a: any, b: any) => {
      let valA = a[billSortBy];
      let valB = b[billSortBy];
      if (typeof valA === "string") valA = valA.toLowerCase();
      if (typeof valB === "string") valB = valB.toLowerCase();

      if (valA < valB) return billSortOrder === "ASC" ? -1 : 1;
      if (valA > valB) return billSortOrder === "ASC" ? 1 : -1;
      return 0;
    });

    return result;
  }, [billingInvoices, billSearch, billInvoiceId, billStartDate, billEndDate, billFilterStatus, billMinAmt, billMaxAmt, billSortBy, billSortOrder]);

  const paginatedInvoices = useMemo(() => {
    const start = (billPage - 1) * billLimit;
    return sortedAndFilteredInvoices.slice(start, start + billLimit);
  }, [sortedAndFilteredInvoices, billPage, billLimit]);

  const billTotalPages = Math.max(1, Math.ceil(sortedAndFilteredInvoices.length / billLimit));

  // ==========================================
  //          PAYMENTS HISTORY STATES
  // ==========================================
  const [paySearch, setPaySearch] = useState("");
  const [payFilterStatus, setPayFilterStatus] = useState("");
  const [payPage, setPayPage] = useState(1);
  const [payLimit, setPayLimit] = useState(5);
  const [paySortBy, setPaySortBy] = useState("created_date");
  const [paySortOrder, setPaySortOrder] = useState<"ASC" | "DESC">("DESC");

  const sortedAndFilteredPayments = useMemo(() => {
    let result = [...payments];

    if (paySearch) {
      const q = paySearch.toLowerCase();
      result = result.filter(p => p.full_name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q) || p.transaction_id.toLowerCase().includes(q));
    }
    if (payFilterStatus) {
      result = result.filter(p => p.status === payFilterStatus);
    }

    result.sort((a: any, b: any) => {
      let valA = a[paySortBy];
      let valB = b[paySortBy];
      if (typeof valA === "string") valA = valA.toLowerCase();
      if (typeof valB === "string") valB = valB.toLowerCase();

      if (valA < valB) return paySortOrder === "ASC" ? -1 : 1;
      if (valA > valB) return paySortOrder === "ASC" ? 1 : -1;
      return 0;
    });

    return result;
  }, [payments, paySearch, payFilterStatus, paySortBy, paySortOrder]);

  const paginatedPayments = useMemo(() => {
    const start = (payPage - 1) * payLimit;
    return sortedAndFilteredPayments.slice(start, start + payLimit);
  }, [sortedAndFilteredPayments, payPage, payLimit]);

  const payTotalPages = Math.max(1, Math.ceil(sortedAndFilteredPayments.length / payLimit));

  // ==========================================
  //        CREATE/EDIT PLAN WIZARD FORM
  // ==========================================
  const [showWizard, setShowWizard] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [wizardPlanId, setWizardPlanId] = useState<string | number | null>(null);

  // Wizard fields
  const [wizName, setWizName] = useState("");
  const [wizBadge, setWizBadge] = useState("");
  const [wizDesc, setWizDesc] = useState("");
  const [wizStatus, setWizStatus] = useState<"active" | "draft" | "disabled">("active");
  const [wizOrder, setWizOrder] = useState(1);
  const [wizColor, setWizColor] = useState("#8b5cf6");
  const [wizPopular, setWizPopular] = useState(false);
  const [wizRecommended, setWizRecommended] = useState(false);
  const [wizVisibility, setWizVisibility] = useState<"both" | "student" | "aspirant">("both");

  // Visibility specific
  const [wizEduType, setWizEduType] = useState("primary");
  const [wizClassFrom, setWizClassFrom] = useState(1);
  const [wizClassTo, setWizClassTo] = useState(4);
  const [wizSchoolClass, setWizSchoolClass] = useState("");
  const [wizCollegeSem, setWizCollegeSem] = useState("");
  const [wizUnivDept, setWizUnivDept] = useState("");
  const [wizUnivSem, setWizUnivSem] = useState("");
  const [wizExamCategories, setWizExamCategories] = useState<string[]>([]);

  // Durations config
  const [wizDurations, setWizDurations] = useState<Record<string, { enabled: boolean; original: string; discount: string; gstIncluded: boolean; autoRenewEnabled: boolean; label: string; best: boolean; popular: boolean; razorpayPlanId: string }>>({
    "1m": { enabled: false, original: "", discount: "", gstIncluded: true, autoRenewEnabled: false, label: "", best: false, popular: false, razorpayPlanId: "" },
    "3m": { enabled: false, original: "", discount: "", gstIncluded: true, autoRenewEnabled: false, label: "", best: false, popular: false, razorpayPlanId: "" },
    "6m": { enabled: false, original: "", discount: "", gstIncluded: true, autoRenewEnabled: false, label: "", best: false, popular: false, razorpayPlanId: "" },
    "12m": { enabled: false, original: "", discount: "", gstIncluded: true, autoRenewEnabled: false, label: "", best: false, popular: false, razorpayPlanId: "" },
    lifetime: { enabled: false, original: "", discount: "", gstIncluded: true, autoRenewEnabled: false, label: "", best: false, popular: false, razorpayPlanId: "" }
  });

  // Coupons
  const [wizAllowedCoupons, setWizAllowedCoupons] = useState<string[]>([]);

  // Privileges
  const [wizFeatures, setWizFeatures] = useState<Feature[]>(DEFAULT_FEATURES);
  const [wizSelectedFeatures, setWizSelectedFeatures] = useState<string[]>([]);
  const [featureSearch, setFeatureSearch] = useState("");
  const [featureCatFilter, setFeatureCatFilter] = useState("all");

  // Live Card Preview States
  const [selectedPreviewDur, setSelectedPreviewDur] = useState<"1m" | "3m" | "6m" | "12m" | "lifetime" | null>(null);
  const [showPriceBreakdown, setShowPriceBreakdown] = useState(false);

  // Drag and Drop Features
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // Reset Wizard Form
  const resetWizardForm = () => {
    setWizardPlanId(null);
    setWizName("");
    setWizBadge("");
    setWizDesc("");
    setWizStatus("active");
    setWizOrder(plans.length + 1);
    setWizColor("#8b5cf6");
    setWizPopular(false);
    setWizRecommended(false);
    setWizVisibility("both");
    setWizEduType("primary");
    setWizClassFrom(1);
    setWizClassTo(4);
    setWizSchoolClass("");
    setWizCollegeSem("");
    setWizUnivDept("");
    setWizUnivSem("");
    setWizExamCategories([]);
    setWizDurations({
      "1m": { enabled: false, original: "", discount: "", gstIncluded: true, autoRenewEnabled: false, label: "", best: false, popular: false, razorpayPlanId: "" },
      "3m": { enabled: false, original: "", discount: "", gstIncluded: true, autoRenewEnabled: false, label: "", best: false, popular: false, razorpayPlanId: "" },
      "6m": { enabled: false, original: "", discount: "", gstIncluded: true, autoRenewEnabled: false, label: "", best: false, popular: false, razorpayPlanId: "" },
      "12m": { enabled: false, original: "", discount: "", gstIncluded: true, autoRenewEnabled: false, label: "", best: false, popular: false, razorpayPlanId: "" },
      lifetime: { enabled: false, original: "", discount: "", gstIncluded: true, autoRenewEnabled: false, label: "", best: false, popular: false, razorpayPlanId: "" }
    });
    setWizAllowedCoupons([]);
    setWizFeatures(DEFAULT_FEATURES);
    setWizSelectedFeatures([]);
    setWizardStep(1);
    setSelectedPreviewDur(null);
    setShowPriceBreakdown(false);
  };

  // Open Wizard for new plan
  const handleOpenNewPlanWizard = () => {
    resetWizardForm();
    setShowWizard(true);
  };

  // Open Wizard to Edit existing plan
  const handleOpenEditPlanWizard = (plan: Plan) => {
    resetWizardForm();
    setWizardPlanId(plan.id);
    setWizName(plan.name);
    setWizBadge(plan.badge);
    setWizDesc(plan.description);
    setWizStatus(plan.status);
    setWizOrder(plan.display_order);
    setWizColor(plan.accent_color);
    setWizPopular(plan.is_popular);
    setWizRecommended(plan.is_recommended);
    setWizVisibility(plan.visibility_type);

    if (plan.visibility_type === "student") {
      setWizEduType(plan.education_type || "primary");
      if (plan.school_class) {
        if (plan.school_class.includes("-")) {
          const bounds = plan.school_class.split("-");
          setWizClassFrom(parseInt(bounds[0]) || 1);
          setWizClassTo(parseInt(bounds[1]) || 4);
        } else {
          setWizSchoolClass(plan.school_class);
        }
      }
      setWizCollegeSem(plan.college_semester || "");
      setWizUnivDept(plan.university_department || "");
      setWizUnivSem(plan.university_semester || "");
    } else if (plan.visibility_type === "aspirant") {
      setWizExamCategories(plan.exam_categories || []);
    }

    // Set durations
    const newDurations = { ...wizDurations };
    // Clear first
    Object.keys(newDurations).forEach(k => {
      (newDurations as any)[k] = { enabled: false, original: "", discount: "", gstIncluded: true, autoRenewEnabled: false, label: "", best: false, popular: false, razorpayPlanId: "" };
    });
    plan.durations.forEach(d => {
      const dbOrig = d.original_price;
      const dbDisc = d.discount_price;
      const origInput = d.gst_included ? dbOrig : (dbOrig / (1 + d.gst_percentage / 100));
      const discInput = d.gst_included ? dbDisc : (dbDisc / (1 + d.gst_percentage / 100));

      (newDurations as any)[d.duration_type] = {
        enabled: true,
        original: origInput ? Math.round(origInput).toString() : "",
        discount: discInput ? Math.round(discInput).toString() : "",
        gstIncluded: d.gst_included,
        autoRenewEnabled: d.auto_renew_supported || false,
        label: d.offer_label || "",
        best: d.is_best_value,
        popular: d.is_popular,
        razorpayPlanId: d.razorpay_plan_id || ""
      };
    });
    setWizDurations(newDurations);
    setWizAllowedCoupons(plan.allowed_coupons);

    // Selected privileges
    const selectedKeys = Object.keys(plan.permissions).filter(k => plan.permissions[k]).map(k => `perm-${k}`);
    setWizSelectedFeatures(selectedKeys);

    setShowWizard(true);
  };

  // Next / Back handlers
  const handleWizardNext = () => {
    if (wizardStep === 1) {
      if (!wizName.trim()) {
        toast.error("Plan Name is required");
        return;
      }
      setWizardStep(2);
    } else if (wizardStep === 2) {
      if (wizVisibility === "student") {
        if (wizEduType === "primary" || wizEduType === "madhyamik" || wizEduType === "higher_secondary") {
          if (wizClassFrom <= 0 || wizClassTo <= 0 || wizClassFrom > wizClassTo) {
            toast.error("Invalid school class range bounds.");
            return;
          }
        }
      } else if (wizVisibility === "aspirant") {
        if (wizExamCategories.length === 0) {
          toast.error("Please select at least one Exam target category.");
          return;
        }
      }
      setWizardStep(3);
    } else if (wizardStep === 3) {
      // Validate that at least one duration is enabled and pricing matches constraints
      const activeDurs = Object.keys(wizDurations).filter(k => wizDurations[k].enabled);
      if (activeDurs.length === 0) {
        toast.error("Please enable at least one plan duration tier.");
        return;
      }
      for (const dur of activeDurs) {
        const item = wizDurations[dur];
        const orig = parseFloat(item.original) || 0;
        const disc = parseFloat(item.discount) || 0;
        if (orig <= 0) {
          toast.error(`Original Price for ${dur} must be greater than zero`);
          return;
        }
        if (disc <= 0) {
          toast.error(`Offer Price for ${dur} must be greater than zero`);
          return;
        }
        if (disc > orig) {
          toast.error(`Offer Price cannot exceed Original Price for ${dur}`);
          return;
        }
      }
      setWizardStep(4);
    } else if (wizardStep === 4) {
      setWizardStep(5);
    } else if (wizardStep === 5) {
      // Save Plan!
      savePlan();
    }
  };

  const handleWizardPrev = () => {
    if (wizardStep > 1) {
      setWizardStep(wizardStep - 1);
    }
  };

  // Wizard Save logic
  const savePlan = async (draftStatus = false) => {
    const statusVal: "active" | "draft" | "disabled" = draftStatus ? "draft" : wizStatus;

    let finalSchoolClass = "";
    if (wizVisibility === "student") {
      if (wizEduType === "primary" || wizEduType === "madhyamik" || wizEduType === "higher_secondary") {
        finalSchoolClass = `${wizClassFrom}-${wizClassTo}`;
      } else if (wizEduType === "school") {
        finalSchoolClass = wizSchoolClass;
      }
    }

    const payloadDurations = Object.keys(wizDurations)
      .filter(k => wizDurations[k].enabled)
      .map(k => {
        const d = wizDurations[k];
        const origInput = parseFloat(d.original) || 0;
        const discInput = parseFloat(d.discount) || 0;

        const gstPct = Number(settings.gst || 18);
        const dbOrig = d.gstIncluded ? origInput : (origInput * (1 + gstPct / 100));
        const dbDisc = d.gstIncluded ? discInput : (discInput * (1 + gstPct / 100));
        const autoRenewEnabled = d.autoRenewEnabled === true;

        return {
          duration_type: k,
          original_price: dbOrig,
          discount_price: dbDisc,
          discount_percent: origInput > 0 ? Math.round(((origInput - discInput) / origInput) * 100) : 0,
          offer_label: d.label || "",
          is_best_value: d.best,
          is_popular: d.popular,
          // ROOT FIX: auto_renew_supported is NOT hardcoded true.
          // Only true when admin explicitly enabled it AND provided a razorpay_plan_id.
          auto_renew_supported: autoRenewEnabled,
          auto_renew_default: autoRenewEnabled && d.popular,
          razorpay_plan_id: autoRenewEnabled ? (d.razorpayPlanId || "") : "",
          recurring_period: k === "1m" ? 1 : (k === "3m" ? 3 : (k === "6m" ? 6 : (k === "12m" ? 12 : 1))),
          recurring_interval: "month",
          gst_included: d.gstIncluded,
          gst_percentage: gstPct,
        };
      });

    const payloadPermissions: string[] = wizSelectedFeatures.map(f => f.replace("perm-", ""));

    const planPayload = {
      id: wizardPlanId,
      name: wizName,
      code: wizName.toUpperCase().replace(/\s+/g, '_'),
      description: wizDesc,
      price: payloadDurations[0]?.discount_price || 0,
      currency: "INR",
      duration_days: wizVisibility === "student" ? 30 : 365,
      status: statusVal,
      display_order: wizOrder,
      accent_color: wizColor,
      is_popular: wizPopular,
      is_recommended: wizRecommended,
      visibility_type: wizVisibility,
      education_type: wizVisibility === "student" ? wizEduType : undefined,
      school_class: wizVisibility === "student" ? finalSchoolClass : undefined,
      permissions: payloadPermissions,
      allowed_coupons: wizAllowedCoupons,
      is_archived: false,
      durations: payloadDurations
    };

    try {
      const res = await fetch('/api/admin/subscription/plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(planPayload)
      });
      if (res.ok) {
        toast.success(wizardPlanId ? "Subscription plan updated successfully!" : "Subscription plan published successfully!");
        fetchAllData();
        setShowWizard(false);
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to save plan.");
      }
    } catch (err: any) {
      toast.error("Network error: " + err.message);
    }
  };

  // Live preview computations helper
  const firstEnabledDur = useMemo(() => {
    const active = Object.keys(wizDurations).filter(k => wizDurations[k].enabled);
    if (active.length === 0) return null;
    if (selectedPreviewDur && active.includes(selectedPreviewDur)) {
      return selectedPreviewDur;
    }
    return active[0] as "1m" | "3m" | "6m" | "12m" | "lifetime";
  }, [wizDurations, selectedPreviewDur]);

  useEffect(() => {
    if (firstEnabledDur) {
      setSelectedPreviewDur(firstEnabledDur);
    }
  }, [firstEnabledDur]);

  const previewPricingInfo = useMemo(() => {
    if (!selectedPreviewDur) return null;
    const durData = wizDurations[selectedPreviewDur];
    if (!durData) return null;

    const origInput = parseFloat(durData.original) || 0;
    const discInput = parseFloat(durData.discount) || 0;
    // gstPct is no longer in per-duration state — use settings.gst (DB-authoritative)
    const gstPct = Number(settings.gst || 18);
    const gstInc = durData.gstIncluded;

    const discountAmt = Math.max(0, origInput - discInput);
    const discountPct = origInput > 0 ? Math.round((discountAmt / origInput) * 100) : 0;

    let baseVal = 0;
    let gstVal = 0;
    let payableTotal = discInput;

    if (gstInc) {
      baseVal = payableTotal / (1 + gstPct / 100);
      gstVal = payableTotal - baseVal;
    } else {
      baseVal = discInput;
      gstVal = discInput * (gstPct / 100);
      payableTotal = baseVal + gstVal;
    }

    const durationMonthsMap = { "1m": 1, "3m": 3, "6m": 6, "12m": 12, lifetime: 12 };
    const months = durationMonthsMap[selectedPreviewDur] || 1;
    const monthlyEquivalent = payableTotal / months;

    const fullOriginalPayable = gstInc ? origInput : (origInput * (1 + gstPct / 100));

    return {
      baseVal,
      gstVal,
      payableTotal,
      discountPct,
      monthlyEquivalent,
      fullOriginalPayable
    };
  }, [wizDurations, selectedPreviewDur]);

  // Allowed coupons dynamic loader (from DB)
  const availableCouponsList = dbCoupons;

  // Drag features prioritization logic
  const handleDragStart = (id: string) => {
    setDraggedId(id);
  };
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };
  const handleDrop = (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const dragIndex = wizFeatures.findIndex(f => f.id === draggedId);
    const dropIndex = wizFeatures.findIndex(f => f.id === targetId);

    if (dragIndex > -1 && dropIndex > -1) {
      const updatedList = [...wizFeatures];
      const [moved] = updatedList.splice(dragIndex, 1);
      updatedList.splice(dropIndex, 0, moved);
      setWizFeatures(updatedList);
      toast.success("Feature prioritization updated!");
    }
    setDraggedId(null);
  };

  // Manage plans operations
  const handleDuplicatePlan = (plan: Plan) => {
    const confirmAction = window.confirm(`Duplicate "${plan.name}" plan?`);
    if (confirmAction) {
      const duplicated: Plan = {
        ...plan,
        id: plans.length + 1,
        name: `${plan.name} (Copy)`,
        display_order: plans.length + 1,
        active_subscribers: 0,
        updated_at: new Date().toISOString().replace("T", " ").split(".")[0]
      };
      setPlans([...plans, duplicated]);
      toast.success("Plan duplicated successfully!");
    }
  };

  const handleTogglePlanStatus = (plan: Plan) => {
    const nextStatus: "active" | "disabled" = plan.status === "active" ? "disabled" : "active";
    setPlans(plans.map(p => (p.id === plan.id ? { ...p, status: nextStatus } : p)));
    toast.success(`Plan toggled to ${nextStatus}!`);
  };

  const handleDeletePlan = (id: string | number) => {
    const confirmAction = window.confirm("Are you sure you want to delete this subscription plan? All durations and details will be removed.");
    if (confirmAction) {
      setPlans(plans.filter(p => p.id !== id));
      toast.success("Plan deleted successfully!");
    }
  };

  // ==========================================
  //          MANUAL ASSIGN PLAN MODAL
  // ==========================================
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignRole, setAssignRole] = useState<"student" | "aspirant" | null>(null);
  const [assignSearchVal, setAssignSearchVal] = useState("");
  const [assignSelectedUsers, setAssignSelectedUsers] = useState<CandidateUser[]>([]);
  const [assignSelectedPlanId, setAssignSelectedPlanId] = useState<string | number | null>(null);
  const [assignSelectedDur, setAssignSelectedDur] = useState<"1m" | "3m" | "6m" | "12m" | "lifetime" | null>(null);

  // Options
  const [assignReplacePlan, setAssignReplacePlan] = useState(true);
  const [assignNotifyEmail, setAssignNotifyEmail] = useState(true);
  const [assignNotifyDash, setAssignNotifyDash] = useState(true);
  const [assignInvoice, setAssignInvoice] = useState(true);

  // Users lookup based on selected role
  const filteredCandidateUsers = useMemo(() => {
    if (!assignRole) return [];
    let list = candidateUsers.filter(u => u.role === assignRole);
    if (assignSearchVal) {
      const q = assignSearchVal.toLowerCase();
      list = list.filter(u =>
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.unique_id.toLowerCase().includes(q) ||
        u.phone.includes(q)
      );
    }
    return list;
  }, [assignRole, assignSearchVal, candidateUsers]);

  const activePlansForAssignRole = useMemo(() => {
    if (!assignRole) return [];
    return plans.filter(p => p.status === "active" && (p.visibility_type === "both" || p.visibility_type === assignRole));
  }, [plans, assignRole]);

  const selectedPlanForAssign = useMemo(() => {
    if (assignSelectedPlanId === null) return null;
    return plans.find(p => p.id === assignSelectedPlanId) || null;
  }, [plans, assignSelectedPlanId]);

  // Recalculate start and expiry
  const assignDates = useMemo(() => {
    if (!assignSelectedDur) return { start: "—", expiry: "—" };
    const start = new Date();
    const expiry = new Date();

    if (assignSelectedDur === "1m") expiry.setMonth(start.getMonth() + 1);
    else if (assignSelectedDur === "3m") expiry.setMonth(start.getMonth() + 3);
    else if (assignSelectedDur === "6m") expiry.setMonth(start.getMonth() + 6);
    else if (assignSelectedDur === "12m") expiry.setFullYear(start.getFullYear() + 1);

    const formatDateStr = (d: Date) => d.toISOString().split("T")[0];
    return {
      start: formatDateStr(start),
      expiry: assignSelectedDur === "lifetime" ? "Lifetime (Infinite)" : formatDateStr(expiry)
    };
  }, [assignSelectedDur]);

  const assignPrices = useMemo(() => {
    if (!selectedPlanForAssign || !assignSelectedDur) return { perUser: 0, total: 0 };
    const durConfig = selectedPlanForAssign.durations.find(d => d.duration_type === assignSelectedDur);
    if (!durConfig) return { perUser: 0, total: 0 };

    const priceVal = durConfig.discount_price;
    const qty = assignSelectedUsers.length;
    return {
      perUser: priceVal,
      total: priceVal * qty
    };
  }, [selectedPlanForAssign, assignSelectedDur, assignSelectedUsers]);

  // Open Assign Modal
  const handleOpenAssignModal = () => {
    setAssignRole(null);
    setAssignSearchVal("");
    setAssignSelectedUsers([]);
    setAssignSelectedPlanId(null);
    setAssignSelectedDur(null);
    setAssignReplacePlan(true);
    setAssignNotifyEmail(true);
    setAssignNotifyDash(true);
    setAssignInvoice(true);
    setShowAssignModal(true);
  };

  const handleSelectAssignUserType = (role: "student" | "aspirant") => {
    setAssignRole(role);
    setAssignSelectedUsers([]);
    setAssignSelectedPlanId(null);
    setAssignSelectedDur(null);
  };

  const handleToggleAssignUser = (user: CandidateUser) => {
    const exists = assignSelectedUsers.some(u => u.id === user.id);
    if (exists) {
      setAssignSelectedUsers(assignSelectedUsers.filter(u => u.id !== user.id));
    } else {
      setAssignSelectedUsers([...assignSelectedUsers, user]);
    }
  };

  const handleSelectAssignPlan = (planId: string | number) => {
    setAssignSelectedPlanId(planId);
    setAssignSelectedDur(null);
  };

  const handleSelectAssignDuration = (dur: any) => {
    setAssignSelectedDur(dur);
  };

  // Submit manual assignment
  const handleSubmitBatchAssignPlan = async () => {
    if (assignSelectedUsers.length === 0 || !assignSelectedPlanId || !assignSelectedDur) {
      toast.error("Please complete the required assignment configuration fields.");
      return;
    }

    const payload = {
      userIds: assignSelectedUsers.map(u => u.id),
      planId: assignSelectedPlanId,
      durationType: assignSelectedDur,
      replacePlan: assignReplacePlan,
      notifyEmail: assignNotifyEmail,
      notifyDash: assignNotifyDash,
      invoice: assignInvoice
    };

    try {
      const res = await fetch('/api/admin/subscription/subscribers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        toast.success("Subscription plan successfully assigned to selected users!");
        fetchAllData();
        setShowAssignModal(false);
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to assign plan.");
      }
    } catch (err: any) {
      toast.error("Network error: " + err.message);
    }
  };

  // Subscribers Table single action handlers — delegated to modal system below

  // ==========================================
  //    ADMIN ACTION MODAL STATE
  // ==========================================
  const [adminActionModal, setAdminActionModal] = useState<{
    open: boolean;
    type: 'cancel' | 'suspend' | 'reactivate' | 'extend' | null;
    subscriber: Subscriber | null;
  }>({
    open: false, type: null, subscriber: null
  });
  const [adminActionReason, setAdminActionReason] = useState('');
  const [adminActionCancelType, setAdminActionCancelType] = useState<'immediate' | 'period_end'>('immediate');
  const [adminActionExtensionType, setAdminActionExtensionType] = useState<'1m' | '3m' | '6m' | '12m'>('1m');
  const [adminActionLoading, setAdminActionLoading] = useState(false);

  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  // Focus textarea when modal opens
  useEffect(() => {
    if (adminActionModal.open) {
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 50);
    }
  }, [adminActionModal.open]);

  // Escape key closes modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (adminActionModal.open) {
          closeAdminActionModal();
        } else if (showAssignModal) {
          setShowAssignModal(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [adminActionModal.open, showAssignModal]);

  // Lock background scroll when any modal is open
  useEffect(() => {
    if (adminActionModal.open || showAssignModal) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [adminActionModal.open, showAssignModal]);

  const openAdminActionModal = (type: 'cancel' | 'suspend' | 'reactivate' | 'extend', sub: Subscriber) => {
    setAdminActionModal({ open: true, type, subscriber: sub });
    setAdminActionReason('');
    setAdminActionCancelType('immediate');
    setAdminActionExtensionType('1m');
  };

  const getActionLoadingText = () => {
    switch (adminActionModal.type) {
      case 'cancel': return 'Cancelling...';
      case 'suspend': return 'Suspending...';
      case 'reactivate': return 'Reactivating...';
      case 'extend': return 'Extending...';
      default: return 'Confirming...';
    }
  };

  const closeAdminActionModal = () => {
    setAdminActionModal({ open: false, type: null, subscriber: null });
    setAdminActionReason('');
    setAdminActionLoading(false);
  };

  const executeAdminAction = async () => {
    if (!adminActionModal.subscriber || !adminActionModal.type) return;
    setAdminActionLoading(true);
    const subId = adminActionModal.subscriber.id;
    const reason = adminActionReason.trim() || 'Admin action';
    try {
      let url = '';
      let body: Record<string, any> = { subscriptionId: subId, reason };

      switch (adminActionModal.type) {
        case 'cancel':
          url = '/api/admin/subscription/subscribers/cancel';
          body.cancelType = adminActionCancelType;
          break;
        case 'suspend':
          url = '/api/admin/subscription/subscribers/suspend';
          break;
        case 'reactivate':
          url = '/api/admin/subscription/subscribers/reactivate';
          break;
        case 'extend':
          url = '/api/admin/subscription/subscribers/extend';
          body.extensionType = adminActionExtensionType;
          break;
        default:
          throw new Error('Unknown action type');
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        const successMessages: Record<string, string> = {
          cancel: 'Subscription cancelled successfully.',
          suspend: 'Subscription suspended. User access revoked.',
          reactivate: 'Subscription reactivated. User access restored.',
          extend: `Validity extended by ${adminActionExtensionType}`,
        };
        toast.success(successMessages[adminActionModal.type] || 'Action completed.');
        closeAdminActionModal();
        fetchAllData();
        fetchOverview();
      } else {
        toast.error(data.error || 'Action failed. Please try again.');
      }
    } catch (err: any) {
      toast.error('Network error: ' + err.message);
    } finally {
      setAdminActionLoading(false);
    }
  };

  // Legacy direct-call handlers (for backward compat with bulk actions)
  const handleCancelSubscription = (subId: string | number, sub?: Subscriber) => {
    if (sub) {
      openAdminActionModal('cancel', sub);
    }
  };

  const handleSuspendSubscription = (sub: Subscriber) => {
    openAdminActionModal('suspend', sub);
  };

  const handleReactivateSubscription = (sub: Subscriber) => {
    openAdminActionModal('reactivate', sub);
  };

  const handleExtendSubscription = (sub: Subscriber) => {
    openAdminActionModal('extend', sub);
  };

  // Kept for compatibility — routes to modal
  const handleDisableSubscription = (sub: Subscriber) => {
    openAdminActionModal('suspend', sub);
  };

  // Subscriber Checkboxes Toggle
  const handleSubscriberCheckAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedSubIds(paginatedSubs.map(s => s.id));
    } else {
      setSelectedSubIds([]);
    }
  };

  const handleSubscriberCheckToggle = (id: string | number) => {
    if (selectedSubIds.includes(id)) {
      setSelectedSubIds(selectedSubIds.filter(x => x !== id));
    } else {
      setSelectedSubIds([...selectedSubIds, id]);
    }
  };

  // Bulk actions handlers — call real API
  const handleBulkExtend = async () => {
    if (selectedSubIds.length === 0) return;
    const confirmAction = window.confirm(`Extend validity by 1 month for all ${selectedSubIds.length} selected subscribers?`);
    if (!confirmAction) return;
    let successCount = 0;
    let failCount = 0;
    for (const subId of selectedSubIds) {
      try {
        const res = await fetch('/api/admin/subscription/subscribers/extend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscriptionId: subId, extensionType: '1m', reason: 'Bulk admin extension' })
        });
        if (res.ok) successCount++; else failCount++;
      } catch { failCount++; }
    }
    if (successCount > 0) toast.success(`Extended validity for ${successCount} subscriber(s)!`);
    if (failCount > 0) toast.error(`Failed to extend ${failCount} subscriber(s).`);
    setSelectedSubIds([]);
    fetchAllData();
    fetchOverview();
  };

  const handleBulkCancel = async () => {
    if (selectedSubIds.length === 0) return;
    const confirmAction = window.confirm(`Cancel subscriptions immediately for all ${selectedSubIds.length} selected users?`);
    if (!confirmAction) return;
    let successCount = 0;
    let failCount = 0;
    for (const subId of selectedSubIds) {
      try {
        const res = await fetch('/api/admin/subscription/subscribers/cancel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscriptionId: subId, cancelType: 'immediate', reason: 'Bulk admin cancel' })
        });
        if (res.ok) successCount++; else failCount++;
      } catch { failCount++; }
    }
    if (successCount > 0) toast.success(`Cancelled ${successCount} subscription(s)!`);
    if (failCount > 0) toast.error(`Failed to cancel ${failCount} subscription(s).`);
    setSelectedSubIds([]);
    fetchAllData();
    fetchOverview();
  };

  const handleBulkDisable = async () => {
    if (selectedSubIds.length === 0) return;
    const confirmAction = window.confirm(`Suspend all ${selectedSubIds.length} selected subscriber profiles?`);
    if (!confirmAction) return;
    let successCount = 0;
    let failCount = 0;
    for (const subId of selectedSubIds) {
      try {
        const res = await fetch('/api/admin/subscription/subscribers/suspend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscriptionId: subId, reason: 'Bulk admin suspend' })
        });
        if (res.ok) successCount++; else failCount++;
      } catch { failCount++; }
    }
    if (successCount > 0) toast.success(`Suspended ${successCount} subscriber(s)!`);
    if (failCount > 0) toast.error(`Failed to suspend ${failCount} subscriber(s).`);
    setSelectedSubIds([]);
    fetchAllData();
    fetchOverview();
  };

  // Invoices and Payments action
  const handleTriggerRefund = async (invoiceId: string, amount: number) => {
    const confirmAction = window.confirm(`Refund Invoice "${invoiceId}" worth ₹${amount.toFixed(2)}? This action is irreversible.`);
    if (!confirmAction) return;

    try {
      const res = await fetch('/api/admin/subscription/billing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoiceId, reason: "Admin panel initiated refund" })
      });
      if (res.ok) {
        toast.success(`Refund initiated for invoice ${invoiceId} successfully!`);
        fetchAllData();
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to initiate refund.");
      }
    } catch (err: any) {
      toast.error("Network error: " + err.message);
    }
  };

  const handleDownloadInvoice = (invoiceIdentifier: string) => {
    if (!invoiceIdentifier || invoiceIdentifier === "None") {
      toast.error("No linked invoice available for this record.");
      return;
    }
    window.open(`/api/subscription/invoices/${encodeURIComponent(invoiceIdentifier)}/pdf`, "_blank", "noopener,noreferrer");
    toast.success("Opening invoice PDF...");
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/subscription/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
      if (res.ok) {
        toast.success("Global configurations saved successfully!");
        fetchAllData();
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to save configurations.");
      }
    } catch (err: any) {
      toast.error("Network error: " + err.message);
    }
  };

  // Helpers
  const formatDurationType = (type: string) => {
    const map: Record<string, string> = { "1m": "1 Month", "3m": "3 Months", "6m": "6 Months", "12m": "12 Months", lifetime: "Lifetime" };
    return map[type] || type;
  };

  return (
    <div className="space-y-6 animate-fade-in-sub p-6 text-slate-800 dark:text-slate-100 font-sans">
      <Toaster position="top-right" />

      {/* ==========================================
            ADMIN ACTION CONFIRMATION MODAL
      ========================================== */}
      <ActionModalPortal>
        {adminActionModal.open && adminActionModal.subscriber && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md transition-all duration-300"
               style={{ animation: 'modalBackdropFade 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}>
            <style>{`
              @keyframes modalBackdropFade {
                from { opacity: 0; }
                to { opacity: 1; }
              }
              @keyframes modalContentShow {
                from { opacity: 0; transform: scale(0.97) translateY(8px); }
                to { opacity: 1; transform: scale(1) translateY(0); }
              }
            `}</style>
            <div className="w-full max-w-[540px] flex flex-col bg-[#070b13] border border-slate-800/80 rounded-2xl shadow-[0_0_50px_0_rgba(0,0,0,0.5)] overflow-hidden max-h-[90vh]"
                 style={{ animation: 'modalContentShow 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}>
              
              {/* Header */}
              <div className="flex items-center justify-between p-6 border-b border-slate-800/60 shrink-0">
                <div className="flex items-center gap-3">
                  <div className={`flex items-center justify-center w-8 h-8 rounded-lg ${
                    adminActionModal.type === 'cancel' ? 'bg-rose-500/10 text-rose-400' :
                    adminActionModal.type === 'suspend' ? 'bg-amber-500/10 text-amber-400' :
                    adminActionModal.type === 'reactivate' ? 'bg-emerald-500/10 text-emerald-400' :
                    'bg-indigo-500/10 text-indigo-400'
                  }`}>
                    {adminActionModal.type === 'cancel' && <Ban className="w-4.5 h-4.5" />}
                    {adminActionModal.type === 'suspend' && <Pause className="w-4.5 h-4.5" />}
                    {adminActionModal.type === 'reactivate' && <Play className="w-4.5 h-4.5" />}
                    {adminActionModal.type === 'extend' && <Clock className="w-4.5 h-4.5" />}
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-white capitalize leading-tight">
                      {adminActionModal.type} Subscription
                    </h2>
                    <p className="text-[11px] text-slate-400 leading-normal">
                      {adminActionModal.type === 'extend' && "Add additional access time to this subscriber's current plan."}
                      {adminActionModal.type === 'suspend' && "Temporarily restrict access without deleting the subscription."}
                      {adminActionModal.type === 'cancel' && "End this subscription immediately or at the current billing period."}
                      {adminActionModal.type === 'reactivate' && "Reactivate this subscription to restore full member benefits."}
                    </p>
                  </div>
                </div>
                <button 
                  onClick={closeAdminActionModal} 
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-450 hover:text-slate-200 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                
                {/* Subscriber Summary Card */}
                {(() => {
                  const sub = adminActionModal.subscriber;
                  const name = sub.full_name || sub.email?.split('@')[0] || `User #${sub.id}`;
                  const initials = sub.full_name
                    ? sub.full_name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
                    : sub.email
                      ? sub.email.slice(0, 2).toUpperCase()
                      : '?';

                  // Status configuration
                  let statusColor = 'bg-emerald-500 text-emerald-400';
                  let statusLabel = 'ACTIVE';
                  const sVal = (sub.status || '').toLowerCase();
                  if (sVal === 'suspended' || sVal === 'inactive' || sVal === 'grace_period' || sVal === 'renewal_pending') {
                    statusColor = 'bg-amber-500 text-amber-400';
                    statusLabel = sub.status.toUpperCase();
                  } else if (sVal === 'cancel_at_period_end') {
                    statusColor = 'bg-amber-500 text-amber-400';
                    statusLabel = 'EXPIRING';
                  } else if (sVal === 'cancelled' || sVal === 'expired') {
                    statusColor = 'bg-rose-500 text-rose-400';
                    statusLabel = 'CANCELLED';
                  }

                  return (
                    <div className="bg-[#090d16] border border-slate-800/80 rounded-xl p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        {sub.avatar_url ? (
                          <img src={sub.avatar_url} className="w-10 h-10 rounded-full object-cover border border-slate-800" alt="" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-slate-800/60 border border-slate-700/50 flex items-center justify-center text-xs font-bold text-slate-300">
                            {initials}
                          </div>
                        )}
                        <div>
                          <div className="text-xs font-extrabold text-white">{name}</div>
                          <div className="text-[10px] text-slate-455 font-bold">{sub.email}</div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700/30 uppercase tracking-wider">
                              {sub.user_role || 'STUDENT'}
                            </span>
                            <span className="text-[10px] font-extrabold text-indigo-400">
                              {sub.plan_name}
                            </span>
                          </div>
                        </div>
                      </div>
                      
                      <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-slate-800/50 bg-[#070b13] text-[9px] font-extrabold tracking-wider ${statusColor}`}>
                        <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse shrink-0" />
                        <span>{statusLabel}</span>
                      </div>
                    </div>
                  );
                })()}

                {/* Action specific components */}
                {adminActionModal.type === 'extend' && (() => {
                  const sub = adminActionModal.subscriber;
                  
                  const extensionDaysMap: Record<string, number> = {
                    '1m': 30,
                    '3m': 90,
                    '6m': 183,
                    '12m': 365,
                  };
                  const labelMap = { '1m': '1 Month', '3m': '3 Months', '6m': '6 Months', '12m': '12 Months' };
                  
                  const currentExpiry = sub.ends_at ? new Date(sub.ends_at) : new Date();
                  const now = new Date();
                  const extensionBase = currentExpiry > now ? currentExpiry : now;
                  const daysToAdd = extensionDaysMap[adminActionExtensionType] || 30;
                  
                  const newExpiry = new Date(extensionBase);
                  newExpiry.setDate(newExpiry.getDate() + daysToAdd);

                  const formatDateForPreview = (dateStr: string | null | Date) => {
                    if (!dateStr) return 'Lifetime';
                    const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
                    if (isNaN(date.getTime())) return '—';
                    return date.toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    });
                  };

                  return (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Extension Duration</label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {(['1m', '3m', '6m', '12m'] as const).map(ext => {
                            const isSelected = adminActionExtensionType === ext;
                            return (
                              <button
                                key={ext}
                                type="button"
                                onClick={() => setAdminActionExtensionType(ext)}
                                className={`p-3 rounded-xl border text-center transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 cursor-pointer ${
                                  isSelected 
                                    ? 'bg-indigo-500/10 border-indigo-500 text-white shadow-[0_0_15px_rgba(99,102,241,0.15)]' 
                                    : 'border-slate-800/80 bg-[#0d121f]/50 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                                }`}
                              >
                                <span className="block text-[9px] font-extrabold uppercase tracking-wider text-slate-500 mb-0.5">Add</span>
                                <span className="text-xs font-black">{labelMap[ext]}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Expiry calculation preview */}
                      {!sub.ends_at ? (
                        <div className="p-3 bg-indigo-500/5 border border-indigo-500/10 rounded-xl text-center text-xs text-indigo-400 font-bold">
                          This subscriber has a Lifetime subscription. No expiration extension is required.
                        </div>
                      ) : (
                        <div className="bg-[#090d16] border border-slate-800/60 rounded-xl p-4 space-y-2.5">
                          <div className="flex justify-between text-xs text-slate-400 font-bold">
                            <span>Current Expiry:</span>
                            <span className="text-slate-200">{formatDateForPreview(sub.ends_at)}</span>
                          </div>
                          <div className="flex justify-between text-xs text-slate-400 font-bold">
                            <span>Extension Duration:</span>
                            <span className="text-indigo-400">+{labelMap[adminActionExtensionType]} ({daysToAdd} Days)</span>
                          </div>
                          <div className="h-px bg-slate-800/60 my-1" />
                          <div className="flex justify-between text-xs font-extrabold">
                            <span className="text-slate-350">New Expiry Date:</span>
                            <span className="text-emerald-400">{formatDateForPreview(newExpiry)}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {adminActionModal.type === 'suspend' && (
                  <div className="space-y-3">
                    <div className="flex items-start gap-2.5 p-3.5 bg-amber-500/5 border border-amber-500/20 rounded-xl">
                      <Info className="w-4.5 h-4.5 text-amber-500 shrink-0 mt-0.5" />
                      <p className="text-xs text-amber-400 font-bold leading-normal">
                        Suspending this subscription will temporarily restrict the subscriber's access to all course bundles and mock test screens while preserving their database subscription records.
                      </p>
                    </div>
                  </div>
                )}

                {adminActionModal.type === 'reactivate' && (
                  <div className="space-y-3">
                    <div className="flex items-start gap-2.5 p-3.5 bg-emerald-500/5 border border-emerald-500/20 rounded-xl">
                      <CheckCircle2 className="w-4.5 h-4.5 text-emerald-500 shrink-0 mt-0.5" />
                      <p className="text-xs text-emerald-400 font-bold leading-normal">
                        Reactivating this subscription will immediately restore the subscriber's full premium access privileges.
                      </p>
                    </div>
                  </div>
                )}

                {adminActionModal.type === 'cancel' && (() => {
                  const sub = adminActionModal.subscriber;
                  
                  const formatDateForPreview = (dateStr: string | null | Date) => {
                    if (!dateStr) return 'Lifetime';
                    const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
                    if (isNaN(date.getTime())) return '—';
                    return date.toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    });
                  };

                  return (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block font-sans">Cancellation Type</label>
                        <div className="grid grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => setAdminActionCancelType('immediate')}
                            className={`p-4 rounded-xl border text-left transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-rose-500/50 cursor-pointer ${
                              adminActionCancelType === 'immediate'
                                ? 'bg-rose-500/5 border-rose-500 text-white shadow-[0_0_15px_rgba(244,63,94,0.15)]'
                                : 'border-slate-800/80 bg-[#0d121f]/50 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                            }`}
                          >
                            <span className="block text-[9px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Immediate</span>
                            <span className="text-xs font-extrabold block">Access ends now</span>
                          </button>
                          
                          <button
                            type="button"
                            onClick={() => setAdminActionCancelType('period_end')}
                            className={`p-4 rounded-xl border text-left transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50 cursor-pointer ${
                              adminActionCancelType === 'period_end'
                                ? 'bg-amber-500/5 border-amber-500 text-white shadow-[0_0_15px_rgba(245,158,11,0.15)]'
                                : 'border-slate-800/80 bg-[#0d121f]/50 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                            }`}
                          >
                            <span className="block text-[9px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Period End</span>
                            <span className="text-xs font-extrabold block">Expires on end date</span>
                          </button>
                        </div>
                      </div>

                      {/* Destructive / warning alert callouts */}
                      {adminActionCancelType === 'immediate' ? (
                        <div className="flex items-start gap-2.5 p-3.5 bg-rose-500/5 border border-rose-500/20 rounded-xl">
                          <AlertTriangle className="w-4.5 h-4.5 text-rose-500 shrink-0 mt-0.5" />
                          <p className="text-xs text-rose-400 font-bold leading-normal">
                            Access will be revoked immediately. This action cannot be undone without manually reactivating the subscription.
                          </p>
                        </div>
                      ) : (
                        <div className="flex items-start gap-2.5 p-3.5 bg-amber-500/5 border border-amber-500/20 rounded-xl">
                          <Info className="w-4.5 h-4.5 text-amber-500 shrink-0 mt-0.5" />
                          <p className="text-xs text-amber-400 font-bold leading-normal">
                            The subscriber will retain access until <span className="underline font-extrabold">{formatDateForPreview(sub.ends_at)}</span>. The subscription will not renew after the current period.
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Reason field */}
                <div className="space-y-2">
                  <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Reason (Optional)</label>
                  <textarea
                    ref={textareaRef}
                    value={adminActionReason}
                    onChange={e => setAdminActionReason(e.target.value)}
                    placeholder={`Enter administrative reason for this action...`}
                    rows={2}
                    className="w-full px-3 py-2.5 text-xs bg-[#0d121f] border border-slate-800 rounded-xl text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/30 resize-none font-bold transition duration-150"
                  />
                </div>

              </div>

              {/* Footer */}
              <div className="p-6 border-t border-slate-800/60 bg-[#090d16]/30 flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={closeAdminActionModal}
                  disabled={adminActionLoading}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-800 bg-[#0d121f]/50 text-xs font-bold text-slate-400 hover:bg-[#12192c] hover:text-slate-200 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {adminActionModal.type === 'cancel' ? 'Keep Subscription' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={executeAdminAction}
                  disabled={adminActionLoading}
                  className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-white transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                    adminActionModal.type === 'cancel' ? 'bg-rose-600 hover:bg-rose-500 focus:ring-rose-500/50' :
                    adminActionModal.type === 'suspend' ? 'bg-amber-600 hover:bg-amber-500 focus:ring-amber-500/50' :
                    adminActionModal.type === 'reactivate' ? 'bg-emerald-600 hover:bg-emerald-500 focus:ring-emerald-500/50' :
                    'bg-indigo-600 hover:bg-indigo-500 focus:ring-indigo-500/50'
                  } focus:outline-none focus:ring-2`}
                >
                  {adminActionLoading ? (
                    <><RefreshCw className="w-3.5 h-3.5 animate-spin" /><span>{getActionLoadingText()}</span></>
                  ) : (
                    <span className="capitalize">
                      {adminActionModal.type === 'cancel' ? 'Confirm Cancellation' : 
                       adminActionModal.type === 'suspend' ? 'Confirm Suspension' : 
                       adminActionModal.type === 'reactivate' ? 'Confirm Reactivation' :
                       'Confirm Extension'}
                    </span>
                  )}
                </button>
              </div>

            </div>
          </div>
        )}
      </ActionModalPortal>

      {/* Tab Switch Navigation (Top Sub-navigation) */}
      <div className="bg-slate-500/5 dark:bg-slate-950/40 p-1.5 rounded-2xl border border-slate-200/5 max-w-max">
        <div className="flex flex-wrap gap-1" id="subscription-tabs">
          <button
            onClick={() => setActiveTab("overview")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 cursor-pointer ${
              activeTab === "overview"
                ? "bg-gradient-to-tr from-indigo-500 to-indigo-650 text-white shadow-md shadow-indigo-500/20"
                : "text-slate-500 dark:text-slate-450 hover:bg-slate-500/10 hover:text-slate-700 dark:hover:text-white"
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Overview</span>
          </button>
          <button
            onClick={() => setActiveTab("manage-plans")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 cursor-pointer ${
              activeTab === "manage-plans"
                ? "bg-gradient-to-tr from-indigo-500 to-indigo-650 text-white shadow-md shadow-indigo-500/20"
                : "text-slate-500 dark:text-slate-450 hover:bg-slate-500/10 hover:text-slate-700 dark:hover:text-white"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Manage Plans</span>
          </button>
          <button
            onClick={() => setActiveTab("subscribers")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 cursor-pointer ${
              activeTab === "subscribers"
                ? "bg-gradient-to-tr from-indigo-500 to-indigo-650 text-white shadow-md shadow-indigo-500/20"
                : "text-slate-500 dark:text-slate-450 hover:bg-slate-500/10 hover:text-slate-700 dark:hover:text-white"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Subscribers</span>
          </button>
          <button
            onClick={() => setActiveTab("billing")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 cursor-pointer ${
              activeTab === "billing"
                ? "bg-gradient-to-tr from-indigo-500 to-indigo-650 text-white shadow-md shadow-indigo-500/20"
                : "text-slate-500 dark:text-slate-450 hover:bg-slate-500/10 hover:text-slate-700 dark:hover:text-white"
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Billing</span>
          </button>
          <button
            onClick={() => setActiveTab("payment-history")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 cursor-pointer ${
              activeTab === "payment-history"
                ? "bg-gradient-to-tr from-indigo-500 to-indigo-650 text-white shadow-md shadow-indigo-500/20"
                : "text-slate-500 dark:text-slate-455 hover:bg-slate-500/10 hover:text-slate-700 dark:hover:text-white"
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Payment History</span>
          </button>
          <button
            onClick={() => setActiveTab("subscription-settings")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 cursor-pointer ${
              activeTab === "subscription-settings"
                ? "bg-gradient-to-tr from-indigo-500 to-indigo-650 text-white shadow-md shadow-indigo-500/20"
                : "text-slate-500 dark:text-slate-455 hover:bg-slate-500/10 hover:text-slate-700 dark:hover:text-white"
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Subscription Settings</span>
          </button>
        </div>
      </div>

      {/* ==========================================
            TAB CONTENT PANEL
      ========================================== */}
      <div id="subscription-tabs-content" className="space-y-6">
        
        {/* 1. OVERVIEW TAB */}
        {activeTab === "overview" && (
          <div className="space-y-6 animate-fade-in-sub">
            {/* KPI Cards — Real DB data */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {[
                { label: "Active Plans", value: overviewData?.kpis.activePlans, icon: <Layers className="w-5 h-5" />, color: "indigo" },
                { label: "Total Subscriptions", value: overviewData?.kpis.totalSubscribers, icon: <Users className="w-5 h-5" />, color: "emerald" },
                { label: "Active Subs", value: overviewData?.kpis.activeSubscriptions, icon: <CheckCircle2 className="w-5 h-5" />, color: "purple" },
                { label: "Expired Subs", value: overviewData?.kpis.expiredSubscriptions, icon: <Ban className="w-5 h-5" />, color: "rose" },
                { label: "Revenue (30d)", value: overviewData?.kpis.monthlyRevenue !== undefined ? `₹${overviewData.kpis.monthlyRevenue.toLocaleString('en-IN')}` : undefined, icon: <CreditCard className="w-5 h-5" />, color: "amber" },
                { label: "Pending Renewal", value: overviewData?.kpis.pendingRenewals, icon: <Clock className="w-5 h-5" />, color: "sky" }
              ].map((card, idx) => {
                const colorMap: Record<string, { bg: string; text: string }> = {
                  indigo: { bg: "bg-indigo-500/10", text: "text-indigo-600 dark:text-indigo-400" },
                  emerald: { bg: "bg-emerald-500/10", text: "text-emerald-600 dark:text-emerald-400" },
                  purple: { bg: "bg-purple-500/10", text: "text-purple-600 dark:text-purple-400" },
                  rose: { bg: "bg-rose-500/10", text: "text-rose-600 dark:text-rose-400" },
                  amber: { bg: "bg-amber-500/10", text: "text-amber-600 dark:text-amber-400" },
                  sky: { bg: "bg-sky-500/10", text: "text-sky-600 dark:text-sky-400" }
                };
                const c = colorMap[card.color];
                return (
                  <div key={idx} className="glass-card-premium p-4 rounded-2xl shadow-xs hover:shadow-lg transition-all duration-300 transform hover:-translate-y-1 flex flex-col justify-between min-h-[128px]">
                    <div className="flex justify-between items-start">
                      <div className={`p-2.5 rounded-xl ${c.bg} ${c.text}`}>{card.icon}</div>
                    </div>
                    <div>
                      <h3 className="text-[11px] text-slate-500 dark:text-slate-450 font-semibold tracking-wide">{card.label}</h3>
                      {overviewLoading ? (
                        <div className="h-8 w-16 bg-slate-200 dark:bg-slate-700 rounded-lg animate-pulse mt-1" />
                      ) : (
                        <p className="text-2xl font-black text-slate-800 dark:text-white mt-1 leading-none">
                          {card.value ?? "—"}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>


            {/* Analytics Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

              {/* Revenue Trend Chart */}
              <div className="lg:col-span-2 glass-card-premium rounded-2xl p-6 hover:shadow-md transition-all duration-300">
                <div className="flex items-center justify-between mb-1">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
                      <span className="w-1.5 h-3.5 bg-indigo-500 rounded-full"></span>
                      Revenue Trend
                    </h3>
                    <p className="text-[10px] text-slate-400 mt-0.5 ml-3.5">Subscription revenue \u2014 last 6 months (paid payments)</p>
                  </div>
                </div>

                {overviewLoading ? (
                  <div className="h-44 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse mt-4" />
                ) : !overviewData || overviewData.revenueTrend.every(r => r.revenue === 0) ? (
                  <div className="h-44 flex flex-col items-center justify-center gap-2 text-xs text-slate-400 mt-4">
                    <Info className="w-5 h-5 opacity-50" />
                    <span>No payment revenue data in the last 6 months.</span>
                  </div>
                ) : (() => {
                  const trend = overviewData.revenueTrend;
                  const maxRev = Math.max(...trend.map(r => r.revenue), 1);
                  const barW = 28;
                  const gap = 10;
                  const chartW = trend.length * (barW + gap) - gap;
                  const chartH = 90;
                  return (
                    <div className="mt-4">
                      <div className="h-44 w-full bg-slate-500/5 dark:bg-slate-950/20 rounded-xl p-4 border border-slate-200/5 overflow-hidden">
                        <svg className="w-full h-full" viewBox={`0 0 ${chartW + 20} ${chartH + 28}`} preserveAspectRatio="xMidYMid meet">
                          {[0, 0.25, 0.5, 0.75, 1].map((frac, i) => (
                            <line key={i} x1="10" y1={chartH * (1 - frac)} x2={chartW + 10} y2={chartH * (1 - frac)} stroke="rgba(148,163,184,0.10)" strokeWidth="1" />
                          ))}
                          {trend.map((r, i) => {
                            const barH = Math.max((r.revenue / maxRev) * chartH, r.revenue > 0 ? 4 : 0);
                            const x = 10 + i * (barW + gap);
                            const y = chartH - barH;
                            return (
                              <g key={r.month}>
                                <rect x={x} y={y} width={barW} height={barH} rx="4" fill="rgba(99,102,241,0.75)" />
                                <text x={x + barW / 2} y={chartH + 14} textAnchor="middle" fontSize="7" fill="#94a3b8" fontWeight="600">{r.label}</text>
                                {r.revenue > 0 && (
                                  <text x={x + barW / 2} y={y - 4} textAnchor="middle" fontSize="6.5" fill="#818cf8" fontWeight="700">
                                    {`\u20b9${r.revenue >= 1000 ? `${(r.revenue / 1000).toFixed(1)}k` : r.revenue}`}
                                  </text>
                                )}
                              </g>
                            );
                          })}
                        </svg>
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-400 mt-2 px-1">
                        <span className="font-semibold">Total: \u20b9{overviewData.revenueTrend.reduce((a, r) => a + r.revenue, 0).toLocaleString('en-IN')}</span>
                        <span>Last 6 months</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Subscription Status Donut */}
              <div className="glass-card-premium rounded-2xl p-6 hover:shadow-md transition-all duration-300">
                <div className="mb-1">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    <span className="w-1.5 h-3.5 bg-purple-500 rounded-full"></span>
                    Subscription Status
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5 ml-3.5">Distribution by current status</p>
                </div>

                {overviewLoading ? (
                  <div className="h-40 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse mt-4" />
                ) : !overviewData || overviewData.subscriptionStatusChart.length === 0 ? (
                  <div className="h-40 flex flex-col items-center justify-center gap-2 text-xs text-slate-400 mt-4">
                    <Info className="w-5 h-5 opacity-50" />
                    <span>No subscription records yet.</span>
                  </div>
                ) : (() => {
                  const statusColors: Record<string, string> = {
                    active: "#6366f1", expired: "#f43f5e", cancelled: "#f59e0b",
                    grace_period: "#f97316", renewal_pending: "#0ea5e9", unknown: "#94a3b8"
                  };
                  const statusLabels: Record<string, string> = {
                    active: "Active", expired: "Expired", cancelled: "Cancelled",
                    grace_period: "Grace Period", renewal_pending: "Renewal Pending"
                  };
                  const data = overviewData.subscriptionStatusChart;
                  const total = data.reduce((a, d) => a + d.count, 0);
                  const r2 = 28; const cx = 36; const cy = 36;
                  let cumAngle = -Math.PI / 2;
                  const slices = data.map(d => {
                    const pct = d.count / total;
                    const angle = pct * 2 * Math.PI;
                    const x1 = cx + r2 * Math.cos(cumAngle);
                    const y1 = cy + r2 * Math.sin(cumAngle);
                    cumAngle += angle;
                    const x2 = cx + r2 * Math.cos(cumAngle);
                    const y2 = cy + r2 * Math.sin(cumAngle);
                    const large = angle > Math.PI ? 1 : 0;
                    return { ...d, x1, y1, x2, y2, large, color: statusColors[d.status] || "#94a3b8" };
                  });
                  return (
                    <div className="mt-4 flex flex-col gap-3">
                      <div className="flex justify-center">
                        <svg width="72" height="72" viewBox="0 0 72 72">
                          {data.length === 1 ? (
                            <circle cx={cx} cy={cy} r={r2} fill={statusColors[data[0].status] || "#94a3b8"} />
                          ) : slices.map((s, i) => (
                            <path key={i} d={`M ${cx} ${cy} L ${s.x1} ${s.y1} A ${r2} ${r2} 0 ${s.large} 1 ${s.x2} ${s.y2} Z`}
                              fill={s.color} opacity="0.85" />
                          ))}
                          <circle cx={cx} cy={cy} r={r2 * 0.55} fill="#0d1620" />
                          <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="middle" fontSize="9" fill="#e2e8f0" fontWeight="800">{total}</text>
                          <text x={cx} y={cy + 10} textAnchor="middle" dominantBaseline="middle" fontSize="5.5" fill="#94a3b8">total</text>
                        </svg>
                      </div>
                      <div className="space-y-1.5">
                        {slices.map(s => (
                          <div key={s.status} className="flex items-center justify-between text-[10px] font-semibold">
                            <div className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: s.color }} />
                              <span className="text-slate-600 dark:text-slate-350">{statusLabels[s.status] || s.status}</span>
                            </div>
                            <span className="text-slate-800 dark:text-white font-bold">{s.count} <span className="text-slate-400 font-normal">({Math.round((s.count / total) * 100)}%)</span></span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>


            {/* Recent Activities + Recent Renewals */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

              {/* Recent Subscription Activities */}
              <div className="glass-card-premium rounded-2xl p-6 hover:shadow-md transition-all duration-300">
                <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-3.5 bg-indigo-500 rounded-full"></span>
                    <span>Recent Subscription Activities</span>
                  </div>
                  <span className="text-[9px] text-indigo-500 font-extrabold uppercase bg-indigo-500/10 px-2.5 py-0.5 rounded-lg border border-indigo-500/10">Audit Log</span>
                </h3>
                {overviewLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map(i => <div key={i} className="h-12 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />)}
                  </div>
                ) : !overviewData || overviewData.recentActivities.length === 0 ? (
                  <div className="py-10 text-xs text-slate-400 text-center font-medium flex flex-col items-center gap-2">
                    <Info className="w-5 h-5 opacity-50" />
                    No recent subscription activity.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {overviewData.recentActivities.map((act, i) => {
                      const initials = act.full_name.split(" ").map(n => n[0] || "").join("").toUpperCase().slice(0, 2);
                      const ts = act.timestamp ? new Date(act.timestamp).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '';
                      return (
                        <div key={String(act.id) + i} className="flex items-center justify-between text-xs bg-slate-500/5 hover:bg-slate-500/10 px-3.5 py-3 rounded-xl transition duration-200">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-[11px] border border-indigo-500/10 flex-shrink-0">
                              {initials}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-800 dark:text-white">{act.full_name}</p>
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                {act.plan_name !== "N/A" ? act.plan_name : act.action.replace(/_/g, ' ')}
                                {act.amount > 0 && <> &bull; <span className="font-semibold text-indigo-600 dark:text-indigo-400">₹{act.amount.toLocaleString('en-IN')}</span></>}
                              </p>
                            </div>
                          </div>
                          <span className="text-[9px] text-slate-400 font-bold bg-slate-500/10 px-2 py-0.5 rounded-lg border border-slate-200/5 ml-2 flex-shrink-0">{ts}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Renewals */}
              <div className="glass-card-premium rounded-2xl p-6 hover:shadow-md transition-all duration-300">
                <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-3.5 bg-emerald-500 rounded-full"></span>
                    <span>Recent Renewals</span>
                  </div>
                  <span className="text-[9px] text-emerald-500 font-extrabold uppercase bg-emerald-500/10 px-2.5 py-0.5 rounded-lg border border-emerald-500/10">Payments DB</span>
                </h3>
                {overviewLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map(i => <div key={i} className="h-12 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />)}
                  </div>
                ) : !overviewData || overviewData.recentRenewals.length === 0 ? (
                  <div className="py-10 text-xs text-slate-400 text-center font-medium flex flex-col items-center gap-2">
                    <Info className="w-5 h-5 opacity-50" />
                    No recent payment records.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {overviewData.recentRenewals.map((ren, i) => {
                      const initials = ren.full_name.split(" ").map(n => n[0] || "").join("").toUpperCase().slice(0, 2);
                      const dateStr = ren.date ? new Date(ren.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' }) : '';
                      return (
                        <div key={String(ren.id) + i} className="flex items-center justify-between text-xs bg-slate-500/5 hover:bg-slate-500/10 px-3.5 py-3 rounded-xl transition duration-200">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-[11px] border border-emerald-500/10 flex-shrink-0">
                              {initials}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-800 dark:text-white">{ren.full_name}</p>
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                {ren.plan_name} &bull; <span className="font-semibold text-emerald-600 dark:text-emerald-400">₹{ren.amount.toLocaleString('en-IN')}</span>
                              </p>
                            </div>
                          </div>
                          <span className="text-[9px] text-slate-400 font-bold bg-slate-500/10 px-2 py-0.5 rounded-lg border border-slate-200/5 ml-2 flex-shrink-0">{dateStr}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Exceptions Row: Expired + Payment Failures */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

              {/* Recent Expired Plans */}
              <div className="glass-card-premium rounded-2xl p-6 hover:shadow-md transition-all duration-300">
                <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-3.5 bg-rose-500 rounded-full"></span>
                    <span>Recent Expired Plans</span>
                  </div>
                  <span className="text-[9px] text-rose-500 font-extrabold uppercase bg-rose-500/10 px-2.5 py-0.5 rounded-lg border border-rose-500/10">Subscriptions DB</span>
                </h3>
                {overviewLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map(i => <div key={i} className="h-12 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />)}
                  </div>
                ) : !overviewData || overviewData.recentExpired.length === 0 ? (
                  <div className="py-10 text-xs text-slate-400 text-center font-medium flex flex-col items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 opacity-50 text-emerald-500" />
                    No recent expirations.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {overviewData.recentExpired.map((exp, i) => {
                      const initials = exp.full_name.split(" ").map(n => n[0] || "").join("").toUpperCase().slice(0, 2);
                      const dateStr = exp.expired_at ? new Date(exp.expired_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' }) : '';
                      return (
                        <div key={String(exp.id) + i} className="flex items-center justify-between text-xs bg-slate-500/5 hover:bg-slate-500/10 px-3.5 py-3 rounded-xl transition duration-200">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold text-[11px] border border-rose-500/10 flex-shrink-0">
                              {initials}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-800 dark:text-white">{exp.full_name}</p>
                              <p className="text-[10px] text-slate-400 mt-0.5">Expired: <span className="font-medium text-slate-600 dark:text-slate-350">{exp.plan_name}</span></p>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 ml-2">
                            <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[9px] font-extrabold uppercase">Expired</span>
                            <span className="text-[9px] text-slate-400">{dateStr}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Payment Failures */}
              <div className="glass-card-premium rounded-2xl p-6 hover:shadow-md transition-all duration-300">
                <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-3.5 bg-amber-500 rounded-full"></span>
                    <span>Recent Payment Failures</span>
                  </div>
                  <span className="text-[9px] text-amber-500 font-extrabold uppercase bg-amber-500/10 px-2.5 py-0.5 rounded-lg border border-amber-500/10">Payments DB</span>
                </h3>
                {overviewLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map(i => <div key={i} className="h-12 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />)}
                  </div>
                ) : !overviewData || overviewData.recentPaymentFailures.length === 0 ? (
                  <div className="py-10 text-xs text-slate-400 text-center font-medium flex flex-col items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 opacity-50 text-emerald-500" />
                    No recent payment failures.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {overviewData.recentPaymentFailures.map((fail, i) => {
                      const initials = fail.full_name.split(" ").map(n => n[0] || "").join("").toUpperCase().slice(0, 2);
                      const dateStr = fail.failed_at ? new Date(fail.failed_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' }) : '';
                      return (
                        <div key={String(fail.id) + i} className="flex items-center justify-between text-xs bg-slate-500/5 hover:bg-slate-500/10 px-3.5 py-3 rounded-xl transition duration-200">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold text-[11px] border border-amber-500/10 flex-shrink-0">
                              {initials}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-800 dark:text-white">{fail.full_name}</p>
                              <p className="text-[10px] text-slate-400 mt-0.5">Failed &bull; <span className="font-bold text-rose-600 dark:text-rose-400">₹{fail.amount.toLocaleString('en-IN')}</span></p>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 ml-2">
                            <span className="text-rose-500 font-extrabold text-[9px] uppercase tracking-wide bg-rose-500/10 px-2.5 py-0.5 rounded-lg select-none">FAILED</span>
                            <span className="text-[9px] text-slate-400">{dateStr}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

          </div>
        )}

        {/* 2. MANAGE PLANS TAB */}
        {activeTab === "manage-plans" && (
          <div className="space-y-4 animate-fade-in-sub">
            <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4 bg-white/45 dark:bg-[#111a22]/55 p-3 rounded-2xl border border-slate-200/50 dark:border-slate-800/60 backdrop-blur-md">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative border border-slate-200/50 dark:border-slate-800/80 bg-slate-500/5 px-3 py-1.5 pl-9 rounded-xl text-xs">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                  <input
                    type="text"
                    value={plansSearch}
                    onChange={e => setPlansSearch(e.target.value)}
                    placeholder="Search plans..."
                    className="bg-transparent border-0 focus:outline-none focus:ring-0 text-slate-900 dark:text-white placeholder-slate-400 w-56"
                  />
                </div>
                
                {/* View Toggle */}
                <div className="bg-slate-500/5 dark:bg-slate-950/40 p-1 rounded-xl border border-slate-250/5 flex items-center gap-1 select-none">
                  <button
                    onClick={() => setPlansViewMode("grid")}
                    className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                      plansViewMode === "grid"
                        ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs"
                        : "text-slate-400 hover:text-slate-600 dark:hover:text-white"
                    }`}
                    title="Grid View"
                  >
                    <Grid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setPlansViewMode("table")}
                    className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                      plansViewMode === "table"
                        ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs"
                        : "text-slate-400 hover:text-slate-600 dark:hover:text-white"
                    }`}
                    title="Table View"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <button
                onClick={handleOpenNewPlanWizard}
                className="bg-gradient-to-tr from-indigo-500 to-indigo-650 hover:brightness-110 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 transition shadow-md shadow-indigo-500/10 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create New Plan</span>
              </button>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="glass-card-premium rounded-3xl p-6 space-y-4 animate-pulse border-t-4 border-slate-800">
                    <div className="flex justify-between items-center">
                      <div className="h-4 w-32 bg-slate-800 rounded" />
                      <div className="h-4 w-12 bg-slate-800 rounded-full" />
                    </div>
                    <div className="space-y-2">
                      <div className="h-3 w-full bg-slate-800 rounded" />
                      <div className="h-3 w-3/4 bg-slate-800 rounded" />
                    </div>
                    <div className="h-3 w-20 bg-slate-800 rounded" />
                    <div className="h-8 w-full bg-slate-800 rounded-xl" />
                  </div>
                ))}
              </div>
            ) : plansViewMode === "grid" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredPlans.length === 0 ? (
                  <div className="col-span-full py-16 text-center text-xs text-slate-400 dark:text-slate-500 font-medium">
                    No subscription plans found. Click Create New Plan to start.
                  </div>
                ) : (
                  filteredPlans.map(p => {
                    const activeSubs = p.active_subscribers;
                    const accentColor = p.accent_color || "#8b5cf6";
                    return (
                      <div
                        key={p.id}
                        className="glass-card-premium rounded-3xl shadow-sm hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1.5 flex flex-col justify-between overflow-hidden relative group border-t-4"
                        style={{ borderTopColor: accentColor }}
                      >
                        {/* Status badge in corner */}
                        <div className="absolute top-4 right-4 flex items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase ${
                            p.status === "active" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" :
                            p.status === "draft" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "bg-rose-500/10 text-rose-600 dark:text-rose-455"
                          }`}>
                            {p.status}
                          </span>
                        </div>

                        {/* Top Area */}
                        <div className="p-6">
                          <div className="flex items-center gap-2">
                            <h4 className="font-extrabold text-base text-slate-800 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">{p.name}</h4>
                            {p.badge && (
                              <span
                                className="px-2 py-0.5 rounded-md text-[8px] font-black tracking-wide text-white uppercase"
                                style={{ backgroundColor: accentColor }}
                              >
                                {p.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-450 dark:text-slate-400 mt-2 line-clamp-2 leading-relaxed">{p.description}</p>

                          {/* Visibility badge */}
                          <div className="mt-3 flex items-center gap-2">
                            <span className="text-[9px] text-slate-450 font-bold uppercase tracking-wider">Target:</span>
                            {p.visibility_type === "both" && (
                              <span className="px-2 py-0.5 rounded-lg bg-slate-500/5 text-slate-500 border border-slate-200/10 text-[9px] font-bold">Both Roles</span>
                            )}
                            {p.visibility_type === "student" && (
                              <span className="px-2 py-0.5 rounded-lg bg-blue-500/5 text-blue-600 dark:text-blue-400 border border-blue-500/10 text-[9px] font-bold">
                                {p.education_type || "Student"} {p.school_class && `(${p.school_class})`}
                              </span>
                            )}
                            {p.visibility_type === "aspirant" && (
                              <span className="px-2 py-0.5 rounded-lg bg-purple-500/5 text-purple-600 dark:text-purple-400 border border-purple-500/10 text-[9px] font-bold">
                                {p.exam_categories ? p.exam_categories.join(", ") : "Aspirants"}
                              </span>
                            )}
                          </div>

                          {/* Durations list */}
                          <div className="mt-4 space-y-2">
                            <span className="text-[9px] text-slate-450 font-bold uppercase tracking-wider block mb-1">Pricing Tiers:</span>
                            {p.durations.map((d, index) => {
                              const basePrice = d.gst_included ? (d.discount_price / (1 + d.gst_percentage / 100)) : d.discount_price;
                              const savingsAmt = Math.max(0, d.original_price - d.discount_price);
                              const savingsPct = d.original_price > 0 ? Math.round((savingsAmt / d.original_price) * 100) : 0;
                              return (
                                <div key={index} className="bg-slate-500/5 dark:bg-slate-900/60 p-2.5 rounded-2xl border border-slate-200/5 flex items-center justify-between text-xs transition duration-200 hover:bg-slate-500/10">
                                  <div>
                                    <span className="font-extrabold text-slate-800 dark:text-slate-200">{formatDurationType(d.duration_type)}</span>
                                    {savingsPct > 0 && (
                                      <span className="ml-2 text-[9px] font-extrabold text-emerald-600 dark:text-emerald-450 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                                        {savingsPct}% OFF
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-right">
                                    {savingsAmt > 0 && (
                                      <span className="text-[10px] text-slate-400 line-through mr-1.5">₹{d.original_price}</span>
                                    )}
                                    <span className="font-black text-slate-800 dark:text-white text-sm">₹{d.discount_price}</span>
                                    <span className="text-[8px] text-slate-450 dark:text-slate-500 block">{d.gst_included ? "GST Inc." : "+18% GST"}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Privileges checklist tags */}
                          <div className="mt-4 border-t border-slate-200/10 pt-3">
                            <span className="text-[9px] text-slate-450 font-bold uppercase tracking-wider block mb-2">Entitlements ({Object.keys(p.permissions).filter(k => p.permissions[k]).length}):</span>
                            <div className="flex flex-wrap gap-1.5">
                              {Object.keys(p.permissions).filter(k => p.permissions[k]).slice(0, 4).map((f) => (
                                <span key={f} className="px-2 py-0.5 rounded-lg bg-indigo-500/5 text-indigo-650 dark:text-indigo-400 text-[10px] font-semibold flex items-center gap-1 border border-indigo-500/10 transition hover:bg-indigo-500/10">
                                  <Check className="w-2.5 h-2.5 text-indigo-500" />
                                  <span>{DEFAULT_FEATURES.find(df => df.id.replace("perm-", "") === f)?.name || f}</span>
                                </span>
                              ))}
                              {Object.keys(p.permissions).filter(k => p.permissions[k]).length > 4 && (
                                <span className="px-2 py-0.5 rounded-lg bg-slate-500/10 text-slate-500 text-[10px] font-bold select-none">
                                  +{Object.keys(p.permissions).filter(k => p.permissions[k]).length - 4} more
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Bottom Actions Card Footer */}
                        <div className="px-6 py-4 bg-slate-500/5 dark:bg-slate-950/60 border-t border-slate-200/5 flex items-center justify-between">
                          <div className="flex items-center gap-1 text-slate-450 dark:text-slate-400 select-none">
                            <Users className="w-3.5 h-3.5 text-slate-450" />
                            <span className="text-[10px] font-bold">{activeSubs} active</span>
                          </div>
                          
                          <div className="flex items-center gap-1 text-slate-400">
                            <button onClick={() => setSelectedDrawerPlan(p)} title="View Summary" className="p-1.5 hover:text-indigo-650 hover:bg-slate-500/10 rounded-lg transition cursor-pointer">
                              <LayoutDashboard className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleOpenEditPlanWizard(p)} title="Edit Configuration" className="p-1.5 hover:text-indigo-650 hover:bg-slate-500/10 rounded-lg transition cursor-pointer">
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleDuplicatePlan(p)} title="Duplicate Config" className="p-1.5 hover:text-indigo-650 hover:bg-slate-500/10 rounded-lg transition cursor-pointer">
                              <Copy className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleTogglePlanStatus(p)} title={p.status === "active" ? "Lock/Disable Plan" : "Release/Activate Plan"} className="p-1.5 hover:text-indigo-650 hover:bg-slate-500/10 rounded-lg transition cursor-pointer">
                              {p.status === "active" ? <Ban className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                            </button>
                            <button onClick={() => handleDeletePlan(p.id)} title="Delete Plan" className="p-1.5 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition cursor-pointer">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              /* Plans Table (Standard upgraded list) */
              <div className="overflow-x-auto border border-slate-200/50 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-[#111a22]">
                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
                  <thead className="bg-slate-550/5 dark:bg-[#16202c]">
                    <tr>
                      <th className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider">Plan Name</th>
                      <th className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider">Visible For</th>
                      <th className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider">Duration</th>
                      <th className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider">Price</th>
                      <th className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider">Subscribers</th>
                      <th className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider">Status</th>
                      <th className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider">Updated</th>
                      <th className="px-6 py-3.5 text-right text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredPlans.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-6 py-10 text-center text-xs text-slate-400 dark:text-[#92adc9]/60">
                          No subscription plans found. Click Create New Plan to start.
                        </td>
                      </tr>
                    ) : (
                      filteredPlans.map(p => {
                        const durs = p.durations.map(d => formatDurationType(d.duration_type)).join(", ") || "None";
                        const prices = p.durations.map(d => `₹${d.discount_price.toFixed(0)}`).join(", ") || "-";

                        let visBadge = <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-600 uppercase">Both</span>;
                        if (p.visibility_type === "student") {
                          let detail = p.education_type || "Student";
                          if (p.school_class) detail += ` (${p.school_class})`;
                          visBadge = <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 uppercase">{detail}</span>;
                        } else if (p.visibility_type === "aspirant") {
                          const detail = p.exam_categories ? p.exam_categories.join(", ") : "Aspirant";
                          visBadge = <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-purple-500/10 text-purple-600 dark:text-purple-400 uppercase">{detail}</span>;
                        }

                        return (
                          <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-[#151f28]/40 transition text-xs">
                            <td className="px-6 py-4.5 font-bold text-slate-850 dark:text-white">
                              <div className="flex items-center gap-2.5">
                                <span className="w-2.5 h-2.5 rounded-full shadow-xs" style={{ backgroundColor: p.accent_color || "#8b5cf6" }}></span>
                                <div className="flex flex-col">
                                  <span>{p.name}</span>
                                  {p.badge && <span className="text-[9px] text-[#92adc9] font-medium mt-0.5">{p.badge}</span>}
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4.5">{visBadge}</td>
                            <td className="px-6 py-4.5 text-slate-500 dark:text-slate-400">{durs}</td>
                            <td className="px-6 py-4.5 font-semibold text-slate-800 dark:text-white">{prices}</td>
                            <td className="px-6 py-4.5 font-semibold text-slate-700 dark:text-slate-300">{p.active_subscribers}</td>
                            <td className="px-6 py-4.5">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase ${
                                p.status === "active" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" :
                                p.status === "draft" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "bg-rose-500/10 text-rose-600 dark:text-rose-450"
                              }`}>
                                {p.status}
                              </span>
                            </td>
                            <td className="px-6 py-4.5 text-slate-455 dark:text-slate-500">{p.updated_at}</td>
                            <td className="px-6 py-4.5 text-right font-medium">
                              <div className="flex items-center justify-end gap-2.5 text-slate-400">
                                <button onClick={() => setSelectedDrawerPlan(p)} title="View Summary" className="hover:text-indigo-650 transition cursor-pointer">
                                  <LayoutDashboard className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleOpenEditPlanWizard(p)} title="Edit Configuration" className="hover:text-indigo-650 transition cursor-pointer">
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleDuplicatePlan(p)} title="Duplicate Config" className="hover:text-indigo-650 transition cursor-pointer">
                                  <Copy className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleTogglePlanStatus(p)} title={p.status === "active" ? "Disable Plan" : "Activate Plan"} className="hover:text-indigo-650 transition cursor-pointer">
                                  {p.status === "active" ? <Ban className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                                </button>
                                <button onClick={() => handleDeletePlan(p.id)} title="Delete Plan" className="hover:text-rose-500 transition cursor-pointer">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

           {activeTab === "subscribers" && (
          <div className="space-y-4 animate-fade-in-sub">
            {/* Search and filter bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white/45 dark:bg-[#111a22]/55 p-3.5 border border-slate-200/50 dark:border-slate-800/60 rounded-2xl backdrop-blur-md">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative border border-slate-200/50 dark:border-slate-800/80 bg-slate-500/5 px-3 py-1.5 pl-9 rounded-xl text-xs">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                  <input
                    type="text"
                    value={subsSearch}
                    onChange={e => { setSubsSearch(e.target.value); setSubsPage(1); }}
                    placeholder="Search subscribers..."
                    className="bg-transparent border-0 focus:outline-none focus:ring-0 text-slate-900 dark:text-white placeholder-slate-400 w-56"
                  />
                </div>
                <select
                  value={subsFilterRole}
                  onChange={e => { setSubsFilterRole(e.target.value); setSubsPage(1); }}
                  className="bg-slate-500/5 dark:bg-[#16202c] border border-slate-200/50 dark:border-slate-800/80 px-3 py-1.5 rounded-xl text-xs text-slate-700 dark:text-[#92adc9] focus:outline-none cursor-pointer hover:bg-slate-500/10 transition"
                >
                  <option value="">All Roles</option>
                  <option value="student">Student</option>
                  <option value="aspirant">Aspirant</option>
                </select>
                <select
                  value={subsFilterStatus}
                  onChange={e => { setSubsFilterStatus(e.target.value); setSubsPage(1); }}
                  className="bg-slate-500/5 dark:bg-[#16202c] border border-slate-200/50 dark:border-slate-800/80 px-3 py-1.5 rounded-xl text-xs text-slate-700 dark:text-[#92adc9] focus:outline-none cursor-pointer hover:bg-slate-500/10 transition"
                >
                  <option value="">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="expired">Expired</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <button
                onClick={handleOpenAssignModal}
                className="bg-gradient-to-tr from-indigo-500 to-indigo-650 hover:brightness-110 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 transition cursor-pointer shadow-md shadow-indigo-500/10"
              >
                <UserPlus className="w-4 h-4" />
                <span>Assign Plan</span>
              </button>
            </div>

            {/* Bulk actions bar */}
            {selectedSubIds.length > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between p-3.5 bg-indigo-500/10 border border-indigo-500/20 rounded-2xl text-xs gap-3">
                <div className="flex items-center gap-2 font-bold text-indigo-600 dark:text-indigo-400">
                  <CheckCircle2 className="w-4 h-4 text-indigo-550" />
                  <span>{selectedSubIds.length} subscriber(s) selected</span>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={handleBulkExtend} className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Extend (+30d)</span>
                  </button>
                  <button onClick={handleBulkCancel} className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs">
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                  <button onClick={handleBulkDisable} className="px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs">
                    <Ban className="w-3.5 h-3.5" />
                    <span>Disable</span>
                  </button>
                </div>
              </div>
            )}

            {/* Subscribers Table */}
            <div className="overflow-x-auto border border-slate-200/50 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-[#111a22] premium-scrollbar">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 border-collapse">
                <thead className="bg-slate-550/5 dark:bg-[#16202c]">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 w-10">
                      <input
                        type="checkbox"
                        checked={paginatedSubs.length > 0 && paginatedSubs.every(s => selectedSubIds.includes(s.id))}
                        onChange={handleSubscriberCheckAll}
                        className="rounded text-indigo-650 focus:ring-indigo-500 bg-slate-100 dark:bg-[#16202c] border-slate-250 dark:border-slate-800 cursor-pointer"
                      />
                    </th>
                    <th onClick={() => { setSubsSortBy("full_name"); setSubsSortOrder(subsSortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      User {subsSortBy === "full_name" && (subsSortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th onClick={() => { setSubsSortBy("user_role"); setSubsSortOrder(subsSortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Role {subsSortBy === "user_role" && (subsSortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">Class / Exam</th>
                    <th onClick={() => { setSubsSortBy("plan_name"); setSubsSortOrder(subsSortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Current Plan {subsSortBy === "plan_name" && (subsSortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">Duration</th>
                    <th onClick={() => { setSubsSortBy("remaining_days"); setSubsSortOrder(subsSortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Remaining Days {subsSortBy === "remaining_days" && (subsSortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th onClick={() => { setSubsSortBy("end_date"); setSubsSortOrder(subsSortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Renewal Date {subsSortBy === "end_date" && (subsSortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th onClick={() => { setSubsSortBy("status"); setSubsSortOrder(subsSortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Status {subsSortBy === "status" && (subsSortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">Payment</th>
                    <th className="px-4 py-3 text-right text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {loading ? (
                    Array.from({ length: 5 }).map((_, idx) => (
                      <tr key={idx} className="animate-pulse">
                        <td className="px-4 py-3.5"><div className="h-4 w-4 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5 flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-slate-800 shrink-0" />
                          <div className="space-y-1.5 flex-1">
                            <div className="h-3 w-28 bg-slate-800 rounded" />
                            <div className="h-2 w-36 bg-slate-800/60 rounded" />
                          </div>
                        </td>
                        <td className="px-4 py-3.5"><div className="h-3 w-16 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5"><div className="h-3 w-20 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5"><div className="h-3 w-24 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5"><div className="h-3 w-12 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5"><div className="h-3 w-8 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5"><div className="h-3 w-20 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5"><div className="h-5 w-16 bg-slate-800 rounded-full" /></td>
                        <td className="px-4 py-3.5"><div className="h-5 w-16 bg-slate-800 rounded-full" /></td>
                        <td className="px-4 py-3.5 text-right"><div className="h-7 w-20 bg-slate-800 rounded ml-auto" /></td>
                      </tr>
                    ))
                  ) : paginatedSubs.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-4 py-8 text-center text-xs text-slate-400 dark:text-[#92adc9]/60">
                        No subscribers found matching the filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedSubs.map(s => {
                      const initials = (s.full_name || s.email || 'U').split(" ").map((n) => n[0] || "").join("").toUpperCase().slice(0, 2);
                      const isPremiumSub = s.status === "active" && (s.plan_id === 2 || s.plan_id === 3);
                      
                      // Plan configuration
                      const planConfig = plans.find(p => p.id === s.plan_id);
                      const bulletColor = planConfig?.accent_color || "#8b5cf6";
 
                      // Remaining Days Status warning styling overrides
                      let remainingDaysClass = "font-bold text-slate-800 dark:text-white";
                      if (s.status === "active" && s.duration_type !== "lifetime") {
                        if (s.remaining_days <= 5 && s.remaining_days > 0) {
                          remainingDaysClass = "px-2 py-0.5 rounded-lg border font-extrabold pill-warning-orange";
                        } else if (s.remaining_days <= 0) {
                          remainingDaysClass = "px-2 py-0.5 rounded-lg border font-extrabold pill-warning-red";
                        }
                      }
 
                      return (
                        <tr key={s.id} className="hover:bg-indigo-500/[0.02] dark:hover:bg-indigo-500/[0.03] odd:bg-slate-500/[0.01] even:bg-slate-500/[0.04] transition duration-200 text-xs">
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selectedSubIds.includes(s.id)}
                              onChange={() => handleSubscriberCheckToggle(s.id)}
                              className="rounded text-indigo-650 focus:ring-indigo-500 bg-slate-100 dark:bg-[#16202c] border-slate-250 dark:border-slate-800 cursor-pointer"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className={isPremiumSub ? "premium-avatar-ring shrink-0" : "shrink-0"}>
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold shadow-xs select-none border border-slate-250 dark:border-slate-800 ${
                                  isPremiumSub 
                                    ? "bg-slate-900 text-white" 
                                    : s.user_role === "student"
                                      ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                      : "bg-purple-500/10 text-purple-600 dark:text-purple-400"
                                }`}>
                                  {initials}
                                </div>
                              </div>
                              <div className="flex flex-col">
                                <span className="font-extrabold text-slate-855 dark:text-white leading-tight">{s.full_name}</span>
                                <span className="text-[10px] text-slate-400 mt-0.5 leading-none">{s.email}</span>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase ${
                              s.user_role === "student" ? "bg-blue-550/10 text-blue-600 dark:text-blue-400" : "bg-purple-550/10 text-purple-600 dark:text-purple-400"
                            }`}>
                              {s.user_role}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-700 dark:text-slate-350 font-semibold">{s.class_or_exam || 'N/A'}</td>
                          <td className="px-4 py-3 font-bold text-slate-855 dark:text-white">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: bulletColor }}></span>
                              <span>{s.plan_name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-550 dark:text-slate-400">{formatDurationType(s.duration_type)}</td>
                          <td className="px-4 py-3">
                            <span className={remainingDaysClass}>
                              {s.duration_type === "lifetime" ? "Infinite" : (s.remaining_days < 0 ? 0 : s.remaining_days)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-455 dark:text-slate-500 font-semibold">{s.ends_at ? new Date(s.ends_at).toLocaleDateString('en-IN') : (s.duration_type === 'lifetime' ? '∞' : '—')}</td>
                          <td className="px-4 py-3">
                            <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase flex items-center gap-1.5 w-max ${
                              s.status === "active" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-450" :
                              s.status === "expired" ? "bg-rose-500/10 text-rose-600 dark:text-rose-400" : "bg-slate-500/10 text-slate-600 dark:text-slate-400"
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${
                                s.status === "active" ? "bg-emerald-500" :
                                s.status === "expired" ? "bg-rose-500" : "bg-slate-450"
                              }`}></span>
                              <span>{s.status}</span>
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase ${
                              s.payment_status === "paid" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-455" : "bg-rose-500/10 text-rose-650"
                            }`}>
                              {s.payment_status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-2 text-slate-400">
                              <button onClick={() => handleExtendSubscription(s)} title="Extend Subscription" className="p-1.5 hover:text-indigo-500 hover:bg-slate-500/10 rounded-lg transition cursor-pointer">
                                <Clock className="w-4 h-4" />
                              </button>
                              {(s.status === 'active' || s.status === 'grace_period') && (
                                <button onClick={() => handleSuspendSubscription(s)} title="Suspend Subscription" className="p-1.5 hover:text-amber-500 hover:bg-amber-500/10 rounded-lg transition cursor-pointer">
                                  <Pause className="w-4 h-4" />
                                </button>
                              )}
                              {(s.status === 'suspended' || s.status === 'cancel_at_period_end') && (
                                <button onClick={() => handleReactivateSubscription(s)} title="Reactivate Subscription" className="p-1.5 hover:text-emerald-500 hover:bg-emerald-500/10 rounded-lg transition cursor-pointer">
                                  <Play className="w-4 h-4" />
                                </button>
                              )}
                              {s.status !== 'cancelled' && (
                                <button onClick={() => handleCancelSubscription(s.id, s)} title="Cancel Subscription" className="p-1.5 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition cursor-pointer">
                                  <Ban className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 bg-slate-500/5 border border-slate-200/50 dark:border-slate-800/80 rounded-2xl text-xs text-slate-500 dark:text-slate-400 font-semibold shadow-xs">
              <div>
                Showing <span className="font-extrabold text-slate-800 dark:text-white">{sortedAndFilteredSubs.length === 0 ? 0 : (subsPage - 1) * subsLimit + 1}</span> to{" "}
                <span className="font-extrabold text-slate-800 dark:text-white">{Math.min(subsPage * subsLimit, sortedAndFilteredSubs.length)}</span> of{" "}
                <span className="font-extrabold text-slate-800 dark:text-white">{sortedAndFilteredSubs.length}</span> entries
              </div>
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <select
                  value={subsLimit}
                  onChange={e => { setSubsLimit(parseInt(e.target.value)); setSubsPage(1); }}
                  className="bg-white dark:bg-[#111a22] border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1 text-xs text-slate-700 dark:text-white focus:outline-none cursor-pointer"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                </select>
              </div>
              <div className="flex items-center gap-1">
                <button disabled={subsPage <= 1} onClick={() => setSubsPage(1)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button disabled={subsPage <= 1} onClick={() => setSubsPage(subsPage - 1)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 py-1 bg-white dark:bg-[#111a22] border border-slate-200 dark:border-slate-800 rounded-lg">Page {subsPage} of {subsTotalPages}</span>
                <button disabled={subsPage >= subsTotalPages} onClick={() => setSubsPage(subsPage + 1)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button disabled={subsPage >= subsTotalPages} onClick={() => setSubsPage(subsTotalPages)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "billing" && (
          <div className="space-y-4 animate-fade-in-sub">
            {/* Invoice Filter panel */}
            <div className="flex flex-col gap-3 bg-white/45 dark:bg-[#111a22]/55 p-3.5 border border-slate-200/50 dark:border-slate-800/60 rounded-2xl backdrop-blur-md">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative border border-slate-200/50 dark:border-slate-800/80 bg-slate-500/5 px-3 py-1.5 pl-9 rounded-xl text-xs">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                    <input
                      type="text"
                      value={billSearch}
                      onChange={e => { setBillSearch(e.target.value); setBillPage(1); }}
                      placeholder="Search user or email..."
                      className="bg-transparent border-0 focus:outline-none focus:ring-0 text-slate-900 dark:text-white placeholder-slate-400 w-48"
                    />
                  </div>
                  <div className="relative border border-slate-200/50 dark:border-slate-800/80 bg-slate-500/5 px-3 py-1.5 pl-9 rounded-xl text-xs">
                    <Receipt className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                    <input
                      type="text"
                      value={billInvoiceId}
                      onChange={e => { setBillInvoiceId(e.target.value); setBillPage(1); }}
                      placeholder="Invoice ID..."
                      className="bg-transparent border-0 focus:outline-none focus:ring-0 text-slate-900 dark:text-white placeholder-slate-400 w-32"
                    />
                  </div>
                  <select
                    value={billFilterStatus}
                    onChange={e => { setBillFilterStatus(e.target.value); setBillPage(1); }}
                    className="bg-slate-500/5 dark:bg-[#16202c] border border-slate-200/50 dark:border-slate-800/80 px-3 py-1.5 rounded-xl text-xs text-slate-700 dark:text-[#92adc9] focus:outline-none cursor-pointer hover:bg-slate-500/10 transition"
                  >
                    <option value="">All Statuses</option>
                    <option value="paid">Paid</option>
                    <option value="unpaid">Unpaid</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setBillFiltersDrawerOpen(!billFiltersDrawerOpen)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    billFiltersDrawerOpen
                      ? "bg-indigo-600 border-indigo-600 text-white shadow-xs"
                      : "bg-slate-500/5 border-slate-200/30 text-slate-650 dark:text-slate-350 hover:bg-slate-500/10"
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Advanced Filters</span>
                  {((billStartDate || billEndDate || billMinAmt || billMaxAmt) ? true : false) && (
                    <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full"></span>
                  )}
                </button>
              </div>

              {/* Collapsible drawer filters */}
              {billFiltersDrawerOpen && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3.5 border-t border-slate-200/10 animate-fade-in">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-455 dark:text-slate-400 uppercase tracking-wider block">Invoice Date Range</label>
                    <div className="flex items-center gap-2 border border-slate-200/50 dark:border-slate-800/80 bg-slate-500/5 px-3.5 py-1.5 rounded-xl text-xs">
                      <input
                        type="date"
                        value={billStartDate}
                        onChange={e => { setBillStartDate(e.target.value); setBillPage(1); }}
                        className="bg-transparent text-slate-750 dark:text-white border-0 p-0 focus:outline-none w-full"
                      />
                      <span className="text-slate-400 font-bold select-none px-1">to</span>
                      <input
                        type="date"
                        value={billEndDate}
                        onChange={e => { setBillEndDate(e.target.value); setBillPage(1); }}
                        className="bg-transparent text-slate-750 dark:text-white border-0 p-0 focus:outline-none w-full"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-455 dark:text-slate-400 uppercase tracking-wider block">Amount (₹)</label>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex items-center gap-2 border border-slate-200/50 dark:border-slate-800/80 bg-slate-500/5 px-3 py-1.5 rounded-xl text-xs">
                        <span className="text-slate-400 font-bold select-none">Min:</span>
                        <input
                          type="number"
                          value={billMinAmt}
                          onChange={e => { setBillMinAmt(e.target.value); setBillPage(1); }}
                          placeholder="0"
                          className="bg-transparent text-slate-750 dark:text-white border-0 p-0 focus:outline-none w-full font-semibold"
                        />
                      </div>
                      <div className="flex items-center gap-2 border border-slate-200/50 dark:border-slate-800/80 bg-slate-500/5 px-3 py-1.5 rounded-xl text-xs">
                        <span className="text-slate-400 font-bold select-none">Max:</span>
                        <input
                          type="number"
                          value={billMaxAmt}
                          onChange={e => { setBillMaxAmt(e.target.value); setBillPage(1); }}
                          placeholder="99999"
                          className="bg-transparent text-slate-750 dark:text-white border-0 p-0 focus:outline-none w-full font-semibold"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Invoices Table */}
            <div className="overflow-x-auto border border-slate-200/50 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-[#111a22] premium-scrollbar">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 border-collapse">
                <thead className="bg-slate-555/5 dark:bg-[#16202c]">
                  <tr>
                    <th onClick={() => { setBillSortBy("invoice_id"); setBillSortOrder(billSortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Invoice ID {billSortBy === "invoice_id" && (billSortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th onClick={() => { setBillSortBy("full_name"); setBillSortOrder(billSortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      User {billSortBy === "full_name" && (billSortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th onClick={() => { setBillSortBy("plan_name"); setBillSortOrder(billSortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Plan {billSortBy === "plan_name" && (billSortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th onClick={() => { setBillSortBy("amount"); setBillSortOrder(billSortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Amount {billSortBy === "amount" && (billSortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">GST</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">Discount</th>
                    <th onClick={() => { setBillSortBy("status"); setBillSortOrder(billSortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Status {billSortBy === "status" && (billSortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th onClick={() => { setBillSortBy("invoice_date"); setBillSortOrder(billSortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Invoice Date {billSortBy === "invoice_date" && (billSortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {loading ? (
                    Array.from({ length: 5 }).map((_, idx) => (
                      <tr key={idx} className="animate-pulse">
                        <td className="px-4 py-3.5"><div className="h-3 w-16 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5 flex flex-col gap-1.5">
                          <div className="h-3 w-28 bg-slate-800 rounded" />
                          <div className="h-2 w-36 bg-slate-800/60 rounded" />
                        </td>
                        <td className="px-4 py-3.5"><div className="h-3 w-24 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5"><div className="h-3 w-12 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5"><div className="h-3 w-10 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5"><div className="h-3 w-10 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5"><div className="h-5 w-16 bg-slate-800 rounded-full" /></td>
                        <td className="px-4 py-3.5"><div className="h-3 w-20 bg-slate-800 rounded" /></td>
                        <td className="px-4 py-3.5 text-right"><div className="h-7 w-12 bg-slate-800 rounded ml-auto" /></td>
                      </tr>
                    ))
                  ) : paginatedInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-xs text-slate-400 dark:text-[#92adc9]/60">
                        No invoices found.
                      </td>
                    </tr>
                  ) : (
                    paginatedInvoices.map(i => (
                      <tr key={i.id} className="hover:bg-indigo-500/[0.02] dark:hover:bg-indigo-500/[0.03] odd:bg-slate-500/[0.01] even:bg-slate-500/[0.04] transition duration-200 text-xs">
                        <td className="px-4 py-3 font-bold text-slate-800 dark:text-white">{i.invoice_id}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <span className="font-extrabold text-slate-855 dark:text-white">{i.full_name}</span>
                            <span className="text-[10px] text-slate-455 mt-0.5">{i.email}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-350">{i.plan_name}</td>
                        <td className="px-4 py-3 font-black text-slate-900 dark:text-white">₹{i.amount.toFixed(2)}</td>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-semibold">₹{i.gst.toFixed(2)}</td>
                        <td className="px-4 py-3 text-slate-550 dark:text-slate-400 font-semibold">
                          {i.discount > 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-450">-₹{i.discount.toFixed(2)}</span>
                          ) : (
                            <span>₹0.00</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase flex items-center gap-1 w-max ${
                            i.status === "paid" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-450" :
                            i.status === "refunded" ? "bg-amber-500/10 text-amber-600 dark:text-amber-450" : "bg-rose-500/10 text-rose-600"
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${
                              i.status === "paid" ? "bg-emerald-500" :
                              i.status === "refunded" ? "bg-amber-500" : "bg-rose-500"
                            }`}></span>
                            <span>{i.status}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-455 dark:text-slate-500 font-semibold">{i.invoice_date}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2 text-slate-450">
                            <button onClick={() => handleDownloadInvoice(String(i.id || i.invoice_id))} title="Download PDF Invoice" className="p-1.5 hover:text-indigo-655 hover:bg-slate-500/10 rounded-lg transition cursor-pointer">
                              <Download className="w-4 h-4" />
                            </button>
                            {i.status === "paid" && (
                              <button onClick={() => handleTriggerRefund(i.invoice_id, i.amount)} title="Issue Refund" className="p-1.5 hover:text-rose-550 hover:bg-rose-550/10 rounded-lg transition cursor-pointer">
                                <CreditCard className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Invoices Paging Footer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 bg-slate-500/5 border border-slate-200/50 dark:border-slate-800/80 rounded-2xl text-xs text-slate-500 dark:text-slate-400 font-semibold shadow-xs">
              <div>
                Showing <span className="font-extrabold text-slate-800 dark:text-white">{sortedAndFilteredInvoices.length === 0 ? 0 : (billPage - 1) * billLimit + 1}</span> to{" "}
                <span className="font-extrabold text-slate-800 dark:text-white">{Math.min(billPage * billLimit, sortedAndFilteredInvoices.length)}</span> of{" "}
                <span className="font-extrabold text-slate-800 dark:text-white">{sortedAndFilteredInvoices.length}</span> entries
              </div>
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <select
                  value={billLimit}
                  onChange={e => { setBillLimit(parseInt(e.target.value)); setBillPage(1); }}
                  className="bg-white dark:bg-[#111a22] border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1 text-xs text-slate-700 dark:text-white focus:outline-none cursor-pointer"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                </select>
              </div>
              <div className="flex items-center gap-1">
                <button disabled={billPage <= 1} onClick={() => setBillPage(1)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button disabled={billPage <= 1} onClick={() => setBillPage(billPage - 1)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 py-1 bg-white dark:bg-[#111a22] border border-slate-200 dark:border-slate-800 rounded-lg">Page {billPage} of {billTotalPages}</span>
                <button disabled={billPage >= billTotalPages} onClick={() => setBillPage(billPage + 1)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button disabled={billPage >= billTotalPages} onClick={() => setBillPage(billTotalPages)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 5. PAYMENT HISTORY TAB */}
        {activeTab === "payment-history" && (
          <div className="space-y-4 animate-fade-in-sub">
            {/* Read-Only Lifecycle, Webhook & Recovery Summary Banner (P10) */}
            <div className="rounded-2xl border border-slate-200/70 dark:border-slate-800/80 bg-white/60 dark:bg-[#111a22]/75 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
                  <span>Payment Lifecycle &amp; Webhook Health (Read-Only)</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-500/10 border border-slate-500/20">
                    {operationalHealth?.overallStatus || "NOT VERIFIED"}
                  </span>
                </div>
                <p className="text-slate-500 dark:text-[#92adc9]/80">
                  Stuck Pending: <strong>{operationalHealth?.stuckPendingCount ?? "Unavailable"}</strong> • Missing Webhooks: <strong>{operationalHealth?.missingWebhookCount ?? "Unavailable"}</strong> • Uncertain Outcomes: <strong>{operationalHealth?.uncertainPaymentsCount ?? "Unavailable"}</strong> • Open Alerts: <strong>{operationalHealth?.openAlertsCount ?? "Unavailable"}</strong>
                </p>
              </div>
              <a
                href="/admin/financial-operations?tab=lifecycle"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 font-bold text-slate-700 dark:text-white w-max"
              >
                Open Financial Ops Recovery View
              </a>
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4 bg-white/45 dark:bg-[#111a22]/55 p-3 rounded-2xl border border-slate-200/50 dark:border-slate-800/60 backdrop-blur-md">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative border border-slate-200/50 dark:border-slate-800/80 bg-slate-500/5 px-3 py-1.5 pl-9 rounded-xl text-xs">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                  <input
                    type="text"
                    value={paySearch}
                    onChange={e => { setPaySearch(e.target.value); setPayPage(1); }}
                    placeholder="Search transactions..."
                    className="bg-transparent border-0 focus:outline-none focus:ring-0 text-slate-900 dark:text-white placeholder-slate-400 w-64"
                  />
                </div>
                <select
                  value={payFilterStatus}
                  onChange={e => { setPayFilterStatus(e.target.value); setPayPage(1); }}
                  className="bg-slate-500/5 dark:bg-[#16202c] border border-slate-200/50 dark:border-slate-800/80 px-3 py-1.5 rounded-xl text-xs text-slate-700 dark:text-[#92adc9] focus:outline-none cursor-pointer hover:bg-slate-500/10 transition"
                >
                  <option value="">All Statuses</option>
                  <option value="success">Success</option>
                  <option value="failed">Failed</option>
                  <option value="pending">Pending</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>
            </div>

            {/* Transactions Table */}
            <div className="overflow-x-auto border border-slate-200/50 dark:border-slate-800/80 rounded-2xl bg-white dark:bg-[#111a22] premium-scrollbar">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 border-collapse">
                <thead className="bg-slate-555/5 dark:bg-[#16202c]">
                  <tr>
                    <th onClick={() => { setPaySortBy("transaction_id"); setPaySortOrder(paySortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Payment ID {paySortBy === "transaction_id" && (paySortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">Invoice</th>
                    <th onClick={() => { setPaySortBy("full_name"); setPaySortOrder(paySortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      User {paySortBy === "full_name" && (paySortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">Plan</th>
                    <th onClick={() => { setPaySortBy("duration_type"); setPaySortOrder(paySortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Duration {paySortBy === "duration_type" && (paySortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">Coupon</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">Discount</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">GST</th>
                    <th onClick={() => { setPaySortBy("amount"); setPaySortOrder(paySortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Final Amount {paySortBy === "amount" && (paySortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th onClick={() => { setPaySortBy("payment_method"); setPaySortOrder(paySortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Method {paySortBy === "payment_method" && (paySortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">Gateway</th>
                    <th onClick={() => { setPaySortBy("status"); setPaySortOrder(paySortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Status {paySortBy === "status" && (paySortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th onClick={() => { setPaySortBy("created_date"); setPaySortOrder(paySortOrder === "ASC" ? "DESC" : "ASC"); }} className="px-4 py-3 text-left text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition select-none">
                      Paid Date {paySortBy === "created_date" && (paySortOrder === "ASC" ? "▲" : "▼")}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-bold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-wider select-none">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {paginatedPayments.length === 0 ? (
                    <tr>
                      <td colSpan={14} className="px-4 py-8 text-center text-xs text-slate-400 dark:text-[#92adc9]/60">
                        No payment history records found.
                      </td>
                    </tr>
                  ) : (
                    paginatedPayments.map(p => (
                      <tr key={p.id} className="hover:bg-indigo-500/[0.02] dark:hover:bg-indigo-500/[0.03] odd:bg-slate-500/[0.01] even:bg-slate-500/[0.04] transition duration-200 text-xs">
                        <td className="px-4 py-3 font-bold text-slate-800 dark:text-white">
                          <span className="font-mono text-[10px] bg-slate-500/5 px-2 py-0.5 rounded border border-slate-200/5 select-all">{p.transaction_id}</span>
                        </td>
                        <td className="px-4 py-3 text-indigo-650 dark:text-indigo-400 font-bold cursor-pointer hover:underline" onClick={() => handleDownloadInvoice(String(p.invoice_record_id || p.invoice_id))}>
                          {p.invoice_id || "None"}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <span className="font-extrabold text-slate-800 dark:text-white">{p.full_name}</span>
                            <span className="text-[10px] text-slate-455 mt-0.5">{p.email}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-850 dark:text-slate-200">{p.plan_name}</td>
                        <td className="px-4 py-3 font-semibold text-slate-550 dark:text-[#92adc9]/85">{formatDurationType(p.duration_type)}</td>
                        <td className="px-4 py-3 font-extrabold text-indigo-600 dark:text-indigo-400">
                          {p.coupon_used !== "None" ? (
                            <span className="px-2 py-0.5 bg-indigo-500/10 rounded-md text-[10px] border border-indigo-500/10 uppercase tracking-wide">{p.coupon_used}</span>
                          ) : (
                            <span className="text-slate-400 font-medium">None</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-rose-500 font-semibold">
                          {p.discount_amount > 0 ? (
                            <span>-₹{p.discount_amount.toFixed(2)}</span>
                          ) : (
                            <span className="text-slate-400">₹0.00</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400 font-semibold">₹{p.gst.toFixed(2)}</td>
                        <td className="px-4 py-3 font-black text-slate-900 dark:text-white text-sm">₹{p.amount.toFixed(2)}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                            p.payment_method === "upi" ? "bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/10" :
                            p.payment_method === "card" ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/10" :
                            "bg-amber-500/10 text-amber-600 dark:text-amber-455 border border-amber-500/10"
                          }`}>
                            {p.payment_method}
                          </span>
                        </td>
                        <td className="px-4 py-3 uppercase font-extrabold text-slate-500 dark:text-slate-400 tracking-wide">{p.gateway}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase flex items-center gap-1.5 w-max ${
                            p.status === "success" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" :
                            p.status === "refunded" ? "bg-amber-500/10 text-amber-600 dark:text-amber-450" : "bg-rose-500/10 text-rose-650"
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${
                              p.status === "success" ? "bg-emerald-500" :
                              p.status === "refunded" ? "bg-amber-500" : "bg-rose-500"
                            }`}></span>
                            <span>{p.status}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-455 dark:text-slate-500 font-semibold">{p.created_date}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2 text-slate-455">
                            <button onClick={() => handleDownloadInvoice(String(p.invoice_record_id || p.invoice_id))} title="Download Invoice" className="p-1.5 hover:text-indigo-655 hover:bg-slate-500/10 rounded-lg transition cursor-pointer">
                              <Download className="w-4 h-4" />
                            </button>
                            {p.status === "success" && (
                              <button onClick={() => handleTriggerRefund(p.invoice_id, p.amount)} title="Issue Refund" className="p-1.5 hover:text-rose-550 hover:bg-rose-550/10 rounded-lg transition cursor-pointer">
                                <CreditCard className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Payments Paging Footer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 bg-slate-500/5 border border-slate-200/50 dark:border-slate-800/80 rounded-2xl text-xs text-slate-500 dark:text-slate-400 font-semibold shadow-xs">
              <div>
                Showing <span className="font-extrabold text-slate-800 dark:text-white">{sortedAndFilteredPayments.length === 0 ? 0 : (payPage - 1) * payLimit + 1}</span> to{" "}
                <span className="font-extrabold text-slate-800 dark:text-white">{Math.min(payPage * payLimit, sortedAndFilteredPayments.length)}</span> of{" "}
                <span className="font-extrabold text-slate-800 dark:text-white">{sortedAndFilteredPayments.length}</span> entries
              </div>
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <select
                  value={payLimit}
                  onChange={e => { setPayLimit(parseInt(e.target.value)); setPayPage(1); }}
                  className="bg-white dark:bg-[#111a22] border border-slate-200 dark:border-slate-800 rounded px-2.5 py-1 text-xs text-slate-700 dark:text-white focus:outline-none cursor-pointer"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                </select>
              </div>
              <div className="flex items-center gap-1">
                <button disabled={payPage <= 1} onClick={() => setPayPage(1)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button disabled={payPage <= 1} onClick={() => setPayPage(payPage - 1)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 py-1 bg-white dark:bg-[#111a22] border border-slate-200 dark:border-slate-800 rounded-lg">Page {payPage} of {payTotalPages}</span>
                <button disabled={payPage >= payTotalPages} onClick={() => setPayPage(payPage + 1)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button disabled={payPage >= payTotalPages} onClick={() => setPayPage(payTotalPages)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 6. SUBSCRIPTION SETTINGS TAB */}
        {activeTab === "subscription-settings" && (
          <form onSubmit={handleSaveSettings} className="space-y-6 animate-fade-in-sub">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Global Configurations */}
              <div className="glass-card-premium rounded-3xl p-6 space-y-4 hover:shadow-lg transition-all duration-300">
                <div className="border-b border-slate-200/10 pb-3 flex items-center gap-2">
                  <div className="p-2 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl">
                    <Settings className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">Global Configuration</h3>
                </div>
 
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-bold text-slate-800 dark:text-[#92adc9]">Enable Subscription System</label>
                      <p className="text-[10px] text-slate-400 mt-0.5">Toggle the premium subscription system on or off platform-wide.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSettings({ ...settings, enable_subscription_system: !settings.enable_subscription_system })}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        settings.enable_subscription_system ? "bg-indigo-650" : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          settings.enable_subscription_system ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
 
                  <div className="flex items-center justify-between border-t border-slate-200/5 pt-3">
                    <div>
                      <label className="text-xs font-bold text-slate-800 dark:text-[#92adc9]">Allow Trial Plans</label>
                      <p className="text-[10px] text-slate-400 mt-0.5">Let users try specific plans for a limited period.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSettings({ ...settings, allow_trial_plans: !settings.allow_trial_plans })}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        settings.allow_trial_plans ? "bg-indigo-650" : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          settings.allow_trial_plans ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
 
                  <div className="flex items-center justify-between border-t border-slate-200/5 pt-3">
                    <div>
                      <label className="text-xs font-bold text-slate-800 dark:text-[#92adc9]">Auto Renewal</label>
                      <p className="text-[10px] text-slate-400 mt-0.5">Enable automatic billing cycle attempts for recurring packages.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSettings({ ...settings, auto_renewal: !settings.auto_renewal })}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        settings.auto_renewal ? "bg-indigo-650" : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          settings.auto_renewal ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
 
                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-200/10">
                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1.5">Grace Period (Days)</label>
                      <input
                        type="number"
                        value={settings.grace_period}
                        onChange={e => setSettings({ ...settings, grace_period: parseInt(e.target.value) || 0 })}
                        className="bg-slate-500/5 border border-slate-200/30 dark:border-slate-800/80 px-3.5 py-2 rounded-xl text-xs w-full text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1.5">Global GST Rate (%)</label>
                      <input
                        type="number"
                        value={settings.gst}
                        onChange={e => setSettings({ ...settings, gst: parseInt(e.target.value) || 0 })}
                        className="bg-slate-500/5 border border-slate-200/30 dark:border-slate-800/80 px-3.5 py-2 rounded-xl text-xs w-full text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1.5">Default Currency</label>
                      <select
                        value={settings.currency}
                        onChange={e => setSettings({ ...settings, currency: e.target.value })}
                        className="bg-slate-500/5 border border-slate-200/30 dark:border-slate-800/80 px-3 py-2 rounded-xl text-xs w-full text-slate-700 dark:text-[#92adc9] focus:outline-none cursor-pointer hover:bg-slate-500/10 transition"
                      >
                        <option value="INR">INR (₹)</option>
                        <option value="USD">USD ($)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1.5">Invoice Number Prefix</label>
                      <input
                        type="text"
                        value={settings.invoice_prefix}
                        onChange={e => setSettings({ ...settings, invoice_prefix: e.target.value })}
                        className="bg-slate-500/5 border border-slate-200/30 dark:border-slate-800/80 px-3.5 py-2 rounded-xl text-xs w-full text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment Gateway Configurations */}
              <div className="glass-card-premium rounded-3xl p-6 space-y-4 hover:shadow-lg transition-all duration-300">
                <div className="border-b border-slate-200/10 pb-3 flex items-center gap-2">
                  <div className="p-2 bg-indigo-500/10 text-indigo-660 dark:text-indigo-400 rounded-xl">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">Razorpay Gateway</h3>
                </div>
 
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-bold text-slate-800 dark:text-[#92adc9]">Enable Razorpay Integration</label>
                      <p className="text-[10px] text-slate-400 mt-0.5">Allow online payments through Razorpay gateway checkout.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSettings({ ...settings, razorpay_enabled: !settings.razorpay_enabled })}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        settings.razorpay_enabled ? "bg-indigo-650" : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          settings.razorpay_enabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
 
                  <div className="space-y-3.5 border-t border-slate-200/5 pt-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1.5">Gateway Mode</label>
                      <select
                        value={settings.razorpay_mode}
                        onChange={e => setSettings({ ...settings, razorpay_mode: e.target.value })}
                        className="bg-slate-500/5 border border-slate-200/30 dark:border-slate-800/80 px-3 py-2 rounded-xl text-xs w-full text-slate-700 dark:text-[#92adc9] focus:outline-none cursor-pointer hover:bg-slate-500/10 transition"
                      >
                        <option value="test">Test Mode (Sandbox)</option>
                        <option value="live">Live Production Mode</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1.5">Razorpay Key ID</label>
                      <input
                        type="text"
                        value={settings.razorpay_key_id}
                        onChange={e => setSettings({ ...settings, razorpay_key_id: e.target.value })}
                        className="bg-slate-500/5 border border-slate-200/30 dark:border-slate-800/80 px-3.5 py-2 rounded-xl text-xs w-full text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1.5">Razorpay Key Secret</label>
                      <input
                        type="password"
                        value={settings.razorpay_key_secret}
                        onChange={e => setSettings({ ...settings, razorpay_key_secret: e.target.value })}
                        className="bg-slate-500/5 border border-slate-200/30 dark:border-slate-800/80 px-3.5 py-2 rounded-xl text-xs w-full text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1.5">Webhook Signing Secret</label>
                      <input
                        type="text"
                        value={settings.razorpay_webhook_secret}
                        onChange={e => setSettings({ ...settings, razorpay_webhook_secret: e.target.value })}
                        className="bg-slate-500/5 border border-slate-200/30 dark:border-slate-800/80 px-3.5 py-2 rounded-xl text-xs w-full text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="bg-gradient-to-tr from-indigo-500 to-indigo-650 hover:brightness-110 text-white font-bold text-xs px-6 py-3 rounded-xl transition shadow-lg shadow-indigo-500/10 cursor-pointer"
              >
                Save Configurations
              </button>
            </div>
          </form>
        )}
      </div>

      {/* ==========================================
            PLAN CREATION/EDITING WIZARD MODAL
      ========================================== */}
      {showWizard && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          {/* Backdrop overlay */}
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs" onClick={() => setShowWizard(false)}></div>

          <div className="flex min-h-screen items-center justify-center p-4 md:p-6">
            {/* Box Container */}
            <div className="relative bg-white dark:bg-[#0d1620] w-full max-w-[1100px] max-h-[90vh] md:max-h-[85vh] rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-2xl overflow-hidden flex flex-col lg:flex-row transition-all duration-300">
              
              {/* LEFT FORM BLOCK (60% width) */}
              <div className="flex-1 p-6 md:p-8 flex flex-col min-h-0 max-h-full overflow-hidden">
                
                {/* Header title */}
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-5">
                  <div>
                    <h2 className="text-lg font-black text-slate-855 dark:text-white tracking-tight flex items-center gap-2">
                      <SlidersHorizontal className="w-5 h-5 text-indigo-500" />
                      <span>{wizardPlanId ? "Edit Subscription Plan" : "Create Subscription Plan"}</span>
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">Configure study permissions, dynamic visibility bounds, and custom pricing templates.</p>
                  </div>
                  <button onClick={() => setShowWizard(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white transition">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Steps indicator */}
                <div className="grid grid-cols-5 gap-2 border-b border-slate-100 dark:border-slate-800 pb-4 mb-6 text-[10px] font-bold text-slate-400 select-none">
                  {[
                    { step: 1, label: "General" },
                    { step: 2, label: "Visibility" },
                    { step: 3, label: "Pricing" },
                    { step: 4, label: "Privileges" },
                    { step: 5, label: "Review" }
                  ].map(item => (
                    <div key={item.step} className={`flex items-center gap-1.5 ${wizardStep === item.step ? "text-indigo-600 dark:text-indigo-400 font-black" : wizardStep > item.step ? "text-emerald-500" : ""}`}>
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] border ${
                        wizardStep === item.step ? "border-indigo-600 bg-indigo-600 text-white" :
                        wizardStep > item.step ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 text-slate-400"
                      }`}>
                        {item.step}
                      </span>
                      <span className="hidden sm:inline">{item.label}</span>
                    </div>
                  ))}
                </div>

                {/* Steps Scroll Area */}
                <div className="flex-1 overflow-y-auto pr-1 space-y-4 no-scrollbar">
                  
                  {/* STEP 1: General Parameters */}
                  {wizardStep === 1 && (
                    <div className="space-y-4 animate-fade-in-sub">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Plan Name *</label>
                        <input
                          type="text"
                          value={wizName}
                          onChange={e => setWizName(e.target.value)}
                          placeholder="e.g., Premium Pro Study"
                          className="bg-slate-50 dark:bg-[#16202c] border border-slate-200 dark:border-slate-850 px-3 py-2 rounded-lg text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Tag Badge (Optional)</label>
                        <input
                          type="text"
                          value={wizBadge}
                          onChange={e => setWizBadge(e.target.value)}
                          placeholder="e.g., POPULAR, NEW, BEST VALUE"
                          className="bg-slate-50 dark:bg-[#16202c] border border-slate-200 dark:border-slate-850 px-3 py-2 rounded-lg text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Description *</label>
                        <textarea
                          value={wizDesc}
                          onChange={e => setWizDesc(e.target.value)}
                          placeholder="Summary of study scopes granted in this plan..."
                          rows={3}
                          className="bg-slate-50 dark:bg-[#16202c] border border-slate-200 dark:border-slate-850 px-3 py-2 rounded-lg text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Display Order</label>
                          <input
                            type="number"
                            value={wizOrder}
                            onChange={e => setWizOrder(parseInt(e.target.value) || 1)}
                            className="bg-slate-50 dark:bg-[#16202c] border border-slate-200 dark:border-slate-850 px-3 py-2 rounded-lg text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Accent Brand Color</label>
                          <div className="flex gap-2 items-center">
                            <input
                              type="color"
                              value={wizColor}
                              onChange={e => setWizColor(e.target.value)}
                              className="bg-transparent border-0 w-8 h-8 rounded-full cursor-pointer p-0"
                            />
                            <input
                              type="text"
                              value={wizColor}
                              onChange={e => setWizColor(e.target.value)}
                              className="bg-slate-50 dark:bg-[#16202c] border border-slate-200 dark:border-slate-850 px-2 py-1.5 rounded-lg text-xs w-28 text-slate-900 dark:text-white focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-6 pt-2 select-none">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={wizPopular}
                            onChange={e => setWizPopular(e.target.checked)}
                            className="rounded text-indigo-650 focus:ring-indigo-500 bg-slate-100 dark:bg-[#16202c] border-slate-200 dark:border-slate-800"
                          />
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Mark as Popular</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={wizRecommended}
                            onChange={e => setWizRecommended(e.target.checked)}
                            className="rounded text-indigo-650 focus:ring-indigo-500 bg-slate-100 dark:bg-[#16202c] border-slate-200 dark:border-slate-800"
                          />
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Mark as Recommended</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* STEP 2: Portal Visibility Configuration */}
                  {wizardStep === 2 && (
                    <div className="space-y-4 animate-fade-in-sub">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1.5">Visibility Type Target</label>
                        <select
                          value={wizVisibility}
                          onChange={e => setWizVisibility(e.target.value as any)}
                          className="bg-slate-50 dark:bg-[#16202c] border border-slate-200 dark:border-slate-850 px-3 py-2 rounded-lg text-xs w-full text-slate-700 dark:text-[#92adc9] focus:outline-none cursor-pointer"
                        >
                          <option value="both">Both Portals (Student & Aspirant)</option>
                          <option value="student">Student Portal Only</option>
                          <option value="aspirant">Aspirant Portal Only</option>
                        </select>
                      </div>

                      {/* Student Portal Options */}
                      {wizVisibility === "student" && (
                        <div className="p-4 border border-slate-200 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#121c26] rounded-xl space-y-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Education Category Group</label>
                            <select
                              value={wizEduType}
                              onChange={e => setWizEduType(e.target.value)}
                              className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-3 py-2 rounded-lg text-xs w-full text-slate-700 dark:text-[#92adc9] focus:outline-none cursor-pointer"
                            >
                              <option value="primary">Primary Level Classes (Class 1-4)</option>
                              <option value="madhyamik">Madhyamik Level Classes (Class 5-10)</option>
                              <option value="higher_secondary">Higher Secondary Level Classes (Class 11-12)</option>
                              <option value="school">All School (Class 1-12)</option>
                              <option value="college">College Degree / Honors</option>
                              <option value="university">University Postgraduate / Research</option>
                            </select>
                          </div>

                          {(wizEduType === "primary" || wizEduType === "madhyamik" || wizEduType === "higher_secondary") && (
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Class Range boundary (From)</label>
                                <input
                                  type="number"
                                  value={wizClassFrom}
                                  onChange={e => setWizClassFrom(parseInt(e.target.value) || 1)}
                                  className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-3 py-2 rounded-lg text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Class Range boundary (To)</label>
                                <input
                                  type="number"
                                  value={wizClassTo}
                                  onChange={e => setWizClassTo(parseInt(e.target.value) || 1)}
                                  className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-3 py-2 rounded-lg text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                                />
                              </div>
                            </div>
                          )}

                          {wizEduType === "school" && (
                            <div>
                              <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Target School Class Bounds</label>
                              <input
                                type="text"
                                value={wizSchoolClass}
                                onChange={e => setWizSchoolClass(e.target.value)}
                                placeholder="e.g. 1-12 or 5-9"
                                className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-3 py-2 rounded-lg text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                              />
                            </div>
                          )}

                          {wizEduType === "college" && (
                            <div>
                              <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Semester Selection</label>
                              <input
                                type="text"
                                value={wizCollegeSem}
                                onChange={e => setWizCollegeSem(e.target.value)}
                                placeholder="e.g., Sem 1, Sem 4"
                                className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-3 py-2 rounded-lg text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                              />
                            </div>
                          )}

                          {wizEduType === "university" && (
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Department</label>
                                <input
                                  type="text"
                                  value={wizUnivDept}
                                  onChange={e => setWizUnivDept(e.target.value)}
                                  placeholder="e.g. Physics, Law"
                                  className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-3 py-2 rounded-lg text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Semester</label>
                                <input
                                  type="text"
                                  value={wizUnivSem}
                                  onChange={e => setWizUnivSem(e.target.value)}
                                  placeholder="e.g. Semester 2"
                                  className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-3 py-2 rounded-lg text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Aspirant Portal Options */}
                      {wizVisibility === "aspirant" && (
                        <div className="p-4 border border-slate-200 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#121c26] rounded-xl space-y-3">
                          <label className="block text-xs font-bold text-slate-800 dark:text-[#92adc9] mb-1">Select Targets (At least one)</label>
                          <div className="grid grid-cols-2 gap-2 select-none">
                            {["JEE", "NEET", "WBJEE", "UPSC", "SSC", "Banking"].map(exam => {
                              const checked = wizExamCategories.includes(exam);
                              return (
                                <label key={exam} className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 dark:text-slate-300">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={e => {
                                      if (e.target.checked) {
                                        setWizExamCategories([...wizExamCategories, exam]);
                                      } else {
                                        setWizExamCategories(wizExamCategories.filter(x => x !== exam));
                                      }
                                    }}
                                    className="rounded text-indigo-650 focus:ring-indigo-500 bg-white dark:bg-[#16202c] border-slate-250 dark:border-slate-800 cursor-pointer"
                                  />
                                  <span>{exam} Examination</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* STEP 3: Pricing and Duration rows */}
                  {wizardStep === 3 && (
                    <div className="space-y-4 animate-fade-in-sub pr-1">
                      <p className="text-[10px] text-slate-400">Configure parameters for each duration tier. Enable at least one.</p>
                      
                      {["1m", "3m", "6m", "12m", "lifetime"].map(dur => {
                        const durData = wizDurations[dur];
                        const label = dur === "1m" ? "1 Month Package" : dur === "3m" ? "3 Months Package" : dur === "6m" ? "6 Months Package" : dur === "12m" ? "12 Months Package" : "Lifetime Duration Package";

                        return (
                          <div key={dur} className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/50 dark:bg-[#121c26] space-y-3">
                            <label className="flex items-center gap-2 font-bold text-xs text-slate-850 dark:text-[#92adc9] cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={durData.enabled}
                                onChange={e => {
                                  setWizDurations({
                                    ...wizDurations,
                                    [dur]: { ...durData, enabled: e.target.checked }
                                  });
                                }}
                                className="rounded text-indigo-650 focus:ring-indigo-500 bg-white dark:bg-[#16202c] border-slate-250 dark:border-slate-800 cursor-pointer"
                              />
                              <span>{label}</span>
                            </label>

                            {durData.enabled && (
                              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800/40 animate-fade-in-sub">
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                  <div>
                                    <label className="block text-[10px] text-slate-400 mb-0.5 font-bold">Original Price (₹)</label>
                                    <input
                                      type="number"
                                      value={durData.original}
                                      onChange={e => {
                                        setWizDurations({
                                          ...wizDurations,
                                          [dur]: { ...durData, original: e.target.value }
                                        });
                                      }}
                                      className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-2 py-1 rounded text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-400 mb-0.5 font-bold">Offer Price (₹)</label>
                                    <input
                                      type="number"
                                      value={durData.discount}
                                      onChange={e => {
                                        setWizDurations({
                                          ...wizDurations,
                                          [dur]: { ...durData, discount: e.target.value }
                                        });
                                      }}
                                      className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-2 py-1 rounded text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-400 mb-0.5 font-bold">GST Option</label>
                                    <select
                                      value={durData.gstIncluded ? "1" : "0"}
                                      onChange={e => {
                                        setWizDurations({
                                          ...wizDurations,
                                          [dur]: { ...durData, gstIncluded: e.target.value === "1" }
                                        });
                                      }}
                                      className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-2 py-1 rounded text-xs w-full text-slate-700 dark:text-white focus:outline-none cursor-pointer"
                                    >
                                      <option value="1">Inclusive</option>
                                      <option value="0">Exclusive</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-400 mb-0.5 font-bold">GST % (System)</label>
                                    <input
                                      type="number"
                                      value={Number(settings.gst || 18)}
                                      readOnly
                                      title="GST rate is set globally in Subscription Settings"
                                      className="bg-slate-100 dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-2 py-1 rounded text-xs w-full text-slate-500 dark:text-slate-500 focus:outline-none cursor-not-allowed"
                                    />
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
                                  <div>
                                    <label className="block text-[10px] text-slate-400 mb-0.5 font-bold">Razorpay Plan ID (Required for auto-renewal)</label>
                                    <input
                                      type="text"
                                      value={durData.razorpayPlanId}
                                      onChange={e => {
                                        setWizDurations({
                                          ...wizDurations,
                                          [dur]: { ...durData, razorpayPlanId: e.target.value }
                                        });
                                      }}
                                      placeholder="e.g. plan_N9m8L7k6J5h4"
                                      className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-2 py-1 rounded text-xs w-full text-slate-900 dark:text-white focus:outline-none"
                                    />
                                  </div>
                                </div>

                                <div className="flex gap-4 pt-1 text-[10px] font-bold text-slate-700 dark:text-slate-350 select-none">
                                  <label className="flex items-center gap-1.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={durData.best}
                                      onChange={e => {
                                        setWizDurations({
                                          ...wizDurations,
                                          [dur]: { ...durData, best: e.target.checked }
                                        });
                                      }}
                                      className="rounded text-indigo-650 focus:ring-indigo-500"
                                    />
                                    <span>Best Value Badge</span>
                                  </label>
                                  <label className="flex items-center gap-1.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={durData.popular}
                                      onChange={e => {
                                        setWizDurations({
                                          ...wizDurations,
                                          [dur]: { ...durData, popular: e.target.checked }
                                        });
                                      }}
                                      className="rounded text-indigo-650 focus:ring-indigo-500"
                                    />
                                    <span>Popular Badge</span>
                                  </label>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Allowed Coupons */}
                      <div className="border-t border-slate-200 dark:border-slate-800/60 pt-4 mt-4 space-y-2">
                        <label className="block text-xs font-bold text-slate-850 dark:text-[#92adc9]">Allowed Coupons</label>
                        <p className="text-[10px] text-slate-450 dark:text-[#92adc9]/60">Select which coupons are valid for this plan. Hold Ctrl (Cmd) to select multiple coupons. If none are selected, all coupons are forbidden.</p>
                        <select
                          multiple
                          value={wizAllowedCoupons}
                          onChange={e => {
                            const options = Array.from(e.target.selectedOptions).map(o => o.value);
                            setWizAllowedCoupons(options);
                          }}
                          className="bg-slate-50 dark:bg-[#16202c] border border-slate-200 dark:border-slate-850 px-3 py-2 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none w-full min-h-[90px] cursor-pointer no-scrollbar"
                        >
                          {availableCouponsList.map((c: any) => (
                            <option key={typeof c === "string" ? c : c.id || c.code} value={typeof c === "string" ? c : c.code || c.id} className="p-1 rounded-sm">
                              {typeof c === "string" ? c : `${c.code || c.name} (${c.discount_value}${c.discount_type === "percentage" ? "%" : " flat"} off)`}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* STEP 4: Features / Privileges Prioritization */}
                  {wizardStep === 4 && (
                    <div className="space-y-4 animate-fade-in-sub pr-1">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-1">
                        <p className="text-[10px] text-slate-455">Select features to grant, and drag to prioritize rendering orders.</p>
                        <span className="bg-indigo-500/10 text-indigo-500 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-indigo-500/20">
                          {wizSelectedFeatures.length} of {wizFeatures.length} Selected
                        </span>
                      </div>

                      {/* Filters */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="sm:col-span-2 relative">
                          <Search className="w-4 h-4 text-slate-455 absolute left-2.5 top-2" />
                          <input
                            type="text"
                            value={featureSearch}
                            onChange={e => setFeatureSearch(e.target.value)}
                            placeholder="Search features..."
                            className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 pl-8 pr-3 py-1.5 rounded-lg text-xs w-full text-slate-900 dark:text-white focus:outline-none focus:border-indigo-650"
                          />
                        </div>
                        <select
                          value={featureCatFilter}
                          onChange={e => setFeatureCatFilter(e.target.value)}
                          className="bg-white dark:bg-[#16202c] border border-slate-250 dark:border-slate-800 px-2 py-1.5 rounded-lg text-xs text-slate-705 dark:text-[#92adc9] focus:outline-none focus:border-indigo-650 cursor-pointer"
                        >
                          <option value="all">All Categories</option>
                          <option value="core">Core Privileges</option>
                          <option value="analytics">Advanced Analytics</option>
                          <option value="premium">Premium Styling</option>
                          <option value="access">Priority & Access</option>
                        </select>
                      </div>

                      {/* Drag & Drop Wrapper */}
                      <div className="space-y-2 border border-slate-200 dark:border-slate-855 p-4 rounded-xl max-h-[300px] overflow-y-auto no-scrollbar">
                        {wizFeatures
                          .filter(f => {
                            const query = featureSearch.toLowerCase().trim();
                            const matchesQuery = f.name.toLowerCase().includes(query) || f.desc.toLowerCase().includes(query);
                            const matchesCat = featureCatFilter === "all" || f.category === featureCatFilter;
                            return matchesQuery && matchesCat;
                          })
                          .map(f => {
                            const isChecked = wizSelectedFeatures.includes(f.id);
                            return (
                              <div
                                key={f.id}
                                draggable
                                onDragStart={() => handleDragStart(f.id)}
                                onDragOver={handleDragOver}
                                onDrop={() => handleDrop(f.id)}
                                className={`flex items-center justify-between p-2.5 rounded-xl border transition cursor-move select-none ${
                                  draggedId === f.id
                                    ? "opacity-40 border-indigo-600 bg-indigo-50/10"
                                    : "bg-slate-50 hover:bg-slate-100 dark:bg-[#121c26] dark:hover:bg-[#162432] border-slate-255 dark:border-slate-800/80"
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <span className="text-slate-400 text-xs select-none font-bold">☰</span>
                                  <label className="flex flex-col text-left cursor-pointer select-none">
                                    <span className="text-xs font-bold text-slate-855 dark:text-slate-200 flex items-center gap-1.5">
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={e => {
                                          if (e.target.checked) {
                                            setWizSelectedFeatures([...wizSelectedFeatures, f.id]);
                                          } else {
                                            setWizSelectedFeatures(wizSelectedFeatures.filter(x => x !== f.id));
                                          }
                                        }}
                                        className="rounded text-indigo-650 focus:ring-indigo-500 border-slate-300 dark:border-slate-800 mr-1.5 cursor-pointer"
                                      />
                                      {f.name}
                                    </span>
                                    <span className="text-[9px] text-slate-455 dark:text-slate-400/60 font-medium pl-6">{f.desc}</span>
                                  </label>
                                </div>
                                <span className="text-[9px] uppercase font-extrabold text-slate-455 dark:text-slate-400 bg-slate-200/50 dark:bg-slate-800 px-2 py-0.5 rounded-full select-none">
                                  {f.category}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {/* STEP 5: Review & Publish */}
                  {wizardStep === 5 && (
                    <div className="space-y-4 animate-fade-in-sub pr-1">
                      <p className="text-[10px] text-slate-455">Please review the details below before publishing.</p>
                      
                      <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 bg-slate-50/40 dark:bg-[#121b25] text-slate-855 dark:text-slate-300 text-xs font-bold">
                        <div className="grid grid-cols-2 gap-4 pb-3 border-b border-slate-200 dark:border-slate-855">
                          <div>
                            <span className="block text-[9px] text-slate-400 uppercase font-extrabold mb-1">Plan Name & Accent</span>
                            <span className="text-slate-900 dark:text-white flex items-center gap-2 text-xs">
                              <span className="w-3.5 h-3.5 rounded-full border border-slate-200 dark:border-slate-855" style={{ backgroundColor: wizColor }}></span>
                              {wizName}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[9px] text-slate-400 uppercase font-extrabold mb-1">Status & Target Visibility</span>
                            <span className="text-slate-900 dark:text-white text-xs">
                              {wizStatus.toUpperCase()} | {wizVisibility === "both" ? "Both Portals" : wizVisibility === "student" ? "Student Only" : "Aspirant Only"}
                            </span>
                          </div>
                        </div>

                        <div>
                          <span className="block text-[9px] text-slate-400 uppercase font-extrabold mb-2">Duration Pricing Summary</span>
                          <div className="space-y-2">
                            {Object.keys(wizDurations).filter(k => wizDurations[k].enabled).map(dur => {
                              const d = wizDurations[dur];
                              const orig = parseFloat(d.original) || 0;
                              const disc = parseFloat(d.discount) || 0;
                              const savingsAmt = Math.max(0, orig - disc);
                              const savingsPct = orig > 0 ? Math.round((savingsAmt / orig) * 100) : 0;
                              const sysGstPct = Number(settings.gst || 18);
                              const finalTotal = d.gstIncluded ? disc : (disc * (1 + sysGstPct / 100));

                              return (
                                <div key={dur} className="p-3 bg-white dark:bg-[#16202c] border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
                                  <div className="flex justify-between font-bold text-xs text-slate-855 dark:text-white">
                                    <span className="uppercase">{formatDurationType(dur)} Package</span>
                                    <span className="text-indigo-650 dark:text-indigo-400 font-extrabold">₹{finalTotal.toFixed(2)}</span>
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 text-[9px] text-slate-455 dark:text-slate-400 font-semibold">
                                    <span>Original: <span className="line-through">₹{orig.toFixed(0)}</span></span>
                                    <span>Offer: ₹{disc.toFixed(0)}</span>
                                    <span>Saved: ₹{savingsAmt.toFixed(0)} ({savingsPct}%)</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <span className="block text-[9px] text-slate-400 uppercase font-extrabold mb-2">Granted Privileges ({wizSelectedFeatures.length})</span>
                          <div className="flex flex-wrap gap-1.5">
                            {wizSelectedFeatures.length === 0 ? (
                              <span className="text-slate-455 italic font-semibold">No features selected</span>
                            ) : (
                              wizSelectedFeatures.map(fId => {
                                const featObj = wizFeatures.find(f => f.id === fId);
                                return (
                                  <span key={fId} className="bg-indigo-500/10 text-indigo-500 px-2.5 py-0.5 rounded-lg text-[9px] font-extrabold border border-indigo-500/20">
                                    {featObj?.name || fId}
                                  </span>
                                );
                              })
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                </div>

                {/* Modal Footer Controls */}
                <div className="flex-shrink-0 mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/60 bg-white dark:bg-[#0d1620] flex justify-between items-center select-none">
                  <button
                    type="button"
                    disabled={wizardStep === 1}
                    onClick={handleWizardPrev}
                    className="border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs px-4 py-2 rounded-lg transition disabled:opacity-50 cursor-pointer"
                  >
                    Back
                  </button>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={() => setShowWizard(false)} className="text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-[#92adc9] dark:hover:text-white transition cursor-pointer">
                      Cancel
                    </button>
                    {wizardStep === 5 && (
                      <button type="button" onClick={() => savePlan(true)} className="border border-slate-350 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs px-4 py-2 rounded-lg transition cursor-pointer">
                        Save Draft
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleWizardNext}
                      className="bg-indigo-650 hover:bg-indigo-705 text-white font-semibold text-xs px-4 py-2 rounded-lg transition cursor-pointer shadow-xs"
                    >
                      {wizardStep === 5 ? "Publish Plan" : "Next"}
                    </button>
                  </div>
                </div>

              </div>

              {/* RIGHT STICKY LIVE PREVIEW COLUMN (40% width) */}
              <div className="hidden lg:flex lg:w-[380px] flex-col min-h-0 bg-slate-50 dark:bg-[#121c27] border-l border-slate-100 dark:border-slate-800/40 p-6 max-h-full overflow-hidden">
                <div className="pb-3 flex-shrink-0">
                  <h4 className="text-[10px] font-bold text-slate-400 dark:text-[#92adc9]/60 uppercase tracking-widest">Live Card Preview</h4>
                </div>

                <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col items-center justify-start py-4">
                  {/* Interactive Card */}
                  <div
                    className="w-full max-w-[300px] rounded-3xl p-5 border shadow-xl relative overflow-hidden transition-all duration-300 bg-white dark:bg-[#0f172a]"
                    style={{ borderColor: wizColor || "#e2e8f0" }}
                  >
                    <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none"></div>
                    
                    <div className="absolute top-4 right-4 flex flex-col gap-1 items-end select-none">
                      {wizPopular && <span className="bg-indigo-650 text-white font-extrabold text-[8px] px-2 py-0.5 rounded-full uppercase tracking-wider">Popular</span>}
                      {wizRecommended && <span className="bg-purple-600 text-white font-extrabold text-[8px] px-2 py-0.5 rounded-full uppercase tracking-wider">Recommended</span>}
                      {wizBadge && <span className="bg-amber-500 text-slate-900 font-extrabold text-[8px] px-2 py-0.5 rounded-full uppercase tracking-wider">{wizBadge}</span>}
                    </div>

                    <div className="mb-4">
                      <h3 className="text-[10px] font-extrabold text-slate-400 dark:text-[#92adc9] uppercase tracking-wider">
                        {wizVisibility === "student" ? `${wizEduType.replace(/_/g, " ")} plan` : wizVisibility === "aspirant" ? "aspirant plan" : "all-in-one plan"}
                      </h3>
                      <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1 tracking-tight">{wizName || "Premium Pro"}</h2>
                      <p className="text-[10px] text-slate-500 mt-1 line-clamp-2 min-h-[30px]">{wizDesc || "Access study mock exams and configurations."}</p>
                    </div>

                    {/* Duration tabs */}
                    <div className="relative p-1 bg-slate-100 dark:bg-slate-950 rounded-full border border-slate-200 dark:border-slate-850 flex items-center justify-between mt-3 mb-4 w-full select-none">
                      {Object.keys(wizDurations).filter(k => wizDurations[k].enabled).length === 0 ? (
                        <div className="text-[9px] text-slate-400 py-1 w-full text-center">No durations enabled</div>
                      ) : (
                        Object.keys(wizDurations)
                          .filter(k => wizDurations[k].enabled)
                          .map(dur => (
                            <button
                              key={dur}
                              onClick={() => setSelectedPreviewDur(dur as any)}
                              className={`flex-1 text-center py-1 text-[9px] font-extrabold rounded-full transition-all duration-300 cursor-pointer ${
                                selectedPreviewDur === dur
                                  ? "bg-gradient-to-r from-indigo-650 to-purple-650 text-white font-extrabold shadow-sm"
                                  : "text-slate-500 dark:text-slate-400 hover:text-indigo-655"
                              }`}
                            >
                              {dur === "1m" ? "1M" : dur === "3m" ? "3M" : dur === "6m" ? "6M" : dur === "12m" ? "12M" : "Life"}
                            </button>
                          ))
                      )}
                    </div>

                    {/* Price Block */}
                    <div className="mb-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                      {previewPricingInfo ? (
                        <div>
                          <div className="flex items-baseline gap-1">
                            <span className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                              ₹{Math.round(previewPricingInfo.payableTotal)}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-400">
                              {selectedPreviewDur === "1m" ? "/ month" : selectedPreviewDur === "3m" ? "/ 3 months" : selectedPreviewDur === "6m" ? "/ 6 months" : selectedPreviewDur === "12m" ? "/ year" : " / lifetime"}
                            </span>
                            {previewPricingInfo.fullOriginalPayable > previewPricingInfo.payableTotal && (
                              <span className="text-xs text-slate-400 line-through font-semibold ml-2">
                                ₹{Math.round(previewPricingInfo.fullOriginalPayable)}
                              </span>
                            )}
                          </div>
                          
                          <div className="flex items-center justify-between mt-2 font-semibold">
                            <p className="text-[9px] text-slate-400">
                              {wizDurations[selectedPreviewDur!].gstIncluded ? "Including GST" : `Excl. GST (${Number(settings.gst || 18)}%)`}
                            </p>
                            {previewPricingInfo.discountPct > 0 && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                                Save {previewPricingInfo.discountPct}%
                              </span>
                            )}
                          </div>

                          {/* Price breakdown toggle */}
                          <div className="mt-3">
                            <button
                              type="button"
                              onClick={() => setShowPriceBreakdown(!showPriceBreakdown)}
                              className="text-[9px] font-bold text-indigo-650 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Receipt className="w-3 h-3" />
                              <span>View Price Breakdown</span>
                            </button>

                            {showPriceBreakdown && (
                              <div className="mt-2.5 p-3.5 bg-slate-500/5 dark:bg-slate-950/60 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800/80 text-[10px] text-slate-550 dark:text-slate-400 space-y-2 font-mono relative overflow-hidden transition-all duration-300">
                                {/* Visual receipt notch cutouts */}
                                <div className="absolute -left-1 top-1/2 w-2 h-2 rounded-full bg-slate-100 dark:bg-[#121c27]"></div>
                                <div className="absolute -right-1 top-1/2 w-2 h-2 rounded-full bg-slate-100 dark:bg-[#121c27]"></div>
                                
                                <div className="flex justify-between">
                                  <span>BASE CHARGE:</span>
                                  <span className="text-slate-800 dark:text-slate-200">₹{previewPricingInfo.baseVal.toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span>GST ({Number(settings.gst || 18)}%):</span>
                                  <span className="text-slate-800 dark:text-slate-200">₹{previewPricingInfo.gstVal.toFixed(2)}</span>
                                </div>
                                {previewPricingInfo.discountPct > 0 && (
                                  <div className="flex justify-between text-emerald-650 dark:text-emerald-400 font-bold">
                                    <span>DISCOUNT:</span>
                                    <span>-₹{((parseFloat(wizDurations[selectedPreviewDur!].original) - parseFloat(wizDurations[selectedPreviewDur!].discount)) || 0).toFixed(2)}</span>
                                  </div>
                                )}
                                <div className="border-t border-dashed border-slate-350 dark:border-slate-800 pt-2 flex justify-between font-black text-[11px] text-slate-905 dark:text-white">
                                  <span>TOTAL PAYABLE:</span>
                                  <span>₹{previewPricingInfo.payableTotal.toFixed(2)}</span>
                                </div>
                                
                                {/* Sub-barcode mockup */}
                                <div className="pt-2 text-center select-none opacity-40 hover:opacity-60 transition duration-300 border-t border-slate-200/5 mt-1">
                                  <div className="inline-flex gap-[2px] h-3.5 w-full bg-slate-400 dark:bg-slate-700 opacity-60">
                                    <span className="w-1 bg-black dark:bg-white h-full"></span>
                                    <span className="w-0.5 bg-black dark:bg-white h-full"></span>
                                    <span className="w-1.5 bg-black dark:bg-white h-full"></span>
                                    <span className="w-0.5 bg-black dark:bg-white h-full"></span>
                                    <span className="w-1 bg-black dark:bg-white h-full"></span>
                                    <span className="w-2 bg-black dark:bg-white h-full"></span>
                                    <span className="w-0.5 bg-black dark:bg-white h-full"></span>
                                    <span className="w-1 bg-black dark:bg-white h-full"></span>
                                    <span className="w-0.5 bg-black dark:bg-white h-full"></span>
                                    <span className="w-1.5 bg-black dark:bg-white h-full"></span>
                                    <span className="w-2 bg-black dark:bg-white h-full"></span>
                                    <span className="w-1 bg-black dark:bg-white h-full"></span>
                                    <span className="w-0.5 bg-black dark:bg-white h-full"></span>
                                    <span className="w-1.5 bg-black dark:bg-white h-full"></span>
                                    <span className="w-1 bg-black dark:bg-white h-full"></span>
                                    <span className="w-0.5 bg-black dark:bg-white h-full"></span>
                                    <span className="w-2 bg-black dark:bg-white h-full"></span>
                                    <span className="w-1 bg-black dark:bg-white h-full"></span>
                                  </div>
                                  <span className="text-[7px] text-slate-400 mt-1 block tracking-widest">RAZORPAY CHECKOUT PREVIEW</span>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-400 py-3 text-center">No pricing tier selected</div>
                      )}
                    </div>

                    {/* Features counter */}
                    <div className="mb-3 flex items-center justify-between text-[10px] font-bold text-slate-400 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-2 select-none">
                      <span>Features Scope</span>
                      <span className="text-indigo-650 dark:text-indigo-400">{wizSelectedFeatures.length} Features Added</span>
                    </div>

                    {/* Features list */}
                    <ul className="space-y-1.5 text-[11px] font-medium text-slate-650 dark:text-slate-400 mt-2 max-h-[120px] overflow-y-auto no-scrollbar">
                      {wizSelectedFeatures.length === 0 ? (
                        <li className="text-slate-455 dark:text-slate-500 text-[10px] italic">No privileges selected</li>
                      ) : (
                        wizSelectedFeatures.map(fId => {
                          const fObj = wizFeatures.find(f => f.id === fId);
                          return (
                            <li key={fId} className="flex items-center gap-1.5 text-slate-700 dark:text-slate-350">
                              <span className="w-3.5 h-3.5 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0 font-bold text-[8px]">✓</span>
                              <span className="truncate">{fObj?.name || fId}</span>
                            </li>
                          );
                        })
                      )}
                    </ul>

                    {/* Subscribe Button */}
                    <button type="button" className="w-full mt-5 py-2 px-4 rounded-xl bg-indigo-600 text-white font-bold text-xs shadow-md flex items-center justify-center gap-1.5 opacity-90 cursor-not-allowed">
                      <span>Subscribe Now</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>

                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* ==========================================
            PLAN DETAILS DRAWER
      ========================================== */}
      {selectedDrawerPlan && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop overlay */}
          <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity" onClick={() => setSelectedDrawerPlan(null)}></div>

          <div className="absolute inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-lg bg-white dark:bg-[#101922] border-l border-slate-250 dark:border-slate-800 shadow-2xl flex flex-col">
              
              {/* Header */}
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-[#16202c] flex justify-between items-center">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{selectedDrawerPlan.name}</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Summary of parameters, visibility and performance metrics.</p>
                </div>
                <button onClick={() => setSelectedDrawerPlan(null)} className="text-slate-400 hover:text-slate-655 dark:hover:text-white transition">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Content */}
              <div className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-6 text-xs text-slate-800 dark:text-slate-350 font-bold">
                {/* General Info */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">General Information</h4>
                  <div className="space-y-2 border border-slate-200 dark:border-slate-800 p-4 rounded-xl">
                    <div className="flex justify-between"><span className="text-slate-400">Name:</span> <span className="font-semibold text-slate-900 dark:text-white">{selectedDrawerPlan.name}</span></div>
                    <div className="flex justify-between"><span className="text-slate-400">Tag Badge:</span> <span className="font-semibold text-slate-900 dark:text-white">{selectedDrawerPlan.badge || "—"}</span></div>
                    <div className="flex justify-between"><span className="text-slate-400">Description:</span> <span className="font-semibold text-slate-900 dark:text-white">{selectedDrawerPlan.description || "—"}</span></div>
                    <div className="flex justify-between"><span className="text-slate-400">Status:</span> <span className="font-semibold uppercase text-slate-900 dark:text-white">{selectedDrawerPlan.status}</span></div>
                    <div className="flex justify-between"><span className="text-slate-400">Display Order:</span> <span className="font-semibold text-slate-900 dark:text-white">{selectedDrawerPlan.display_order}</span></div>
                  </div>
                </div>

                {/* Target visibility */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Visibility Target</h4>
                  <div className="border border-slate-200 dark:border-slate-800 p-4 rounded-xl font-medium text-slate-850 dark:text-white">
                    {selectedDrawerPlan.visibility_type === "both" && "Both Portals (Student & Aspirant)"}
                    {selectedDrawerPlan.visibility_type === "student" && `Student Portal Only • Category: ${selectedDrawerPlan.education_type || "All"} ${selectedDrawerPlan.school_class ? `(${selectedDrawerPlan.school_class})` : ""}`}
                    {selectedDrawerPlan.visibility_type === "aspirant" && `Aspirant Portal Only • Exams: ${selectedDrawerPlan.exam_categories ? selectedDrawerPlan.exam_categories.join(", ") : "All"}`}
                  </div>
                </div>

                {/* Pricing tiers */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Pricing Tiers</h4>
                  <div className="border border-slate-200 dark:border-slate-800 p-4 rounded-xl space-y-1 bg-slate-50/50 dark:bg-[#121c26]">
                    {selectedDrawerPlan.durations.map(d => (
                      <div key={d.duration_type} className="flex justify-between py-1.5 text-xs border-b border-slate-100 dark:border-slate-800/40">
                        <span className="font-bold text-slate-500 uppercase">{formatDurationType(d.duration_type)}</span>
                        <span className="font-bold text-slate-800 dark:text-white">
                          ₹{d.discount_price.toFixed(2)}
                          {d.original_price > d.discount_price && (
                            <span className="text-[9px] line-through text-slate-400 font-normal ml-1.5">₹{d.original_price.toFixed(0)}</span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Granted permissions */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Granted Permissions</h4>
                  <div className="flex flex-wrap gap-1.5 border border-slate-200 dark:border-slate-800 p-4 rounded-xl">
                    {Object.keys(selectedDrawerPlan.permissions).filter(k => selectedDrawerPlan.permissions[k]).length === 0 ? (
                      <span className="text-slate-400 italic">No privileges granted</span>
                    ) : (
                      Object.keys(selectedDrawerPlan.permissions)
                        .filter(k => selectedDrawerPlan.permissions[k])
                        .map(key => (
                          <span key={key} className="bg-indigo-500/10 text-indigo-500 px-2.5 py-0.5 rounded text-[10px] font-bold capitalize border border-indigo-500/20">
                            {key.replace(/_/g, " ")}
                          </span>
                        ))
                    )}
                  </div>
                </div>

                {/* Performance Stats */}
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Performance Stats</h4>
                  <div className="grid grid-cols-2 gap-4 border border-slate-200 dark:border-slate-800 p-4 rounded-xl bg-slate-50/50 dark:bg-[#121c26]">
                    <div>
                      <span className="text-[10px] text-slate-455 block uppercase">Subscribers</span>
                      <span className="text-lg font-bold text-slate-900 dark:text-white mt-1 block">{selectedDrawerPlan.active_subscribers}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-455 block uppercase">Total Revenue</span>
                      <span className="text-lg font-bold text-slate-900 dark:text-white mt-1 block">₹{(selectedDrawerPlan.active_subscribers * (selectedDrawerPlan.durations[0]?.discount_price || 0)).toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-[#16202c] flex justify-end select-none">
                <button onClick={() => setSelectedDrawerPlan(null)} className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs px-4 py-2 rounded-lg transition cursor-pointer">
                  Close
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* ==========================================
            ASSIGN SUBSCRIPTION PLAN MODAL
      ========================================== */}
      <ActionModalPortal>
        {showAssignModal && (
          <div className="fixed inset-0 z-[60] overflow-y-auto">
            {/* Backdrop overlay */}
            <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md" onClick={() => setShowAssignModal(false)}></div>

            <div className="flex min-h-screen items-center justify-center p-4 md:p-6">
            <div className="relative bg-white dark:bg-[#0d1620] w-full max-w-[950px] max-h-[90vh] md:max-h-[85vh] rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-2xl overflow-hidden flex flex-col md:flex-row transition-all duration-300">
              
              {/* LEFT CONFIGURATION PANEL (60% width) */}
              <div className="flex-1 p-6 md:p-8 space-y-6 overflow-y-auto max-h-full no-scrollbar">
                
                {/* Header */}
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <h2 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
                      <UserCheck className="w-5 h-5 text-indigo-500" />
                      <span>Assign Subscription Plan</span>
                    </h2>
                    <p className="text-xs text-slate-455 dark:text-[#92adc9]/60 mt-1">Configure and assign plans to one or multiple users.</p>
                  </div>
                  <button onClick={() => setShowAssignModal(false)} className="text-slate-400 hover:text-slate-655 dark:hover:text-white transition">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* STEP 1: Select User Type */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-400 dark:text-[#92adc9]/70 uppercase tracking-wider">Step 1: Select User Type</h3>
                  <div className="flex gap-4">
                    <button
                      type="button"
                      onClick={() => handleSelectAssignUserType("student")}
                      className={`flex-1 py-4 px-6 border-2 rounded-xl transition duration-300 flex flex-col items-center gap-2 cursor-pointer font-bold ${
                        assignRole === "student"
                          ? "border-indigo-600 bg-indigo-500/5 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shadow-md shadow-indigo-500/10"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121b24]/40 text-slate-700 dark:text-slate-300 hover:border-indigo-600/50"
                      }`}
                    >
                      <GraduationCap className="w-6 h-6" />
                      <span className="text-sm">Academic Student</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectAssignUserType("aspirant")}
                      className={`flex-1 py-4 px-6 border-2 rounded-xl transition duration-300 flex flex-col items-center gap-2 cursor-pointer font-bold ${
                        assignRole === "aspirant"
                          ? "border-indigo-600 bg-indigo-500/5 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shadow-md shadow-indigo-500/10"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121b24]/40 text-slate-700 dark:text-slate-300 hover:border-indigo-600/50"
                      }`}
                    >
                      <BookOpen className="w-6 h-6" />
                      <span className="text-sm">Competitive Aspirant</span>
                    </button>
                  </div>
                </div>

                {/* STEP 2: User Search (Visible only after role selection) */}
                {assignRole && (
                  <div className="space-y-3 animate-fade-in-sub">
                    <h3 className="text-xs font-bold text-slate-400 dark:text-[#92adc9]/70 uppercase tracking-wider">Step 2: Search & Select Users</h3>
                    <div className="relative border border-slate-200 dark:border-slate-800 pl-10 pr-4 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-[#121c26]/60">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        value={assignSearchVal}
                        onChange={e => setAssignSearchVal(e.target.value)}
                        placeholder="Search users by name, email, phone, or ID..."
                        className="bg-transparent border-0 focus:outline-none focus:ring-0 text-slate-900 dark:text-white placeholder-slate-400 w-full"
                      />
                    </div>

                    {/* Chips container */}
                    {assignSelectedUsers.length > 0 && (
                      <div className="flex flex-wrap gap-2 py-1 select-none">
                        {assignSelectedUsers.map(user => (
                          <span key={user.id} className="inline-flex items-center gap-1 bg-indigo-500/10 text-indigo-500 font-extrabold text-[10px] px-2 py-1 rounded-lg border border-indigo-500/20">
                            <span>{user.full_name}</span>
                            <X className="w-3 h-3 cursor-pointer hover:text-indigo-700" onClick={() => handleToggleAssignUser(user)} />
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Search Results list */}
                    <div className="max-h-[180px] overflow-y-auto border border-slate-150 dark:border-slate-800/80 rounded-xl bg-slate-50/50 dark:bg-[#0a1118]/40 p-2 space-y-1.5 no-scrollbar">
                      {filteredCandidateUsers.length === 0 ? (
                        <div className="p-3 text-center text-xs text-slate-400">No matching users found.</div>
                      ) : (
                        filteredCandidateUsers.map(u => {
                          const isSelected = assignSelectedUsers.some(x => x.id === u.id);
                          return (
                            <div
                              key={u.id}
                              onClick={() => handleToggleAssignUser(u)}
                              className={`p-2.5 rounded-xl border flex items-center justify-between text-xs transition cursor-pointer select-none ${
                                isSelected
                                  ? "border-indigo-600 bg-indigo-550/5 dark:bg-indigo-550/15"
                                  : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111a22] hover:bg-slate-100"
                              }`}
                            >
                              <div>
                                <p className="font-bold text-slate-855 dark:text-white flex items-center gap-1.5">
                                  <span>{u.full_name}</span>
                                  <span className="text-[10px] text-slate-400 normal-case font-normal">({u.unique_id})</span>
                                </p>
                                <p className="text-[9px] text-slate-455 font-semibold mt-0.5">{u.email} &bull; {u.phone}</p>
                              </div>
                              <div className="flex items-center gap-2">
                                {u.active_plan_name && (
                                  <span className="bg-purple-500/10 text-purple-600 text-[9px] px-1.5 py-0.5 rounded font-extrabold">{u.active_plan_name}</span>
                                )}
                                <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                  isSelected ? "bg-indigo-600 border-indigo-600 text-white" : "border-slate-300 bg-white"
                                }`}>
                                  {isSelected && <Check className="w-2.5 h-2.5" />}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* STEP 3: Plan Selection (Visible after users are selected) */}
                {assignRole && assignSelectedUsers.length > 0 && (
                  <div className="space-y-3 animate-fade-in-sub">
                    <h3 className="text-xs font-bold text-slate-400 dark:text-[#92adc9]/70 uppercase tracking-wider">Step 3: Select Subscription Plan</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {activePlansForAssignRole.map(plan => {
                        const isSelected = assignSelectedPlanId === plan.id;
                        return (
                          <div
                            key={plan.id}
                            onClick={() => handleSelectAssignPlan(plan.id)}
                            className={`p-4 rounded-xl border flex flex-col text-left transition cursor-pointer relative select-none ${
                              isSelected
                                ? "border-indigo-600 bg-indigo-50/5 dark:bg-indigo-50/10 shadow-md shadow-indigo-500/5"
                                : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111a22] hover:border-slate-300"
                            }`}
                          >
                            <span className="w-3.5 h-3.5 rounded-full absolute right-4 top-4" style={{ backgroundColor: plan.accent_color }}></span>
                            <h4 className="text-xs font-extrabold text-slate-855 dark:text-white">{plan.name}</h4>
                            <p className="text-[10px] text-slate-455 font-semibold mt-1 leading-normal">{plan.description}</p>
                            <div className="mt-3 flex items-center justify-between text-[10px] font-bold text-slate-505">
                              <span>{plan.durations.length} Pricing tiers</span>
                              {isSelected && <span className="text-indigo-600 dark:text-indigo-400 font-extrabold">Selected</span>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* STEP 4: Duration Selection (Visible after plan selection) */}
                {selectedPlanForAssign && (
                  <div className="space-y-3 animate-fade-in-sub">
                    <h3 className="text-xs font-bold text-slate-400 dark:text-[#92adc9]/70 uppercase tracking-wider">Step 4: Select Duration</h3>
                    <div className="flex flex-wrap gap-2 select-none">
                      {selectedPlanForAssign.durations.map(d => {
                        const isSelected = assignSelectedDur === d.duration_type;
                        return (
                          <button
                            key={d.duration_type}
                            type="button"
                            onClick={() => handleSelectAssignDuration(d.duration_type)}
                            className={`px-4 py-2 border text-xs font-bold rounded-xl transition cursor-pointer ${
                              isSelected
                                ? "border-indigo-600 bg-indigo-600 text-white"
                                : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121c26] text-slate-700 dark:text-slate-350 hover:bg-slate-100"
                            }`}
                          >
                            {formatDurationType(d.duration_type)} (₹{d.discount_price.toFixed(0)})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* STEP 5: Assignment Options */}
                {selectedPlanForAssign && assignSelectedDur && (
                  <div className="space-y-3 animate-fade-in-sub">
                    <h3 className="text-xs font-bold text-slate-400 dark:text-[#92adc9]/70 uppercase tracking-wider">Step 5: Assignment Options</h3>
                    <div className="space-y-3 bg-slate-50/50 dark:bg-[#121c26]/30 p-4 border border-slate-200 dark:border-slate-800/80 rounded-xl">
                      
                      <div className="flex flex-col sm:flex-row gap-4 border-b border-slate-100 dark:border-slate-800/60 pb-3 select-none">
                        <label className="flex items-start gap-2.5 cursor-pointer flex-1 select-none">
                          <input
                            type="radio"
                            name="assign-policy"
                            checked={assignReplacePlan}
                            onChange={() => setAssignReplacePlan(true)}
                            className="mt-0.5 text-indigo-650 focus:ring-indigo-500 bg-slate-100 dark:bg-[#16202c] border-slate-200 dark:border-slate-800 cursor-pointer"
                          />
                          <div>
                            <span className="block text-xs font-bold text-slate-855 dark:text-white">Replace existing active plan</span>
                            <span className="block text-[10px] text-slate-400 font-semibold mt-0.5">Immediately overwrite active plan locks.</span>
                          </div>
                        </label>
                        <label className="flex items-start gap-2.5 cursor-pointer flex-1 select-none">
                          <input
                            type="radio"
                            name="assign-policy"
                            checked={!assignReplacePlan}
                            onChange={() => setAssignReplacePlan(false)}
                            className="mt-0.5 text-indigo-650 focus:ring-indigo-500 bg-slate-100 dark:bg-[#16202c] border-slate-200 dark:border-slate-800 cursor-pointer"
                          />
                          <div>
                            <span className="block text-xs font-bold text-slate-855 dark:text-white">Keep existing until expiry</span>
                            <span className="block text-[10px] text-slate-400 font-semibold mt-0.5">Queue/defer activation cycle.</span>
                          </div>
                        </label>
                      </div>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1 select-none">
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={assignNotifyEmail}
                            onChange={e => setAssignNotifyEmail(e.target.checked)}
                            className="rounded text-indigo-650 focus:ring-indigo-500 bg-slate-100 dark:bg-[#16202c] border-slate-200 dark:border-slate-800 cursor-pointer"
                          />
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Notify by email</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={assignNotifyDash}
                            onChange={e => setAssignNotifyDash(e.target.checked)}
                            className="rounded text-indigo-650 focus:ring-indigo-500 bg-slate-100 dark:bg-[#16202c] border-slate-200 dark:border-slate-800 cursor-pointer"
                          />
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Dashboard notice</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={assignInvoice}
                            onChange={e => setAssignInvoice(e.target.checked)}
                            className="rounded text-indigo-650 focus:ring-indigo-500 bg-slate-100 dark:bg-[#16202c] border-slate-200 dark:border-slate-800 cursor-pointer"
                          />
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Generate invoice</span>
                        </label>
                      </div>

                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT SUMMARY STICKY PANEL (40% width) */}
              <div className="w-full md:w-[320px] bg-slate-50 dark:bg-[#111a22]/80 border-t md:border-t-0 md:border-l border-slate-200/80 dark:border-slate-800/80 p-6 flex flex-col justify-between max-h-full overflow-hidden">
                <div className="space-y-6 overflow-y-auto flex-1 pr-1 no-scrollbar mb-4">
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-500 dark:text-[#92adc9]/60 uppercase tracking-widest">Live Summary</h4>
                    <p className="text-[10px] text-slate-400 dark:text-slate-455 mt-1 font-semibold">Details updated in real-time.</p>
                  </div>

                  <div className="space-y-4 text-xs font-bold text-slate-700 dark:text-slate-350">
                    <div className="flex justify-between border-b border-slate-200/50 dark:border-slate-800/40 pb-2">
                      <span className="text-slate-400">Target Role:</span>
                      <span className="font-extrabold text-slate-900 dark:text-white capitalize">{assignRole || "—"}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-200/50 dark:border-slate-800/40 pb-2">
                      <span className="text-slate-400">Total Users Selected:</span>
                      <span className="font-extrabold text-slate-900 dark:text-white">{assignSelectedUsers.length}</span>
                    </div>

                    {/* Mini Chips scroll */}
                    {assignSelectedUsers.length > 0 && (
                      <div className="max-h-[80px] overflow-y-auto space-y-1.5 pl-2 text-[10px] text-slate-505 font-bold no-scrollbar border-l-2 border-indigo-200/60">
                        {assignSelectedUsers.map(u => (
                          <div key={u.id} className="truncate">• {u.full_name} ({u.unique_id})</div>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-between border-b border-slate-200/50 dark:border-slate-800/40 pb-2">
                      <span className="text-slate-400">Plan Selected:</span>
                      <span className="font-extrabold text-slate-900 dark:text-white">{selectedPlanForAssign?.name || "—"}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-200/50 dark:border-slate-800/40 pb-2">
                      <span className="text-slate-400">Duration:</span>
                      <span className="font-extrabold text-slate-900 dark:text-white">{assignSelectedDur ? formatDurationType(assignSelectedDur) : "—"}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-200/50 dark:border-slate-800/40 pb-2">
                      <span className="text-slate-400">Price (Per User):</span>
                      <span className="font-extrabold text-slate-900 dark:text-white">₹{assignPrices.perUser.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-200/50 dark:border-slate-800/40 pb-2">
                      <span className="text-indigo-650 dark:text-indigo-400 font-bold">Total Cost:</span>
                      <span className="font-black text-indigo-650 dark:text-indigo-400 text-sm">₹{assignPrices.total.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-200/50 dark:border-slate-800/40 pb-2">
                      <span className="text-slate-400">Activation Date:</span>
                      <span className="font-extrabold text-slate-900 dark:text-white">{assignSelectedDur ? assignDates.start : "—"}</span>
                    </div>
                    <div className="flex justify-between pb-1">
                      <span className="text-slate-400">Expiry Date:</span>
                      <span className="font-extrabold text-slate-900 dark:text-white">{assignSelectedDur ? assignDates.expiry : "—"}</span>
                    </div>
                  </div>
                </div>

                {/* Bottom CTA Options */}
                <div className="border-t border-slate-200/60 dark:border-slate-800/60 pt-4 flex flex-col gap-2 select-none flex-shrink-0">
                  <button
                    onClick={handleSubmitBatchAssignPlan}
                    disabled={assignSelectedUsers.length === 0 || !assignSelectedPlanId || !assignSelectedDur}
                    className="w-full py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-extrabold rounded-xl text-xs shadow-md shadow-indigo-500/10 transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>Assign Subscription</span>
                  </button>
                  <button
                    onClick={() => setShowAssignModal(false)}
                    className="w-full py-2 text-center text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-white text-xs font-bold transition cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}
    </ActionModalPortal>

    </div>
  );
}
