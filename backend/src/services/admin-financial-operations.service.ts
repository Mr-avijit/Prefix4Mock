// backend/src/services/admin-financial-operations.service.ts
import { getDbPool } from "../config/db";
import {
  sanitizeRejectionReasonForDisplay,
  sanitizeRequestIdForDisplay,
} from "./admin-partner-kyc.service";
import {
  FinancialPolicyGovernanceService,
  PolicyDefinition,
} from "./financial-policy-governance.service";
import {
  LedgerDiscrepancyRecord,
  PartnerLedgerReconciliationReport,
  PartnerLedgerReconciliationService,
} from "./partner-ledger-reconciliation.service";
import { PaymentAttributionService } from "./payment-attribution.service";
import { PAYOUT_CAPABILITIES, PayoutCapability } from "./payout-rbac.service";
import { PAYOUT_ERROR_CODES, PartnerPayoutDomainError } from "../validators/partner-payout.schema";
import {
  AdminFinancialAuditHistoryQueryInput,
  AdminFinancialPoliciesQueryInput,
  AdminFinancialReconQueryInput,
} from "../validators/admin-financial-operations.schema";

export interface AdminFinancialOpsDeps {
  dbPool?: { query: (sql: string, params?: any[]) => Promise<{ rows: any[] }> };
}

export interface AdminFinancialOverviewDto {
  generatedAt: string;
  readOnly: true;
  payoutExecutionActive: false;
  kycMutationsActive: false;
  partners: {
    total: number;
    active: number;
    paused: number;
    suspended: number;
    terminated: number;
  } | null;
  kycSummary: {
    visible: boolean;
    requiredCapability: "PAYOUT_KYC_VIEW";
    pendingReview: number | null;
    verified: number | null;
    rejected: number | null;
    unverified: number | null;
    bankVerified: number | null;
    bankPending: number | null;
  };
  recordedLedger: {
    available: boolean;
    totalEntries: number | null;
    totalEarnedPaise: string | null;
    statusBreakdown: {
      pending: { count: number; paise: string };
      available: { count: number; paise: string };
      reserved: { count: number; paise: string };
      paid: { count: number; paise: string };
      reversed: { count: number; paise: string };
      disputed: { count: number; paise: string };
    } | null;
  };
  reconciliationSummary: {
    available: boolean;
    openDiscrepanciesCount: number | null;
    criticalAlertsCount: number | null;
    lastRunAt: string | null;
    lastRunStatus: string | null;
  };
  policyReadiness: {
    totalPolicies: number;
    approvedPolicies: number;
    pendingReviewPolicies: number;
    allPoliciesLocked: boolean;
    commissionApprovalStatus: string;
    blockingReasons: string[];
  };
  unavailableData: string[];
}

export interface AdminFinancialPolicyItemDto {
  id: string;
  policyKey: string;
  title: string;
  category: string;
  categoryLabel: string;
  description: string;
  status: string;
  risk: string;
  currentConfiguredValue: string;
  recommendedValue: string;
  requiredReviewerRoles: string[];
  requiredApprovalCount: number;
  requiresExternalValidation: boolean;
  externalValidationType: string | null;
  parentPolicyIds: string[];
  childPolicyIds: string[];
  dependentFeatures: string[];
  blockingReason: string;
  approvalActionsEnabled: false;
}

export interface AdminFinancialReconciliationResponseDto {
  checkedAt: string;
  readOnly: true;
  autoRepairPerformed: false;
  partnerOptions: Array<{
    id: string;
    partnerCode: string;
    displayName: string;
    status: string;
  }>;
  selectedPartnerId: string | null;
  appliedFilters: {
    code: string;
    severity: string;
    from: string | null;
    to: string | null;
  };
  report: PartnerLedgerReconciliationReport | null;
  filteredDiscrepancies: LedgerDiscrepancyRecord[];
  recentPersistedRuns: Array<{
    id: string;
    runType: string;
    status: string;
    earningsChecked: number;
    discrepanciesCount: number;
    criticalCount: number;
    warningCount: number;
    startedAt: string;
    completedAt: string | null;
  }>;
  unavailableData: string[];
}

export interface AdminFinancialAuditEventDto {
  id: string;
  category: "kyc" | "reconciliation" | "policy" | "payout";
  sourceTable: string;
  partnerId: string | null;
  partnerCode: string | null;
  entityRef: string;
  action: string;
  actorRole: string;
  transitionSummary: string | null;
  reasonOrNotes: string | null;
  requestId: string | null;
  createdAt: string;
}

