// backend/src/services/financial-reconciliation.service.ts
import crypto from 'crypto';
import { getPrismaClient } from '../config/prisma';
import { logger } from '../utils/logger';
import { MathGuard } from './mathguard.service';
import { PaymentAttributionService } from './payment-attribution.service';

// =============================================================================
// TYPES & ENUMS
// =============================================================================

export type ReconciliationRunType = 'full' | 'payment' | 'attribution' | 'ledger' | 'refund' | 'partner';
export type ReconciliationRunStatus = 'queued' | 'processing' | 'completed' | 'completed_with_discrepancies' | 'failed' | 'cancelled';
export type DiscrepancyCategory =
  | 'PAYMENT_ATTRIBUTION_MISMATCH'
  | 'ATTRIBUTION_INTEGRITY_MISMATCH'
  | 'LEDGER_STREAM_INTEGRITY'
  | 'REFUND_REVERSAL_MISMATCH'
  | 'SETTLEMENT_READINESS_GATE';

export type DiscrepancySeverity = 'critical' | 'warning' | 'info';
export type DiscrepancyEntityType = 'payment' | 'attribution' | 'earning' | 'ledger_event' | 'refund' | 'partner';
export type DiscrepancyResolutionStatus = 'open' | 'under_review' | 'resolved' | 'ignored_with_reason';

export interface FinancialDiscrepancyRecord {
  id: string;
  run_id: string;
  category: DiscrepancyCategory;
  severity: DiscrepancySeverity;
  entity_type: DiscrepancyEntityType;
  entity_id: string;
  partner_id?: string | null;
  payment_id?: string | null;
  earning_id?: string | null;
  refund_id?: string | null;
  expected_value?: string | null;
  actual_value?: string | null;
  difference_paise: bigint;
  reason_code: string;
  diagnostic_details: Record<string, any>;
  resolution_status: DiscrepancyResolutionStatus;
  review_notes?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface ReconciliationRunResult {
  id: string;
  run_type: ReconciliationRunType;
  scope_filter: Record<string, any>;
  status: ReconciliationRunStatus;
  payments_checked: number;
  attributions_checked: number;
  earnings_checked: number;
  events_checked: number;
  refunds_checked: number;
  partners_checked: number;
  discrepancies_count: number;
  critical_count: number;
  warning_count: number;
  info_count: number;
  duration_ms: number;
  summary_metadata: Record<string, any>;
  error_message?: string | null;
  triggered_by?: string | null;
  started_at: Date;
  completed_at?: Date | null;
  created_at: Date;
  discrepancies: FinancialDiscrepancyRecord[];
}

export interface SettlementReadinessAssessment {
  partner_id: string;
  partner_code: string;
  display_name: string;
  partner_status: string;
  eligibility_status: 'eligible' | 'blocked';
  is_settlement_ready: boolean;
  blocked_reasons: string[];
  actual_payable_paise: string; // GUARANTEED "0" while policy is unapproved
  actual_payable_formatted: string; // GUARANTEED "₹0.00" while policy is unapproved
  diagnostic_potential_payable_paise: string;
  diagnostic_potential_payable_formatted: string;
  hold_paise: string;
  hold_formatted: string;
  reversed_paise: string;
  reversed_formatted: string;
  total_earned_paise: string;
  total_earned_formatted: string;
  kyc_bank_verified: boolean;
  unresolved_discrepancies_count: number;
  criteria: {
    policy_approved: boolean;
    partner_active: boolean;
    bank_details_valid: boolean;
    maturation_complete: boolean;
    no_pending_disputes: boolean;
  };
}

export interface ReconciliationOverviewMetrics {
  totalRuns: number;
  lastRunAt: string | null;
  lastRunStatus: string | null;
  openDiscrepanciesTotal: number;
  criticalDiscrepanciesCount: number;
  warningDiscrepanciesCount: number;
  infoDiscrepanciesCount: number;
  discrepanciesByCategory: Record<string, number>;
  settlementReadiness: {
    totalPartners: number;
    eligibleCount: number;
    blockedCount: number;
    policyApprovalBlockedCount: number;
    totalDiagnosticPotentialPaise: string;
    totalActualPayablePaise: string; // MUST remain "0"
  };
}

// =============================================================================
// SERVICE IMPLEMENTATION
// =============================================================================

export class FinancialReconciliationService {
  /**
   * Mock Store Override for unit tests and offline validation
   */
  private static mockStoreOverride: {
    runs: Map<string, ReconciliationRunResult>;
    discrepancies: Map<string, FinancialDiscrepancyRecord>;
    payments?: any[];
    attributions?: any[];
    earnings?: any[];
    earningEvents?: any[];
    reversals?: any[];
    refunds?: any[];
    partners?: any[];
  } | null = null;

  public static setMockStore(enabled: boolean, initialData?: {
    payments?: any[];
    attributions?: any[];
    earnings?: any[];
    earningEvents?: any[];
    reversals?: any[];
    refunds?: any[];
    partners?: any[];
  }): void {
    if (enabled) {
      FinancialReconciliationService.mockStoreOverride = {
        runs: new Map(),
        discrepancies: new Map(),
        payments: initialData?.payments || [],
        attributions: initialData?.attributions || [],
        earnings: initialData?.earnings || [],
        earningEvents: initialData?.earningEvents || [],
        reversals: initialData?.reversals || [],
        refunds: initialData?.refunds || [],
        partners: initialData?.partners || [],
      };
    } else {
      FinancialReconciliationService.mockStoreOverride = null;
    }
  }

  public static getMockStore(): typeof FinancialReconciliationService.mockStoreOverride {
    return FinancialReconciliationService.mockStoreOverride;
  }

