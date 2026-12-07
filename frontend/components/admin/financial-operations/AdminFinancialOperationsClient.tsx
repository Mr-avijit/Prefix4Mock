"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  Scale,
  FileText,
  History,
  LayoutDashboard,
  Users,
  Eye,
  X,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Search,
  Receipt,
  Activity,
} from "lucide-react";
import { useAuth } from "@/components/shared/AuthProvider";
import {
  hasPayoutKycViewPermission,
  hasPayoutReconcilePermission,
  isExplicitlyDeniedPayoutCapability,
  PAYOUT_KYC_VIEW_CAPABILITY,
  PAYOUT_READ_CAPABILITY,
  PAYOUT_RECONCILE_CAPABILITY,
} from "@/lib/auth/payoutPermissions";
import {
  AdminPartnerKycConsole,
} from "@/components/admin/partners/kyc/AdminPartnerKycClient";
import {
  fetchAdminKycDetail,
  fetchAdminKycQueue,
} from "@/lib/services/admin-partner-kyc.service";
import { formatPaiseToInrString } from "@/components/partner/dashboard/PartnerEarningsTab";
import { AdminBillingIntegritySection } from "./AdminBillingIntegritySection";
import { AdminSubscriptionPaymentOpsSection } from "./AdminSubscriptionPaymentOpsSection";
import {
  AdminBillingIntegrityData,
  AdminFinancialAuditHistoryData,
  AdminFinancialOpsApiError,
  AdminFinancialOverviewData,
  AdminFinancialPoliciesData,
  AdminFinancialReconData,
  AdminKycWorkflowReadinessData,
  AdminPartnerLedgerDiscrepancyItem,
  AdminPayoutListData,
  AdminSubscriptionOpsData,
  fetchAdminFinancialAuditHistory,
  fetchAdminFinancialBillingIntegrity,
  fetchAdminFinancialOverview,
  fetchAdminFinancialPayouts,
  fetchAdminFinancialPolicies,
  fetchAdminFinancialReconciliation,
  fetchAdminFinancialSubscriptionOps,
  fetchAdminKycWorkflowReadiness,
} from "@/lib/services/admin-financial-operations.service";

export type FinancialOpsTab =
  | "overview"
  | "kyc"
  | "payouts"
  | "billing"
  | "lifecycle"
  | "reconciliation"
  | "policies"
  | "audit";

const RECON_CODE_OPTIONS = [
  "all",
  "EARNING_WITHOUT_VALID_ATTRIBUTION",
  "DUPLICATE_PAYMENT_EARNING",
  "MISSING_EARNING_EVENTS",
  "EVENT_EARNING_AMOUNT_MISMATCH",
  "INVALID_EARNING_STATUS_TRANSITION",
  "RESERVED_EARNING_WITHOUT_ACTIVE_PAYOUT",
  "COMPLETED_PAYOUT_INCONSISTENT_RESERVATION",
  "ORPHAN_OR_INVALID_REVERSAL",
  "DUPLICATE_CLAWBACK_ALLOCATION",
  "UNRESOLVED_CLAWBACK_LIABILITY",
  "PARTNER_OWNERSHIP_MISMATCH",
  "INVALID_PAISE_AMOUNT_OR_EQUATION",
  "PAYOUT_SNAPSHOT_MISMATCH",
  "INCONSISTENT_PAYOUT_AMOUNT",
  "RESERVED_EARNINGS_MISMATCH",
  "DUPLICATE_ACTIVE_PAYOUT",
  "MISSING_RESERVATION_EVENT",
  "MISSING_SETTLEMENT_EVENT",
  "DUPLICATE_PROVIDER_REFERENCE",
  "UNRESOLVED_PAYOUT_TIMEOUT",
  "CLAWBACK_ALLOCATION_MISMATCH",
] as const;

export interface AdminFinancialOperationsWorkspaceProps {
  payoutCapabilities?: readonly string[] | null;
  authPending?: boolean;
  initialTab?: FinancialOpsTab;
  initialOverview?: AdminFinancialOverviewData | null;
  initialPayouts?: AdminPayoutListData | null;
  initialBillingIntegrity?: AdminBillingIntegrityData | null;
  initialSubscriptionOps?: AdminSubscriptionOpsData | null;
  initialReconciliation?: AdminFinancialReconData | null;
  initialPolicies?: AdminFinancialPoliciesData | null;
  initialKycReadiness?: AdminKycWorkflowReadinessData | null;
  initialAuditHistory?: AdminFinancialAuditHistoryData | null;
  initialLoading?: boolean;
  initialError?: AdminFinancialOpsApiError | Error | null;
  overviewFetcher?: typeof fetchAdminFinancialOverview;
  payoutsFetcher?: typeof fetchAdminFinancialPayouts;
  billingIntegrityFetcher?: typeof fetchAdminFinancialBillingIntegrity;
  subscriptionOpsFetcher?: typeof fetchAdminFinancialSubscriptionOps;
  reconciliationFetcher?: typeof fetchAdminFinancialReconciliation;
  policiesFetcher?: typeof fetchAdminFinancialPolicies;
  kycReadinessFetcher?: typeof fetchAdminKycWorkflowReadiness;
  auditFetcher?: typeof fetchAdminFinancialAuditHistory;
  kycQueueFetcher?: typeof fetchAdminKycQueue;
  kycDetailFetcher?: typeof fetchAdminKycDetail;
  onBack?: () => void;
}

function formatUtcTimestamp(iso?: string | null): string {
  if (!iso) return "Unavailable";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function SeverityPill({ severity }: { severity: string }) {
  if (severity === "critical") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
        <AlertCircle className="w-3 h-3" />
        Critical
      </span>
    );
  }
  if (severity === "warning") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
        <AlertTriangle className="w-3 h-3" />
        Warning
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
      Info
    </span>
  );
}

