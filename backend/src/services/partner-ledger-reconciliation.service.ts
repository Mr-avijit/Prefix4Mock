// backend/src/services/partner-ledger-reconciliation.service.ts
import { getDbPool } from "../config/db";
import { logger } from "../utils/logger";
import { PartnerService, PartnerValidationError } from "./partner.service";
import { PaymentAttributionService } from "./payment-attribution.service";

export type LedgerDiscrepancySeverity = "critical" | "warning" | "info";

export type LedgerDiscrepancyCode =
  | "EARNING_WITHOUT_VALID_ATTRIBUTION"
  | "DUPLICATE_PAYMENT_EARNING"
  | "MISSING_EARNING_EVENTS"
  | "EVENT_EARNING_AMOUNT_MISMATCH"
  | "INVALID_EARNING_STATUS_TRANSITION"
  | "RESERVED_EARNING_WITHOUT_ACTIVE_PAYOUT"
  | "COMPLETED_PAYOUT_INCONSISTENT_RESERVATION"
  | "ORPHAN_OR_INVALID_REVERSAL"
  | "DUPLICATE_CLAWBACK_ALLOCATION"
  | "UNRESOLVED_CLAWBACK_LIABILITY"
  | "PARTNER_OWNERSHIP_MISMATCH"
  | "INVALID_PAISE_AMOUNT_OR_EQUATION"
  | "PAYOUT_SNAPSHOT_MISMATCH"
  | "INCONSISTENT_PAYOUT_AMOUNT"
  | "RESERVED_EARNINGS_MISMATCH"
  | "DUPLICATE_ACTIVE_PAYOUT"
  | "MISSING_RESERVATION_EVENT"
  | "MISSING_SETTLEMENT_EVENT"
  | "DUPLICATE_PROVIDER_REFERENCE"
  | "UNRESOLVED_PAYOUT_TIMEOUT"
  | "CLAWBACK_ALLOCATION_MISMATCH";

export interface LedgerDiscrepancyRecord {
  code: LedgerDiscrepancyCode;
  severity: LedgerDiscrepancySeverity;
  entityType:
    | "earning"
    | "earning_event"
    | "payment"
    | "payout"
    | "reversal"
    | "clawback_allocation";
  recordRef: string;
  partnerSafeRef: string;
  expectedCondition: string;
  actualCondition: string;
  detectedAt: string;
}

export interface PartnerLedgerReconciliationReport {
  partnerId: string;
  partnerSafeRef: string;
  operational: boolean;
  readOnly: true;
  autoRepairPerformed: false;
  checkedAt: string;
  missingElements: string[];
  countsChecked: {
    earnings: number;
    events: number;
    payouts: number;
    reversals: number;
    clawbackAllocations: number;
  };
  discrepanciesCount: number;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  isClean: boolean;
  outstandingClawbackPaise: string;
  discrepancies: LedgerDiscrepancyRecord[];
}

const REQUIRED_LEDGER_TABLES = [
  "partners",
  "partner_payment_attributions",
  "partner_earnings",
  "partner_earning_events",
  "partner_commission_reversals",
  "partner_payouts",
  "partner_payout_clawback_allocations",
];

function toBigIntSafe(raw: unknown): bigint | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "bigint") return raw;
  const str = String(raw).trim();
  if (!/^-?\d+$/.test(str)) return null;
  try {
    return BigInt(str);
  } catch {
    return null;
  }
}

