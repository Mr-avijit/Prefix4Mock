// backend/src/services/partner-earnings-read.service.ts
import { getDbPool } from "../config/db";
import { logger } from "../utils/logger";
import { PartnerAnalyticsService, ResolvedAnalyticsWindow } from "./partner-analytics.service";
import {
  PartnerLedgerReconciliationReport,
  PartnerLedgerReconciliationService,
} from "./partner-ledger-reconciliation.service";
import { PartnerService, PartnerValidationError } from "./partner.service";
import { PaymentAttributionService } from "./payment-attribution.service";

export type PartnerEarningStatus =
  | "pending"
  | "available"
  | "reserved"
  | "paid"
  | "cancelled_refunded"
  | "reversed"
  | "disputed";

export interface PartnerEarningsQueryInput {
  range?: string;
  from?: string;
  to?: string;
  timezone?: string;
  status?: string;
  page?: string | number;
  limit?: string | number;
}

export interface PartnerEarningEventDto {
  id: string;
  eventType: string;
  amountPaise: string;
  balanceBucket: string;
  balanceAfterPaise: string;
  reason: string;
  createdAt: string;
}

export interface PartnerEarningLedgerItemDto {
  id: string;
  maskedPaymentRef: string;
  orderAmountPaise: string;
  discountAmountPaise: string;
  netRevenuePaise: string;
  sharePercentage: string;
  earnedAmountPaise: string;
  currency: string;
  attributionSource: string;
  status: PartnerEarningStatus;
  statusDescription: string;
  availableAt: string;
  createdAt: string;
  hasPayoutReservation: boolean;
  events: PartnerEarningEventDto[];
}

export interface PartnerEarningsBalancesDto {
  currency: "INR";
  recordedTotalPaise: string;
  pendingMaturityPaise: string;
  availableRecordedPaise: string;
  reservedPaise: string;
  paidPaise: string;
  reversedPaise: string;
  disputedPaise: string;
  outstandingClawbackPaise: string;
}

export interface PartnerEarningsLedgerResponse {
  partnerId: string;
  ledgerOperational: boolean;
  policyBlocked: boolean;
  withdrawableBalanceAvailable: false;
  hasRecordedEntries: boolean;
  dateRange: ResolvedAnalyticsWindow;
  filters: {
    status: PartnerEarningStatus | null;
  };
  policyStatus: {
    commissionPolicyApproved: boolean;
    blockedPolicies: string[];
    statusReason: string;
  };
  balances: PartnerEarningsBalancesDto | null;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  items: PartnerEarningLedgerItemDto[];
  reconciliation: PartnerLedgerReconciliationReport;
}

const VALID_EARNING_STATUSES = new Set<string>([
  "pending",
  "available",
  "reserved",
  "paid",
  "cancelled_refunded",
  "reversed",
  "disputed",
]);

const STATUS_DESCRIPTIONS: Record<PartnerEarningStatus, string> = {
  pending: "Holding period active pending refund/cancellation window expiry.",
  available: "Matured recorded commission balance; settlement/payouts remain policy-gated.",
  reserved: "Allocated to an active payout request.",
  paid: "Settled and disbursed via completed payout.",
  cancelled_refunded: "Cancelled due to pre-settlement customer refund or order cancellation.",
  reversed: "Commission reversed following refund or chargeback clawback.",
  disputed: "Locked under active dispute review.",
};

const POLICY_BLOCKERS = [
  "POL-001",
  "POL-006",
  "POL-007",
  "POL-008",
  "POL-009",
  "POL-010",
  "POL-011",
  "POL-012",
  "POL-016",
  "POL-019",
  "POL-021",
  "POL-022",
  "POL-023",
  "POL-025",
];

function maskPaymentReference(
  gatewayPaymentId: string | null | undefined,
  paymentId: string
): string {
  const gw = typeof gatewayPaymentId === "string" ? gatewayPaymentId.trim() : "";
  if (gw.length >= 4) {
    return `***${gw.slice(-4)}`;
  }
  const cleanId = String(paymentId || "").replace(/-/g, "");
  return cleanId.length >= 6 ? `pay_***${cleanId.slice(-6)}` : "pay_***";
}

function parseStrictPositiveInt(
  raw: string | number | undefined,
  field: string,
  defaultVal: number,
  maxVal: number
): number {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return defaultVal;
  }
  const str = String(raw).trim();
  if (!/^\d+$/.test(str)) {
    throw new PartnerValidationError(`Invalid '${field}' integer parameter: '${raw}'.`);
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < 1 || num > maxVal) {
    throw new PartnerValidationError(
      `'${field}' must be between 1 and ${maxVal}.`
    );
  }
  return num;
}