  /**
   * Main entry point: Executes a financial reconciliation run across all or selected subsystems.
   * STRICT INVARIANT: ZERO MUTATIONS to financial balances, ledger events, or payment amounts.
   */
  public static async runReconciliation(params: {
    runType?: ReconciliationRunType;
    scopeFilter?: Record<string, any>;
    triggeredBy?: string;
    batchSize?: number;
  } = {}): Promise<ReconciliationRunResult> {
    const startTime = Date.now();
    const runId = crypto.randomUUID();
    const runType = params.runType || 'full';
    const scopeFilter = params.scopeFilter || {};
    const batchSize = Math.min(Math.max(1, params.batchSize || 100), 500);

    const runRecord: ReconciliationRunResult = {
      id: runId,
      run_type: runType,
      scope_filter: scopeFilter,
      status: 'processing',
      payments_checked: 0,
      attributions_checked: 0,
      earnings_checked: 0,
      events_checked: 0,
      refunds_checked: 0,
      partners_checked: 0,
      discrepancies_count: 0,
      critical_count: 0,
      warning_count: 0,
      info_count: 0,
      duration_ms: 0,
      summary_metadata: {},
      error_message: null,
      triggered_by: params.triggeredBy || null,
      started_at: new Date(),
      completed_at: null,
      created_at: new Date(),
      discrepancies: [],
    };

    try {
      const allDiscrepancies: FinancialDiscrepancyRecord[] = [];

      // 1. Payment Reconciliation
      if (runType === 'full' || runType === 'payment') {
        const paymentRes = await this.auditPayments(runId, scopeFilter, batchSize);
        runRecord.payments_checked = paymentRes.checked;
        allDiscrepancies.push(...paymentRes.discrepancies);
      }

      // 2. Attribution Integrity Reconciliation
      if (runType === 'full' || runType === 'attribution') {
        const attrRes = await this.auditAttributions(runId, scopeFilter, batchSize);
        runRecord.attributions_checked = attrRes.checked;
        allDiscrepancies.push(...attrRes.discrepancies);
      }

      // 3. Ledger Stream & Maturation Reconciliation
      if (runType === 'full' || runType === 'ledger') {
        const ledgerRes = await this.auditLedger(runId, scopeFilter, batchSize);
        runRecord.earnings_checked = ledgerRes.earningsChecked;
        runRecord.events_checked = ledgerRes.eventsChecked;
        allDiscrepancies.push(...ledgerRes.discrepancies);
      }

      // 4. Refund Reversal Reconciliation
      if (runType === 'full' || runType === 'refund') {
        const refundRes = await this.auditRefunds(runId, scopeFilter, batchSize);
        runRecord.refunds_checked = refundRes.checked;
        allDiscrepancies.push(...refundRes.discrepancies);
      }

      // 5. Partner Aggregation & Settlement Readiness
      if (runType === 'full' || runType === 'partner') {
        const partnerRes = await this.auditPartners(runId, scopeFilter, batchSize);
        runRecord.partners_checked = partnerRes.checked;
        allDiscrepancies.push(...partnerRes.discrepancies);
      }

      // Summarize discrepancies
      runRecord.discrepancies = allDiscrepancies;
      runRecord.discrepancies_count = allDiscrepancies.length;
      runRecord.critical_count = allDiscrepancies.filter((d) => d.severity === 'critical').length;
      runRecord.warning_count = allDiscrepancies.filter((d) => d.severity === 'warning').length;
      runRecord.info_count = allDiscrepancies.filter((d) => d.severity === 'info').length;

      runRecord.duration_ms = Date.now() - startTime;
      runRecord.completed_at = new Date();
      runRecord.status =
        runRecord.discrepancies_count > 0 ? 'completed_with_discrepancies' : 'completed';

      runRecord.summary_metadata = {
        executionDurationMs: runRecord.duration_ms,
        categories: {
          PAYMENT_ATTRIBUTION_MISMATCH: allDiscrepancies.filter(
            (d) => d.category === 'PAYMENT_ATTRIBUTION_MISMATCH'
          ).length,
          ATTRIBUTION_INTEGRITY_MISMATCH: allDiscrepancies.filter(
            (d) => d.category === 'ATTRIBUTION_INTEGRITY_MISMATCH'
          ).length,
          LEDGER_STREAM_INTEGRITY: allDiscrepancies.filter(
            (d) => d.category === 'LEDGER_STREAM_INTEGRITY'
          ).length,
          REFUND_REVERSAL_MISMATCH: allDiscrepancies.filter(
            (d) => d.category === 'REFUND_REVERSAL_MISMATCH'
          ).length,
          SETTLEMENT_READINESS_GATE: allDiscrepancies.filter(
            (d) => d.category === 'SETTLEMENT_READINESS_GATE'
          ).length,
        },
      };

      // Persist results
      await this.saveReconciliationRun(runRecord);

      logger.info(
        `[FinancialReconciliationService.runReconciliation] Run ${runId} finished (${runRecord.status}) in ${runRecord.duration_ms}ms with ${runRecord.discrepancies_count} discrepancies.`
      );

      return runRecord;
    } catch (err: any) {
      runRecord.status = 'failed';
      runRecord.duration_ms = Date.now() - startTime;
      runRecord.completed_at = new Date();
      runRecord.error_message = err.message || 'Internal reconciliation failure';

      logger.error(
        `[FinancialReconciliationService.runReconciliation] Run ${runId} failed:`,
        err
      );

      await this.saveReconciliationRun(runRecord);
      return runRecord;
    }
  }

  // ===========================================================================
  // 1. PAYMENT RECONCILIATION
  // ===========================================================================

