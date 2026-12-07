// backend/src/services/partner-payout-eligibility.service.ts
import { getDbPool } from "../config/db";
import { AdminFinancialOperationsService } from "./admin-financial-operations.service";
import { FinancialPolicyGovernanceService } from "./financial-policy-governance.service";
import { PaymentAttributionService } from "./payment-attribution.service";
import { PayoutPiiCryptoService } from "./payout-pii-crypto.service";
import { serializePayoutDto } from "../utils/payout-serializer";
import { PartnerValidationError } from "./partner.service";

export interface PayoutEligibilityBlocker {
  code: string;
  category:
    | "policy"
    | "bdr"
    | "kyc"
    | "schema"
    | "account"
    | "ledger"
    | "reconciliation"
    | "active_payout"
    | "clawback"
    | "crypto"
    | "provider";
  severity: "blocking";
  message: string;
  ref?: string;
}

export interface PartnerPayoutEligibilityResult {
  eligible: boolean;
  blocked: boolean;
  blockers: PayoutEligibilityBlocker[];
  checkedAt: string;
  policyReadiness: {
    commissionApprovalStatus: string;
    approvedPoliciesCount: number;
    totalPoliciesCount: number;
    missingRequiredPolicies: string[];
    missingBdrs: string[];
    minThresholdConfigured: boolean;
    frequencyConfigured: boolean;
    tdsPolicyApproved: boolean;
  };
  kycReadiness: {
    profileExists: boolean;
    preferredMethod: "bank_transfer" | "upi" | null;
    maskedDestination: string | null;
    kycStatus: string | null;
    bankVerificationStatus: string | null;
    kycMutationAuthorized: boolean;
  };
  payoutReadiness: {
    operational: boolean;
    mutationEnabled: boolean;
    providerConfigured: boolean;
    migration0079Applied: boolean;
    rbacOperatorsReady: boolean;
    cryptoConfigured: boolean;
    partnerStatus: string | null;
    activePayoutId: string | null;
    availableRecordedCount: number;
    availableRecordedPaise: string | null;
    reservedRecordedPaise: string | null;
    disputedCount: number;
    outstandingClawbackPaise: string;
    openDiscrepanciesCount: number;
  };
}

export interface PartnerPayoutHistoryItemDto {
  id: string;
  payoutNumber: string;
  status: string;
  payoutMethod: string;
  maskedDestination: string | null;
  currency: string;
  reservedEarningsPaise: string;
  clawbackOffsetPaise: string;
  grossAmountPaise: string;
  tdsRateBps: number;
  tdsPaise: string;
  netPayablePaise: string;
  failureReason: string | null;
  reviewedAt: string | null;
  settledAt: string | null;
  createdAt: string;
  updatedAt: string;
  timeline: Array<{
    id: string;
    action: string;
    actorRole: string;
    fromStatus: string | null;
    toStatus: string | null;
    reason: string | null;
    createdAt: string;
  }>;
}

export interface PartnerPayoutHistoryResponseDto {
  readOnly: true;
  remittanceAuthorized: false;
  remittanceBlockedReason: string;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  items: PartnerPayoutHistoryItemDto[];
}

export interface PayoutEligibilityDeps {
  dbPool?: { query: (sql: string, params?: any[]) => Promise<{ rows: any[] }> };
  settlementProviderConfigured?: boolean;
  rbacOperatorsReady?: boolean;
  bdrApprovedSet?: ReadonlySet<string>;
}

const REQUIRED_PAYOUT_POLICIES = [
  "POL-001",
  "POL-010",
  "POL-011",
  "POL-016",
  "POL-017",
  "POL-018",
  "POL-019",
  "POL-021",
  "POL-022",
  "POL-023",
  "POL-024",
  "POL-025",
] as const;

const REQUIRED_BDRS = [
  "BDR-01",
  "BDR-02",
  "BDR-03",
  "BDR-04",
  "BDR-05",
  "BDR-06",
  "BDR-07",
  "BDR-08",
  "BDR-09",
  "BDR-10",
] as const;

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