export class PartnerEarningsReadService {
  static async getPartnerEarningsLedger(
    partnerId: string,
    query: PartnerEarningsQueryInput = {},
    nowInput?: Date
  ): Promise<PartnerEarningsLedgerResponse> {
    if (!partnerId || typeof partnerId !== "string" || !partnerId.trim()) {
      throw new PartnerValidationError("Verified partner ID is required.");
    }

    const page = parseStrictPositiveInt(query.page, "page", 1, 10000);
    const limit = parseStrictPositiveInt(query.limit, "limit", 15, 50);

    let statusFilter: PartnerEarningStatus | null = null;
    if (query.status !== undefined && query.status !== null && String(query.status).trim() !== "") {
      const normalized = String(query.status).trim().toLowerCase();
      if (normalized !== "all") {
        if (!VALID_EARNING_STATUSES.has(normalized)) {
          throw new PartnerValidationError(`Invalid 'status' filter '${query.status}'.`);
        }
        statusFilter = normalized as PartnerEarningStatus;
      }
    }

    const dateRange = PartnerAnalyticsService.resolveAnalyticsWindow(
      {
        range: query.from || query.to ? undefined : query.range || "all",
        from: query.from,
        to: query.to,
        timezone: query.timezone,
        groupBy: "month",
      },
      nowInput
    );

    const policyConfig = PaymentAttributionService.getPolicyConfig();
    const commissionPolicyApproved = policyConfig.approvalStatus === "approved";

    const reconciliation = await PartnerLedgerReconciliationService.reconcilePartnerLedger(partnerId);

    if ((PartnerService as any).mockStoreOverride || !reconciliation.operational) {
      return {
        partnerId,
        ledgerOperational: false,
        policyBlocked: !commissionPolicyApproved,
        withdrawableBalanceAvailable: false,
        hasRecordedEntries: false,
        dateRange,
        filters: { status: statusFilter },
        policyStatus: {
          commissionPolicyApproved,
          blockedPolicies: commissionPolicyApproved ? [] : [...POLICY_BLOCKERS],
          statusReason: !reconciliation.operational
            ? "Earnings ledger schema tables are unavailable in the current environment."
            : "Commission policies remain unapproved; no hypothetical balances are computed.",
        },
        balances: null,
        pagination: {
          page,
          limit,
          total: 0,
          totalPages: 0,
        },
        items: [],
        reconciliation,
      };
    }

    const pool =
      typeof (PartnerService as any).resolveDbPool === "function"
        ? (PartnerService as any).resolveDbPool()
        : getDbPool();

    const offset = (page - 1) * limit;
    const startParam = dateRange.startAt;
    const endParam = dateRange.endAt;

    try {
      const [aggRes, countRes, itemsRes] = await Promise.all([
        pool.query(
          `
          SELECT
            COUNT(*)::int AS total_all_rows,
            COALESCE(SUM(CASE WHEN status IN ('pending', 'available', 'reserved', 'paid', 'disputed') THEN earned_amount_paise ELSE 0 END), 0)::text AS recorded_total_paise,
            COALESCE(SUM(CASE WHEN status = 'pending' THEN earned_amount_paise ELSE 0 END), 0)::text AS pending_maturity_paise,
            COALESCE(SUM(CASE WHEN status = 'available' AND payout_id IS NULL THEN earned_amount_paise ELSE 0 END), 0)::text AS available_recorded_paise,
            COALESCE(SUM(CASE WHEN status = 'reserved' THEN earned_amount_paise ELSE 0 END), 0)::text AS reserved_paise,
            COALESCE(SUM(CASE WHEN status = 'paid' THEN earned_amount_paise ELSE 0 END), 0)::text AS paid_paise,
            COALESCE(SUM(CASE WHEN status IN ('reversed', 'cancelled_refunded') THEN earned_amount_paise ELSE 0 END), 0)::text AS reversed_paise,
            COALESCE(SUM(CASE WHEN status = 'disputed' THEN earned_amount_paise ELSE 0 END), 0)::text AS disputed_paise
          FROM public.partner_earnings
          WHERE partner_id = $1
          `,
          [partnerId]
        ),
        pool.query(
          `
          SELECT COUNT(*)::int AS filtered_total
          FROM public.partner_earnings
          WHERE partner_id = $1
            AND ($2::timestamptz IS NULL OR created_at >= $2::timestamptz)
            AND created_at < $3::timestamptz
            AND ($4::varchar IS NULL OR status = $4::varchar)
          `,
          [partnerId, startParam, endParam, statusFilter]
        ),
        pool.query(
          `
          SELECT
            pe.id,
            pe.payment_id,
            p.gateway_payment_id,
            pe.order_amount_paise::text AS order_amount_paise,
            pe.discount_amount_paise::text AS discount_amount_paise,
            pe.net_revenue_paise::text AS net_revenue_paise,
            pe.partner_share_percentage::text AS partner_share_percentage,
            pe.earned_amount_paise::text AS earned_amount_paise,
            pe.currency,
            pe.attribution_source,
            pe.status,
            pe.available_at,
            pe.payout_id,
            pe.created_at
          FROM public.partner_earnings pe
          LEFT JOIN public.payments p ON p.id = pe.payment_id
          WHERE pe.partner_id = $1
            AND ($2::timestamptz IS NULL OR pe.created_at >= $2::timestamptz)
            AND pe.created_at < $3::timestamptz
            AND ($4::varchar IS NULL OR pe.status = $4::varchar)
          ORDER BY pe.created_at DESC, pe.id DESC
          LIMIT $5 OFFSET $6
          `,
          [partnerId, startParam, endParam, statusFilter, limit, offset]
        ),
      ]);

      const aggRow = (aggRes.rows || [])[0] || {};
      const totalAllRows = Number(aggRow.total_all_rows || 0);
      const outstandingClawbackPaise = reconciliation.outstandingClawbackPaise || "0";
      const hasRecordedEntries = totalAllRows > 0 || outstandingClawbackPaise !== "0";

      const rows = itemsRes.rows || [];
      const filteredTotal = Number((countRes.rows || [])[0]?.filtered_total || 0);
      const totalPages = filteredTotal > 0 ? Math.ceil(filteredTotal / limit) : 0;

      // Single bulk query for events of returned earnings (Zero N+1)
      const eventsByEarningId = new Map<string, PartnerEarningEventDto[]>();
      if (rows.length > 0) {
        const earningIds = rows.map((r: any) => r.id);
        const eventsRes = await pool.query(
          `
          SELECT
            id,
            earning_id,
            event_type,
            amount_paise::text AS amount_paise,
            balance_bucket,
            balance_after_paise::text AS balance_after_paise,
            reason,
            created_at
          FROM public.partner_earning_events
          WHERE partner_id = $1
            AND earning_id = ANY($2)
          ORDER BY created_at ASC, id ASC
          `,
          [partnerId, earningIds]
        );

        for (const ev of eventsRes.rows || []) {
          const list = eventsByEarningId.get(ev.earning_id) || [];
          list.push({
            id: ev.id,
            eventType: ev.event_type,
            amountPaise: String(ev.amount_paise),
            balanceBucket: ev.balance_bucket,
            balanceAfterPaise: String(ev.balance_after_paise),
            reason: ev.reason,
            createdAt:
              ev.created_at instanceof Date ? ev.created_at.toISOString() : String(ev.created_at),
          });
          eventsByEarningId.set(ev.earning_id, list);
        }
      }

      const items: PartnerEarningLedgerItemDto[] = rows.map((row: any) => {
        const st = (row.status || "pending") as PartnerEarningStatus;
        return {
          id: row.id,
          maskedPaymentRef: maskPaymentReference(row.gateway_payment_id, row.payment_id),
          orderAmountPaise: String(row.order_amount_paise),
          discountAmountPaise: String(row.discount_amount_paise),
          netRevenuePaise: String(row.net_revenue_paise),
          sharePercentage: String(row.partner_share_percentage),
          earnedAmountPaise: String(row.earned_amount_paise),
          currency: String(row.currency || "INR"),
          attributionSource: String(row.attribution_source || "coupon"),
          status: st,
          statusDescription: STATUS_DESCRIPTIONS[st] || "Recorded partner ledger entry.",
          availableAt:
            row.available_at instanceof Date ? row.available_at.toISOString() : String(row.available_at),
          createdAt:
            row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
          hasPayoutReservation: Boolean(row.payout_id),
          events: eventsByEarningId.get(row.id) || [],
        };
      });

      const policyBlocked = !commissionPolicyApproved;
      const balances: PartnerEarningsBalancesDto | null =
        commissionPolicyApproved || hasRecordedEntries
          ? {
              currency: "INR",
              recordedTotalPaise: String(aggRow.recorded_total_paise ?? "0"),
              pendingMaturityPaise: String(aggRow.pending_maturity_paise ?? "0"),
              availableRecordedPaise: String(aggRow.available_recorded_paise ?? "0"),
              reservedPaise: String(aggRow.reserved_paise ?? "0"),
              paidPaise: String(aggRow.paid_paise ?? "0"),
              reversedPaise: String(aggRow.reversed_paise ?? "0"),
              disputedPaise: String(aggRow.disputed_paise ?? "0"),
              outstandingClawbackPaise,
            }
          : null;

      return {
        partnerId,
        ledgerOperational: commissionPolicyApproved,
        policyBlocked,
        withdrawableBalanceAvailable: false,
        hasRecordedEntries,
        dateRange,
        filters: { status: statusFilter },
        policyStatus: {
          commissionPolicyApproved,
          blockedPolicies: commissionPolicyApproved ? [] : [...POLICY_BLOCKERS],
          statusReason: commissionPolicyApproved
            ? "Commission accrual policy approved; displaying authoritative Partner ledger records and reconciliation summary (payout disbursement workflow remains disabled)."
            : hasRecordedEntries
            ? "Financial policies remain pending governance approval; displaying existing historical ledger records alongside reconciliation audit without estimated withdrawable balances."
            : "Commission calculation and balance accrual remain locked pending formal approval of POL-001..POL-025. No hypothetical balances or withdrawable estimates are calculated.",
        },
        balances,
        pagination: {
          page,
          limit,
          total: filteredTotal,
          totalPages,
        },
        items,
        reconciliation,
      };
    } catch (err: any) {
      logger.error(
        "[PartnerEarningsReadService] Failed to query partner earnings ledger:",
        err?.message || err
      );
      throw err;
    }
  }
}