  public static async auditPayments(
    runId: string,
    scopeFilter: Record<string, any>,
    batchSize: number
  ): Promise<{ checked: number; discrepancies: FinancialDiscrepancyRecord[] }> {
    const discrepancies: FinancialDiscrepancyRecord[] = [];
    let checked = 0;

    if (this.mockStoreOverride) {
      const payments = this.mockStoreOverride.payments || [];
      const attributions = this.mockStoreOverride.attributions || [];
      const attrMap = new Map<string, any>();
      for (const a of attributions) {
        if (a.payment_id) attrMap.set(a.payment_id, a);
      }

      const seenGatewayIds = new Set<string>();

      for (const p of payments) {
        checked++;
        const pAmountPaise = BigInt(p.amount_paise ?? MathGuard.toPaise(Number(p.amount || 0)));

        // Duplicate payment check
        if (p.gateway_payment_id) {
          if (seenGatewayIds.has(p.gateway_payment_id)) {
            discrepancies.push(
              this.createDiscrepancy({
                runId,
                category: 'PAYMENT_ATTRIBUTION_MISMATCH',
                severity: 'critical',
                entityType: 'payment',
                entityId: p.id,
                paymentId: p.id,
                expectedValue: 'unique_gateway_payment_id',
                actualValue: `duplicate_${p.gateway_payment_id}`,
                differencePaise: pAmountPaise,
                reasonCode: 'DUPLICATE_PAYMENT',
                diagnosticDetails: { gateway_payment_id: p.gateway_payment_id },
              })
            );
          } else {
            seenGatewayIds.add(p.gateway_payment_id);
          }
        }

        const attr = attrMap.get(p.id);
        const hasReferralOrCoupon =
          Boolean(p.coupon_code) ||
          Boolean(p.referral_code) ||
          Boolean(p.metadata?.coupon_code) ||
          Boolean(p.metadata?.referral_code);

        // Missing attribution check
        if (!attr && hasReferralOrCoupon) {
          discrepancies.push(
            this.createDiscrepancy({
              runId,
              category: 'PAYMENT_ATTRIBUTION_MISMATCH',
              severity: 'warning',
              entityType: 'payment',
              entityId: p.id,
              paymentId: p.id,
              expectedValue: 'attribution_record_present',
              actualValue: 'attribution_missing',
              differencePaise: pAmountPaise,
              reasonCode: 'MISSING_ATTRIBUTION',
              diagnosticDetails: {
                coupon_code: p.coupon_code || p.metadata?.coupon_code,
                referral_code: p.referral_code || p.metadata?.referral_code,
              },
            })
          );
        } else if (attr) {
          // Amount mismatch check
          const attrGrossPaise = BigInt(attr.order_amount_paise ?? attr.gross_order_paise ?? 0);
          if (pAmountPaise !== attrGrossPaise) {
            discrepancies.push(
              this.createDiscrepancy({
                runId,
                category: 'PAYMENT_ATTRIBUTION_MISMATCH',
                severity: 'critical',
                entityType: 'payment',
                entityId: p.id,
                paymentId: p.id,
                partnerId: attr.partner_id,
                expectedValue: pAmountPaise.toString(),
                actualValue: attrGrossPaise.toString(),
                differencePaise: pAmountPaise > attrGrossPaise ? pAmountPaise - attrGrossPaise : attrGrossPaise - pAmountPaise,
                reasonCode: 'AMOUNT_MISMATCH',
                diagnosticDetails: {
                  payment_amount_paise: pAmountPaise.toString(),
                  attribution_order_paise: attrGrossPaise.toString(),
                },
              })
            );
          }

          // Currency mismatch
          const pCurrency = (p.currency || 'INR').toUpperCase();
          const attrCurrency = (attr.currency || 'INR').toUpperCase();
          if (pCurrency !== attrCurrency) {
            discrepancies.push(
              this.createDiscrepancy({
                runId,
                category: 'PAYMENT_ATTRIBUTION_MISMATCH',
                severity: 'warning',
                entityType: 'payment',
                entityId: p.id,
                paymentId: p.id,
                partnerId: attr.partner_id,
                expectedValue: pCurrency,
                actualValue: attrCurrency,
                differencePaise: 0n,
                reasonCode: 'CURRENCY_MISMATCH',
                diagnosticDetails: { pCurrency, attrCurrency },
              })
            );
          }
        }
      }
      return { checked, discrepancies };
    }

    // Database mode
    try {
      const prisma = getPrismaClient();
      if (!prisma) return { checked, discrepancies };

      const payments = await (prisma as any).payments.findMany({
        where: {
          status: { in: ['captured', 'paid'] },
        },
        include: {
          partner_payment_attributions: true,
        },
        take: batchSize,
      });

      for (const p of payments) {
        checked++;
        const pAmountPaise = MathGuard.toPaise(Number(p.amount));
        const attr = p.partner_payment_attributions;

        if (attr) {
          const attrGross = BigInt(attr.order_amount_paise);
          if (pAmountPaise !== attrGross) {
            discrepancies.push(
              this.createDiscrepancy({
                runId,
                category: 'PAYMENT_ATTRIBUTION_MISMATCH',
                severity: 'critical',
                entityType: 'payment',
                entityId: p.id,
                paymentId: p.id,
                partnerId: attr.partner_id,
                expectedValue: pAmountPaise.toString(),
                actualValue: attrGross.toString(),
                differencePaise: pAmountPaise > attrGross ? pAmountPaise - attrGross : attrGross - pAmountPaise,
                reasonCode: 'AMOUNT_MISMATCH',
                diagnosticDetails: { pAmountPaise: pAmountPaise.toString(), attrGross: attrGross.toString() },
              })
            );
          }
        }
      }
    } catch (err: any) {
      logger.warn('[FinancialReconciliationService.auditPayments] DB check skipped or unapplied:', err.message);
    }

    return { checked, discrepancies };
  }

  // ===========================================================================
  // 2. ATTRIBUTION INTEGRITY RECONCILIATION
  // ===========================================================================