export function maskSnapshotDestination(
  method: unknown,
  snapshot: any
): string | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  if (method === "upi") {
    return typeof snapshot.upiIdMasked === "string"
      ? snapshot.upiIdMasked
      : typeof snapshot.upi_id_masked === "string"
        ? snapshot.upi_id_masked
        : null;
  }
  const last4 =
    snapshot.accountNumberLast4 ||
    snapshot.account_number_last4 ||
    snapshot.last4;
  return typeof last4 === "string" && /^\d{4}$/.test(last4)
    ? `XXXX${last4}`
    : null;
}

export class PartnerPayoutEligibilityService {
  /**
   * Evaluates strictly read-only Partner payout eligibility across account status,
   * KYC/bank verification, ledger earnings, clawbacks, disputes, reconciliation alerts,
   * migration 0079 constraint status, crypto keys, settlement provider config, and POL/BDR approvals.
   */
  public static async evaluateEligibility(
    partnerId: string,
    deps?: PayoutEligibilityDeps
  ): Promise<PartnerPayoutEligibilityResult> {
    if (!partnerId || typeof partnerId !== "string" || !partnerId.trim()) {
      throw new PartnerValidationError("Verified partner ID is required for eligibility evaluation.");
    }

    const pool = deps?.dbPool ?? getDbPool();
    const checkedAt = new Date().toISOString();
    const blockers: PayoutEligibilityBlocker[] = [];

    // 1. Check required tables & Composite FK migration 0079
    const requiredTables = [
      "partners",
      "partner_payout_profiles",
      "partner_earnings",
      "partner_payouts",
      "partner_commission_reversals",
      "partner_payout_clawback_allocations",
      "financial_discrepancies",
    ];
    const tablesRes = await pool.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
      [requiredTables]
    );
    const present = new Set((tablesRes.rows || []).map((r: any) => String(r.table_name)));

    let migration0079Applied = false;
    try {
      const fkRes = await pool.query(
        `
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.partner_earnings'::regclass
          AND conname = 'fk_partner_earnings_payout_partner'
        `,
        []
      );
      migration0079Applied = (fkRes.rows || []).length > 0;
    } catch {
      migration0079Applied = false;
    }

    if (!migration0079Applied) {
      blockers.push({
        code: "MIGRATION_0079_REQUIRED",
        category: "schema",
        severity: "blocking",
        message:
          "Composite foreign key fk_partner_earnings_payout_partner (migration 0079) is not yet applied.",
        ref: "0079_partner_earnings_composite_payout_fk",
      });
    }

    // 2. Partner status check
    let partnerStatus: string | null = null;
    if (present.has("partners")) {
      const pRes = await pool.query(
        `SELECT id, status FROM public.partners WHERE id = $1::uuid LIMIT 1`,
        [partnerId]
      );
      partnerStatus = pRes.rows?.[0]?.status ? String(pRes.rows[0].status) : null;
      if (!partnerStatus || partnerStatus !== "active") {
        blockers.push({
          code: "PARTNER_NOT_ACTIVE",
          category: "account",
          severity: "blocking",
          message: partnerStatus
            ? `Partner account status is '${partnerStatus}' (must be 'active').`
            : "Partner account record was not found.",
        });
      }
    } else {
      blockers.push({
        code: "PARTNERS_TABLE_MISSING",
        category: "schema",
        severity: "blocking",
        message: "Required table public.partners is unavailable.",
      });
    }

    // 3. Payout profile & KYC / Bank verification check (NO raw PII read)
    let kycReadiness: PartnerPayoutEligibilityResult["kycReadiness"] = {
      profileExists: false,
      preferredMethod: null,
      maskedDestination: null,
      kycStatus: null,
      bankVerificationStatus: null,
      kycMutationAuthorized: false,
    };

    const kycWorkflow = await AdminFinancialOperationsService.getKycWorkflowReadiness();
    kycReadiness.kycMutationAuthorized = kycWorkflow.mutationEndpointsActive;