export function AdminFinancialOperationsWorkspace({
  payoutCapabilities,
  authPending = false,
  initialTab = "overview",
  initialOverview = null,
  initialPayouts = null,
  initialBillingIntegrity = null,
  initialSubscriptionOps = null,
  initialReconciliation = null,
  initialPolicies = null,
  initialKycReadiness = null,
  initialAuditHistory = null,
  initialLoading,
  initialError = null,
  overviewFetcher = fetchAdminFinancialOverview,
  payoutsFetcher = fetchAdminFinancialPayouts,
  billingIntegrityFetcher = fetchAdminFinancialBillingIntegrity,
  subscriptionOpsFetcher = fetchAdminFinancialSubscriptionOps,
  reconciliationFetcher = fetchAdminFinancialReconciliation,
  policiesFetcher = fetchAdminFinancialPolicies,
  kycReadinessFetcher = fetchAdminKycWorkflowReadiness,
  auditFetcher = fetchAdminFinancialAuditHistory,
  kycQueueFetcher = fetchAdminKycQueue,
  kycDetailFetcher = fetchAdminKycDetail,
  onBack,
}: AdminFinancialOperationsWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<FinancialOpsTab>(initialTab);

  const deniedReadOnClient = isExplicitlyDeniedPayoutCapability(
    { payoutCapabilities },
    PAYOUT_READ_CAPABILITY
  );
  const canViewKyc =
    payoutCapabilities == null ||
    hasPayoutKycViewPermission({ payoutCapabilities });
  const deniedKycOnClient = isExplicitlyDeniedPayoutCapability(
    { payoutCapabilities },
    PAYOUT_KYC_VIEW_CAPABILITY
  );
  const canReconcile =
    payoutCapabilities == null ||
    hasPayoutReconcilePermission({ payoutCapabilities });
  const deniedReconcileOnClient = isExplicitlyDeniedPayoutCapability(
    { payoutCapabilities },
    PAYOUT_RECONCILE_CAPABILITY
  );

  // Overview state
  const [overview, setOverview] = useState<AdminFinancialOverviewData | null>(initialOverview);
  const [overviewLoading, setOverviewLoading] = useState(
    initialLoading !== undefined ? initialLoading : !initialOverview && !initialError && !deniedReadOnClient
  );
  const [overviewError, setOverviewError] = useState<AdminFinancialOpsApiError | Error | null>(
    initialError ??
      (deniedReadOnClient
        ? new AdminFinancialOpsApiError(
            "Access denied. Explicit PAYOUT_READ capability is required for Admin Financial Operations.",
            403,
            "INSUFFICIENT_PAYOUT_PERMISSION"
          )
        : null)
  );

  // Reconciliation state
  const [reconData, setReconData] = useState<AdminFinancialReconData | null>(initialReconciliation);
  const [reconLoading, setReconLoading] = useState(false);
  const [reconError, setReconError] = useState<string | null>(null);
  const [reconPartnerId, setReconPartnerId] = useState(
    initialReconciliation?.selectedPartnerId || ""
  );
  const [reconCode, setReconCode] = useState(initialReconciliation?.appliedFilters?.code || "all");
  const [reconSeverity, setReconSeverity] = useState(
    initialReconciliation?.appliedFilters?.severity || "all"
  );
  const [reconFrom, setReconFrom] = useState(initialReconciliation?.appliedFilters?.from || "");
  const [reconTo, setReconTo] = useState(initialReconciliation?.appliedFilters?.to || "");
  const [selectedDiscrepancy, setSelectedDiscrepancy] =
    useState<AdminPartnerLedgerDiscrepancyItem | null>(null);

  // Policies state
  const [policiesData, setPoliciesData] = useState<AdminFinancialPoliciesData | null>(
    initialPolicies
  );
  const [policiesLoading, setPoliciesLoading] = useState(false);
  const [policiesError, setPoliciesError] = useState<string | null>(null);
  const [policySearch, setPolicySearch] = useState("");
  const [policyStatusFilter, setPolicyStatusFilter] = useState("");

  // KYC readiness state
  const [kycReadiness, setKycReadiness] = useState<AdminKycWorkflowReadinessData | null>(
    initialKycReadiness
  );

  // Audit history state
  const [auditData, setAuditData] = useState<AdminFinancialAuditHistoryData | null>(
    initialAuditHistory
  );
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditCategory, setAuditCategory] = useState<
    "all" | "kyc" | "reconciliation" | "policy" | "payout"
  >(initialAuditHistory?.appliedFilters?.category || "all");
  const [auditPartnerFilter, setAuditPartnerFilter] = useState(
    initialAuditHistory?.appliedFilters?.partnerId || ""
  );
  const [auditPage, setAuditPage] = useState(initialAuditHistory?.pagination?.page || 1);

  // Payout queue state (read-only P8 integration)
  const [payoutsData, setPayoutsData] = useState<AdminPayoutListData | null>(initialPayouts);
  const [payoutsLoading, setPayoutsLoading] = useState(false);
  const [payoutsError, setPayoutsError] = useState<string | null>(null);
  const [payoutStatusFilter, setPayoutStatusFilter] = useState("all");

  // Billing & Audit Integrity state (read-only P9 integration)
  const [billingData, setBillingData] = useState<AdminBillingIntegrityData | null>(
    initialBillingIntegrity
  );
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [billingStatusFilter, setBillingStatusFilter] = useState("all");
  const [billingIntegrityFilter, setBillingIntegrityFilter] = useState("all");
  const [billingFindingCodeFilter, setBillingFindingCodeFilter] = useState("all");
  const [billingSearchFilter, setBillingSearchFilter] = useState("");
  const [billingPage, setBillingPage] = useState(initialBillingIntegrity?.pagination?.page || 1);

  // Subscription & Payment Lifecycle Ops state (read-only P10)
  const [subOpsData, setSubOpsData] = useState<AdminSubscriptionOpsData | null>(
    initialSubscriptionOps
  );
  const [subOpsLoading, setSubOpsLoading] = useState(false);
  const [subOpsError, setSubOpsError] = useState<string | null>(null);
  const [subOpsStatusFilter, setSubOpsStatusFilter] = useState("all");
  const [subOpsCodeFilter, setSubOpsCodeFilter] = useState("all");
  const [subOpsFromDate, setSubOpsFromDate] = useState("");
  const [subOpsToDate, setSubOpsToDate] = useState("");
  const [subOpsSearchFilter, setSubOpsSearchFilter] = useState("");
  const [subOpsPage, setSubOpsPage] = useState(initialSubscriptionOps?.pagination?.page || 1);

  const loadOverview = useCallback(
    async (signal?: AbortSignal) => {
      if (deniedReadOnClient) {
        setOverviewLoading(false);
        setOverview(null);
        setOverviewError(
          new AdminFinancialOpsApiError(
            "Access denied. Explicit PAYOUT_READ capability is required for Admin Financial Operations.",
            403,
            "INSUFFICIENT_PAYOUT_PERMISSION"
          )
        );
        return;
      }
      setOverviewLoading(true);
      setOverviewError(null);
      try {
        const res = await overviewFetcher({ signal });
        if (!signal?.aborted) {
          setOverview(res);
        }
      } catch (err: any) {
        if (!signal?.aborted) {
          setOverview(null);
          setOverviewError(err instanceof Error ? err : new Error("Failed to load overview."));
        }
      } finally {
        if (!signal?.aborted) {
          setOverviewLoading(false);
        }
      }
    },
    [deniedReadOnClient, overviewFetcher]
  );

  const loadReconciliation = useCallback(
    async (signal?: AbortSignal) => {
      if (deniedReconcileOnClient) {
        setReconError(
          "Access denied. Explicit PAYOUT_RECONCILE capability is required to inspect ledger reconciliation."
        );
        return;
      }
      setReconLoading(true);
      setReconError(null);
      try {
        const res = await reconciliationFetcher(
          {
            partnerId: reconPartnerId || undefined,
            code: reconCode,
            severity: reconSeverity,
            from: reconFrom && reconTo ? reconFrom : undefined,
            to: reconFrom && reconTo ? reconTo : undefined,
          },
          { signal }
        );
        if (!signal?.aborted) {
          setReconData(res);
        }
      } catch (err: any) {
        if (!signal?.aborted) {
          setReconError(err?.message || "Failed to load partner reconciliation.");
        }
      } finally {
        if (!signal?.aborted) {
          setReconLoading(false);
        }
      }
    },
    [
      deniedReconcileOnClient,
      reconCode,
      reconFrom,
      reconPartnerId,
      reconSeverity,
      reconTo,
      reconciliationFetcher,
    ]
  );

  const loadPolicies = useCallback(
    async (signal?: AbortSignal) => {
      if (deniedReadOnClient) return;
      setPoliciesLoading(true);
      setPoliciesError(null);
      try {
        const res = await policiesFetcher(
          {
            status: policyStatusFilter || undefined,
            search: policySearch || undefined,
          },
          { signal }
        );
        if (!signal?.aborted) {
          setPoliciesData(res);
        }
      } catch (err: any) {
        if (!signal?.aborted) {
          setPoliciesError(err?.message || "Failed to load financial policies.");
        }
      } finally {
        if (!signal?.aborted) {
          setPoliciesLoading(false);
        }
      }
    },
    [deniedReadOnClient, policiesFetcher, policySearch, policyStatusFilter]
  );

  const loadKycReadiness = useCallback(
    async (signal?: AbortSignal) => {
      if (deniedKycOnClient) return;
      try {
        const res = await kycReadinessFetcher({ signal });
        if (!signal?.aborted) {
          setKycReadiness(res);
        }
      } catch {
        // AdminPartnerKycConsole already surfaces authoritative 403 / error banner cleanly
      }
    },
    [deniedKycOnClient, kycReadinessFetcher]
  );

  const loadAuditHistory = useCallback(
    async (signal?: AbortSignal) => {
      if (deniedReadOnClient) return;
      setAuditLoading(true);
      setAuditError(null);
      try {
        const res = await auditFetcher(
          {
            category: auditCategory,
            partnerId: auditPartnerFilter || undefined,
            page: auditPage,
            limit: 20,
          },
          { signal }
        );
        if (!signal?.aborted) {
          setAuditData(res);
        }
      } catch (err: any) {
        if (!signal?.aborted) {
          setAuditError(err?.message || "Failed to load audit history.");
        }
      } finally {
        if (!signal?.aborted) {
          setAuditLoading(false);
        }
      }
    },
    [auditCategory, auditFetcher, auditPage, auditPartnerFilter, deniedReadOnClient]
  );

  const loadPayouts = useCallback(
    async (signal?: AbortSignal) => {
      if (deniedReadOnClient) return;
      setPayoutsLoading(true);
      setPayoutsError(null);
      try {
        const res = await payoutsFetcher(
          { status: payoutStatusFilter, page: 1, limit: 20 },
          { signal }
        );
        if (!signal?.aborted) {
          setPayoutsData(res);
        }
      } catch (err: any) {
        if (!signal?.aborted) {
          setPayoutsError(err?.message || "Failed to load payout queue.");
        }
      } finally {
        if (!signal?.aborted) {
          setPayoutsLoading(false);
        }
      }
    },
    [deniedReadOnClient, payoutStatusFilter, payoutsFetcher]
  );

  const loadBillingIntegrity = useCallback(
    async (signal?: AbortSignal) => {
      if (deniedReadOnClient) return;
      setBillingLoading(true);
      setBillingError(null);
      try {
        const res = await billingIntegrityFetcher(
          {
            status: billingStatusFilter,
            integrityStatus: billingIntegrityFilter,
            findingCode: billingFindingCodeFilter,
            search: billingSearchFilter,
            page: billingPage,
            limit: 20,
          },
          { signal }
        );
        if (!signal?.aborted) {
          setBillingData(res);
        }
      } catch (err: any) {
        if (!signal?.aborted) {
          setBillingError(err?.message || "Failed to load billing and audit integrity report.");
        }
      } finally {
        if (!signal?.aborted) {
          setBillingLoading(false);
        }
      }
    },
    [
      billingFindingCodeFilter,
      billingIntegrityFetcher,
      billingIntegrityFilter,
      billingPage,
      billingSearchFilter,
      billingStatusFilter,
      deniedReadOnClient,
    ]
  );

  const loadSubscriptionOps = useCallback(
    async (signal?: AbortSignal) => {
      if (deniedReadOnClient) return;
      setSubOpsLoading(true);
      setSubOpsError(null);
      try {
        const res = await subscriptionOpsFetcher(
          {
            status: subOpsStatusFilter,
            code: subOpsCodeFilter,
            from: subOpsFromDate || undefined,
            to: subOpsToDate || undefined,
            search: subOpsSearchFilter,
            page: subOpsPage,
            limit: 20,
          },
          { signal }
        );
        if (!signal?.aborted) {
          setSubOpsData(res);
        }
      } catch (err: any) {
        if (!signal?.aborted) {
          setSubOpsError(err?.message || "Failed to load subscription and payment lifecycle ops.");
        }
      } finally {
        if (!signal?.aborted) {
          setSubOpsLoading(false);
        }
      }
    },
    [
      deniedReadOnClient,
      subOpsCodeFilter,
      subOpsFromDate,
      subOpsPage,
      subOpsSearchFilter,
      subOpsStatusFilter,
      subOpsToDate,
      subscriptionOpsFetcher,
    ]
  );

  useEffect(() => {
    if (authPending || initialOverview || initialError) return;
    const ctrl = new AbortController();
    void loadOverview(ctrl.signal);
    return () => ctrl.abort();
  }, [authPending, initialError, initialOverview, loadOverview]);

  useEffect(() => {
    if (authPending || deniedReadOnClient) return;
    const ctrl = new AbortController();
    if (activeTab === "reconciliation" && !initialReconciliation) {
      void loadReconciliation(ctrl.signal);
    } else if (activeTab === "payouts" && !initialPayouts) {
      void loadPayouts(ctrl.signal);
    } else if (activeTab === "billing" && !initialBillingIntegrity) {
      void loadBillingIntegrity(ctrl.signal);
    } else if (activeTab === "lifecycle" && !initialSubscriptionOps) {
      void loadSubscriptionOps(ctrl.signal);
    } else if (activeTab === "policies" && !initialPolicies) {
      void loadPolicies(ctrl.signal);
    } else if (activeTab === "kyc" && !initialKycReadiness) {
      void loadKycReadiness(ctrl.signal);
    } else if (activeTab === "audit" && !initialAuditHistory) {
      void loadAuditHistory(ctrl.signal);
    }
    return () => ctrl.abort();
  }, [
    activeTab,
    authPending,
    deniedReadOnClient,
    initialAuditHistory,
    initialBillingIntegrity,
    initialKycReadiness,
    initialPayouts,
    initialPolicies,
    initialReconciliation,
    initialSubscriptionOps,
    loadAuditHistory,
    loadBillingIntegrity,
    loadKycReadiness,
    loadPayouts,
    loadPolicies,
    loadReconciliation,
    loadSubscriptionOps,
  ]);

  if (overviewError && !overview) {
    return (
      <div className="space-y-4">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary/80 hover:bg-secondary rounded-xl transition-all border border-border cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        )}
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 text-rose-700 dark:text-rose-300 space-y-2"
        >
          <div className="flex items-center gap-2 font-semibold text-base">
            <ShieldAlert className="w-5 h-5" />
            <span>Admin Financial Operations Access Restricted</span>
          </div>
          <p className="text-sm">{overviewError.message}</p>
          {!deniedReadOnClient && (
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  const tabs: Array<{
    id: FinancialOpsTab;
    label: string;
    icon: React.ComponentType<any>;
  }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "kyc", label: "Partner KYC", icon: ShieldCheck },
    { id: "payouts", label: "Payout Workflow", icon: Lock },
    { id: "billing", label: "Billing & Invoices", icon: Receipt },
    { id: "lifecycle", label: "Payment & Sub Ops", icon: Activity },
    { id: "reconciliation", label: "Ledger Reconciliation", icon: Scale },
    { id: "policies", label: "Policy Readiness", icon: FileText },
    { id: "audit", label: "Audit History", icon: History },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-border">
        <div className="space-y-1">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-3 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground bg-secondary/70 hover:bg-secondary rounded-lg border border-border cursor-pointer mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Modules
            </button>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Admin Financial Operations
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
              <Lock className="w-3 h-3" />
              Read-Only • Policy-Locked
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Unified workspace integrating Partner KYC inspection, read-only ledger reconciliation, audit logs, and policy readiness (payout execution remains disabled).
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <nav aria-label="Financial Operations Sections" className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-colors cursor-pointer ${
                isActive
                  ? "bg-primary text-primary-foreground border-primary shadow-xs"
                  : "bg-card text-muted-foreground hover:text-foreground border-border hover:bg-accent/50"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* SECTION A: FINANCIAL OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {overviewLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 rounded-2xl bg-muted/40 border border-border" />
              ))}
            </div>
          ) : overview ? (
            <>
              {/* Policy Blocker Notice */}
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    Policy-Blocked Financial Operations ({overview.policyReadiness.approvedPolicies} of{" "}
                    {overview.policyReadiness.totalPolicies} Approved)
                  </span>
                </div>
                <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-1">
                  {overview.policyReadiness.blockingReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>

              {overview.unavailableData.length > 0 && (
                <div className="rounded-2xl border border-sky-500/30 bg-sky-500/5 p-4 text-xs text-sky-800 dark:text-sky-200">
                  <strong>Unavailable Live Schema Elements:</strong>{" "}
                  {overview.unavailableData.join(", ")}
                </div>
              )}

              {/* Verified Partner & Integrity Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-border bg-card p-5 space-y-1">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Partner Accounts</span>
                    <Users className="w-4 h-4" />
                  </div>
                  <div className="text-2xl font-bold text-foreground">
                    {overview.partners ? overview.partners.total : "Unavailable"}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {overview.partners
                      ? `${overview.partners.active} active • ${overview.partners.paused} paused • ${overview.partners.suspended} suspended`
                      : "partners table unavailable"}
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 space-y-1">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Recorded Earning Entries</span>
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="text-2xl font-bold text-foreground">
                    {overview.recordedLedger.available && overview.recordedLedger.totalEntries !== null
                      ? overview.recordedLedger.totalEntries
                      : "Unavailable"}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {overview.recordedLedger.totalEarnedPaise
                      ? `Recorded Sum: ${formatPaiseToInrString(overview.recordedLedger.totalEarnedPaise)}`
                      : "No recorded partner_earnings accruals"}
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 space-y-1">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Reconciliation Findings</span>
                    <Scale className="w-4 h-4" />
                  </div>
                  <div className="text-2xl font-bold text-foreground">
                    {overview.reconciliationSummary.available &&
                    overview.reconciliationSummary.openDiscrepanciesCount !== null
                      ? overview.reconciliationSummary.openDiscrepanciesCount
                      : "Unavailable"}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {overview.reconciliationSummary.available
                      ? `${overview.reconciliationSummary.criticalAlertsCount ?? 0} critical open alerts`
                      : "Reconciliation run tables unavailable"}
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 space-y-1">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Policy Readiness</span>
                    <Lock className="w-4 h-4" />
                  </div>
                  <div className="text-2xl font-bold text-foreground">
                    {overview.policyReadiness.approvedPolicies} /{" "}
                    {overview.policyReadiness.totalPolicies}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Attribution policy: {overview.policyReadiness.commissionApprovalStatus}
                  </p>
                </div>
              </div>

              {/* Permission-Gated Partner KYC Summary */}
              <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-foreground">
                    Partner KYC Profile Summary
                  </h2>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border">
                    Requires PAYOUT_KYC_VIEW
                  </span>
                </div>
                {!overview.kycSummary.visible ? (
                  <p className="text-xs text-muted-foreground">
                    KYC queue metrics are restricted because your session does not hold{" "}
                    <code>PAYOUT_KYC_VIEW</code>.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                    <div className="rounded-xl border border-border p-3">
                      <div className="text-lg font-bold text-amber-600 dark:text-amber-400">
                        {overview.kycSummary.pendingReview ?? "-"}
                      </div>
                      <div className="text-xs text-muted-foreground">Pending KYC</div>
                    </div>
                    <div className="rounded-xl border border-border p-3">
                      <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                        {overview.kycSummary.verified ?? "-"}
                      </div>
                      <div className="text-xs text-muted-foreground">Verified KYC</div>
                    </div>
                    <div className="rounded-xl border border-border p-3">
                      <div className="text-lg font-bold text-rose-600 dark:text-rose-400">
                        {overview.kycSummary.rejected ?? "-"}
                      </div>
                      <div className="text-xs text-muted-foreground">Rejected KYC</div>
                    </div>
                    <div className="rounded-xl border border-border p-3">
                      <div className="text-lg font-bold text-foreground">
                        {overview.kycSummary.bankPending ?? "-"}
                      </div>
                      <div className="text-xs text-muted-foreground">Bank Pending</div>
                    </div>
                    <div className="rounded-xl border border-border p-3">
                      <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                        {overview.kycSummary.bankVerified ?? "-"}
                      </div>
                      <div className="text-xs text-muted-foreground">Bank Verified</div>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* SECTION B: INTEGRATED PARTNER KYC OPERATIONS */}
      {activeTab === "kyc" && (
        <div className="space-y-6">
          {kycReadiness && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-sm text-amber-800 dark:text-amber-200">
                  <Lock className="w-4 h-4" />
                  <span>
                    KYC Verification & PII Reveal Mutations Blocked ({kycReadiness.optionModel})
                  </span>
                </div>
                <span className="text-xs font-medium text-muted-foreground">
                  Two-Actor Verification Active • Stage 1 Review Required Before Approve
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                {kycReadiness.policyBlockers.map((blocker) => (
                  <div
                    key={blocker.id}
                    className="rounded-xl border border-amber-500/20 bg-background/70 p-3 space-y-1"
                  >
                    <div className="font-semibold text-foreground">
                      {blocker.id} — {blocker.title}
                    </div>
                    <div className="text-muted-foreground">{blocker.reason}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Embedded existing AdminPartnerKycConsole without duplicating KYC code */}
          <AdminPartnerKycConsole
            payoutCapabilities={payoutCapabilities}
            authPending={authPending}
            queueFetcher={kycQueueFetcher}
            detailFetcher={kycDetailFetcher}
          />
        </div>
      )}

      {/* SECTION C: EARNINGS RECONCILIATION */}
      {activeTab === "reconciliation" && (
        <div className="space-y-6">
          {!canReconcile || reconError ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5 text-sm text-rose-700 dark:text-rose-300 space-y-2"
            >
              <div className="font-semibold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4" />
                <span>Ledger Reconciliation Restricted / Unavailable</span>
              </div>
              <p>
                {reconError ||
                  "Explicit PAYOUT_RECONCILE capability is required to run read-only ledger reconciliation."}
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-foreground">
                      Partner Ledger Reconciliation (Read-Only)
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Executes parameterized checks across all 12 invariant classes without performing any automatic ledger repair.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                    Read-Only • Zero Auto-Repair
                  </span>
                </div>

                {/* Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label
                      htmlFor="recon-partner-select"
                      className="block text-xs font-medium text-muted-foreground mb-1"
                    >
                      Partner Scope
                    </label>
                    <select
                      id="recon-partner-select"
                      value={reconPartnerId}
                      onChange={(e) => setReconPartnerId(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                    >
                      <option value="">Select a Partner...</option>
                      {(reconData?.partnerOptions || []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.partnerCode} — {p.displayName} ({p.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="recon-code-select"
                      className="block text-xs font-medium text-muted-foreground mb-1"
                    >
                      Discrepancy Category
                    </label>
                    <select
                      id="recon-code-select"
                      value={reconCode}
                      onChange={(e) => setReconCode(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                    >
                      {RECON_CODE_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c === "all" ? "All 12 Categories" : c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="recon-severity-select"
                      className="block text-xs font-medium text-muted-foreground mb-1"
                    >
                      Severity
                    </label>
                    <select
                      id="recon-severity-select"
                      value={reconSeverity}
                      onChange={(e) => setReconSeverity(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                    >
                      <option value="all">All Severities</option>
                      <option value="critical">Critical</option>
                      <option value="warning">Warning</option>
                      <option value="info">Info</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="recon-from-date"
                      className="block text-xs font-medium text-muted-foreground mb-1"
                    >
                      UTC From
                    </label>
                    <input
                      id="recon-from-date"
                      type="date"
                      value={reconFrom}
                      onChange={(e) => setReconFrom(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>

                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <label
                        htmlFor="recon-to-date"
                        className="block text-xs font-medium text-muted-foreground mb-1"
                      >
                        UTC To
                      </label>
                      <input
                        id="recon-to-date"
                        type="date"
                        value={reconTo}
                        onChange={(e) => setReconTo(e.target.value)}
                        className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadReconciliation()}
                      disabled={reconLoading}
                      className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                    >
                      {reconLoading ? "Running..." : "Inspect"}
                    </button>
                  </div>
                </div>

                {reconData && (
                  <div className="text-xs text-muted-foreground pt-1">
                    Last inspection timestamp:{" "}
                    <span className="font-medium text-foreground">
                      {formatUtcTimestamp(reconData.checkedAt)}
                    </span>
                  </div>
                )}
              </div>

              {reconData?.report ? (
                <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <h3 className="text-sm font-semibold text-foreground">
                        Reconciliation Result ({reconData.report.partnerSafeRef})
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Checked {reconData.report.countsChecked.earnings} earnings •{" "}
                        {reconData.report.countsChecked.events} events •{" "}
                        {reconData.report.countsChecked.payouts} payouts •{" "}
                        {reconData.report.countsChecked.reversals} reversals •{" "}
                        {reconData.report.countsChecked.clawbackAllocations} clawback allocations
                      </p>
                    </div>
                    <div className="text-xs font-semibold">
                      {reconData.report.isClean ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                          Clean (0 critical discrepancies)
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
                          {reconData.report.criticalCount} critical •{" "}
                          {reconData.report.warningCount} warning
                        </span>
                      )}
                    </div>
                  </div>

                  {reconData.filteredDiscrepancies.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center border border-dashed border-border rounded-xl">
                      No discrepancies matched the selected filters.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-border text-muted-foreground">
                            <th className="py-2 pr-3">Severity</th>
                            <th className="py-2 pr-3">Code</th>
                            <th className="py-2 pr-3">Safe Ref</th>
                            <th className="py-2 pr-3">Actual Finding</th>
                            <th className="py-2 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {reconData.filteredDiscrepancies.map((d, idx) => (
                            <tr
                              key={`${d.code}-${d.recordRef}-${idx}`}
                              className="border-b border-border/60"
                            >
                              <td className="py-2.5 pr-3">
                                <SeverityPill severity={d.severity} />
                              </td>
                              <td className="py-2.5 pr-3 font-mono font-semibold text-foreground">
                                {d.code}
                              </td>
                              <td className="py-2.5 pr-3 font-mono text-muted-foreground">
                                {d.recordRef}
                              </td>
                              <td className="py-2.5 pr-3 text-foreground">{d.actualCondition}</td>
                              <td className="py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => setSelectedDiscrepancy(d)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border hover:bg-accent text-xs font-medium cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  Details
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                  Select a Partner above and click Inspect to run read-only ledger reconciliation.
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SECTION D: FINANCIAL POLICY READINESS */}
      {activeTab === "policies" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Canonical Financial Policy Readiness (POL-001..POL-030)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Read-only governance register. Policy approval mutations remain excluded in Phase P7.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
                  <input
                    type="text"
                    aria-label="Search policies"
                    value={policySearch}
                    onChange={(e) => setPolicySearch(e.target.value)}
                    placeholder="Filter POL-xxx or title..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-border bg-background text-xs"
                  />
                </div>
                <select
                  aria-label="Filter policy status"
                  value={policyStatusFilter}
                  onChange={(e) => setPolicyStatusFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs"
                >
                  <option value="">All Statuses</option>
                  <option value="pending_review">pending_review</option>
                  <option value="approved">approved</option>
                  <option value="rejected">rejected</option>
                </select>
                <button
                  type="button"
                  onClick={() => void loadPolicies()}
                  className="px-3 py-1.5 rounded-xl border border-border bg-secondary text-xs font-semibold cursor-pointer"
                >
                  Filter
                </button>
              </div>
            </div>

            {policiesLoading ? (
              <div className="h-32 animate-pulse rounded-xl bg-muted/40" />
            ) : policiesError ? (
              <p className="text-xs text-rose-600 dark:text-rose-400">{policiesError}</p>
            ) : policiesData ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3">Policy</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Approvers</th>
                      <th className="py-2 pr-3">Dependent Features</th>
                      <th className="py-2">Blocking Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {policiesData.items.map((pol) => (
                      <tr key={pol.id} className="border-b border-border/60 align-top">
                        <td className="py-3 pr-3">
                          <div className="font-mono font-bold text-foreground">{pol.id}</div>
                          <div className="font-medium text-foreground">{pol.title}</div>
                          <div className="text-muted-foreground">{pol.categoryLabel}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                            {pol.status}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-muted-foreground">
                          {pol.requiredReviewerRoles.join(", ")}
                        </td>
                        <td className="py-3 pr-3 text-foreground">
                          {pol.dependentFeatures.join(", ")}
                        </td>
                        <td className="py-3 text-muted-foreground">{pol.blockingReason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* SECTION E: AUDIT HISTORY */}
      {activeTab === "audit" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Financial Audit & Operational History (Read-Only)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Safe non-PII summaries from persisted KYC, reconciliation, policy governance, and payout audit logs.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Filter audit category"
                  value={auditCategory}
                  onChange={(e) => {
                    setAuditPage(1);
                    setAuditCategory(e.target.value as any);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs"
                >
                  <option value="all">All Categories</option>
                  {canViewKyc && <option value="kyc">Partner KYC & Profile Audit</option>}
                  <option value="reconciliation">Reconciliation Runs</option>
                  <option value="policy">Policy Governance Events</option>
                  <option value="payout">Payout Audit Logs</option>
                </select>
                <input
                  type="text"
                  aria-label="Filter audit by Partner UUID"
                  value={auditPartnerFilter}
                  onChange={(e) => {
                    setAuditPage(1);
                    setAuditPartnerFilter(e.target.value);
                  }}
                  placeholder="Optional Partner UUID..."
                  className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs"
                />
                <button
                  type="button"
                  onClick={() => void loadAuditHistory()}
                  className="px-3 py-1.5 rounded-xl border border-border bg-secondary text-xs font-semibold cursor-pointer"
                >
                  Refresh
                </button>
              </div>
            </div>

            {auditData && !auditData.kycAuditIncluded && (
              <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                KYC & payout profile audit events are omitted because your session lacks{" "}
                <code>PAYOUT_KYC_VIEW</code>.
              </div>
            )}

            {auditLoading ? (
              <div className="h-32 animate-pulse rounded-xl bg-muted/40" />
            ) : auditError ? (
              <p className="text-xs text-rose-600 dark:text-rose-400">{auditError}</p>
            ) : auditData ? (
              <>
                {auditData.items.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-6 text-center border border-dashed border-border rounded-xl">
                    No persisted financial audit events matched the selected filters.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-border text-muted-foreground">
                          <th className="py-2 pr-3">Timestamp</th>
                          <th className="py-2 pr-3">Category</th>
                          <th className="py-2 pr-3">Entity Ref</th>
                          <th className="py-2 pr-3">Action / Actor</th>
                          <th className="py-2 pr-3">Transition</th>
                          <th className="py-2">Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {auditData.items.map((item) => (
                          <tr key={`${item.sourceTable}-${item.id}`} className="border-b border-border/60">
                            <td className="py-2.5 pr-3 whitespace-nowrap text-muted-foreground">
                              {formatUtcTimestamp(item.createdAt)}
                            </td>
                            <td className="py-2.5 pr-3 uppercase font-semibold text-foreground">
                              {item.category}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-muted-foreground">
                              {item.entityRef}
                              {item.partnerCode ? ` (${item.partnerCode})` : ""}
                            </td>
                            <td className="py-2.5 pr-3 text-foreground">
                              <div className="font-medium">{item.action}</div>
                              <div className="text-muted-foreground">{item.actorRole}</div>
                            </td>
                            <td className="py-2.5 pr-3 text-muted-foreground">
                              {item.transitionSummary || "-"}
                            </td>
                            <td className="py-2.5 text-muted-foreground">
                              {item.reasonOrNotes || "-"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                  <span>
                    Page {auditData.pagination.page} of {auditData.pagination.totalPages} (
                    {auditData.pagination.total} entries)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={auditPage <= 1}
                      onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={auditPage >= auditData.pagination.totalPages}
                      onClick={() =>
                        setAuditPage((p) => Math.min(auditData.pagination.totalPages, p + 1))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border disabled:opacity-40 cursor-pointer"
                    >
                      Next
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* SECTION F: PARTNER PAYOUT WORKFLOW QUEUE (READ-ONLY / POLICY-BLOCKED IN P8) */}
      {activeTab === "payouts" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-sm text-amber-800 dark:text-amber-200">
                <Lock className="w-4 h-4" />
                <span>Payout Review, Dual-Control Approval &amp; Settlement Execution Blocked</span>
              </div>
              <span className="text-xs font-medium text-muted-foreground">
                Two-Actor RBAC Enforced • Zero Settlement Provider Active (BDR-09)
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {payoutsData?.constraintNote ||
                "PostgreSQL chk_payout_status enforces requested | pending | processing | completed | rejected | failed | reversed."}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-foreground">
                Partner Payout Queue (Read-Only)
              </h2>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter payout status"
                  value={payoutStatusFilter}
                  onChange={(e) => setPayoutStatusFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-border bg-background text-xs"
                >
                  <option value="all">All Statuses</option>
                  <option value="requested">requested</option>
                  <option value="pending">pending</option>
                  <option value="processing">processing</option>
                  <option value="completed">completed</option>
                  <option value="rejected">rejected</option>
                  <option value="failed">failed</option>
                  <option value="reversed">reversed</option>
                </select>
                <button
                  type="button"
                  onClick={() => void loadPayouts()}
                  className="px-3 py-1.5 rounded-xl border border-border bg-secondary text-xs font-semibold cursor-pointer"
                >
                  Refresh
                </button>
              </div>
            </div>

            {payoutsLoading ? (
              <div className="h-24 animate-pulse rounded-xl bg-muted/40" />
            ) : payoutsError ? (
              <p className="text-xs text-rose-600 dark:text-rose-400">{payoutsError}</p>
            ) : !payoutsData || payoutsData.items.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center border border-dashed border-border rounded-xl">
                No Partner payout requests recorded while business, KYC, migration 0079, RBAC, and settlement gates remain locked.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3">Payout</th>
                      <th className="py-2 pr-3">Partner</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Destination</th>
                      <th className="py-2 text-right">Net Payable</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payoutsData.items.map((po) => (
                      <tr key={po.id} className="border-b border-border/60">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-foreground">
                          {po.payoutNumber}
                        </td>
                        <td className="py-2.5 pr-3 text-muted-foreground">
                          {po.partnerCode || po.partnerId.slice(0, 8)}
                        </td>
                        <td className="py-2.5 pr-3 uppercase font-semibold">{po.status}</td>
                        <td className="py-2.5 pr-3 font-mono text-muted-foreground">
                          {po.maskedDestination || po.payoutMethod}
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold">
                          {formatPaiseToInrString(po.netPayablePaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION G: BILLING, INVOICE & AUDIT INTEGRITY (READ-ONLY P9) */}
      {activeTab === "billing" && (
        <AdminBillingIntegritySection
          data={billingData}
          loading={billingLoading}
          error={billingError}
          statusFilter={billingStatusFilter}
          integrityFilter={billingIntegrityFilter}
          findingCodeFilter={billingFindingCodeFilter}
          searchFilter={billingSearchFilter}
          page={billingPage}
          onStatusFilterChange={setBillingStatusFilter}
          onIntegrityFilterChange={setBillingIntegrityFilter}
          onFindingCodeFilterChange={setBillingFindingCodeFilter}
          onSearchFilterChange={setBillingSearchFilter}
          onPageChange={setBillingPage}
          onRefresh={() => void loadBillingIntegrity()}
        />
      )}

      {/* SECTION H: SUBSCRIPTION LIFECYCLE, WEBHOOKS & PAYMENT RECOVERY OPS (READ-ONLY P10) */}
      {activeTab === "lifecycle" && (
        <AdminSubscriptionPaymentOpsSection
          data={subOpsData}
          loading={subOpsLoading}
          error={subOpsError}
          statusFilter={subOpsStatusFilter}
          codeFilter={subOpsCodeFilter}
          fromDate={subOpsFromDate}
          toDate={subOpsToDate}
          searchFilter={subOpsSearchFilter}
          page={subOpsPage}
          onStatusFilterChange={setSubOpsStatusFilter}
          onCodeFilterChange={setSubOpsCodeFilter}
          onFromDateChange={setSubOpsFromDate}
          onToDateChange={setSubOpsToDate}
          onSearchFilterChange={setSubOpsSearchFilter}
          onPageChange={setSubOpsPage}
          onRefresh={() => void loadSubscriptionOps()}
        />
      )}

      {/* Discrepancy Safe Inspection Modal */}
      {selectedDiscrepancy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reconciliation Discrepancy Inspection"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-foreground">
                Discrepancy Detail (Read-Only)
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setSelectedDiscrepancy(null)}
                className="p-1 rounded-lg hover:bg-accent cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-muted-foreground">Code:</span>{" "}
                <strong className="font-mono">{selectedDiscrepancy.code}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Safe Ref:</span>{" "}
                <code className="font-mono">{selectedDiscrepancy.recordRef}</code>
              </div>
              <div>
                <span className="text-muted-foreground">Expected Condition:</span>{" "}
                <span>{selectedDiscrepancy.expectedCondition}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Actual Finding:</span>{" "}
                <span>{selectedDiscrepancy.actualCondition}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Detected At:</span>{" "}
                <span>{formatUtcTimestamp(selectedDiscrepancy.detectedAt)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminFinancialOperationsClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { payoutCapabilities, isLoading } = useAuth();
  const rawTab = searchParams.get("tab");
  const initialTab: FinancialOpsTab =
    rawTab === "kyc" ||
    rawTab === "payouts" ||
    rawTab === "billing" ||
    rawTab === "lifecycle" ||
    rawTab === "reconciliation" ||
    rawTab === "policies" ||
    rawTab === "audit"
      ? rawTab
      : "overview";

  return (
    <AdminFinancialOperationsWorkspace
      payoutCapabilities={payoutCapabilities}
      authPending={isLoading}
      initialTab={initialTab}
      onBack={() => router.push("/admin/more")}
    />
  );
}