  public static async auditAttributions(
    runId: string,
    scopeFilter: Record<string, any>,
    batchSize: number
  ): Promise<{ checked: number; discrepancies: FinancialDiscrepancyRecord[] }> {
    const discrepancies: FinancialDiscrepancyRecord[] = [];
    let checked = 0;

    const policy = PaymentAttributionService.getPolicyConfig();

    if (this.mockStoreOverride) {
      const attributions = this.mockStoreOverride.attributions || [];
      const partners = this.mockStoreOverride.partners || [];
      const partnerMap = new Map<string, any>();
      for (const pt of partners) partnerMap.set(pt.id, pt);

      for (const attr of attributions) {
        checked++;
        if (!attr.partner_id) continue;

        const partner = partnerMap.get(attr.partner_id);

        // Partner validity
        if (!partner) {
          discrepancies.push(
            this.createDiscrepancy({
              runId,
              category: 'ATTRIBUTION_INTEGRITY_MISMATCH',
              severity: 'critical',
              entityType: 'attribution',
              entityId: attr.id || attr.payment_id,
              partnerId: attr.partner_id,
              paymentId: attr.payment_id,
              expectedValue: 'valid_active_partner',
              actualValue: 'partner_not_found',
              differencePaise: BigInt(attr.commission_amount_paise || 0),
              reasonCode: 'INVALID_PARTNER',
              diagnosticDetails: { partner_id: attr.partner_id },
            })
          );
        } else if (partner.status !== 'active') {
          discrepancies.push(
            this.createDiscrepancy({
              runId,
              category: 'ATTRIBUTION_INTEGRITY_MISMATCH',
              severity: 'warning',
              entityType: 'attribution',
              entityId: attr.id || attr.payment_id,
              partnerId: attr.partner_id,
              paymentId: attr.payment_id,
              expectedValue: 'active',
              actualValue: partner.status,
              differencePaise: BigInt(attr.commission_amount_paise || 0),
              reasonCode: 'PARTNER_INACTIVE',
              diagnosticDetails: { partner_status: partner.status },
            })
          );
        }

        // Self-referral check
        if (partner && partner.user_id && partner.user_id === attr.user_id) {
          const commPaise = BigInt(attr.commission_amount_paise || 0);
          if (commPaise > 0n) {
            discrepancies.push(
              this.createDiscrepancy({
                runId,
                category: 'ATTRIBUTION_INTEGRITY_MISMATCH',
                severity: 'critical',
                entityType: 'attribution',
                entityId: attr.id || attr.payment_id,
                partnerId: attr.partner_id,
                paymentId: attr.payment_id,
                expectedValue: '0',
                actualValue: commPaise.toString(),
                differencePaise: commPaise,
                reasonCode: 'SELF_REFERRAL_COMMISSION_DETECTED',
                diagnosticDetails: { partner_user_id: partner.user_id, buyer_user_id: attr.user_id },
              })
            );
          }
        }

        // Policy approval snapshot check: if policy is unapproved in code, snapshot MUST reflect unapproved
        const masterPolicyApproved = policy.approvalStatus === 'approved';
        if (!masterPolicyApproved) {
          const snapshotApproved =
            attr.policy_applied_snapshot?.policy_approved === true ||
            attr.policy_approval_status === 'approved';
          if (snapshotApproved) {
            discrepancies.push(
              this.createDiscrepancy({
                runId,
                category: 'ATTRIBUTION_INTEGRITY_MISMATCH',
                severity: 'critical',
                entityType: 'attribution',
                entityId: attr.id || attr.payment_id,
                partnerId: attr.partner_id,
                paymentId: attr.payment_id,
                expectedValue: 'policy_approved: false',
                actualValue: 'policy_approved: true',
                differencePaise: BigInt(attr.commission_amount_paise || 0),
                reasonCode: 'POLICY_UNAPPROVED_ACTIVE_COMMISSION',
                diagnosticDetails: {
                  note: 'Attribution records policy as approved when master business policy is strictly unapproved.',
                },
              })
            );
          }
        }
      }
      return { checked, discrepancies };
    }

    return { checked, discrepancies };
  }

  // ===========================================================================
  // 3. LEDGER STREAM & MATURATION RECONCILIATION
  // ===========================================================================

  public static async auditLedger(
    runId: string,
    scopeFilter: Record<string, any>,
    batchSize: number
  ): Promise<{ earningsChecked: number; eventsChecked: number; discrepancies: FinancialDiscrepancyRecord[] }> {
    const discrepancies: FinancialDiscrepancyRecord[] = [];
    let earningsChecked = 0;
    let eventsChecked = 0;

    if (this.mockStoreOverride) {
      const earnings = this.mockStoreOverride.earnings || [];
      const events = this.mockStoreOverride.earningEvents || [];

      // Group events by earning_id
      const eventsByEarning = new Map<string, any[]>();
      for (const ev of events) {
        eventsChecked++;
        const list = eventsByEarning.get(ev.earning_id) || [];
        list.push(ev);
        eventsByEarning.set(ev.earning_id, list);
      }

      for (const earn of earnings) {
        earningsChecked++;
        const earnId = earn.id;
        const earnEvents = (eventsByEarning.get(earnId) || []).sort(
          (a, b) => (a.sequence_number || 0) - (b.sequence_number || 0)
        );

        if (earnEvents.length === 0) {
          discrepancies.push(
            this.createDiscrepancy({
              runId,
              category: 'LEDGER_STREAM_INTEGRITY',
              severity: 'critical',
              entityType: 'earning',
              entityId: earnId,
              partnerId: earn.partner_id,
              earningId: earnId,
              paymentId: earn.payment_id,
              expectedValue: 'at_least_one_accrued_event',
              actualValue: 'zero_events',
              differencePaise: BigInt(earn.earned_amount_paise || 0),
              reasonCode: 'MISSING_INITIAL_ACCRUED_EVENT',
              diagnosticDetails: { earning_id: earnId },
            })
          );
          continue;
        }

        // Check first event is 'accrued'
        if (earnEvents[0].event_type !== 'accrued') {
          discrepancies.push(
            this.createDiscrepancy({
              runId,
              category: 'LEDGER_STREAM_INTEGRITY',
              severity: 'critical',
              entityType: 'ledger_event',
              entityId: earnEvents[0].id || `${earnId}-0`,
              partnerId: earn.partner_id,
              earningId: earnId,
              expectedValue: 'accrued',
              actualValue: earnEvents[0].event_type,
              differencePaise: 0n,
              reasonCode: 'SEQUENCE_GAP_OR_OUT_OF_ORDER',
              diagnosticDetails: { first_event_type: earnEvents[0].event_type },
            })
          );
        }

        // Sequence numbers strictly 1, 2, 3...
        const seenIdempotency = new Set<string>();
        let expectedSeq = 1;
        let reconstructedAccruedPaise = 0n;
        let reconstructedReversedPaise = 0n;
        let isMatured = false;

        for (const ev of earnEvents) {
          if (ev.sequence_number !== expectedSeq) {
            discrepancies.push(
              this.createDiscrepancy({
                runId,
                category: 'LEDGER_STREAM_INTEGRITY',
                severity: 'warning',
                entityType: 'ledger_event',
                entityId: ev.id || `${earnId}-${ev.sequence_number}`,
                partnerId: earn.partner_id,
                earningId: earnId,
                expectedValue: expectedSeq.toString(),
                actualValue: String(ev.sequence_number),
                differencePaise: 0n,
                reasonCode: 'SEQUENCE_GAP_OR_OUT_OF_ORDER',
                diagnosticDetails: { event_id: ev.id, sequence_number: ev.sequence_number },
              })
            );
          }
          expectedSeq++;

          // Idempotency uniqueness
          if (ev.idempotency_key) {
            if (seenIdempotency.has(ev.idempotency_key)) {
              discrepancies.push(
                this.createDiscrepancy({
                  runId,
                  category: 'LEDGER_STREAM_INTEGRITY',
                  severity: 'critical',
                  entityType: 'ledger_event',
                  entityId: ev.id || `${earnId}-dup`,
                  partnerId: earn.partner_id,
                  earningId: earnId,
                  expectedValue: 'unique_idempotency_key',
                  actualValue: ev.idempotency_key,
                  differencePaise: 0n,
                  reasonCode: 'DUPLICATE_IDEMPOTENCY_KEY',
                  diagnosticDetails: { idempotency_key: ev.idempotency_key },
                })
              );
            } else {
              seenIdempotency.add(ev.idempotency_key);
            }
          }

          if (ev.event_type === 'accrued') {
            reconstructedAccruedPaise += BigInt(ev.amount_paise || 0);
          } else if (ev.event_type === 'reversed_refund') {
            reconstructedReversedPaise += BigInt(ev.amount_paise || 0);
          } else if (ev.event_type === 'matured') {
            isMatured = true;
            // Maturation hold check (14 days)
            const availableAt = earn.available_at ? new Date(earn.available_at) : null;
            const eventCreatedAt = ev.created_at ? new Date(ev.created_at) : new Date();
            if (availableAt && eventCreatedAt.getTime() < availableAt.getTime()) {
              discrepancies.push(
                this.createDiscrepancy({
                  runId,
                  category: 'LEDGER_STREAM_INTEGRITY',
                  severity: 'critical',
                  entityType: 'ledger_event',
                  entityId: ev.id || `${earnId}-premature`,
                  partnerId: earn.partner_id,
                  earningId: earnId,
                  expectedValue: availableAt.toISOString(),
                  actualValue: eventCreatedAt.toISOString(),
                  differencePaise: BigInt(ev.amount_paise || 0),
                  reasonCode: 'PREMATURE_MATURATION',
                  diagnosticDetails: { available_at: availableAt, matured_at: eventCreatedAt },
                })
              );
            }
          }
        }

        // Compare reconstructed amounts against snapshot in partner_earnings
        const snapshotEarnedPaise = BigInt(earn.earned_amount_paise || 0);
        if (reconstructedAccruedPaise !== snapshotEarnedPaise) {
          discrepancies.push(
            this.createDiscrepancy({
              runId,
              category: 'LEDGER_STREAM_INTEGRITY',
              severity: 'critical',
              entityType: 'earning',
              entityId: earnId,
              partnerId: earn.partner_id,
              earningId: earnId,
              paymentId: earn.payment_id,
              expectedValue: reconstructedAccruedPaise.toString(),
              actualValue: snapshotEarnedPaise.toString(),
              differencePaise:
                reconstructedAccruedPaise > snapshotEarnedPaise
                  ? reconstructedAccruedPaise - snapshotEarnedPaise
                  : snapshotEarnedPaise - reconstructedAccruedPaise,
              reasonCode: 'SNAPSHOT_AMOUNT_MISMATCH',
              diagnosticDetails: {
                reconstructedAccruedPaise: reconstructedAccruedPaise.toString(),
                snapshotEarnedPaise: snapshotEarnedPaise.toString(),
              },
            })
          );
        }

        // Snapshot status check
        if (isMatured && earn.status === 'pending') {
          discrepancies.push(
            this.createDiscrepancy({
              runId,
              category: 'LEDGER_STREAM_INTEGRITY',
              severity: 'warning',
              entityType: 'earning',
              entityId: earnId,
              partnerId: earn.partner_id,
              earningId: earnId,
              expectedValue: 'available',
              actualValue: earn.status,
              differencePaise: 0n,
              reasonCode: 'SNAPSHOT_STATUS_MISMATCH',
              diagnosticDetails: { latest_event: 'matured', snapshot_status: earn.status },
            })
          );
        }
      }

      return { earningsChecked, eventsChecked, discrepancies };
    }

    return { earningsChecked, eventsChecked, discrepancies };
  }