    if (present.has("partner_payout_profiles")) {
      const profRes = await pool.query(
        `
        SELECT
          preferred_method,
          account_number_last4,
          upi_id_masked,
          kyc_status,
          bank_verification_status
        FROM public.partner_payout_profiles
        WHERE partner_id = $1::uuid
        LIMIT 1
        `,
        [partnerId]
      );
      const prof = profRes.rows?.[0];
      if (!prof) {
        blockers.push({
          code: "PAYOUT_PROFILE_MISSING",
          category: "kyc",
          severity: "blocking",
          message: "No encrypted payout profile has been submitted by this Partner.",
        });
      } else {
        const maskedDestination =
          prof.preferred_method === "upi"
            ? prof.upi_id_masked ?? null
            : prof.account_number_last4
              ? `XXXX${prof.account_number_last4}`
              : null;

        kycReadiness = {
          profileExists: true,
          preferredMethod: prof.preferred_method,
          maskedDestination,
          kycStatus: String(prof.kyc_status),
          bankVerificationStatus: String(prof.bank_verification_status),
          kycMutationAuthorized: kycWorkflow.mutationEndpointsActive,
        };

        if (prof.kyc_status !== "verified") {
          blockers.push({
            code: "KYC_NOT_VERIFIED",
            category: "kyc",
            severity: "blocking",
            message: `Partner KYC status is '${prof.kyc_status}' (must be 'verified').`,
          });
        }
        if (prof.bank_verification_status !== "verified") {
          blockers.push({
            code: "BANK_DESTINATION_NOT_VERIFIED",
            category: "kyc",
            severity: "blocking",
            message: `Bank/UPI destination verification status is '${prof.bank_verification_status}' (must be 'verified').`,
          });
        }
      }
    } else {
      blockers.push({
        code: "PAYOUT_PROFILES_TABLE_MISSING",
        category: "schema",
        severity: "blocking",
        message: "Required table public.partner_payout_profiles is unavailable.",
      });
    }

    // 4. Ledger earnings (available, reserved, disputed), active payouts, clawbacks & discrepancies
    let availableCount = 0;
    let availablePaise = 0n;
    let reservedPaise = 0n;
    let disputedCount = 0;
    let hasRecordedEarnings = false;

    if (present.has("partner_earnings")) {
      const earnRes = await pool.query(
        `
        SELECT
          COUNT(*)::int AS total_rows,
          COUNT(*) FILTER (WHERE status = 'available' AND payout_id IS NULL)::int AS available_count,
          COALESCE(SUM(earned_amount_paise) FILTER (WHERE status = 'available' AND payout_id IS NULL), 0)::text AS available_paise,
          COALESCE(SUM(earned_amount_paise) FILTER (WHERE status = 'reserved'), 0)::text AS reserved_paise,
          COUNT(*) FILTER (WHERE status = 'disputed')::int AS disputed_count
        FROM public.partner_earnings
        WHERE partner_id = $1::uuid
        `,
        [partnerId]
      );
      const row = earnRes.rows?.[0] || {};
      hasRecordedEarnings = Number(row.total_rows ?? 0) > 0;
      availableCount = Number(row.available_count ?? 0);
      availablePaise = BigInt(row.available_paise ?? "0");
      reservedPaise = BigInt(row.reserved_paise ?? "0");
      disputedCount = Number(row.disputed_count ?? 0);

      if (disputedCount > 0) {
        blockers.push({
          code: "DISPUTED_EARNINGS_PRESENT",
          category: "ledger",
          severity: "blocking",
          message: `${disputedCount} disputed earning record(s) require resolution before payout.`,
        });
      }
      if (availableCount === 0 || availablePaise <= 0n) {
        blockers.push({
          code: "NO_AVAILABLE_RECORDED_EARNINGS",
          category: "ledger",
          severity: "blocking",
          message: "No matured available recorded partner earnings exist for withdrawal.",
        });
      }
    } else {
      blockers.push({
        code: "PARTNER_EARNINGS_TABLE_MISSING",
        category: "schema",
        severity: "blocking",
        message: "Required table public.partner_earnings is unavailable.",
      });
    }