export class PartnerLedgerReconciliationService {
  /**
   * Performs strictly READ-ONLY reconciliation checks scoped to `partnerId`.
   * Never modifies, repairs, inserts, or deletes any database record.
   * Never exposes encrypted KYC fields, bank numbers, PAN, UPI IDs, or user PII.
   */
  static async reconcilePartnerLedger(
    partnerId: string,
    dbPoolOverride?: { query: (sql: string, params?: any[]) => Promise<{ rows: any[] }> }
  ): Promise<PartnerLedgerReconciliationReport> {
    if (!partnerId || typeof partnerId !== "string" || !partnerId.trim()) {
      throw new PartnerValidationError("Verified partner ID is required for reconciliation.");
    }

    const detectedAt = new Date().toISOString();
    const safeRefBase = `partner:${partnerId.slice(0, 8)}`;

    if ((PartnerService as any).mockStoreOverride) {
      return {
        partnerId,
        partnerSafeRef: safeRefBase,
        operational: false,
        readOnly: true,
        autoRepairPerformed: false,
        checkedAt: detectedAt,
        missingElements: ["live_postgresql_tables"],
        countsChecked: {
          earnings: 0,
          events: 0,
          payouts: 0,
          reversals: 0,
          clawbackAllocations: 0,
        },
        discrepanciesCount: 0,
        criticalCount: 0,
        warningCount: 0,
        infoCount: 0,
        isClean: true,
        outstandingClawbackPaise: "0",
        discrepancies: [],
      };
    }

    const pool =
      dbPoolOverride ??
      (typeof (PartnerService as any).resolveDbPool === "function"
        ? (PartnerService as any).resolveDbPool()
        : getDbPool());

    let foundTables = new Set<string>();
    try {
      const schemaRes = await pool.query(
        `
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = ANY($1)
        `,
        [REQUIRED_LEDGER_TABLES]
      );
      foundTables = new Set(
        (schemaRes.rows || []).map((r: any) => String(r.table_name).toLowerCase())
      );
    } catch (err: any) {
      logger.error(
        "[PartnerLedgerReconciliationService] Schema readiness check failed:",
        err?.message || err
      );
      return {
        partnerId,
        partnerSafeRef: safeRefBase,
        operational: false,
        readOnly: true,
        autoRepairPerformed: false,
        checkedAt: detectedAt,
        missingElements: REQUIRED_LEDGER_TABLES.map((t) => `table public.${t}`),
        countsChecked: {
          earnings: 0,
          events: 0,
          payouts: 0,
          reversals: 0,
          clawbackAllocations: 0,
        },
        discrepanciesCount: 0,
        criticalCount: 0,
        warningCount: 0,
        infoCount: 0,
        isClean: false,
        outstandingClawbackPaise: "0",
        discrepancies: [],
      };
    }

    const missingElements = REQUIRED_LEDGER_TABLES.filter((t) => !foundTables.has(t)).map(
      (t) => `table public.${t}`
    );

    if (missingElements.length > 0) {
      return {
        partnerId,
        partnerSafeRef: safeRefBase,
        operational: false,
        readOnly: true,
        autoRepairPerformed: false,
        checkedAt: detectedAt,
        missingElements,
        countsChecked: {
          earnings: 0,
          events: 0,
          payouts: 0,
          reversals: 0,
          clawbackAllocations: 0,
        },
        discrepanciesCount: 0,
        criticalCount: 0,
        warningCount: 0,
        infoCount: 0,
        isClean: false,
        outstandingClawbackPaise: "0",
        discrepancies: [],
      };
    }

    // Fetch strictly non-PII financial ledger datasets for this Partner only (5 parameterized queries)
    const [partnerRes, earningsRes, eventsRes, payoutsRes, reversalsRes, allocsRes] =
      await Promise.all([
        pool.query(
          `SELECT id, partner_code FROM public.partners WHERE id = $1 LIMIT 1`,
          [partnerId]
        ),
        pool.query(
          `
          SELECT
            pe.id,
            pe.partner_id,
            pe.payment_id,
            pe.user_id,
            pe.order_amount_paise::text AS order_amount_paise,
            pe.discount_amount_paise::text AS discount_amount_paise,
            pe.net_revenue_paise::text AS net_revenue_paise,
            pe.earned_amount_paise::text AS earned_amount_paise,
            pe.platform_retained_paise::text AS platform_retained_paise,
            pe.status,
            pe.payout_id,
            ppa.id AS attribution_id,
            ppa.partner_id AS attr_partner_id,
            ppa.user_id AS attr_user_id,
            ppa.policy_approval_status AS attr_policy_status,
            pp.partner_id AS payout_partner_id,
            pp.status AS payout_status
          FROM public.partner_earnings pe
          LEFT JOIN public.partner_payment_attributions ppa ON ppa.payment_id = pe.payment_id
          LEFT JOIN public.partner_payouts pp ON pp.id = pe.payout_id
          WHERE pe.partner_id = $1
          ORDER BY pe.created_at ASC, pe.id ASC
          `,
          [partnerId]
        ),
        pool.query(
          `
          SELECT
            pee.id,
            pee.earning_id,
            pee.partner_id,
            pee.event_type,
            pee.amount_paise::text AS amount_paise,
            pee.balance_bucket,
            pee.balance_after_paise::text AS balance_after_paise,
            pee.idempotency_key,
            pee.created_at
          FROM public.partner_earning_events pee
          WHERE pee.partner_id = $1
          ORDER BY pee.created_at ASC, pee.id ASC
          `,
          [partnerId]
        ),
        pool.query(
          `
          SELECT
            pp.id,
            pp.partner_id,
            pp.status,
            pp.reference_number,
            pp.reserved_earnings_paise::text AS reserved_earnings_paise,
            pp.clawback_offset_paise::text AS clawback_offset_paise,
            pp.gross_amount_paise::text AS gross_amount_paise,
            pp.tds_paise::text AS tds_paise,
            pp.net_payable_paise::text AS net_payable_paise,
            pp.amount_paise::text AS amount_paise,
            pp.created_at,
            pp.updated_at
          FROM public.partner_payouts pp
          WHERE pp.partner_id = $1
          ORDER BY pp.created_at ASC, pp.id ASC
          `,
          [partnerId]
        ),
        pool.query(
          `
          SELECT
            pcr.id,
            pcr.earning_id,
            pcr.payment_id,
            pcr.partner_id,
            pcr.reversal_type,
            pcr.reversed_commission_paise::text AS reversed_commission_paise,
            pcr.status
          FROM public.partner_commission_reversals pcr
          WHERE pcr.partner_id = $1
          ORDER BY pcr.created_at ASC, pcr.id ASC
          `,
          [partnerId]
        ),
        pool.query(
          `
          SELECT
            pca.id,
            pca.payout_id,
            pca.reversal_id,
            pca.earning_id,
            pca.partner_id,
            pca.allocated_amount_paise::text AS allocated_amount_paise,
            pca.status,
            pp.partner_id AS payout_partner_id,
            pe.partner_id AS earning_partner_id,
            pcr.partner_id AS reversal_partner_id
          FROM public.partner_payout_clawback_allocations pca
          LEFT JOIN public.partner_payouts pp ON pp.id = pca.payout_id
          LEFT JOIN public.partner_earnings pe ON pe.id = pca.earning_id
          LEFT JOIN public.partner_commission_reversals pcr ON pcr.id = pca.reversal_id
          WHERE pca.partner_id = $1
          ORDER BY pca.created_at ASC, pca.id ASC
          `,
          [partnerId]
        ),
      ]);

    const partnerRow = (partnerRes.rows || [])[0];
    const partnerSafeRef = partnerRow?.partner_code
      ? `partner:${String(partnerRow.partner_code)}`
      : safeRefBase;

    const earnings = earningsRes.rows || [];
    const events = eventsRes.rows || [];
    const payouts = payoutsRes.rows || [];
    const reversals = reversalsRes.rows || [];
    const allocs = allocsRes.rows || [];

    const policyConfig = PaymentAttributionService.getPolicyConfig();
    const policyCurrentlyApproved = policyConfig.approvalStatus === "approved";

    const discrepancies: LedgerDiscrepancyRecord[] = [];
    const addDiscrepancy = (
      entry: Omit<LedgerDiscrepancyRecord, "partnerSafeRef" | "detectedAt">
    ) => {
      discrepancies.push({
        ...entry,
        partnerSafeRef,
        detectedAt,
      });
    };

    const earningById = new Map<string, any>();
    const earningsByPaymentId = new Map<string, any[]>();
    const earningsByPayoutId = new Map<string, any[]>();

    for (const earn of earnings) {
      earningById.set(earn.id, earn);
      const pList = earningsByPaymentId.get(earn.payment_id) || [];
      pList.push(earn);
      earningsByPaymentId.set(earn.payment_id, pList);

      if (earn.payout_id) {
        const payList = earningsByPayoutId.get(earn.payout_id) || [];
        payList.push(earn);
        earningsByPayoutId.set(earn.payout_id, payList);
      }

      // Check 1: Attribution validity & policy gate alignment
      if (!earn.attribution_id) {
        addDiscrepancy({
          code: "EARNING_WITHOUT_VALID_ATTRIBUTION",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: "Matching partner_payment_attributions record for payment_id",
          actualCondition: "No partner_payment_attributions record found",
        });
      } else if (earn.attr_policy_status !== "approved" && !policyCurrentlyApproved) {
        addDiscrepancy({
          code: "EARNING_WITHOUT_VALID_ATTRIBUTION",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: "partner_payment_attributions.policy_approval_status = 'approved'",
          actualCondition: `policy_approval_status = '${earn.attr_policy_status || "unapproved"}'`,
        });
      }

      // Check 11a: Ownership mismatch across attribution / payout
      if (earn.attr_partner_id && earn.attr_partner_id !== partnerId) {
        addDiscrepancy({
          code: "PARTNER_OWNERSHIP_MISMATCH",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: `attribution.partner_id = ${partnerId}`,
          actualCondition: `attribution.partner_id = ${earn.attr_partner_id}`,
        });
      }
      if (earn.payout_id && earn.payout_partner_id && earn.payout_partner_id !== partnerId) {
        addDiscrepancy({
          code: "PARTNER_OWNERSHIP_MISMATCH",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: `payout.partner_id = ${partnerId}`,
          actualCondition: `payout.partner_id = ${earn.payout_partner_id}`,
        });
      }

      // Check 12a: BigInt Paise validation & net revenue split conservation
      const orderPaise = toBigIntSafe(earn.order_amount_paise);
      const discPaise = toBigIntSafe(earn.discount_amount_paise);
      const netRevPaise = toBigIntSafe(earn.net_revenue_paise);
      const earnedPaise = toBigIntSafe(earn.earned_amount_paise);
      const retainedPaise = toBigIntSafe(earn.platform_retained_paise);

      if (
        orderPaise === null ||
        discPaise === null ||
        netRevPaise === null ||
        earnedPaise === null ||
        retainedPaise === null ||
        orderPaise < 0n ||
        discPaise < 0n ||
        netRevPaise < 0n ||
        earnedPaise < 0n ||
        retainedPaise < 0n ||
        earnedPaise + retainedPaise !== netRevPaise
      ) {
        addDiscrepancy({
          code: "INVALID_PAISE_AMOUNT_OR_EQUATION",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: "Non-negative paise amounts and earned + platform_retained = net_revenue",
          actualCondition: `net=${earn.net_revenue_paise}, earned=${earn.earned_amount_paise}, retained=${earn.platform_retained_paise}`,
        });
      }

      // Check 6a: Reservation vs payout consistency
      if (earn.status === "reserved") {
        const payoutActive =
          earn.payout_id &&
          ["requested", "pending", "processing"].includes(String(earn.payout_status || ""));
        if (!payoutActive) {
          addDiscrepancy({
            code: "RESERVED_EARNING_WITHOUT_ACTIVE_PAYOUT",
            severity: "critical",
            entityType: "earning",
            recordRef: `earning:${earn.id}`,
            expectedCondition: "status='reserved' linked to payout in requested/pending/processing",
            actualCondition: earn.payout_id
              ? `payout_status='${earn.payout_status || "missing"}'`
              : "payout_id is NULL",
          });
        }
      } else if (
        ["pending", "available", "reversed", "cancelled_refunded"].includes(earn.status) &&
        earn.payout_id
      ) {
        addDiscrepancy({
          code: "RESERVED_EARNING_WITHOUT_ACTIVE_PAYOUT",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: `status='${earn.status}' must have payout_id IS NULL`,
          actualCondition: `payout_id is set (${earn.payout_id})`,
        });
      }
    }

    // Check 2: Duplicate earning records for same payment
    for (const [paymentId, list] of earningsByPaymentId.entries()) {
      if (list.length > 1) {
        addDiscrepancy({
          code: "DUPLICATE_PAYMENT_EARNING",
          severity: "critical",
          entityType: "payment",
          recordRef: `payment:${paymentId}`,
          expectedCondition: "At most 1 partner_earnings row per payment_id",
          actualCondition: `${list.length} partner_earnings rows found`,
        });
      }
    }

    // Group events by earning_id & verify ownership
    const eventsByEarning = new Map<string, any[]>();
    for (const ev of events) {
      if (ev.partner_id !== partnerId) {
        addDiscrepancy({
          code: "PARTNER_OWNERSHIP_MISMATCH",
          severity: "critical",
          entityType: "earning_event",
          recordRef: `event:${ev.id}`,
          expectedCondition: `event.partner_id = ${partnerId}`,
          actualCondition: `event.partner_id = ${ev.partner_id}`,
        });
      }
      const evAmt = toBigIntSafe(ev.amount_paise);
      if (evAmt === null || evAmt < 0n) {
        addDiscrepancy({
          code: "INVALID_PAISE_AMOUNT_OR_EQUATION",
          severity: "critical",
          entityType: "earning_event",
          recordRef: `event:${ev.id}`,
          expectedCondition: "Non-negative integer event.amount_paise",
          actualCondition: `amount_paise='${ev.amount_paise}'`,
        });
      }
      const list = eventsByEarning.get(ev.earning_id) || [];
      list.push(ev);
      eventsByEarning.set(ev.earning_id, list);
    }

    // Check 3, 4, 5: Missing events, event/earning amount mismatch, and status/event transition consistency
    for (const earn of earnings) {
      const earnEvents = eventsByEarning.get(earn.id) || [];
      if (earnEvents.length === 0) {
        addDiscrepancy({
          code: "MISSING_EARNING_EVENTS",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: "At least initial 'accrued' event in partner_earning_events",
          actualCondition: "0 events found",
        });
        continue;
      }

      const accruedEvents = earnEvents.filter((e: any) => e.event_type === "accrued");
      if (accruedEvents.length === 0) {
        addDiscrepancy({
          code: "MISSING_EARNING_EVENTS",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: "Initial 'accrued' event required",
          actualCondition: `First event is '${earnEvents[0].event_type}'`,
        });
      } else {
        let totalAccrued = 0n;
        for (const ae of accruedEvents) {
          totalAccrued += toBigIntSafe(ae.amount_paise) ?? 0n;
        }
        const earnAmt = toBigIntSafe(earn.earned_amount_paise) ?? 0n;
        if (totalAccrued !== earnAmt) {
          addDiscrepancy({
            code: "EVENT_EARNING_AMOUNT_MISMATCH",
            severity: "critical",
            entityType: "earning",
            recordRef: `earning:${earn.id}`,
            expectedCondition: `Sum of accrued events (${earnAmt.toString()}) == earned_amount_paise`,
            actualCondition: `Sum of accrued events = ${totalAccrued.toString()}`,
          });
        }
      }

      const eventTypes = new Set(earnEvents.map((e: any) => String(e.event_type)));
      if (
        earn.status === "pending" &&
        (eventTypes.has("matured") || eventTypes.has("settled_paid") || eventTypes.has("reversed_refund"))
      ) {
        addDiscrepancy({
          code: "INVALID_EARNING_STATUS_TRANSITION",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: "Status progressed past 'pending' matching appended lifecycle events",
          actualCondition: "status='pending' despite downstream lifecycle event",
        });
      }
      if (earn.status === "available" && !eventTypes.has("matured")) {
        addDiscrepancy({
          code: "INVALID_EARNING_STATUS_TRANSITION",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: "'matured' event before status='available'",
          actualCondition: "status='available' without 'matured' event",
        });
      }
      if (earn.status === "reserved" && !eventTypes.has("reserved_for_payout")) {
        addDiscrepancy({
          code: "MISSING_RESERVATION_EVENT",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: "'reserved_for_payout' event present for status='reserved' earning",
          actualCondition: "status='reserved' without 'reserved_for_payout' ledger event",
        });
      }
      if (earn.status === "paid" && !eventTypes.has("settled_paid")) {
        addDiscrepancy({
          code: "INVALID_EARNING_STATUS_TRANSITION",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: "'settled_paid' event before status='paid'",
          actualCondition: "status='paid' without 'settled_paid' event",
        });
      }
      if (
        (earn.status === "reversed" || earn.status === "cancelled_refunded") &&
        !eventTypes.has("reversed_refund") &&
        !eventTypes.has("reversed_dispute")
      ) {
        addDiscrepancy({
          code: "INVALID_EARNING_STATUS_TRANSITION",
          severity: "critical",
          entityType: "earning",
          recordRef: `earning:${earn.id}`,
          expectedCondition: "reversal event matching reversed/cancelled earning",
          actualCondition: `status='${earn.status}' without reversal event`,
        });
      }
    }

    // Group active/settled clawback allocations by payout_id for Check 21
    const clawbackAllocatedByPayout = new Map<string, bigint>();
    for (const alloc of allocs) {
      if (alloc.status === "reserved" || alloc.status === "settled") {
        const amt = toBigIntSafe(alloc.allocated_amount_paise) ?? 0n;
        clawbackAllocatedByPayout.set(
          alloc.payout_id,
          (clawbackAllocatedByPayout.get(alloc.payout_id) ?? 0n) + amt
        );
      }
    }

    // Check 7 & P8 Payout Lifecycle Rules (checks 13..21)
    const activePayoutList = payouts.filter(
      (p: any) => p.status === "requested" || p.status === "pending" || p.status === "processing"
    );
    if (activePayoutList.length > 1) {
      addDiscrepancy({
        code: "DUPLICATE_ACTIVE_PAYOUT",
        severity: "critical",
        entityType: "payout",
        recordRef: `payout:${activePayoutList[0].id}`,
        expectedCondition: "At most 1 active payout (requested/pending/processing) per partner",
        actualCondition: `${activePayoutList.length} concurrent active payouts detected`,
      });
    }

    const payoutsByProviderRef = new Map<string, string[]>();
    const processingTimeoutMs = 24 * 60 * 60 * 1000;
    const nowMs = Date.now();

    for (const pp of payouts) {
      const reserved = toBigIntSafe(pp.reserved_earnings_paise);
      const offset = toBigIntSafe(pp.clawback_offset_paise);
      const gross = toBigIntSafe(pp.gross_amount_paise);
      const tds = toBigIntSafe(pp.tds_paise);
      const net = toBigIntSafe(pp.net_payable_paise);
      const amt = toBigIntSafe(pp.amount_paise);

      if (
        reserved === null ||
        offset === null ||
        gross === null ||
        tds === null ||
        net === null ||
        amt === null ||
        reserved <= 0n ||
        offset < 0n ||
        gross <= 0n ||
        tds < 0n ||
        net <= 0n
      ) {
        addDiscrepancy({
          code: "INCONSISTENT_PAYOUT_AMOUNT",
          severity: "critical",
          entityType: "payout",
          recordRef: `payout:${pp.id}`,
          expectedCondition: "Positive payout reserved/gross/net amounts and non-negative clawback/tds",
          actualCondition: `reserved=${pp.reserved_earnings_paise}, offset=${pp.clawback_offset_paise}, gross=${pp.gross_amount_paise}, tds=${pp.tds_paise}, net=${pp.net_payable_paise}`,
        });
      } else if (gross !== reserved - offset || net !== gross - tds || amt !== net) {
        addDiscrepancy({
          code: "PAYOUT_SNAPSHOT_MISMATCH",
          severity: "critical",
          entityType: "payout",
          recordRef: `payout:${pp.id}`,
          expectedCondition: "Valid BigInt equations: gross = reserved - clawback_offset and net = gross - tds = amount",
          actualCondition: `reserved=${pp.reserved_earnings_paise}, offset=${pp.clawback_offset_paise}, gross=${pp.gross_amount_paise}, tds=${pp.tds_paise}, net=${pp.net_payable_paise}`,
        });
      }

      if (typeof pp.reference_number === "string" && pp.reference_number.trim()) {
        const refKey = pp.reference_number.trim();
        const list = payoutsByProviderRef.get(refKey) || [];
        list.push(pp.id);
        payoutsByProviderRef.set(refKey, list);
      }

      if (pp.status === "processing") {
        const refDate = pp.updated_at || pp.created_at;
        if (refDate) {
          const ageMs = nowMs - new Date(refDate).getTime();
          if (Number.isFinite(ageMs) && ageMs > processingTimeoutMs) {
            addDiscrepancy({
              code: "UNRESOLVED_PAYOUT_TIMEOUT",
              severity: "warning",
              entityType: "payout",
              recordRef: `payout:${pp.id}`,
              expectedCondition: "Processing payout settled or failed within 24h",
              actualCondition: `Processing payout unresolved for ${Math.floor(ageMs / 3600000)}h`,
            });
          }
        }
      }

      if (offset !== null && (pp.status === "requested" || pp.status === "pending" || pp.status === "processing" || pp.status === "completed")) {
        const allocatedForPayout = clawbackAllocatedByPayout.get(pp.id) ?? 0n;
        if (allocatedForPayout !== offset) {
          addDiscrepancy({
            code: "CLAWBACK_ALLOCATION_MISMATCH",
            severity: "critical",
            entityType: "payout",
            recordRef: `payout:${pp.id}`,
            expectedCondition: `Sum of allocated clawbacks (${allocatedForPayout.toString()}) == clawback_offset_paise (${offset.toString()})`,
            actualCondition: `Mismatch: allocated=${allocatedForPayout.toString()}, offset=${offset.toString()}`,
          });
        }
      }

      const linkedEarnings = earningsByPayoutId.get(pp.id) || [];
      let linkedSum = 0n;
      for (const le of linkedEarnings) {
        linkedSum += toBigIntSafe(le.earned_amount_paise) ?? 0n;
      }

      if (
        (pp.status === "requested" || pp.status === "pending" || pp.status === "processing") &&
        reserved !== null &&
        linkedSum !== reserved
      ) {
        addDiscrepancy({
          code: "RESERVED_EARNINGS_MISMATCH",
          severity: "critical",
          entityType: "payout",
          recordRef: `payout:${pp.id}`,
          expectedCondition: `Sum of reserved linked earnings (${linkedSum.toString()}) == reserved_earnings_paise (${reserved.toString()})`,
          actualCondition: `reserved_earnings_paise=${reserved.toString()}`,
        });
      }

      if (pp.status === "completed") {
        const nonPaid = linkedEarnings.filter((e: any) => e.status !== "paid");
        if (nonPaid.length > 0) {
          addDiscrepancy({
            code: "COMPLETED_PAYOUT_INCONSISTENT_RESERVATION",
            severity: "critical",
            entityType: "payout",
            recordRef: `payout:${pp.id}`,
            expectedCondition: "All linked earnings transitioned to 'paid' on completed payout",
            actualCondition: `${nonPaid.length} linked earning(s) remain non-paid`,
          });
        }
        const missingSettlementEvts = linkedEarnings.filter(
          (e: any) => !(eventsByEarning.get(e.id) || []).some((ev: any) => ev.event_type === "settled_paid")
        );
        if (missingSettlementEvts.length > 0) {
          addDiscrepancy({
            code: "MISSING_SETTLEMENT_EVENT",
            severity: "critical",
            entityType: "payout",
            recordRef: `payout:${pp.id}`,
            expectedCondition: "Each earning in completed payout has a 'settled_paid' ledger event",
            actualCondition: `${missingSettlementEvts.length} earning(s) missing 'settled_paid' event`,
          });
        }
        if (reserved !== null && linkedEarnings.length > 0 && linkedSum !== reserved) {
          addDiscrepancy({
            code: "COMPLETED_PAYOUT_INCONSISTENT_RESERVATION",
            severity: "critical",
            entityType: "payout",
            recordRef: `payout:${pp.id}`,
            expectedCondition: `Sum of linked earnings (${linkedSum.toString()}) == reserved_earnings_paise`,
            actualCondition: `reserved_earnings_paise=${reserved.toString()}`,
          });
        }
      } else if (pp.status === "failed" || pp.status === "rejected") {
        const stillReserved = linkedEarnings.filter((e: any) => e.status === "reserved");
        if (stillReserved.length > 0) {
          addDiscrepancy({
            code: "COMPLETED_PAYOUT_INCONSISTENT_RESERVATION",
            severity: "critical",
            entityType: "payout",
            recordRef: `payout:${pp.id}`,
            expectedCondition: "Zero earnings stuck in 'reserved' after failed/rejected payout",
            actualCondition: `${stillReserved.length} earning(s) remain 'reserved'`,
          });
        }
      }
    }

    for (const [refVal, payoutIds] of payoutsByProviderRef.entries()) {
      if (payoutIds.length > 1) {
        addDiscrepancy({
          code: "DUPLICATE_PROVIDER_REFERENCE",
          severity: "critical",
          entityType: "payout",
          recordRef: `payout:${payoutIds[0]}`,
          expectedCondition: `Unique provider reference '${refVal}' across payouts`,
          actualCondition: `${payoutIds.length} payouts share provider reference`,
        });
      }
    }

    // Check 8: Reversals vs original earnings
    const totalReversedByEarning = new Map<string, bigint>();
    const reversalById = new Map<string, any>();

    for (const rev of reversals) {
      reversalById.set(rev.id, rev);
      const revAmt = toBigIntSafe(rev.reversed_commission_paise);
      if (revAmt === null || revAmt < 0n) {
        addDiscrepancy({
          code: "INVALID_PAISE_AMOUNT_OR_EQUATION",
          severity: "critical",
          entityType: "reversal",
          recordRef: `reversal:${rev.id}`,
          expectedCondition: "Non-negative reversed_commission_paise",
          actualCondition: `reversed_commission_paise='${rev.reversed_commission_paise}'`,
        });
      }

      const origEarning = earningById.get(rev.earning_id);
      if (!origEarning) {
        addDiscrepancy({
          code: "ORPHAN_OR_INVALID_REVERSAL",
          severity: "critical",
          entityType: "reversal",
          recordRef: `reversal:${rev.id}`,
          expectedCondition: "Valid partner_earnings record for earning_id",
          actualCondition: `Original earning '${rev.earning_id}' not found for partner`,
        });
        continue;
      }

      if (rev.payment_id !== origEarning.payment_id) {
        addDiscrepancy({
          code: "ORPHAN_OR_INVALID_REVERSAL",
          severity: "critical",
          entityType: "reversal",
          recordRef: `reversal:${rev.id}`,
          expectedCondition: `reversal.payment_id = ${origEarning.payment_id}`,
          actualCondition: `reversal.payment_id = ${rev.payment_id}`,
        });
      }

      if (rev.status !== "clawback_voided") {
        const prev = totalReversedByEarning.get(rev.earning_id) ?? 0n;
        const nextTotal = prev + (revAmt ?? 0n);
        totalReversedByEarning.set(rev.earning_id, nextTotal);
        const maxEarn = toBigIntSafe(origEarning.earned_amount_paise) ?? 0n;
        if (nextTotal > maxEarn) {
          addDiscrepancy({
            code: "ORPHAN_OR_INVALID_REVERSAL",
            severity: "critical",
            entityType: "reversal",
            recordRef: `reversal:${rev.id}`,
            expectedCondition: `Total non-voided reversals (${nextTotal.toString()}) <= earned_amount_paise (${maxEarn.toString()})`,
            actualCondition: `Over-reversed by ${(nextTotal - maxEarn).toString()} paise`,
          });
        }
      }
    }

    // Check 9 & 10 & 11b: Clawback allocations + unresolved clawback liabilities
    const activeAllocsByReversal = new Map<string, any[]>();
    const settledAmountByReversal = new Map<string, bigint>();
    const activeAllocatedByReversal = new Map<string, bigint>();

    for (const alloc of allocs) {
      if (
        (alloc.payout_partner_id && alloc.payout_partner_id !== partnerId) ||
        (alloc.earning_partner_id && alloc.earning_partner_id !== partnerId) ||
        (alloc.reversal_partner_id && alloc.reversal_partner_id !== partnerId)
      ) {
        addDiscrepancy({
          code: "PARTNER_OWNERSHIP_MISMATCH",
          severity: "critical",
          entityType: "clawback_allocation",
          recordRef: `allocation:${alloc.id}`,
          expectedCondition: `All parent links belong to ${partnerId}`,
          actualCondition: "Cross-partner reference detected on clawback allocation",
        });
      }

      const amt = toBigIntSafe(alloc.allocated_amount_paise) ?? 0n;
      if (amt <= 0n) {
        addDiscrepancy({
          code: "INVALID_PAISE_AMOUNT_OR_EQUATION",
          severity: "critical",
          entityType: "clawback_allocation",
          recordRef: `allocation:${alloc.id}`,
          expectedCondition: "allocated_amount_paise > 0",
          actualCondition: `allocated_amount_paise='${alloc.allocated_amount_paise}'`,
        });
      }

      if (alloc.status === "reserved") {
        const list = activeAllocsByReversal.get(alloc.reversal_id) || [];
        list.push(alloc);
        activeAllocsByReversal.set(alloc.reversal_id, list);
      }

      if (alloc.status === "reserved" || alloc.status === "settled") {
        const prevAct = activeAllocatedByReversal.get(alloc.reversal_id) ?? 0n;
        activeAllocatedByReversal.set(alloc.reversal_id, prevAct + amt);
      }
      if (alloc.status === "settled") {
        const prevSet = settledAmountByReversal.get(alloc.reversal_id) ?? 0n;
        settledAmountByReversal.set(alloc.reversal_id, prevSet + amt);
      }
    }

    for (const [reversalId, list] of activeAllocsByReversal.entries()) {
      if (list.length > 1) {
        addDiscrepancy({
          code: "DUPLICATE_CLAWBACK_ALLOCATION",
          severity: "critical",
          entityType: "reversal",
          recordRef: `reversal:${reversalId}`,
          expectedCondition: "At most 1 active 'reserved' clawback allocation per reversal_id",
          actualCondition: `${list.length} active 'reserved' allocations found`,
        });
      }
    }

    let outstandingClawbackTotal = 0n;
    for (const rev of reversals) {
      const revAmt = toBigIntSafe(rev.reversed_commission_paise) ?? 0n;
      const totalActiveAlloc = activeAllocatedByReversal.get(rev.id) ?? 0n;
      if (totalActiveAlloc > revAmt) {
        addDiscrepancy({
          code: "DUPLICATE_CLAWBACK_ALLOCATION",
          severity: "critical",
          entityType: "reversal",
          recordRef: `reversal:${rev.id}`,
          expectedCondition: `Allocated clawback (${totalActiveAlloc.toString()}) <= reversed_commission_paise (${revAmt.toString()})`,
          actualCondition: `Over-allocated by ${(totalActiveAlloc - revAmt).toString()} paise`,
        });
      }

      if (rev.status === "clawback_liability_created") {
        const settledAmt = settledAmountByReversal.get(rev.id) ?? 0n;
        const remaining = revAmt > settledAmt ? revAmt - settledAmt : 0n;
        if (remaining > 0n) {
          outstandingClawbackTotal += remaining;
          addDiscrepancy({
            code: "UNRESOLVED_CLAWBACK_LIABILITY",
            severity: "warning",
            entityType: "reversal",
            recordRef: `reversal:${rev.id}`,
            expectedCondition: "Clawback liability settled or allocated against payout",
            actualCondition: `Outstanding unrecovered clawback = ${remaining.toString()} paise`,
          });
        }
      }
    }

    const criticalCount = discrepancies.filter((d) => d.severity === "critical").length;
    const warningCount = discrepancies.filter((d) => d.severity === "warning").length;
    const infoCount = discrepancies.filter((d) => d.severity === "info").length;

    return {
      partnerId,
      partnerSafeRef,
      operational: true,
      readOnly: true,
      autoRepairPerformed: false,
      checkedAt: detectedAt,
      missingElements: [],
      countsChecked: {
        earnings: earnings.length,
        events: events.length,
        payouts: payouts.length,
        reversals: reversals.length,
        clawbackAllocations: allocs.length,
      },
      discrepanciesCount: discrepancies.length,
      criticalCount,
      warningCount,
      infoCount,
      isClean: criticalCount === 0,
      outstandingClawbackPaise: outstandingClawbackTotal.toString(),
      discrepancies,
    };
  }
}