  // ===========================================================================
  // 4. REFUND REVERSAL RECONCILIATION
  // ===========================================================================

  public static async auditRefunds(
    runId: string,
    scopeFilter: Record<string, any>,
    batchSize: number
  ): Promise<{ checked: number; discrepancies: FinancialDiscrepancyRecord[] }> {
    const discrepancies: FinancialDiscrepancyRecord[] = [];
    let checked = 0;

    if (this.mockStoreOverride) {
      const refunds = this.mockStoreOverride.refunds || [];
      const reversals = this.mockStoreOverride.reversals || [];
      const earnings = this.mockStoreOverride.earnings || [];

      const earningByPayment = new Map<string, any>();
      for (const e of earnings) earningByPayment.set(e.payment_id, e);

      const reversalsByPayment = new Map<string, any[]>();
      for (const r of reversals) {
        const list = reversalsByPayment.get(r.payment_id) || [];
        list.push(r);
        reversalsByPayment.set(r.payment_id, list);
      }

      for (const ref of refunds) {
        checked++;
        const earn = earningByPayment.get(ref.payment_id);
        if (!earn) continue; // No partner commission was associated with this payment

        const pReversals = reversalsByPayment.get(ref.payment_id) || [];
        if (pReversals.length === 0) {
          discrepancies.push(
            this.createDiscrepancy({
              runId,
              category: 'REFUND_REVERSAL_MISMATCH',
              severity: 'critical',
              entityType: 'refund',
              entityId: ref.id || ref.payment_id,
              paymentId: ref.payment_id,
              partnerId: earn.partner_id,
              earningId: earn.id,
              expectedValue: 'reversal_record_present',
              actualValue: 'missing_reversal',
              differencePaise: BigInt(earn.earned_amount_paise || 0),
              reasonCode: 'MISSING_REFUND_REVERSAL',
              diagnosticDetails: { refund_id: ref.id, payment_id: ref.payment_id },
            })
          );
        } else {
          // Check that total reversed commission does not exceed earned amount
          let totalReversedPaise = 0n;
          for (const rev of pReversals) {
            totalReversedPaise += BigInt(rev.reversed_commission_paise || 0);
          }
          const earnedPaise = BigInt(earn.earned_amount_paise || 0);
          if (totalReversedPaise > earnedPaise) {
            discrepancies.push(
              this.createDiscrepancy({
                runId,
                category: 'REFUND_REVERSAL_MISMATCH',
                severity: 'critical',
                entityType: 'refund',
                entityId: ref.id || ref.payment_id,
                paymentId: ref.payment_id,
                partnerId: earn.partner_id,
                earningId: earn.id,
                expectedValue: earnedPaise.toString(),
                actualValue: totalReversedPaise.toString(),
                differencePaise: totalReversedPaise - earnedPaise,
                reasonCode: 'REVERSAL_AMOUNT_EXCEEDS_EARNING',
                diagnosticDetails: { totalReversedPaise: totalReversedPaise.toString(), earnedPaise: earnedPaise.toString() },
              })
            );
          }
        }
      }
      return { checked, discrepancies };
    }

    return { checked, discrepancies };
  }