export interface AdminFinancialAuditHistoryResponseDto {
  readOnly: true;
  kycAuditIncluded: boolean;
  appliedFilters: {
    category: "all" | "kyc" | "reconciliation" | "policy" | "payout";
    partnerId: string | null;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  items: AdminFinancialAuditEventDto[];
  unavailableSources: string[];
}

export interface AdminKycWorkflowReadinessDto {
  readOnly: true;
  mutationEndpointsActive: false;
  twoActorVerificationEnabled: true;
  optionModel: "OPTION_B_TWO_ACTOR_VERIFICATION";
  requiredCapabilities: {
    view: "PAYOUT_KYC_VIEW";
    verify: "PAYOUT_KYC_VERIFY";
    reveal: "PAYOUT_KYC_REVEAL";
  };
  policyBlockers: Array<{
    id: string;
    title: string;
    status: string;
    reason: string;
  }>;
  workflowStages: Array<{
    stage: number;
    name: string;
    capability: string;
    status: "active_read_only" | "blocked_by_policy";
    notes: string;
  }>;
}

const SAFE_AUDIT_REASON_REGEX =
  /razorpay|webhook|stack trace|\bat\s+[A-Za-z0-9_.]+\s*\(|sqlstate|errcode|econnrefused|prisma|postgrest|supabase|postgres:\/\/|aes-256-gcm/i;

function sanitizeAuditNote(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (SAFE_AUDIT_REASON_REGEX.test(trimmed)) {
    return "Note scrubbed by financial safety policy.";
  }
  return sanitizeRejectionReasonForDisplay(trimmed);
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  return typeof val === "string" && val.trim() ? val : new Date(0).toISOString();
}

function getDependentFeaturesForPolicy(policy: PolicyDefinition): string[] {
  const map: Record<string, string[]> = {
    "POL-001": ["Payment Attribution Commission Accrual", "Partner Earnings Ledger Credits"],
    "POL-002": ["GST Backward Extraction", "Tax Invoice Breakdown"],
    "POL-006": ["Coupon vs Referral Attribution Matrix"],
    "POL-007": ["Coupon Last-Touch Override"],
    "POL-008": ["Signup-to-Payment Lookback Window"],
    "POL-009": ["Subscription Renewal Commission Eligibility"],
    "POL-010": ["Ledger Maturation (pending -> available)"],
    "POL-011": ["Full Refund Automated Commission Reversal"],
    "POL-012": ["Partial Refund Proportional Debit"],
    "POL-013": ["Chargeback & Dispute Clawback"],
    "POL-016": ["Minimum Payout Withdrawal Threshold"],
    "POL-017": ["Payout Release Cadence"],
    "POL-018": ["Payout Request Frequency Bounds"],
    "POL-019": ["Expert vs Partner System Separation"],
    "POL-021": ["Partner KYC Verify / Reject Mutation Endpoints"],
    "POL-022": ["Bank Penny-Drop & UPI Destination Verification"],
    "POL-023": ["Statutory TDS Withholding Calculation"],
    "POL-024": ["Append-Only Partner Ledger Invariant"],
    "POL-025": ["Strict Wallet / User Wallet Separation"],
  };
  return (
    map[policy.id] || [
      `${policy.categoryLabel} Operational Governance`,
      "Pre-Payout Financial Sign-Off",
    ]
  );
}

function getBlockingReasonForPolicy(policy: PolicyDefinition): string {
  if (policy.status === "approved") {
    return "Approved";
  }
  const externalNote = policy.requiresExternalValidation
    ? ` Requires external validation (${policy.externalValidationType || "legal/tax review"}).`
    : "";
  return `Governance status is '${policy.status}' (requires [${policy.requiredReviewerRoles.join(", ")}]).${externalNote}`;
}

export class AdminFinancialOperationsService {
  private static async checkExistingTables(
    pool: { query: (sql: string, params?: any[]) => Promise<{ rows: any[] }> },
    tableNames: string[]
  ): Promise<Set<string>> {
    const res = await pool.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
      [tableNames]
    );
    return new Set((res.rows || []).map((r: any) => String(r.table_name)));
  }

  public static async getOverview(
    params: { capabilities: readonly PayoutCapability[] },
    deps?: AdminFinancialOpsDeps
  ): Promise<AdminFinancialOverviewDto> {
    const pool = deps?.dbPool ?? getDbPool();
    const hasKycView = params.capabilities.includes(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW);
    const unavailableData: string[] = [];

    const requiredTables = [
      "partners",
      "partner_earnings",
      "partner_payout_profiles",
      "financial_discrepancies",
      "financial_reconciliation_runs",
    ];
    // Parallelize independent read-only checks & policy fetch while preserving strict read-only semantics
    const [present, policies] = await Promise.all([
      this.checkExistingTables(pool, requiredTables),
      FinancialPolicyGovernanceService.getPolicies(),
    ]);
    for (const t of requiredTables) {
      if (!present.has(t)) {
        unavailableData.push(`table public.${t}`);
      }
    }

    const [pRes, kycRes, earnRes, discRes, runRes, policySummary] = await Promise.all([
      present.has("partners")
        ? pool.query(
            `
            SELECT
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'active')::int AS active,
              COUNT(*) FILTER (WHERE status = 'paused')::int AS paused,
              COUNT(*) FILTER (WHERE status = 'suspended')::int AS suspended,
              COUNT(*) FILTER (WHERE status = 'terminated')::int AS terminated
            FROM public.partners
            `,
            []
          )
        : Promise.resolve(null),
      hasKycView && present.has("partner_payout_profiles")
        ? pool.query(
            `
            SELECT
              COUNT(*) FILTER (WHERE kyc_status = 'pending_review')::int AS pending_review,
              COUNT(*) FILTER (WHERE kyc_status = 'verified')::int AS verified,
              COUNT(*) FILTER (WHERE kyc_status = 'rejected')::int AS rejected,
              COUNT(*) FILTER (WHERE kyc_status = 'unverified')::int AS unverified,
              COUNT(*) FILTER (WHERE bank_verification_status = 'verified')::int AS bank_verified,
              COUNT(*) FILTER (WHERE bank_verification_status = 'pending')::int AS bank_pending
            FROM public.partner_payout_profiles
            `,
            []
          )
        : Promise.resolve(null),
      present.has("partner_earnings")
        ? pool.query(
            `
            SELECT
              COUNT(*)::int AS total_entries,
              COALESCE(SUM(earned_amount_paise), 0)::text AS total_earned_paise,
              COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count,
              COALESCE(SUM(earned_amount_paise) FILTER (WHERE status = 'pending'), 0)::text AS pending_paise,
              COUNT(*) FILTER (WHERE status = 'available')::int AS available_count,
              COALESCE(SUM(earned_amount_paise) FILTER (WHERE status = 'available'), 0)::text AS available_paise,
              COUNT(*) FILTER (WHERE status = 'reserved')::int AS reserved_count,
              COALESCE(SUM(earned_amount_paise) FILTER (WHERE status = 'reserved'), 0)::text AS reserved_paise,
              COUNT(*) FILTER (WHERE status = 'paid')::int AS paid_count,
              COALESCE(SUM(earned_amount_paise) FILTER (WHERE status = 'paid'), 0)::text AS paid_paise,
              COUNT(*) FILTER (WHERE status IN ('reversed', 'cancelled_refunded'))::int AS reversed_count,
              COALESCE(SUM(earned_amount_paise) FILTER (WHERE status IN ('reversed', 'cancelled_refunded')), 0)::text AS reversed_paise,
              COUNT(*) FILTER (WHERE status = 'disputed')::int AS disputed_count,
              COALESCE(SUM(earned_amount_paise) FILTER (WHERE status = 'disputed'), 0)::text AS disputed_paise
            FROM public.partner_earnings
            `,
            []
          )
        : Promise.resolve(null),
      present.has("financial_discrepancies") && present.has("financial_reconciliation_runs")
        ? pool.query(
            `
            SELECT
              COUNT(*) FILTER (WHERE resolution_status IN ('open', 'under_review'))::int AS open_count,
              COUNT(*) FILTER (WHERE resolution_status IN ('open', 'under_review') AND severity = 'critical')::int AS critical_count
            FROM public.financial_discrepancies
            `,
            []
          )
        : Promise.resolve(null),
      present.has("financial_discrepancies") && present.has("financial_reconciliation_runs")
        ? pool.query(
            `
            SELECT status, started_at, completed_at
            FROM public.financial_reconciliation_runs
            ORDER BY started_at DESC, id DESC
            LIMIT 1
            `,
            []
          )
        : Promise.resolve(null),
      FinancialPolicyGovernanceService.getOverviewMetrics(policies),
    ]);

    let partnersSummary: AdminFinancialOverviewDto["partners"] = null;
    if (pRes) {
      const row = pRes.rows[0] || {};
      partnersSummary = {
        total: Number(row.total ?? 0),
        active: Number(row.active ?? 0),
        paused: Number(row.paused ?? 0),
        suspended: Number(row.suspended ?? 0),
        terminated: Number(row.terminated ?? 0),
      };
    }

    let kycSummary: AdminFinancialOverviewDto["kycSummary"] = {
      visible: hasKycView,
      requiredCapability: "PAYOUT_KYC_VIEW",
      pendingReview: null,
      verified: null,
      rejected: null,
      unverified: null,
      bankVerified: null,
      bankPending: null,
    };

    if (kycRes) {
      const row = kycRes.rows[0] || {};
      kycSummary = {
        visible: true,
        requiredCapability: "PAYOUT_KYC_VIEW",
        pendingReview: Number(row.pending_review ?? 0),
        verified: Number(row.verified ?? 0),
        rejected: Number(row.rejected ?? 0),
        unverified: Number(row.unverified ?? 0),
        bankVerified: Number(row.bank_verified ?? 0),
        bankPending: Number(row.bank_pending ?? 0),
      };
    }

    let recordedLedger: AdminFinancialOverviewDto["recordedLedger"] = {
      available: false,
      totalEntries: null,
      totalEarnedPaise: null,
      statusBreakdown: null,
    };

    if (earnRes) {
      const row = earnRes.rows[0] || {};
      const totalEntries = Number(row.total_entries ?? 0);
      recordedLedger = {
        available: true,
        totalEntries,
        // Never represent "no recorded rows" as a real INR wallet balance
        totalEarnedPaise: totalEntries > 0 ? String(row.total_earned_paise ?? "0") : null,
        statusBreakdown:
          totalEntries > 0
            ? {
                pending: { count: Number(row.pending_count ?? 0), paise: String(row.pending_paise ?? "0") },
                available: { count: Number(row.available_count ?? 0), paise: String(row.available_paise ?? "0") },
                reserved: { count: Number(row.reserved_count ?? 0), paise: String(row.reserved_paise ?? "0") },
                paid: { count: Number(row.paid_count ?? 0), paise: String(row.paid_paise ?? "0") },
                reversed: { count: Number(row.reversed_count ?? 0), paise: String(row.reversed_paise ?? "0") },
                disputed: { count: Number(row.disputed_count ?? 0), paise: String(row.disputed_paise ?? "0") },
              }
            : null,
      };
    }

    let reconciliationSummary: AdminFinancialOverviewDto["reconciliationSummary"] = {
      available: false,
      openDiscrepanciesCount: null,
      criticalAlertsCount: null,
      lastRunAt: null,
      lastRunStatus: null,
    };

    if (discRes && runRes) {
      const dRow = discRes.rows[0] || {};
      const rRow = runRes.rows[0] || null;
      reconciliationSummary = {
        available: true,
        openDiscrepanciesCount: Number(dRow.open_count ?? 0),
        criticalAlertsCount: Number(dRow.critical_count ?? 0),
        lastRunAt: rRow ? toIsoString(rRow.completed_at || rRow.started_at) : null,
        lastRunStatus: rRow ? String(rRow.status) : null,
      };
    }

    const attrPolicy = PaymentAttributionService.getPolicyConfig();

    const approvedCount = policies.filter((p) => p.status === "approved").length;
    const pendingReviewCount = policies.filter((p) => p.status === "pending_review").length;

    const blockingReasons: string[] = [];
    if (attrPolicy.approvalStatus !== "approved") {
      blockingReasons.push(
        `Commission attribution policy '${attrPolicy.policyVersion}' is '${attrPolicy.approvalStatus}'.`
      );
    }
    if (approvedCount < policies.length) {
      blockingReasons.push(
        `${policies.length - approvedCount} of ${policies.length} canonical financial policies (POL-001..POL-030) await business/legal sign-off.`
      );
    }
    blockingReasons.push(
      "KYC verification mutations remain blocked pending POL-021, POL-022 & BDR-07."
    );
    blockingReasons.push(
      "Partner payout creation, earnings reservation, and settlement remain disabled."
    );

    return {
      generatedAt: new Date().toISOString(),
      readOnly: true,
      payoutExecutionActive: false,
      kycMutationsActive: false,
      partners: partnersSummary,
      kycSummary,
      recordedLedger,
      reconciliationSummary,
      policyReadiness: {
        totalPolicies: policySummary.totalPolicies ?? policies.length,
        approvedPolicies: approvedCount,
        pendingReviewPolicies: pendingReviewCount,
        allPoliciesLocked: approvedCount === 0,
        commissionApprovalStatus: attrPolicy.approvalStatus,
        blockingReasons,
      },
      unavailableData,
    };
  }

  public static async listPoliciesReadiness(query: AdminFinancialPoliciesQueryInput): Promise<{
    readOnly: true;
    total: number;
    approvedCount: number;
    items: AdminFinancialPolicyItemDto[];
  }> {
    const policies = await FinancialPolicyGovernanceService.getPolicies({
      category: query.category as any,
      status: query.status as any,
    });
    const searchLower = query.search ? query.search.toLowerCase() : "";

    const filtered = policies.filter((p) => {
      if (!searchLower) return true;
      return (
        p.id.toLowerCase().includes(searchLower) ||
        p.title.toLowerCase().includes(searchLower) ||
        p.policyKey.toLowerCase().includes(searchLower) ||
        p.categoryLabel.toLowerCase().includes(searchLower)
      );
    });

    return {
      readOnly: true,
      total: filtered.length,
      approvedCount: filtered.filter((p) => p.status === "approved").length,
      items: filtered.map((p) => ({
        id: p.id,
        policyKey: p.policyKey,
        title: p.title,
        category: p.category,
        categoryLabel: p.categoryLabel,
        description: p.description,
        status: p.status,
        risk: p.risk,
        currentConfiguredValue: p.currentConfiguredValue,
        recommendedValue: p.recommendedValue,
        requiredReviewerRoles: [...p.requiredReviewerRoles],
        requiredApprovalCount: p.requiredApprovalCount,
        requiresExternalValidation: p.requiresExternalValidation,
        externalValidationType: p.externalValidationType || null,
        parentPolicyIds: [...p.parentPolicyIds],
        childPolicyIds: [...p.childPolicyIds],
        dependentFeatures: getDependentFeaturesForPolicy(p),
        blockingReason: getBlockingReasonForPolicy(p),
        approvalActionsEnabled: false,
      })),
    };
  }

  public static async getKycWorkflowReadiness(): Promise<AdminKycWorkflowReadinessDto> {
    const policies = await FinancialPolicyGovernanceService.getPolicies();
    const findStatus = (id: string) =>
      policies.find((p) => p.id === id) || {
        id,
        title: id,
        status: "pending_review",
      };

    const pol21 = findStatus("POL-021");
    const pol22 = findStatus("POL-022");

    return {
      readOnly: true,
      mutationEndpointsActive: false,
      twoActorVerificationEnabled: true,
      optionModel: "OPTION_B_TWO_ACTOR_VERIFICATION",
      requiredCapabilities: {
        view: PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW,
        verify: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
        reveal: PAYOUT_CAPABILITIES.PAYOUT_KYC_REVEAL,
      },
      policyBlockers: [
        {
          id: pol21.id,
          title: pol21.title,
          status: pol21.status,
          reason: "Mandatory KYC threshold & verification gate rules are pending legal/compliance approval.",
        },
        {
          id: pol22.id,
          title: pol22.title,
          status: pol22.status,
          reason: "Bank verification mode (penny-drop / IFSC / VPA) awaits approval.",
        },
        {
          id: "BDR-07",
          title: "Partner Payout & KYC Business Decision BDR-07",
          status: "unresolved",
          reason: "Legal & compliance KYC verification SLA and rejection rules remain unresolved.",
        },
      ],
      workflowStages: [
        {
          stage: 1,
          name: "Masked KYC Queue & Detail Inspection",
          capability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW,
          status: "active_read_only",
          notes: "Enforced by GET /api/admin/partners/kyc & /:profileId (settlement_operator excluded).",
        },
        {
          stage: 2,
          name: "Stage-1 KYC Review Attribution",
          capability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
          status: "blocked_by_policy",
          notes: "Will persist server-derived reviewed_by UUID before Two-Actor approval.",
        },
        {
          stage: 3,
          name: "Stage-2 Two-Actor KYC Verify / Reject",
          capability: PAYOUT_CAPABILITIES.PAYOUT_KYC_VERIFY,
          status: "blocked_by_policy",
          notes: "Guarded by PayoutRbacService.authorizeTwoActorVerification (actor !== reviewer && actor !== partnerOwner).",
        },
        {
          stage: 4,
          name: "Audit-Logged Sensitive PII Reveal",
          capability: PAYOUT_CAPABILITIES.PAYOUT_KYC_REVEAL,
          status: "blocked_by_policy",
          notes: "Requires FinancialApprover / SuperAdmin + PAYOUT_KYC_REVEAL + append-only partner_kyc_audit_logs.",
        },
      ],
    };
  }

  public static async getPartnerReconciliation(
    query: AdminFinancialReconQueryInput,
    deps?: AdminFinancialOpsDeps
  ): Promise<AdminFinancialReconciliationResponseDto> {
    const pool = deps?.dbPool ?? getDbPool();
    const unavailableData: string[] = [];

    const present = await this.checkExistingTables(pool, [
      "partners",
      "financial_reconciliation_runs",
    ]);

    let partnerOptions: AdminFinancialReconciliationResponseDto["partnerOptions"] = [];
    if (present.has("partners")) {
      const pRes = await pool.query(
        `
        SELECT id, partner_code, display_name, status
        FROM public.partners
        ORDER BY created_at DESC, id ASC
        LIMIT 100
        `,
        []
      );
      partnerOptions = (pRes.rows || []).map((r: any) => ({
        id: String(r.id),
        partnerCode: String(r.partner_code),
        displayName: String(r.display_name),
        status: String(r.status),
      }));
    } else {
      unavailableData.push("table public.partners");
    }

    let report: PartnerLedgerReconciliationReport | null = null;
    let filteredDiscrepancies: LedgerDiscrepancyRecord[] = [];

    if (query.partnerId) {
      if (present.has("partners")) {
        const existsRes = await pool.query(
          `SELECT id FROM public.partners WHERE id = $1::uuid LIMIT 1`,
          [query.partnerId]
        );
        if (!existsRes.rows || existsRes.rows.length === 0) {
          throw new PartnerPayoutDomainError(
            "Partner not found for reconciliation inspection.",
            404,
            PAYOUT_ERROR_CODES.VALIDATION_ERROR
          );
        }
      }

      report = await PartnerLedgerReconciliationService.reconcilePartnerLedger(
        query.partnerId,
        pool
      );

      const fromMs = query.from ? new Date(`${query.from}T00:00:00.000Z`).getTime() : null;
      const toMs = query.to ? new Date(`${query.to}T00:00:00.000Z`).getTime() + 86400000 : null;

      filteredDiscrepancies = report.discrepancies.filter((d) => {
        if (query.code && query.code !== "all" && d.code !== query.code) {
          return false;
        }
        if (query.severity && query.severity !== "all" && d.severity !== query.severity) {
          return false;
        }
        if (fromMs !== null && toMs !== null) {
          const detectedMs = new Date(d.detectedAt).getTime();
          if (Number.isNaN(detectedMs) || detectedMs < fromMs || detectedMs >= toMs) {
            return false;
          }
        }
        return true;
      });
    }

    let recentPersistedRuns: AdminFinancialReconciliationResponseDto["recentPersistedRuns"] = [];
    if (present.has("financial_reconciliation_runs")) {
      const runsRes = await pool.query(
        `
        SELECT
          id,
          run_type,
          status,
          earnings_checked,
          discrepancies_count,
          critical_count,
          warning_count,
          started_at,
          completed_at
        FROM public.financial_reconciliation_runs
        ORDER BY started_at DESC, id DESC
        LIMIT 10
        `,
        []
      );
      recentPersistedRuns = (runsRes.rows || []).map((r: any) => ({
        id: String(r.id),
        runType: String(r.run_type),
        status: String(r.status),
        earningsChecked: Number(r.earnings_checked ?? 0),
        discrepanciesCount: Number(r.discrepancies_count ?? 0),
        criticalCount: Number(r.critical_count ?? 0),
        warningCount: Number(r.warning_count ?? 0),
        startedAt: toIsoString(r.started_at),
        completedAt: r.completed_at ? toIsoString(r.completed_at) : null,
      }));
    } else {
      unavailableData.push("table public.financial_reconciliation_runs");
    }

    return {
      checkedAt: report?.checkedAt || new Date().toISOString(),
      readOnly: true,
      autoRepairPerformed: false,
      partnerOptions,
      selectedPartnerId: query.partnerId || null,
      appliedFilters: {
        code: query.code || "all",
        severity: query.severity || "all",
        from: query.from || null,
        to: query.to || null,
      },
      report,
      filteredDiscrepancies,
      recentPersistedRuns,
      unavailableData,
    };
  }

  public static async getAuditHistory(
    query: AdminFinancialAuditHistoryQueryInput,
    params: { capabilities: readonly PayoutCapability[] },
    deps?: AdminFinancialOpsDeps
  ): Promise<AdminFinancialAuditHistoryResponseDto> {
    const hasKycView = params.capabilities.includes(PAYOUT_CAPABILITIES.PAYOUT_KYC_VIEW);
    if (query.category === "kyc" && !hasKycView) {
      throw new PartnerPayoutDomainError(
        "Forbidden: Insufficient payout permissions (missing: PAYOUT_KYC_VIEW).",
        403,
        PAYOUT_ERROR_CODES.INSUFFICIENT_PAYOUT_PERMISSION
      );
    }

    const pool = deps?.dbPool ?? getDbPool();
    const present = await this.checkExistingTables(pool, [
      "partner_kyc_audit_logs",
      "financial_reconciliation_runs",
      "financial_policy_governance_events",
      "partner_payout_audit_logs",
      "partners",
    ]);

    const unavailableSources: string[] = [];
    const wantKyc =
      hasKycView && (query.category === "all" || query.category === "kyc");
    const wantRecon =
      !query.partnerId && (query.category === "all" || query.category === "reconciliation");
    const wantPolicy =
      !query.partnerId && (query.category === "all" || query.category === "policy");
    const wantPayout =
      query.category === "all" || query.category === "payout";

    const collected: AdminFinancialAuditEventDto[] = [];
    const perSourceCap = Math.min(query.page * query.limit + 50, 500);

    if (wantKyc) {
      if (present.has("partner_kyc_audit_logs")) {
        const res = await pool.query(
          `
          SELECT
            k.id,
            k.partner_id,
            p.partner_code,
            k.payout_profile_id,
            k.action,
            k.scope,
            k.from_kyc_status,
            k.to_kyc_status,
            k.from_bank_status,
            k.to_bank_status,
            k.actor_role,
            k.reason,
            k.request_id,
            k.created_at
          FROM public.partner_kyc_audit_logs k
          LEFT JOIN public.partners p ON p.id = k.partner_id
          WHERE ($1::uuid IS NULL OR k.partner_id = $1::uuid)
          ORDER BY k.created_at DESC, k.id DESC
          LIMIT $2
          `,
          [query.partnerId || null, perSourceCap]
        );
        for (const r of res.rows || []) {
          const transitionParts: string[] = [];
          if (r.from_kyc_status || r.to_kyc_status) {
            transitionParts.push(`KYC: ${r.from_kyc_status || "-"} -> ${r.to_kyc_status || "-"}`);
          }
          if (r.from_bank_status || r.to_bank_status) {
            transitionParts.push(`Bank: ${r.from_bank_status || "-"} -> ${r.to_bank_status || "-"}`);
          }
          collected.push({
            id: String(r.id),
            category: "kyc",
            sourceTable: "partner_kyc_audit_logs",
            partnerId: r.partner_id ? String(r.partner_id) : null,
            partnerCode: r.partner_code ? String(r.partner_code) : null,
            entityRef: `kyc_profile:${String(r.payout_profile_id).slice(0, 8)}`,
            action: String(r.action),
            actorRole: String(r.actor_role),
            transitionSummary: transitionParts.length > 0 ? transitionParts.join(" | ") : null,
            reasonOrNotes: sanitizeAuditNote(r.reason),
            requestId: sanitizeRequestIdForDisplay(r.request_id),
            createdAt: toIsoString(r.created_at),
          });
        }
      } else {
        unavailableSources.push("partner_kyc_audit_logs");
      }
    }

    if (wantRecon) {
      if (present.has("financial_reconciliation_runs")) {
        const res = await pool.query(
          `
          SELECT
            id,
            run_type,
            status,
            earnings_checked,
            discrepancies_count,
            critical_count,
            started_at,
            created_at
          FROM public.financial_reconciliation_runs
          ORDER BY created_at DESC, id DESC
          LIMIT $1
          `,
          [perSourceCap]
        );
        for (const r of res.rows || []) {
          collected.push({
            id: String(r.id),
            category: "reconciliation",
            sourceTable: "financial_reconciliation_runs",
            partnerId: null,
            partnerCode: null,
            entityRef: `recon_run:${String(r.id).slice(0, 8)}`,
            action: `reconciliation_${String(r.run_type)}`,
            actorRole: "financial_reviewer",
            transitionSummary: `status=${String(r.status)}, checked=${Number(r.earnings_checked ?? 0)}, discrepancies=${Number(r.discrepancies_count ?? 0)}`,
            reasonOrNotes:
              Number(r.critical_count ?? 0) > 0
                ? `${Number(r.critical_count)} critical alerts detected`
                : null,
            requestId: null,
            createdAt: toIsoString(r.created_at || r.started_at),
          });
        }
      } else {
        unavailableSources.push("financial_reconciliation_runs");
      }
    }

    if (wantPolicy) {
      if (present.has("financial_policy_governance_events")) {
        const res = await pool.query(
          `
          SELECT
            id,
            policy_id,
            version_number,
            event_type,
            actor_role,
            previous_status,
            new_status,
            notes,
            created_at
          FROM public.financial_policy_governance_events
          ORDER BY created_at DESC, id DESC
          LIMIT $1
          `,
          [perSourceCap]
        );
        for (const r of res.rows || []) {
          collected.push({
            id: String(r.id),
            category: "policy",
            sourceTable: "financial_policy_governance_events",
            partnerId: null,
            partnerCode: null,
            entityRef: `${String(r.policy_id)}@v${Number(r.version_number ?? 1)}`,
            action: String(r.event_type),
            actorRole: String(r.actor_role),
            transitionSummary: `${String(r.previous_status)} -> ${String(r.new_status)}`,
            reasonOrNotes: sanitizeAuditNote(r.notes),
            requestId: null,
            createdAt: toIsoString(r.created_at),
          });
        }
      } else {
        unavailableSources.push("financial_policy_governance_events");
      }
    }

    if (wantPayout) {
      if (present.has("partner_payout_audit_logs")) {
        const res = await pool.query(
          `
          SELECT
            a.id,
            a.payout_id,
            a.partner_id,
            p.partner_code,
            a.actor_role,
            a.action,
            a.from_status,
            a.to_status,
            a.reason,
            a.created_at
          FROM public.partner_payout_audit_logs a
          LEFT JOIN public.partners p ON p.id = a.partner_id
          WHERE ($1::uuid IS NULL OR a.partner_id = $1::uuid)
          ORDER BY a.created_at DESC, a.id DESC
          LIMIT $2
          `,
          [query.partnerId || null, perSourceCap]
        );
        for (const r of res.rows || []) {
          collected.push({
            id: String(r.id),
            category: "payout",
            sourceTable: "partner_payout_audit_logs",
            partnerId: r.partner_id ? String(r.partner_id) : null,
            partnerCode: r.partner_code ? String(r.partner_code) : null,
            entityRef: `payout:${String(r.payout_id).slice(0, 8)}`,
            action: String(r.action),
            actorRole: String(r.actor_role),
            transitionSummary:
              r.from_status || r.to_status
                ? `${r.from_status || "-"} -> ${r.to_status || "-"}`
                : null,
            reasonOrNotes: sanitizeAuditNote(r.reason),
            requestId: null,
            createdAt: toIsoString(r.created_at),
          });
        }
      } else {
        unavailableSources.push("partner_payout_audit_logs");
      }
    }

    collected.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
        b.id.localeCompare(a.id)
    );

    const total = collected.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const offset = (query.page - 1) * query.limit;
    const items = collected.slice(offset, offset + query.limit);

    return {
      readOnly: true,
      kycAuditIncluded: wantKyc && present.has("partner_kyc_audit_logs"),
      appliedFilters: {
        category: query.category,
        partnerId: query.partnerId || null,
      },
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
      },
      items,
      unavailableSources,
    };
  }
}