    let activePayoutId: string | null = null;
    if (present.has("partner_payouts")) {
      const poRes = await pool.query(
        `
        SELECT id
        FROM public.partner_payouts
        WHERE partner_id = $1::uuid
          AND status IN ('requested', 'pending', 'processing')
        ORDER BY created_at DESC, id DESC
        LIMIT 1
        `,
        [partnerId]
      );
      activePayoutId = poRes.rows?.[0]?.id ? String(poRes.rows[0].id) : null;
      if (activePayoutId) {
        blockers.push({
          code: "ACTIVE_PAYOUT_IN_FLIGHT",
          category: "active_payout",
          severity: "blocking",
          message: "An active payout request is already in progress for this Partner.",
          ref: `payout:${activePayoutId.slice(0, 8)}`,
        });
      }
    }

    let outstandingClawbackPaise = 0n;
    if (
      present.has("partner_commission_reversals") &&
      present.has("partner_payout_clawback_allocations")
    ) {
      const cbRes = await pool.query(
        `
        SELECT
          GREATEST(
            COALESCE(
              (SELECT SUM(reversed_commission_paise)
               FROM public.partner_commission_reversals
               WHERE partner_id = $1::uuid AND status = 'clawback_liability_created'),
              0
            ) -
            COALESCE(
              (SELECT SUM(allocated_amount_paise)
               FROM public.partner_payout_clawback_allocations
               WHERE partner_id = $1::uuid AND status IN ('reserved', 'settled')),
              0
            ),
            0
          )::text AS outstanding_clawback_paise
        `,
        [partnerId]
      );
      outstandingClawbackPaise = BigInt(cbRes.rows?.[0]?.outstanding_clawback_paise ?? "0");
      if (outstandingClawbackPaise > 0n && availablePaise <= outstandingClawbackPaise) {
        blockers.push({
          code: "NET_BALANCE_BELOW_CLAWBACK",
          category: "clawback",
          severity: "blocking",
          message:
            "Available recorded earnings do not exceed outstanding clawback liabilities.",
        });
      }
    }

    let openDiscrepanciesCount = 0;
    if (present.has("financial_discrepancies")) {
      const dRes = await pool.query(
        `
        SELECT COUNT(*)::int AS open_count
        FROM public.financial_discrepancies
        WHERE partner_id = $1::uuid
          AND resolution_status IN ('open', 'under_review')
        `,
        [partnerId]
      );
      openDiscrepanciesCount = Number(dRes.rows?.[0]?.open_count ?? 0);
      if (openDiscrepanciesCount > 0) {
        blockers.push({
          code: "OPEN_RECONCILIATION_DISCREPANCIES",
          category: "reconciliation",
          severity: "blocking",
          message: `${openDiscrepanciesCount} unresolved financial reconciliation discrepancy alert(s) block payout release.`,
        });
      }
    }

    // 5. Governance policies POL-001..POL-030 & BDR-01..BDR-10 gates
    const policies = await FinancialPolicyGovernanceService.getPolicies();
    const policyMap = new Map(policies.map((p) => [p.id, p]));
    const approvedCount = policies.filter((p) => p.status === "approved").length;
    const missingRequiredPolicies = REQUIRED_PAYOUT_POLICIES.filter(
      (id) => policyMap.get(id)?.status !== "approved"
    );
    const attrConfig = PaymentAttributionService.getPolicyConfig();

    const approvedBdrSet = deps?.bdrApprovedSet ?? new Set<string>();
    const missingBdrs = REQUIRED_BDRS.filter((b) => !approvedBdrSet.has(b));

    if (attrConfig.approvalStatus !== "approved" || missingRequiredPolicies.length > 0) {
      blockers.push({
        code: "FINANCIAL_POLICIES_UNAPPROVED",
        category: "policy",
        severity: "blocking",
        message: `Required financial policies remain unapproved (${missingRequiredPolicies.join(", ")}).`,
      });
    }
    if (missingBdrs.length > 0) {
      blockers.push({
        code: "BUSINESS_DECISIONS_UNRESOLVED",
        category: "bdr",
        severity: "blocking",
        message: `Required Business Decision Register items remain unresolved (${missingBdrs.join(", ")}).`,
      });
    }