  // ===========================================================================
  // 5. PARTNER AGGREGATION & SETTLEMENT READINESS AUDIT
  // ===========================================================================

  public static async auditPartners(
    runId: string,
    scopeFilter: Record<string, any>,
    batchSize: number
  ): Promise<{ checked: number; discrepancies: FinancialDiscrepancyRecord[] }> {
    const discrepancies: FinancialDiscrepancyRecord[] = [];
    let checked = 0;

    const assessments = await this.assessSettlementReadiness();
    for (const a of assessments) {
      checked++;

      // Invariant: Actual payable commission MUST BE ZERO as long as policy is unapproved
      if (!a.criteria.policy_approved && a.actual_payable_paise !== '0') {
        discrepancies.push(
          this.createDiscrepancy({
            runId,
            category: 'SETTLEMENT_READINESS_GATE',
            severity: 'critical',
            entityType: 'partner',
            entityId: a.partner_id,
            partnerId: a.partner_id,
            expectedValue: '0',
            actualValue: a.actual_payable_paise,
            differencePaise: BigInt(a.actual_payable_paise),
            reasonCode: 'POLICY_UNAPPROVED_ACTIVE_COMMISSION',
            diagnosticDetails: {
              note: 'Partner actual payable commission is greater than zero despite unapproved commission policy!',
            },
          })
        );
      }

      // If partner is blocked due to policy, generate info/warning gate record
      if (!a.criteria.policy_approved) {
        discrepancies.push(
          this.createDiscrepancy({
            runId,
            category: 'SETTLEMENT_READINESS_GATE',
            severity: 'info',
            entityType: 'partner',
            entityId: a.partner_id,
            partnerId: a.partner_id,
            expectedValue: 'policy_approved: true',
            actualValue: 'policy_approved: false',
            differencePaise: BigInt(a.diagnostic_potential_payable_paise),
            reasonCode: 'COMMISSION_POLICY_UNAPPROVED',
            diagnosticDetails: {
              partner_code: a.partner_code,
              diagnostic_potential_paise: a.diagnostic_potential_payable_paise,
              policy_note: '30 business policy decisions remain unapproved; settlement held closed.',
            },
          })
        );
      }

      // Bank account missing warning
      if (!a.criteria.bank_details_valid) {
        discrepancies.push(
          this.createDiscrepancy({
            runId,
            category: 'SETTLEMENT_READINESS_GATE',
            severity: 'warning',
            entityType: 'partner',
            entityId: a.partner_id,
            partnerId: a.partner_id,
            expectedValue: 'valid_bank_details',
            actualValue: 'missing_or_incomplete_bank_details',
            differencePaise: 0n,
            reasonCode: 'KYC_BANK_DETAILS_MISSING',
            diagnosticDetails: { partner_code: a.partner_code },
          })
        );
      }
    }

    return { checked, discrepancies };
  }

  // ===========================================================================
  // SETTLEMENT READINESS ASSESSMENT
  // ===========================================================================

  public static async assessSettlementReadiness(
    partnerId?: string
  ): Promise<SettlementReadinessAssessment[]> {
    const policy = PaymentAttributionService.getPolicyConfig();
    const assessments: SettlementReadinessAssessment[] = [];

    if (this.mockStoreOverride) {
      let partners = this.mockStoreOverride.partners || [];
      if (partnerId) {
        partners = partners.filter((p) => p.id === partnerId);
      }

      const earnings = this.mockStoreOverride.earnings || [];
      const reversals = this.mockStoreOverride.reversals || [];
      const discrepancies = Array.from(this.mockStoreOverride.discrepancies.values());

      for (const p of partners) {
        const pEarnings = earnings.filter((e) => e.partner_id === p.id);
        const pReversals = reversals.filter((r) => r.partner_id === p.id);
        const pDiscrepancies = discrepancies.filter(
          (d) => d.partner_id === p.id && d.resolution_status === 'open'
        );

        let totalEarnedPaise = 0n;
        let holdPaise = 0n;
        let maturedPaise = 0n;
        let reversedPaise = 0n;

        const now = new Date();
        for (const e of pEarnings) {
          const amt = BigInt(e.earned_amount_paise || 0);
          totalEarnedPaise += amt;

          const availableAt = e.available_at ? new Date(e.available_at) : null;
          if (availableAt && availableAt.getTime() > now.getTime()) {
            holdPaise += amt;
          } else {
            maturedPaise += amt;
          }
        }

        for (const r of pReversals) {
          reversedPaise += BigInt(r.reversed_commission_paise || 0);
        }

        const diagnosticPotentialPaise =
          maturedPaise > reversedPaise ? maturedPaise - reversedPaise : 0n;

        // Check criteria
        const isPolicyApproved = policy.approvalStatus === 'approved';
        const isPartnerActive = p.status === 'active';
        const bankDetails = p.bank_account_details || {};
        const isBankValid = Boolean(
          (bankDetails.account_number && bankDetails.ifsc_code) ||
          bankDetails.upi_id
        );
        const isMaturationComplete = holdPaise === 0n && totalEarnedPaise > 0n;
        const noPendingDisputes = pDiscrepancies.length === 0;

        const blockedReasons: string[] = [];
        if (!isPolicyApproved) blockedReasons.push('COMMISSION_POLICY_UNAPPROVED');
        if (!isPartnerActive) blockedReasons.push('PARTNER_INACTIVE');
        if (!isBankValid) blockedReasons.push('KYC_BANK_DETAILS_MISSING');
        if (holdPaise > 0n) blockedReasons.push('EARNINGS_ON_HOLD');
        if (!noPendingDisputes) blockedReasons.push('PENDING_DISPUTE_REFUND');

        const isEligible = blockedReasons.length === 0;

        // STRICT INVARIANT: If policy is unapproved, actual payable paise MUST BE 0n!
        const actualPayablePaise = isPolicyApproved && isEligible ? diagnosticPotentialPaise : 0n;

        assessments.push({
          partner_id: p.id,
          partner_code: p.partner_code || 'UNKNOWN',
          display_name: p.display_name || 'Unnamed Partner',
          partner_status: p.status || 'unknown',
          eligibility_status: isEligible ? 'eligible' : 'blocked',
          is_settlement_ready: isEligible && isPolicyApproved,
          blocked_reasons: blockedReasons,
          actual_payable_paise: actualPayablePaise.toString(),
          actual_payable_formatted: MathGuard.formatINR(actualPayablePaise),
          diagnostic_potential_payable_paise: diagnosticPotentialPaise.toString(),
          diagnostic_potential_payable_formatted: MathGuard.formatINR(diagnosticPotentialPaise),
          hold_paise: holdPaise.toString(),
          hold_formatted: MathGuard.formatINR(holdPaise),
          reversed_paise: reversedPaise.toString(),
          reversed_formatted: MathGuard.formatINR(reversedPaise),
          total_earned_paise: totalEarnedPaise.toString(),
          total_earned_formatted: MathGuard.formatINR(totalEarnedPaise),
          kyc_bank_verified: isBankValid,
          unresolved_discrepancies_count: pDiscrepancies.length,
          criteria: {
            policy_approved: isPolicyApproved,
            partner_active: isPartnerActive,
            bank_details_valid: isBankValid,
            maturation_complete: isMaturationComplete,
            no_pending_disputes: noPendingDisputes,
          },
        });
      }

      return assessments;
    }

    // Default empty when database tables unapplied
    return [];
  }