    // 6. Encryption, RBAC provisioning & settlement provider readiness
    let cryptoConfigured = false;
    try {
      PayoutPiiCryptoService.fromEnv();
      cryptoConfigured = true;
    } catch {
      cryptoConfigured = false;
      blockers.push({
        code: "PII_CRYPTO_NOT_CONFIGURED",
        category: "crypto",
        severity: "blocking",
        message: "Payout PII encryption keys are not configured in runtime environment.",
      });
    }

    const rbacOperatorsReady = deps?.rbacOperatorsReady ?? false;
    if (!rbacOperatorsReady) {
      blockers.push({
        code: "FINANCIAL_RBAC_NOT_PROVISIONED",
        category: "policy",
        severity: "blocking",
        message:
          "Financial reviewer, approver, and settlement operator RBAC assignments are not authorized/seeded.",
      });
    }

    const providerConfigured = deps?.settlementProviderConfigured ?? false;
    if (!providerConfigured) {
      blockers.push({
        code: "SETTLEMENT_PROVIDER_UNAPPROVED",
        category: "provider",
        severity: "blocking",
        message:
          "Settlement provider / manual NEFT/UPI execution decision (BDR-09) is not approved.",
      });
    }

    const policyApprovedAll =
      attrConfig.approvalStatus === "approved" && missingRequiredPolicies.length === 0;
    const eligible = blockers.length === 0;

    return {
      eligible,
      blocked: !eligible,
      blockers,
      checkedAt,
      policyReadiness: {
        commissionApprovalStatus: attrConfig.approvalStatus,
        approvedPoliciesCount: approvedCount,
        totalPoliciesCount: policies.length,
        missingRequiredPolicies: [...missingRequiredPolicies],
        missingBdrs: [...missingBdrs],
        minThresholdConfigured:
          policyMap.get("POL-016")?.status === "approved" && approvedBdrSet.has("BDR-04"),
        frequencyConfigured:
          policyMap.get("POL-017")?.status === "approved" && approvedBdrSet.has("BDR-05"),
        tdsPolicyApproved:
          policyMap.get("POL-023")?.status === "approved" && approvedBdrSet.has("BDR-06"),
      },
      kycReadiness,
      payoutReadiness: {
        operational: eligible,
        mutationEnabled: eligible,
        providerConfigured,
        migration0079Applied,
        rbacOperatorsReady,
        cryptoConfigured,
        partnerStatus,
        activePayoutId,
        availableRecordedCount: availableCount,
        // Never invent or display fake withdrawable numbers when no ledger rows exist
        availableRecordedPaise:
          hasRecordedEarnings || policyApprovedAll ? availablePaise.toString() : null,
        reservedRecordedPaise:
          hasRecordedEarnings || policyApprovedAll ? reservedPaise.toString() : null,
        disputedCount,
        outstandingClawbackPaise: outstandingClawbackPaise.toString(),
        openDiscrepanciesCount,
      },
    };
  }

  /**
   * Read-only paginated Partner payout history & immutable audit timeline.
   * Scoped strictly to `partnerId`. Exposes masked destination only.
   */
  public static async getPartnerPayoutHistory(
    partnerId: string,
    query: { page?: number | string; limit?: number | string } = {},
    deps?: PayoutEligibilityDeps
  ): Promise<PartnerPayoutHistoryResponseDto> {
    if (!partnerId || typeof partnerId !== "string" || !partnerId.trim()) {
      throw new PartnerValidationError("Verified partner ID is required.");
    }

    const page =
      query.page === undefined ? 1 : Number.parseInt(String(query.page), 10);
    const limit =
      query.limit === undefined ? 20 : Number.parseInt(String(query.limit), 10);
    if (!Number.isInteger(page) || page < 1 || page > 250) {
      throw new PartnerValidationError("page must be an integer between 1 and 250.");
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new PartnerValidationError("limit must be an integer between 1 and 50.");
    }

    const pool = deps?.dbPool ?? getDbPool();
    const tablesRes = await pool.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
      [["partner_payouts", "partner_payout_audit_logs"]]
    );
    const present = new Set((tablesRes.rows || []).map((r: any) => String(r.table_name)));

    const remittanceNotice =
      "Remittance advice and TDS statements remain blocked pending BDR-10 and CA/Legal approval.";

    if (!present.has("partner_payouts")) {
      return {
        readOnly: true,
        remittanceAuthorized: false,
        remittanceBlockedReason: remittanceNotice,
        pagination: { page, limit, total: 0, totalPages: 1 },
        items: [],
      };
    }

    const offset = (page - 1) * limit;
    const [countRes, rowsRes] = await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS total FROM public.partner_payouts WHERE partner_id = $1::uuid`,
        [partnerId]
      ),
      pool.query(
        `
        SELECT
          id,
          payout_number,
          status,
          payout_method,
          payout_destination_snapshot,
          currency,
          reserved_earnings_paise::text AS reserved_earnings_paise,
          clawback_offset_paise::text AS clawback_offset_paise,
          gross_amount_paise::text AS gross_amount_paise,
          tds_rate_bps,
          tds_paise::text AS tds_paise,
          net_payable_paise::text AS net_payable_paise,
          failure_reason,
          reviewed_at,
          settled_at,
          created_at,
          updated_at
        FROM public.partner_payouts
        WHERE partner_id = $1::uuid
        ORDER BY created_at DESC, id DESC
        LIMIT $2 OFFSET $3
        `,
        [partnerId, limit, offset]
      ),
    ]);

    const total = Number(countRes.rows?.[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const payoutRows = rowsRes.rows || [];
    const payoutIds = payoutRows.map((r: any) => r.id);

    const timelineMap = new Map<string, PartnerPayoutHistoryItemDto["timeline"]>();
    if (payoutIds.length > 0 && present.has("partner_payout_audit_logs")) {
      const logRes = await pool.query(
        `
        SELECT
          id,
          payout_id,
          action,
          actor_role,
          from_status,
          to_status,
          reason,
          created_at
        FROM public.partner_payout_audit_logs
        WHERE partner_id = $1::uuid
          AND payout_id = ANY($2::uuid[])
        ORDER BY created_at ASC, id ASC
        `,
        [partnerId, payoutIds]
      );
      for (const l of logRes.rows || []) {
        const list = timelineMap.get(l.payout_id) || [];
        list.push({
          id: String(l.id),
          action: String(l.action),
          actorRole: String(l.actor_role),
          fromStatus: l.from_status ? String(l.from_status) : null,
          toStatus: l.to_status ? String(l.to_status) : null,
          reason: l.reason ? String(l.reason).slice(0, 300) : null,
          createdAt: toIsoOrNull(l.created_at) || new Date(0).toISOString(),
        });
        timelineMap.set(l.payout_id, list);
      }
    }

    const items: PartnerPayoutHistoryItemDto[] = payoutRows.map((r: any) =>
      serializePayoutDto({
        id: String(r.id),
        payoutNumber: String(r.payout_number),
        status: String(r.status),
        payoutMethod: String(r.payout_method),
        maskedDestination: maskSnapshotDestination(
          r.payout_method,
          r.payout_destination_snapshot
        ),
        currency: String(r.currency || "INR"),
        reservedEarningsPaise: String(r.reserved_earnings_paise ?? "0"),
        clawbackOffsetPaise: String(r.clawback_offset_paise ?? "0"),
        grossAmountPaise: String(r.gross_amount_paise ?? "0"),
        tdsRateBps: Number(r.tds_rate_bps ?? 0),
        tdsPaise: String(r.tds_paise ?? "0"),
        netPayablePaise: String(r.net_payable_paise ?? "0"),
        failureReason: r.failure_reason ? String(r.failure_reason) : null,
        reviewedAt: toIsoOrNull(r.reviewed_at),
        settledAt: toIsoOrNull(r.settled_at),
        createdAt: toIsoOrNull(r.created_at) || new Date(0).toISOString(),
        updatedAt: toIsoOrNull(r.updated_at) || new Date(0).toISOString(),
        timeline: timelineMap.get(r.id) || [],
      })
    );

    return {
      readOnly: true,
      remittanceAuthorized: false,
      remittanceBlockedReason: remittanceNotice,
      pagination: { page, limit, total, totalPages },
      items,
    };
  }
}