  // ===========================================================================
  // DISCREPANCY REVIEW WORKFLOW
  // ===========================================================================

  public static async updateDiscrepancyStatus(params: {
    discrepancyId: string;
    status: DiscrepancyResolutionStatus;
    reviewNotes: string;
    reviewedBy?: string;
  }): Promise<FinancialDiscrepancyRecord> {
    const validStatuses: DiscrepancyResolutionStatus[] = [
      'open',
      'under_review',
      'resolved',
      'ignored_with_reason',
    ];
    if (!validStatuses.includes(params.status)) {
      throw new Error(`Invalid discrepancy resolution status: ${params.status}`);
    }

    if (this.mockStoreOverride) {
      const disc = this.mockStoreOverride.discrepancies.get(params.discrepancyId);
      if (!disc) {
        throw new Error(`Discrepancy not found: ${params.discrepancyId}`);
      }
      disc.resolution_status = params.status;
      disc.review_notes = params.reviewNotes;
      disc.reviewed_by = params.reviewedBy || null;
      disc.reviewed_at = new Date();
      disc.updated_at = new Date();
      return disc;
    }

    try {
      const prisma = getPrismaClient();
      if (!prisma) throw new Error('Database client unavailable');

      const updated = await (prisma as any).financial_discrepancies.update({
        where: { id: params.discrepancyId },
        data: {
          resolution_status: params.status,
          review_notes: params.reviewNotes,
          reviewed_by: params.reviewedBy || null,
          reviewed_at: new Date(),
          updated_at: new Date(),
        },
      });

      return {
        ...updated,
        difference_paise: BigInt(updated.difference_paise),
      };
    } catch (err: any) {
      logger.error('[FinancialReconciliationService.updateDiscrepancyStatus] Error:', err);
      throw err;
    }
  }

  // ===========================================================================
  // QUERIES & KPI AGGREGATION
  // ===========================================================================

  public static async getOverviewMetrics(): Promise<ReconciliationOverviewMetrics> {
    if (this.mockStoreOverride) {
      const runs = Array.from(this.mockStoreOverride.runs.values());
      const discrepancies = Array.from(this.mockStoreOverride.discrepancies.values());

      runs.sort((a, b) => b.started_at.getTime() - a.started_at.getTime());
      const lastRun = runs[0] || null;

      const openDiscrepancies = discrepancies.filter((d) => d.resolution_status === 'open');
      const criticalCount = openDiscrepancies.filter((d) => d.severity === 'critical').length;
      const warningCount = openDiscrepancies.filter((d) => d.severity === 'warning').length;
      const infoCount = openDiscrepancies.filter((d) => d.severity === 'info').length;

      const byCategory: Record<string, number> = {};
      for (const d of openDiscrepancies) {
        byCategory[d.category] = (byCategory[d.category] || 0) + 1;
      }

      const assessments = await this.assessSettlementReadiness();
      let totalDiagnosticPaise = 0n;
      let totalActualPaise = 0n;
      let eligibleCount = 0;
      let blockedCount = 0;
      let policyBlockedCount = 0;

      for (const a of assessments) {
        totalDiagnosticPaise += BigInt(a.diagnostic_potential_payable_paise);
        totalActualPaise += BigInt(a.actual_payable_paise);
        if (a.is_settlement_ready) eligibleCount++;
        else blockedCount++;
        if (a.blocked_reasons.includes('COMMISSION_POLICY_UNAPPROVED')) policyBlockedCount++;
      }

      return {
        totalRuns: runs.length,
        lastRunAt: lastRun ? lastRun.started_at.toISOString() : null,
        lastRunStatus: lastRun ? lastRun.status : null,
        openDiscrepanciesTotal: openDiscrepancies.length,
        criticalDiscrepanciesCount: criticalCount,
        warningDiscrepanciesCount: warningCount,
        infoDiscrepanciesCount: infoCount,
        discrepanciesByCategory: byCategory,
        settlementReadiness: {
          totalPartners: assessments.length,
          eligibleCount,
          blockedCount,
          policyApprovalBlockedCount: policyBlockedCount,
          totalDiagnosticPotentialPaise: totalDiagnosticPaise.toString(),
          totalActualPayablePaise: totalActualPaise.toString(), // MUST BE "0"
        },
      };
    }

    // Default empty when running unapplied migrations
    return {
      totalRuns: 0,
      lastRunAt: null,
      lastRunStatus: null,
      openDiscrepanciesTotal: 0,
      criticalDiscrepanciesCount: 0,
      warningDiscrepanciesCount: 0,
      infoDiscrepanciesCount: 0,
      discrepanciesByCategory: {},
      settlementReadiness: {
        totalPartners: 0,
        eligibleCount: 0,
        blockedCount: 0,
        policyApprovalBlockedCount: 0,
        totalDiagnosticPotentialPaise: '0',
        totalActualPayablePaise: '0',
      },
    };
  }

  public static async getReconciliationRuns(params: {
    page?: number;
    limit?: number;
    status?: string;
    runType?: string;
  }): Promise<{ runs: ReconciliationRunResult[]; total: number; page: number; totalPages: number }> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(Math.max(1, params.limit || 20), 100);

    if (this.mockStoreOverride) {
      let list = Array.from(this.mockStoreOverride.runs.values());
      if (params.status) list = list.filter((r) => r.status === params.status);
      if (params.runType) list = list.filter((r) => r.run_type === params.runType);

      list.sort((a, b) => b.started_at.getTime() - a.started_at.getTime());
      const total = list.length;
      const paginated = list.slice((page - 1) * limit, page * limit).map((r) => this.serializeRun(r));
      return { runs: paginated, total, page, totalPages: Math.ceil(total / limit) || 1 };
    }

    return { runs: [], total: 0, page, totalPages: 1 };
  }

  public static async getDiscrepancies(params: {
    page?: number;
    limit?: number;
    runId?: string;
    category?: string;
    severity?: string;
    status?: string;
    partnerId?: string;
  }): Promise<{ discrepancies: any[]; total: number; page: number; totalPages: number }> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(Math.max(1, params.limit || 20), 100);

    if (this.mockStoreOverride) {
      let list = Array.from(this.mockStoreOverride.discrepancies.values());
      if (params.runId) list = list.filter((d) => d.run_id === params.runId);
      if (params.category) list = list.filter((d) => d.category === params.category);
      if (params.severity) list = list.filter((d) => d.severity === params.severity);
      if (params.status) list = list.filter((d) => d.resolution_status === params.status);
      if (params.partnerId) list = list.filter((d) => d.partner_id === params.partnerId);

      list.sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
      const total = list.length;
      const paginated = list.slice((page - 1) * limit, page * limit).map((d) => this.serializeDiscrepancy(d));
      return { discrepancies: paginated, total, page, totalPages: Math.ceil(total / limit) || 1 };
    }

    return { discrepancies: [], total: 0, page, totalPages: 1 };
  }

  public static async getRunDetails(runId: string): Promise<any | null> {
    if (this.mockStoreOverride) {
      const run = this.mockStoreOverride.runs.get(runId);
      return run ? this.serializeRun(run) : null;
    }
    return null;
  }

  public static async getDiscrepancyDetails(discrepancyId: string): Promise<any | null> {
    if (this.mockStoreOverride) {
      const disc = this.mockStoreOverride.discrepancies.get(discrepancyId);
      return disc ? this.serializeDiscrepancy(disc) : null;
    }
    return null;
  }

  public static serializeDiscrepancy(d: FinancialDiscrepancyRecord): any {
    return {
      ...d,
      difference_paise: d.difference_paise.toString(),
      difference_formatted: MathGuard.formatINR(d.difference_paise),
    };
  }

  public static serializeRun(r: ReconciliationRunResult): any {
    return {
      ...r,
      discrepancies: (r.discrepancies || []).map((d) => this.serializeDiscrepancy(d)),
    };
  }

  // ===========================================================================
  // PRIVATE HELPERS
  // ===========================================================================

  private static createDiscrepancy(params: {
    runId: string;
    category: DiscrepancyCategory;
    severity: DiscrepancySeverity;
    entityType: DiscrepancyEntityType;
    entityId: string;
    partnerId?: string | null;
    paymentId?: string | null;
    earningId?: string | null;
    refundId?: string | null;
    expectedValue?: string | null;
    actualValue?: string | null;
    differencePaise: bigint;
    reasonCode: string;
    diagnosticDetails: Record<string, any>;
  }): FinancialDiscrepancyRecord {
    return {
      id: crypto.randomUUID(),
      run_id: params.runId,
      category: params.category,
      severity: params.severity,
      entity_type: params.entityType,
      entity_id: params.entityId,
      partner_id: params.partnerId || null,
      payment_id: params.paymentId || null,
      earning_id: params.earningId || null,
      refund_id: params.refundId || null,
      expected_value: params.expectedValue || null,
      actual_value: params.actualValue || null,
      difference_paise: params.differencePaise,
      reason_code: params.reasonCode,
      diagnostic_details: params.diagnosticDetails,
      resolution_status: 'open',
      review_notes: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    };
  }

  private static async saveReconciliationRun(run: ReconciliationRunResult): Promise<void> {
    if (this.mockStoreOverride) {
      this.mockStoreOverride.runs.set(run.id, run);
      for (const disc of run.discrepancies) {
        this.mockStoreOverride.discrepancies.set(disc.id, disc);
      }
      return;
    }

    try {
      const prisma = getPrismaClient();
      if (!prisma) return;

      await (prisma as any).financial_reconciliation_runs.create({
        data: {
          id: run.id,
          run_type: run.run_type,
          scope_filter: run.scope_filter,
          status: run.status,
          payments_checked: run.payments_checked,
          attributions_checked: run.attributions_checked,
          earnings_checked: run.earnings_checked,
          events_checked: run.events_checked,
          refunds_checked: run.refunds_checked,
          partners_checked: run.partners_checked,
          discrepancies_count: run.discrepancies_count,
          critical_count: run.critical_count,
          warning_count: run.warning_count,
          info_count: run.info_count,
          duration_ms: run.duration_ms,
          summary_metadata: run.summary_metadata,
          error_message: run.error_message,
          triggered_by: run.triggered_by,
          started_at: run.started_at,
          completed_at: run.completed_at,
        },
      });

      if (run.discrepancies.length > 0) {
        await (prisma as any).financial_discrepancies.createMany({
          data: run.discrepancies.map((d) => ({
            id: d.id,
            run_id: d.run_id,
            category: d.category,
            severity: d.severity,
            entity_type: d.entity_type,
            entity_id: d.entity_id,
            partner_id: d.partner_id,
            payment_id: d.payment_id,
            earning_id: d.earning_id,
            refund_id: d.refund_id,
            expected_value: d.expected_value,
            actual_value: d.actual_value,
            difference_paise: d.difference_paise,
            reason_code: d.reason_code,
            diagnostic_details: d.diagnostic_details,
            resolution_status: d.resolution_status,
          })),
        });
      }
    } catch (err: any) {
      logger.warn('[FinancialReconciliationService.saveReconciliationRun] DB insert skipped or unapplied:', err.message);
    }
  }
}
